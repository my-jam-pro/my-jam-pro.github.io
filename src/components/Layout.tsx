import React, { useState, useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { isRemoteMode, getRemainingOfflineHours } from '../services/securityService';
import { SYSTEM_LOGO } from '../constants/assets';
import ChromeZoomControl from './ChromeZoomControl';
import { inAppConfirm, inAppAlert } from './GlobalInAppDialog';
import { isNavItemAllowedForStaff, resolveCanonicalStaffRole } from '../utils/staffRolesRbac';
import {
  JamWorkspacePillar,
  WORKSPACE_PILLAR_EVENT,
  getB2BHubTierPolicy,
  getNavItemPillar,
  getSavedWorkspacePillar,
  saveWorkspacePillar
} from '../utils/jamStoreWorkspace';
import { 
  LayoutDashboard, 
  Wrench, 
  ShoppingCart, 
  Smartphone,
  Video,
  ShoppingBag,
  CreditCard,
  LogOut, 
  Menu, 
  ChevronDown,
  Settings as SettingsIcon,
  HelpCircle,
  Zap,
  ShoppingBasket,
  ChevronUp,
  Unlock,
  Lock,
  ArrowRightLeft,
  Sun,
  Moon,
  MessageSquare,
  Download,
  ShieldCheck,
  Send,
  Minus,
  Plus,
  RotateCcw,
  History,
  BarChart3,
  PieChart,
  AlertCircle,
  Database,
  User,
  Users,
  Bell,
  Maximize2,
  Minimize2,
  Activity,
  Cloud,
  Clock,
  Monitor,
  Camera,
  Truck,
  WifiOff,
  Printer,
  RefreshCw,
  DollarSign,
  Package,
  Coins,
  ArrowUpRight,
  ExternalLink,
  Check,
  Crown,
  ClipboardList,
  Landmark,
  KeyRound,
  X,
  Layers,
  Building2,
  Wallet,
  Boxes,
  FileText,
  Sparkles,
  UserCheck,
  Scale,
  Store,
  Cpu,
  Gift,
  Percent,
  Search,
  QrCode
} from 'lucide-react';
import DesktopB2BAdsSidebar from './DesktopB2BAdsSidebar';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { UserProfile } from '../types';
import { isMasterProjectOwner } from '../services/accountPrefixService';
import { isModuleAutoHidden } from '../utils/businessPermissions';
import { motion, AnimatePresence } from 'motion/react';
import { doc, getDoc, collection, query, where, orderBy, limit, onSnapshot, addDoc, updateDoc, serverTimestamp, writeBatch, Timestamp } from 'firebase/firestore';
import { useVault } from '../context/VaultContext';
import { useFullscreen } from '../hooks/useFullscreen';
import { useLoading } from '../context/LoadingContext';
import VaultModal from './VaultModal';
import NotificationManager from './NotificationManager';
import OrdersDrawer from './OrdersDrawer';
import BubbleChat from './BubbleChat';
import { JamQuickScratchPad } from './JamQuickScratchPad';
import JamFloatingActionDock from './JamFloatingActionDock';
import LiveExchangeRateMiniWidget from './LiveExchangeRateMiniWidget';
import VipActivationModal from './VipActivationModal';
import TrialExpirationNoticeModal from './TrialExpirationNoticeModal';
import { BUSINESS_LABELS } from '../constants/labels';
import { useNavigate } from 'react-router-dom';
import { FirebaseProjectRouter } from '../services/FirebaseProjectRouter';

import { applyShopBranding, formatSmartBarcode, generateTransactionId } from '../lib/shopUtils';
import { idbService } from '../services/idbService';
import { runDailyBackupDaemon } from '../services/backupService';
import { JamSidebarItemRender, sidebarLuxuryStyles } from './JamSidebarItemRender';
import { b2bLinkageEngine } from '../services/b2bLinkageEngine';
import { preloadPriorityRoutes } from '../services/routePreloader';
import { JamSidePanelWithNotifications } from './JamSidePanelWithNotifications';
import { notificationAudioEngine } from '../services/notificationAudioEngine';
import { JamLuxuryUnifiedHeader } from './JamLuxuryUnifiedHeader';
import { PageHeaderShortcuts } from './PageHeaderShortcuts';
import { JamGlobalFinancialModals } from './JamGlobalFinancialModals';
import { useJamUniversalKeyboardShortcuts } from '../hooks/useJamUniversalKeyboardShortcuts';
import OnboardingGuide from './OnboardingGuide';
import CommandPalette from './CommandPalette';
import DailyShiftCloseModal, { ShiftCloseReport } from './DailyShiftCloseModal';
import ShiftEndModal from './ShiftEndModal';
import CrossB2BWholesaleMarketModal from './CrossB2BWholesaleMarketModal';
import AppVariantsSelectorModal from './AppVariantsSelectorModal';
import { AppExitConfirmModal } from './MediaPlayerSettingsAndExitModal';
import HotPatchSecurityGuard from './HotPatchSecurityGuard';
import SequentialPermissionWizardModal from './SequentialPermissionWizardModal';
import SmartAIAccountantModal from './SmartAIAccountantModal';
import { liveHotFixEngine } from '../services/LiveHotFixEngine';
import { useAppLinks } from '../services/appLinksService';
import { userThemeService } from '../services/userThemeService';
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';

interface LayoutProps {
  children: React.ReactNode;
  profile: UserProfile | null;
  isSecured?: boolean;
}

export const getPageTitleByPath = (path: string): string => {
  if (!path) return 'لوحة التحكم الرئيسية';
  const cleanPath = path.split('?')[0].split('#')[0].replace(/\/$/, '') || '/';

  const routeTitleMap: Record<string, string> = {
    '/': 'لوحة التحكم الرئيسية',
    '/dashboard': 'لوحة التحكم الرئيسية',
    '/sales': 'كاشير التجزئة',
    '/maintenance': 'الصيانة والورشة',
    '/inventory': 'إدارة المخزن',
    '/wholesale-pos': 'مبيعات الجملة',
    '/wholesale-purchases': 'مشتريات الجملة',
    '/operations-customers': 'التجارة الذكية',
    '/smart-commerce': 'التجارة الذكية',
    '/mobile-balance': 'عمليات الرصيد',
    '/sim-cards': 'مخزن الشرائح والبطائق',
    '/invoice-scanner': 'ماسح الفواتير',
    '/warehouse-prep': 'تجهيز المستودع 📦',
    '/delivery': 'توصيلات السائقين',
    '/shortages': 'النواقص والعجز',
    '/inventory-match': 'الجرد والرقابة المخزنية',
    '/damaged': 'التالف والفاقد',
    '/returns': 'المرتجعات والضمان (RMA) 🔄',
    '/rma': 'المرتجعات والضمان (RMA) 🔄',
    '/reports': 'التقارير الشاملة 📊',
    '/archive': 'أرشيف الفواتير 📂',
    '/voucher-vault': 'مركز الوثائق والسندات المحمية 🛡️',
    '/notifications-center': 'مركز الإشعارات والتنبيهات 🔔',
    '/finances': 'الصناديق والخزائن',
    '/bank-transfers': 'الإيداعات البنكية 🏦',
    '/cash-drawer': 'الفايدة والعجز (تسوية وإغلاق الدرج)',
    '/drawer-reconciliation': 'الفايدة والعجز (تسوية وإغلاق الدرج)',
    '/commissions': 'منظومة العمولات وإدارة المستحقات',
    '/cashier': 'تسويات الصراف والشيفتات',
    '/accounts': 'الحسابات والقيود',
    '/smart-accounting': 'التدقيق والمحاسبة ⚖️',
    '/market': 'سوق الموردين 💎',
    '/chat': 'الدردشة والتواصل',
    '/customers': 'العملاء ومديونياتهم',
    '/suppliers': 'الموردين ومستحقاتهم',
    '/users': 'شؤون الموظفين والصلاحيات',
    '/engineer-accounts': 'عقود وحسابات المهندسين',
    '/reels-manager': 'العروض المرئية للزبائن (فيديو)',
    '/owner-control': 'سجل النشاطات والرقابة',
    '/attendance': 'سجل الدوام والحضور',
    '/activity-logs': 'سجل النشاط والرقابة',
    '/smart-import': 'الاستيراد الذكي',
    '/settings': 'الإعدادات العامة للمحل',
    '/help': 'المساعدة والتعليمات',
    '/super-admin': 'لوحة التحكم للمبرمج (SuperAdmin)',
    '/warehouse': 'مستودعات وورش العمل',
    '/orders': 'إدارة الطلبيات وسوق قطع الغيار',
    '/open-demand': 'سوق الطلبات العامة وقطع الغيار والاقتراحات 🔧',
    '/system-setup': 'تهيئة النظام والإعدادات العامة المركزية ⚙️',
    '/portal': 'بوابة العملاء',
    '/cp': 'بوابة العملاء',
    '/client-login': 'بوابة العملاء',
    '/phone-reports': 'البلاغات وفحص الجوالات وسلسلة الملكية 🛡️'
  };

  if (routeTitleMap[cleanPath]) {
    return routeTitleMap[cleanPath];
  }

  // Check prefix match if dynamic params or nested subroutes exist
  for (const [route, title] of Object.entries(routeTitleMap)) {
    if (route !== '/' && cleanPath.startsWith(route)) {
      return title;
    }
  }

  return 'لوحة التحكم الرئيسية';
};

const ClockDisplay = () => {
  const [time, setTime] = useState(new Date());
  const { isVaultOpen, vaultDate, setVaultDate } = useVault();

  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Convert current time to Asia/Aden
  const yemenTime = new Date(time.toLocaleString('en-US', { timeZone: 'Asia/Aden' }));

  return (
    <div className="flex flex-col items-center gap-2">
      <div className="flex items-center gap-8">
        {isVaultOpen && (
          <div className="flex items-center gap-3 px-4 py-1.5 bg-brand-primary/10 border border-brand-primary/30 rounded-xl">
            <span className="text-[10px] font-black text-brand-primary uppercase tracking-widest">التاريخ المحاسبي:</span>
            <input 
              type="date" 
              style={{ color: 'var(--clock-text)' }}
              className="bg-transparent text-sm font-black outline-none border-b-2 border-brand-primary focus:border-white transition-all tabular-nums"
              value={vaultDate}
              onChange={(e) => setVaultDate(e.target.value)}
            />
          </div>
        )}
        
        <div className="flex items-baseline gap-2">
          <span 
            style={{ color: 'var(--clock-text)' }}
            className="text-4xl font-black tracking-[0.1em] tabular-nums drop-shadow-[0_0_10px_rgba(79,70,229,0.6)]"
          >
            {yemenTime.getHours().toString().padStart(2, '0')}
            <span className="animate-pulse opacity-50">:</span>
            {yemenTime.getMinutes().toString().padStart(2, '0')}
            <span className="animate-pulse opacity-50 relative top-[-2px]">
              <span className="text-sm ml-1 opacity-60">{yemenTime.getSeconds().toString().padStart(2, '0')}</span>
            </span>
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <div className="h-px w-6 bg-brand-primary/30" />
        <span className="text-[10px] font-black text-brand-primary uppercase tracking-[0.4em]">
          {time.toLocaleDateString('ar-YE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Aden' })}
        </span>
        <div className="h-px w-6 bg-brand-primary/30" />
      </div>
    </div>
  );
};

interface NavItem {
  id: string;
  path: string;
  icon: any;
  label: string;
  color: string;
  iconColor?: string;
  managerOnly?: boolean;
  hideIfNotMobile?: boolean;
  hideIfWholesale?: boolean;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

const SIDEBAR_DESCRIPTIONS: Record<string, string> = {
  'dashboard': 'لوحة الإحصائيات والأرباح الفورية للنشاط',
  'sales': 'صالة مبيعات التجزئة السريعة والباركود',
  'orders': 'إدارة طلبات الزبائن وحالة التجهيز الشاملة',
  'maintenance': 'قسم الصيانة للأجهزة والهواتف والضمان',
  'wholesale-pos': 'فاتورة كبار التجار ومبيعات الجملة الفائقة',
  'wholesale-purchases': 'شراء الكميات وتحديث متوسط التكاليف',
  'operations-customers': 'تحليلات المبيعات وعروض السلع الذكية',
  'mobile-balance': 'عمليات الرصيد والتحويل الفوري للشبكات',
  'inventory': 'جرد المستودعات وتحديث أسعار السلع السريع',
  'invoice-scanner': 'قراءة الفواتير الورقية وتحليلها آلياً',
  'warehouse-prep': 'تجهيز السلع بالمستودع وتحضير الشحنات',
  'delivery': 'توزيع السائقين وتوصيل البضائع للعملاء',
  'shortages': 'مراقبة النواقص والسلع التي أوشكت على النفاد',
  'inventory-match': 'مطابقة الجرد الفعلي وكشف العجز والزيادة',
  'damaged': 'إهلاك السلع التالفة أو المفقودة محاسبياً',
  'archive': 'أرشيف جميع الفواتير التاريخية والعمليات',
  'voucher-vault': 'خزنة السندات والفواتير الإلكترونية الموثقة (للقراءة فقط) والطباعة الجماعية',
  'notifications-center': 'مركز إشعارات Jam store المصنف والقابل للبحث والفلترة',
  'sim-cards': 'إدارة وتفعيل وبيع كروت وشرائح الاتصال',
  'finances': 'التحكم بالصناديق والخزائن المالية والمحافظ',
  'bank-transfers': 'إدارة الإيداعات البنكية المباشرة بين البنوك والصناديق',
  'cash-drawer': 'تسوية ومطابقة الدرج الفعلي، الفائض والعجز، وإغلاق اليومية',
  'commissions': 'منظومة العمولات، ضبط المنتجات المستحقة، وشروط وسجلات الصرف',
  'cashier': 'تصفية الصناديق وتسوية عهد الصرافين اليومية',
  'accounts': 'شجرة الحسابات والمنظومة المحاسبية المتكاملة',
  'smart-accounting': 'التدقيق الذكي لكشف الأخطاء المحاسبية آلياً',
  'market': 'سوق الموردين الموحد لطلب وتغذية المخازن',
  'chat': 'الدردشة والتواصل الآمن مع الفروع والموظفين',
  'customers': 'حسابات العملاء الأجل وكشوف المديونيات والقبض',
  'suppliers': 'مدفوعات الموردين والأرصدة وسندات الصرف',
  'reels-manager': 'إدارة عروض الفيديو القصير الترويجية للسلع',
  'owner-control': 'مراقبة المالك السرية لأداء الفروع والأرباح',
  'smart-import': 'تهيئة المحل باستيراد البيانات من ملفات Excel',
  'users': 'حسابات الموظفين وإسناد الصلاحيات والأدوار الأمنية',
  'attendance': 'متابعة سجل حضور وانصراف الموظفين والدوام',
  'activity-logs': 'الرقابة الأمنية الصارمة وتتبع حركات الحذف والتعديل',
  'help': 'مركز المساعدة وطلب الدعم الفني وأدلة التشغيل',
  'settings': 'إعدادات المحل، العملات، الضرائب وتخصيص الفواتير',
  'super-admin': 'لوحة تحكم مطوري النظام ومراقبة الاشتراكات',
  'gemini-monitoring': 'متابعة كفاءة وأداء خوارزميات الذكاء الاصطناعي',
  'phone-reports': 'بلاغات فقدان وسرقة الجوالات وفحص السيريال وسلسلة الملكية'
};

interface NavLinkProps {
  item: NavItem;
  pathname: string;
  unreadMessages: number;
  pendingB2bRequestsCount?: number;
  fontSize: number;
  onClick?: () => void;
  showGuide?: boolean;
  sectionLabel?: string;
}

const NavLink = ({ item, pathname, unreadMessages, pendingB2bRequestsCount = 0, fontSize, onClick, sectionLabel }: NavLinkProps) => {
  const isActive = pathname === item.path;
  const ColorIcon = item.icon;
  const isMarket = item.id === 'market';
  
  return (
    <div className="flex flex-col w-full">
      <JamSidebarItemRender
        to={item.path}
        icon={<ColorIcon size={16} />}
        label={item.label}
        sectionLabel={sectionLabel}
        isActive={isActive}
        iconColor={item.iconColor}
        hasNotification={
          (item.id === 'chat' && unreadMessages > 0) || 
          (isMarket && pendingB2bRequestsCount > 0)
        }
        notifCount={
          item.id === 'chat' ? unreadMessages : 
          isMarket && pendingB2bRequestsCount > 0 ? pendingB2bRequestsCount : 
          undefined
        }
        currentFontSize={fontSize}
        onClick={onClick}
      />
    </div>
  );
};

const MobileLayoutClock = () => {
  const [layoutTime, setLayoutTime] = useState(new Date());
  useEffect(() => {
    const timer = setInterval(() => {
      setLayoutTime(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="lg:hidden flex items-center justify-center py-2 px-3 border-b border-gray-100 dark:border-white/5 bg-slate-50 dark:bg-[#090d16] text-[10px] sm:text-xs gap-3 font-sans select-all font-black text-center relative z-[40]">
      <span className="text-amber-500 font-black flex items-center gap-1 select-none">🕒 الوقت:</span>
      <span className="text-[#cf8a3c] font-black tracking-wide">
        {layoutTime.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })}
      </span>
      <span className="text-slate-300 dark:text-slate-800">|</span>
      <span className="text-emerald-500 font-extrabold">
        📅 {new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura', { day: 'numeric', month: 'long', year: 'numeric' }).format(layoutTime)} هـ
      </span>
      <span className="text-slate-300 dark:text-slate-800">|</span>
      <span className="text-indigo-400 font-extrabold">
        {new Intl.DateTimeFormat('ar-YE', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).format(layoutTime)} م
      </span>
    </div>
  );
};

export default function Layout({ children, profile, isSecured = true }: LayoutProps) {
  const [isDark, setIsDark] = useState<boolean>(() => {
    const cfg = userThemeService.getUserThemeConfig(profile?.uid, profile);
    return cfg.isDark;
  });
  const { links: officialLinks } = useAppLinks();
  const [expandedGroups, setExpandedGroups] = useState<string[]>([
    '1. لوحة التحكم والأساسيات',
    '2. عمليات البيع والمخازن',
    '3. منظومة الحسابات والمالية',
    '4. B2B والتواصل والعملاء',
    '5. شؤون الموظفين والدوام',
    '6. الرقابة والأرشيف',
    '7. الإعدادات والمساعدة',
    '8. لوحة مالك المشروع (المطور)'
  ]);
  const [sidebarGuide, setSidebarGuide] = useState(() => {
    if (localStorage.getItem('jam_sidebar_guide_active') === null) {
      return true; // Default to true for new visitors to guide them
    }
    return localStorage.getItem('jam_sidebar_guide_active') === 'true';
  });

  const [isWithinOneDay, setIsWithinOneDay] = useState(true);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [isDailyShiftModalOpen, setIsDailyShiftModalOpen] = useState(false);
  const [isShiftEndModalOpen, setIsShiftEndModalOpen] = useState(false);
  const [isExitConfirmModalOpen, setIsExitConfirmModalOpen] = useState(false);
  const [isCrossB2BMarketOpen, setIsCrossB2BMarketOpen] = useState(false);
  const [, setForceUpdate] = useState(0);
  const [activeWorkspacePillar, setActiveWorkspacePillar] = useState<JamWorkspacePillar>(() =>
    getSavedWorkspacePillar(profile?.uid)
  );

  useEffect(() => {
    setActiveWorkspacePillar(getSavedWorkspacePillar(profile?.uid));
  }, [profile?.uid]);

  useEffect(() => {
    const handlePillarSync = (e: Event) => {
      const detailPillar = (e as CustomEvent)?.detail?.pillar as JamWorkspacePillar | undefined;
      if (detailPillar === 'all' || detailPillar === 'erp' || detailPillar === 'b2b') {
        setActiveWorkspacePillar(detailPillar);
      } else {
        setActiveWorkspacePillar(getSavedWorkspacePillar(profile?.uid));
      }
    };
    window.addEventListener(WORKSPACE_PILLAR_EVENT, handlePillarSync);
    return () => window.removeEventListener(WORKSPACE_PILLAR_EVENT, handlePillarSync);
  }, [profile?.uid]);

  const handleSelectWorkspacePillar = (pillar: JamWorkspacePillar) => {
    setActiveWorkspacePillar(pillar);
    saveWorkspacePillar(pillar, profile?.uid);
  };

  useEffect(() => {
    const handleOpenShiftEnd = () => setIsShiftEndModalOpen(true);
    window.addEventListener('jam:open_shift_end_modal', handleOpenShiftEnd);
    window.addEventListener('jam-trigger-shift-end', handleOpenShiftEnd);
    return () => {
      window.removeEventListener('jam:open_shift_end_modal', handleOpenShiftEnd);
      window.removeEventListener('jam-trigger-shift-end', handleOpenShiftEnd);
    };
  }, []);

  useEffect(() => {
    const handleProfileUpdate = () => {
      setForceUpdate(n => n + 1);
    };
    const handleHotFixApplied = () => {
      setForceUpdate(n => n + 1);
    };
    window.addEventListener('jam:profile_updated', handleProfileUpdate);
    window.addEventListener('jam:hotfix_applied', handleHotFixApplied);
    window.addEventListener('jam:soft_reload_state', handleProfileUpdate);
    return () => {
      window.removeEventListener('jam:profile_updated', handleProfileUpdate);
      window.removeEventListener('jam:hotfix_applied', handleHotFixApplied);
      window.removeEventListener('jam:soft_reload_state', handleProfileUpdate);
    };
  }, []);

  useEffect(() => {
    const handleOpenB2BMarket = () => setIsCrossB2BMarketOpen(true);
    window.addEventListener('jam-open-cross-b2b-market', handleOpenB2BMarket);
    return () => window.removeEventListener('jam-open-cross-b2b-market', handleOpenB2BMarket);
  }, []);

  const handleConfirmShiftClose = async (report: ShiftCloseReport) => {
    try {
      if (profile?.ownerId) {
        await addDoc(collection(db, 'shift_closings'), {
          ...report,
          createdAt: serverTimestamp()
        });
      }
    } catch (e) {
      console.warn('Shift report recorded locally:', e);
    }
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        setIsCommandPaletteOpen(prev => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    const openPalette = () => setIsCommandPaletteOpen(true);
    window.addEventListener('open-command-palette', openPalette);
    return () => window.removeEventListener('open-command-palette', openPalette);
  }, []);

  useEffect(() => {
    if (!profile) return;
    const uid = profile.uid || 'guest';
    const key = `jam_first_entry_${uid}`;
    const stored = localStorage.getItem(key);
    const now = Date.now();
    let entryTime = now;

    if (!stored) {
      localStorage.setItem(key, now.toString());
      entryTime = now;
    } else {
      entryTime = parseInt(stored, 10);
    }

    if (profile.trialStartDate) {
      const t = profile.trialStartDate.toDate ? profile.trialStartDate.toDate() : new Date(profile.trialStartDate);
      entryTime = Math.min(entryTime, t.getTime());
    } else if (profile.joinDate) {
      const j = profile.joinDate.toDate ? profile.joinDate.toDate() : new Date(profile.joinDate);
      entryTime = Math.min(entryTime, j.getTime());
    }

    const ONE_DAY_MS = 24 * 60 * 60 * 1000;
    if (now - entryTime > ONE_DAY_MS) {
      setIsWithinOneDay(false);
    } else {
      setIsWithinOneDay(true);
    }
  }, [profile]);

  useEffect(() => {
    const handleGuideChange = () => {
      const val = localStorage.getItem('jam_sidebar_guide_active');
      if (val === null) {
        setSidebarGuide(true);
      } else {
        setSidebarGuide(val === 'true');
      }
    };
    window.addEventListener('jam_sidebar_guide_changed', handleGuideChange);
    return () => {
      window.removeEventListener('jam_sidebar_guide_changed', handleGuideChange);
    };
  }, []);
  const [isSidebarOpen, setIsSidebarOpen] = useState(window.innerWidth > 1024);
  const sidebarRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        isSidebarOpen &&
        sidebarRef.current &&
        !sidebarRef.current.contains(event.target as Node)
      ) {
        const target = event.target as HTMLElement;
        if (target.closest('[class*="toggle-sidebar-btn"]') || target.closest('button[title*="فت"]') || target.closest('button[title*="قائ"]')) {
          return;
        }
        setIsSidebarOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isSidebarOpen]);
  const [showSystemHub, setShowSystemHub] = useState(false);
  const [isRemote] = useState(isRemoteMode());
  const location = useLocation();

  // Reactive State Synchronization for Header Page Title on Route Change
  const [currentTitle, setCurrentTitle] = useState<string>(() => getPageTitleByPath(location.pathname));

  useEffect(() => {
    // Force sync and update page title immediately on route change without relying on state cache
    const updatedTitle = getPageTitleByPath(location.pathname);
    setCurrentTitle(updatedTitle);
  }, [location.pathname]);
  const [isVaultModalOpen, setIsVaultModalOpen] = useState(false);
  const { isVaultOpen } = useVault();
  const { isProcessing, processingMessage, showLegacyUIBorders, showLegacyLoadingSpinners, globalActionTimeout } = useLoading();
  const navigate = useNavigate();
  const [fontSize, setFontSize] = useState(() => {
    const MERCHANT_DEFAULT_60 = 7.8; // 7.8 / 13 = 60%
    if (!localStorage.getItem('jam-font-size-merchant-60-v1')) {
      localStorage.setItem('jam-font-size-merchant-60-v1', 'applied');
      localStorage.setItem('jam-font-size', String(MERCHANT_DEFAULT_60));
      return MERCHANT_DEFAULT_60;
    }
    const saved = Number(localStorage.getItem('jam-font-size'));
    return Number.isFinite(saved) && saved >= 6.5 ? saved : MERCHANT_DEFAULT_60;
  });
  const [isJamPanelOpen, setIsJamPanelOpen] = useState(false);
  const [lastNotificationId, setLastNotificationId] = useState<string>('');
  const [transientToast, setTransientToast] = useState<{ show: boolean; message: string } | null>(null);

  const [jamGlobalModalType, setJamGlobalModalType] = useState<'receive' | 'send' | 'custody' | 'voucher' | 'payment' | 'expense' | 'cheque' | null>(null);
  const [isVipModalOpen, setIsVipModalOpen] = useState(false);

  useJamUniversalKeyboardShortcuts({
    onOpenGlobalAction: (action) => {
      if (action === 'daily_shift') {
        setIsDailyShiftModalOpen(true);
      } else {
        setJamGlobalModalType(action);
      }
    },
    onToggleSmartAI: () => setIsSmartAccountantOpen((prev) => !prev),
    onToggleKeyGen: () => setIsKeyGenOpen((prev) => !prev),
    onToggleOrdersDrawer: () => setShowOrdersDrawer((prev) => !prev),
    onToggleVaultModal: () => setIsVaultModalOpen((prev) => !prev),
  });

  useEffect(() => {
    const handleToggleOrdersDrawer = () => setShowOrdersDrawer((prev) => !prev);
    const handleToggleSmartAI = () => setIsSmartAccountantOpen((prev) => !prev);
    const handleOpenGlobalModal = (e: Event) => {
      const action = (e as CustomEvent)?.detail?.action;
      if (!action) return;
      if (action === 'daily_shift') {
        setIsDailyShiftModalOpen(true);
      } else {
        setJamGlobalModalType(action);
      }
    };

    window.addEventListener('jam:toggle-orders-drawer', handleToggleOrdersDrawer);
    window.addEventListener('jam:toggle-smart-ai', handleToggleSmartAI);
    window.addEventListener('jam:open-global-modal', handleOpenGlobalModal);
    return () => {
      window.removeEventListener('jam:toggle-orders-drawer', handleToggleOrdersDrawer);
      window.removeEventListener('jam:toggle-smart-ai', handleToggleSmartAI);
      window.removeEventListener('jam:open-global-modal', handleOpenGlobalModal);
    };
  }, []);

  const toggleTheme = async () => {
    const currentCfg = userThemeService.getUserThemeConfig(profile?.uid, profile);
    const nextThemeId = currentCfg.isDark ? 'standard-white' : 'luxury-dark';
    setIsDark(nextThemeId === 'luxury-dark');
    await userThemeService.saveUserThemePreference(profile?.uid, { themeId: nextThemeId }, profile);
  };

  useEffect(() => {
    const applied = userThemeService.applyUserTheme(profile?.uid, undefined, profile);
    setIsDark(applied.isDark);
    preloadPriorityRoutes();

    const handleThemeChange = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      if (detail?.config) {
        setIsDark(Boolean(detail.config.isDark));
      } else {
        const cfg = userThemeService.getUserThemeConfig(profile?.uid, profile);
        setIsDark(cfg.isDark);
      }
    };
    window.addEventListener('jam:user-theme-changed', handleThemeChange);
    return () => window.removeEventListener('jam:user-theme-changed', handleThemeChange);
  }, [profile?.uid, (profile as any)?.userThemeId, profile?.visualTheme]);

  const toggleGroup = (title: string) => {
    setExpandedGroups(prev => 
      prev.includes(title) 
        ? prev.filter(t => t !== title)
        : [...prev, title]
    );
  };

  const handleNavClick = () => {
    if (window.innerWidth < 1024) {
      setIsSidebarOpen(false);
    }
  };
  const [lastOperations, setLastOperations] = useState<any[]>([]);
  const [unreadMessages, setUnreadMessages] = useState(0);

  useEffect(() => {
    if (!profile?.uid) return;
    const qMessages = query(
      collection(db, 'messages'),
      where('receiverId', '==', profile.uid),
      where('status', '!=', 'read')
    );
    let isInitialMessages = true;
    return onSnapshot(qMessages, (snapshot) => {
      setUnreadMessages(snapshot.size);
      if (!isInitialMessages) {
        snapshot.docChanges().forEach(change => {
          if (change.type === 'added') {
            notificationAudioEngine.playForCategory('chats');
          }
        });
      }
      isInitialMessages = false;
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'messages');
    });
  }, [profile?.uid]);

  useEffect(() => {
    const handleSoundEvent = (e: any) => {
      if (e.detail?.category) {
        notificationAudioEngine.playForCategory(e.detail.category);
      } else if (e.detail?.ringtone) {
        notificationAudioEngine.playRingtone(e.detail.ringtone);
      }
    };
    window.addEventListener('jam-play-sound', handleSoundEvent);
    return () => window.removeEventListener('jam-play-sound', handleSoundEvent);
  }, []);

  const [todaySales, setTodaySales] = useState(0);
  const [todayProfit, setTodayProfit] = useState(0);
  const [vaultBalance, setVaultBalance] = useState(0);
  const [globalAlerts, setGlobalAlerts] = useState<any[]>([]);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [pendingOrdersCount, setPendingOrdersCount] = useState(0);
  const [pendingB2bRequestsCount, setPendingB2bRequestsCount] = useState(0);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showOrdersDrawer, setShowOrdersDrawer] = useState(false);

  // B2B Connection Key Generator States (Prompt 1)
  const [isKeyGenOpen, setIsKeyGenOpen] = useState(false);
  const [keyTaskType, setKeyTaskType] = useState('new'); // 'new' | 'renew'
  const [keyDuration, setKeyDuration] = useState('month'); // 'month' | 'year' | 'unlimited'
  const [keyPermissions, setKeyPermissions] = useState({
    credit: false,
    cash: true,
    transfer: false,
    jamPay: false,
  });
  const [approveClientAccount, setApproveClientAccount] = useState(false);
  const [creditLimit, setCreditLimit] = useState('');
  const [installmentSystem, setInstallmentSystem] = useState(false);
  const [generatedKey, setGeneratedKey] = useState('');
  const [copySuccess, setCopySuccess] = useState(false);

  const handleGenerateKey = async () => {
    try {
      const newKey = `JAM-CONN-${Math.random().toString(36).substr(2, 9).toUpperCase()}`;
      await addDoc(collection(db, 'b2bConnectionKeys'), {
        key: newKey,
        taskType: keyTaskType,
        duration: keyDuration,
        permissions: keyPermissions,
        approveClientAccount: keyPermissions.credit ? approveClientAccount : false,
        creditLimit: keyPermissions.credit ? (Number(creditLimit) || 0) : 0,
        installmentSystem: keyPermissions.credit ? installmentSystem : false,
        createdAt: serverTimestamp(),
        createdBy: profile?.uid || 'system',
        status: 'active'
      });
      setGeneratedKey(newKey);
    } catch (e) {
      console.error(e);
      const newKey = `JAM-CONN-OFFLINE-${Math.random().toString(36).substr(2, 9).toUpperCase()}`;
      setGeneratedKey(newKey);
    }
  };
  const { isFullscreen, isNativeFullscreen, isFakeFullscreen, toggleFullscreen, exitFullscreen } = useFullscreen();
  const [shopSettings, setShopSettings] = useState<any>(null);
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [showNetworkToast, setShowNetworkToast] = useState(false);
  const [networkStatus, setNetworkStatus] = useState<'online' | 'offline'>('online');
  const [activeToast, setActiveToast] = useState<{ type: 'offline' | 'online', message: string } | null>(null);
  const [isVariantsModalOpen, setIsVariantsModalOpen] = useState(false);
  const [isSmartAccountantOpen, setIsSmartAccountantOpen] = useState(false);

  useEffect(() => {
    const handleOpenAccountant = () => setIsSmartAccountantOpen(true);
    window.addEventListener('open-smart-ai-accountant', handleOpenAccountant);
    return () => window.removeEventListener('open-smart-ai-accountant', handleOpenAccountant);
  }, []);
  const barcodeBufferRef = useRef('');
  const lastBarcodeTimeRef = useRef(0);

  // Custom navigation ordering & redesigned sidebar states
  const [isCustomizingNav, setIsCustomizingNav] = useState(false);
  const [showSidebarTools, setShowSidebarTools] = useState(false);
  const [sidebarSearchQuery, setSidebarSearchQuery] = useState('');
  const [openAccordionId, setOpenAccordionId] = useState<string>('home');
  const [recentPagePaths, setRecentPagePaths] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('jam_recent_nav_pages_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed.slice(0, 6);
      }
    } catch {}
    return ['/dashboard', '/sales', '/customers'];
  });
  const [draggedItemId, setDraggedItemId] = useState<string | null>(null);
  const [draggedFromGroup, setDraggedFromGroup] = useState<string | null>(null);

  const [navStructure, setNavStructure] = useState<{ title: string; items: string[] }[]>(() => {
    const defaultStruct = [
      {
        title: '1. لوحة التحكم والأساسيات',
        items: ['dashboard', 'sales', 'open-demand']
      },
      {
        title: '2. عمليات البيع والمخازن',
        items: ['wholesale-pos', 'wholesale-purchases', 'inventory', 'damaged', 'returns', 'shortages', 'maintenance', 'phone-reports', 'mobile-balance', 'sim-cards']
      },
      {
        title: '3. منظومة الحسابات والمالية',
        items: ['finances', 'bank-transfers', 'accounts', 'smart-accounting', 'cashier', 'cash-drawer', 'commissions', 'reports', 'archive', 'voucher-vault', 'notifications-center']
      },
      {
        title: '4. B2B والتواصل والعملاء',
        items: ['market', 'operations-customers', 'customers', 'suppliers', 'delivery', 'warehouse-prep', 'chat', 'reels-manager']
      },
      {
        title: '5. شؤون الموظفين والدوام',
        items: ['users', 'engineer-accounts', 'attendance']
      },
      {
        title: '6. الرقابة والأرشيف',
        items: ['inventory-match', 'activity-logs']
      },
      {
        title: '7. الإعدادات والمساعدة',
        items: ['settings', 'smart-import', 'invoice-scanner', 'help']
      },
      {
        title: '8. لوحة مالك المشروع (المطور)',
        items: ['superadmin']
      }
    ];
    const saved = localStorage.getItem('jam-side-nav-structure-v4');
    if (!saved) {
      return defaultStruct;
    }
    try {
      const parsed = JSON.parse(saved);
      if (!Array.isArray(parsed) || parsed.length === 0) {
        return defaultStruct;
      }
      // Deduplicate any item across groups, strip deprecated 'system-setup', and isolate 'superadmin' into its own master-only group
      const seenItems = new Set<string>(['system-setup', 'superadmin', 'super-admin']);
      const deduplicated = parsed
        .filter((g: any) => !String(g?.title || '').includes('لوحة مالك المشروع'))
        .map((g: any) => ({
          title: String(g.title || '').includes('إعدادات النظام وقسم المبرمج') ? '7. الإعدادات والمساعدة' : g.title,
          items: Array.isArray(g.items)
            ? g.items.filter((id: string) => {
                if (seenItems.has(id)) return false;
                seenItems.add(id);
                return true;
              })
            : []
        }));
      if (!seenItems.has('phone-reports') && deduplicated.length > 1) {
        deduplicated[1].items.push('phone-reports');
      }
      if (!seenItems.has('voucher-vault') && deduplicated.length > 2) {
        deduplicated[2].items.push('voucher-vault');
      }
      if (!seenItems.has('notifications-center') && deduplicated.length > 2) {
        deduplicated[2].items.push('notifications-center');
      }
      deduplicated.push({
        title: '8. لوحة مالك المشروع (المطور)',
        items: ['superadmin']
      });
      return deduplicated;
    } catch (e) {
      return defaultStruct;
    }
  });

  const handleDragStart = (e: React.DragEvent, itemId: string, groupTitle: string) => {
    setDraggedItemId(itemId);
    setDraggedFromGroup(groupTitle);
    e.dataTransfer.setData('text/plain', itemId);
  };

  const handleDragOverGroup = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const moveItemToGroup = (itemId: string, sourceGroup: string, targetGroup: string) => {
    setNavStructure(prev => {
      const next = prev.map(g => {
        if (g.title === sourceGroup) {
          return { ...g, items: g.items.filter(i => i !== itemId) };
        }
        return g;
      });
      const updated = next.map(g => {
        if (g.title === targetGroup) {
          if (g.items.includes(itemId)) return g;
          return { ...g, items: [...g.items, itemId] };
        }
        return g;
      });
      localStorage.setItem('jam-side-nav-structure', JSON.stringify(updated));
      return updated;
    });
    setDraggedItemId(null);
    setDraggedFromGroup(null);
  };

  const moveItemToGroupAndIndex = (itemId: string, sourceGroup: string, targetGroup: string, targetIndex: number) => {
    setNavStructure(prev => {
      let cleanPrev = prev.map(g => {
        if (g.title === sourceGroup) {
          return { ...g, items: g.items.filter(i => i !== itemId) };
        }
        return g;
      });

      const updated = cleanPrev.map(g => {
        if (g.title === targetGroup) {
          const itemsCopy = [...g.items];
          const finalIndex = Math.min(Math.max(0, targetIndex), itemsCopy.length);
          itemsCopy.splice(finalIndex, 0, itemId);
          return { ...g, items: itemsCopy };
        }
        return g;
      });
      
      localStorage.setItem('jam-side-nav-structure', JSON.stringify(updated));
      return updated;
    });
    setDraggedItemId(null);
    setDraggedFromGroup(null);
  };

  const handleDropOnGroup = (e: React.DragEvent, targetGroupTitle: string) => {
    e.preventDefault();
    const itemId = e.dataTransfer.getData('text/plain') || draggedItemId;
    const sourceGroup = draggedFromGroup;
    if (!itemId || !sourceGroup) return;
    if (sourceGroup === targetGroupTitle) return;
    moveItemToGroup(itemId, sourceGroup, targetGroupTitle);
  };

  const handleDropOnItem = (e: React.DragEvent, targetGroupTitle: string, targetIndex: number) => {
    e.stopPropagation();
    e.preventDefault();
    const itemId = e.dataTransfer.getData('text/plain') || draggedItemId;
    const sourceGroup = draggedFromGroup;
    if (!itemId || !sourceGroup) return;
    moveItemToGroupAndIndex(itemId, sourceGroup, targetGroupTitle, targetIndex);
  };

  const shiftItemIndex = (itemId: string, groupTitle: string, direction: 'up' | 'down') => {
    setNavStructure(prev => {
      const updated = prev.map(g => {
        if (g.title === groupTitle) {
          const items = [...g.items];
          const curIndex = items.indexOf(itemId);
          if (curIndex === -1) return g;
          const targetIndex = direction === 'up' ? curIndex - 1 : curIndex + 1;
          if (targetIndex < 0 || targetIndex >= items.length) return g;
          
          const temp = items[curIndex];
          items[curIndex] = items[targetIndex];
          items[targetIndex] = temp;
          return { ...g, items };
        }
        return g;
      });
      localStorage.setItem('jam-side-nav-structure-v4', JSON.stringify(updated));
      return updated;
    });
  };

  const resetNavStructure = () => {
    const defaultStruct = [
      {
        title: '1. لوحة التحكم والأساسيات',
        items: ['dashboard', 'sales', 'open-demand']
      },
      {
        title: '2. عمليات البيع والمخازن',
        items: ['wholesale-pos', 'wholesale-purchases', 'inventory', 'damaged', 'returns', 'shortages', 'maintenance', 'phone-reports', 'mobile-balance', 'sim-cards']
      },
      {
        title: '3. منظومة الحسابات والمالية',
        items: ['finances', 'bank-transfers', 'accounts', 'smart-accounting', 'cashier', 'cash-drawer', 'commissions', 'reports', 'archive', 'voucher-vault', 'notifications-center']
      },
      {
        title: '4. B2B والتواصل والعملاء',
        items: ['market', 'operations-customers', 'customers', 'suppliers', 'delivery', 'warehouse-prep', 'chat', 'reels-manager']
      },
      {
        title: '5. شؤون الموظفين والدوام',
        items: ['users', 'engineer-accounts', 'attendance']
      },
      {
        title: '6. الرقابة والأرشيف',
        items: ['inventory-match', 'activity-logs']
      },
      {
        title: '7. الإعدادات والمساعدة',
        items: ['settings', 'smart-import', 'invoice-scanner', 'help']
      },
      {
        title: '8. لوحة مالك المشروع (المطور)',
        items: ['superadmin']
      }
    ];
    setNavStructure(defaultStruct);
    localStorage.removeItem('jam-side-nav-structure-v4');
    localStorage.removeItem('jam-side-nav-structure-v3');
    localStorage.removeItem('jam-side-nav-structure');
  };

  useEffect(() => {
    const handleGlobalBarcode = (e: KeyboardEvent) => {
      // Don't capture if user is typing in an input
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement).tagName)) {
        return;
      }

      const now = Date.now();
      const diff = now - lastBarcodeTimeRef.current;

      if (e.key === 'Enter') {
        if (barcodeBufferRef.current.length > 2) {
          // It's a scanned barcode
          navigate(`/sales?search=${barcodeBufferRef.current}`);
          barcodeBufferRef.current = '';
        }
        return;
      }

      // Ignore modifier keys
      if (e.key.length > 1) return;

      if (diff > 100) {
        // New scan session
        barcodeBufferRef.current = e.key;
      } else {
        barcodeBufferRef.current += e.key;
      }
      lastBarcodeTimeRef.current = now;
    };

    window.addEventListener('keydown', handleGlobalBarcode);
    return () => window.removeEventListener('keydown', handleGlobalBarcode);
  }, [navigate]);

  useEffect(() => {
    let timer: any;
    const handleOnline = () => {
      setIsOnline(true);
      setNetworkStatus('online');
      setActiveToast({
        type: 'online',
        message: 'تمت إعادة الاتصال بالشبكة بنجاح وعودة المزامنة التلقائية.'
      });
      clearTimeout(timer);
      timer = setTimeout(() => setActiveToast(null), 5000);
    };
    const handleOffline = () => {
      setIsOnline(false);
      setNetworkStatus('offline');
      setActiveToast({
        type: 'offline',
        message: 'النظام يعمل دون اتصال بالإنترنت. يرجى المزامنة وتفعيل شبكة الإنترنت لضمان استقرار دفاتركم.'
      });
      clearTimeout(timer);
      timer = setTimeout(() => setActiveToast(null), 7000);
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // Initial check: if offline on boot, show warning toast
    if (!navigator.onLine) {
      setActiveToast({
        type: 'offline',
        message: 'النظام يعمل دون اتصال بالإنترنت. يرجى المزامنة وتفعيل شبكة الإنترنت لضمان استقرار دفاتركم.'
      });
      timer = setTimeout(() => setActiveToast(null), 8000);
    }

    // Run the automated daily encrypted backup daemon background task has been disabled to prevent unrequested download popups on layout mount
    // runDailyBackupDaemon();

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    if (!profile?.ownerId) return;
    const unsub = onSnapshot(doc(db, 'settings', profile.ownerId), (docSnap) => {
      if (docSnap.exists()) {
        setShopSettings(docSnap.data());
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `settings/${profile.ownerId}`);
    });
    return () => unsub();
  }, [profile?.ownerId]);

  useEffect(() => {
    if (shopSettings) {
      applyShopBranding({
        primaryColor: shopSettings.primaryColor,
        secondaryColor: shopSettings.secondaryColor,
        shopName: shopSettings.shopName
      });
    }
  }, [shopSettings]);

  useEffect(() => {
    if (!profile?.ownerId || profile?.role === 'customer' || profile?.role === 'guest' || profile?.role === 'Guest') return;
    const q = query(collection(db, 'inventory'), where('ownerId', '==', profile.ownerId));
    const unsub = onSnapshot(q, (snapshot) => {
      const items = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as any));
      idbService.syncInventory(items).catch(err => console.error('IDB Sync Error:', err));
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'inventory');
    });
    return () => unsub();
  }, [profile?.ownerId]);

  useEffect(() => {
    const unsubMaster = onSnapshot(doc(db, 'system', 'config'), (docSnap) => {
      if (docSnap.exists()) {
        setGlobalAlerts(docSnap.data().globalAlerts || []);
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'system/config');
    });

    let unsubNotifications = () => {};
    if (profile?.ownerId && profile?.role !== 'customer' && profile?.role !== 'guest' && profile?.role !== 'Guest') {
      const q = query(
        collection(db, 'notifications'),
        where('ownerId', '==', profile.ownerId),
        limit(50)
      );
      let isInitialNotif = true;
      unsubNotifications = onSnapshot(q, (snapshot) => {
        const sorted = snapshot.docs
          .map(doc => ({ id: doc.id, ...doc.data() }))
          .sort((a: any, b: any) => {
            const dateA = a.createdAt instanceof Timestamp ? a.createdAt.toMillis() : 0;
            const dateB = b.createdAt instanceof Timestamp ? b.createdAt.toMillis() : 0;
            return dateB - dateA;
          });
        setNotifications(sorted.slice(0, 20));

        if (!isInitialNotif) {
          snapshot.docChanges().forEach(change => {
            if (change.type === 'added') {
              const notifId = change.doc.id;
              try {
                const seenRaw = localStorage.getItem('jam_dispatched_notif_ids_v1');
                const seenList: string[] = seenRaw ? JSON.parse(seenRaw) : [];
                if (seenList.includes(notifId)) return;
                seenList.unshift(notifId);
                if (seenList.length > 200) seenList.length = 200;
                localStorage.setItem('jam_dispatched_notif_ids_v1', JSON.stringify(seenList));
              } catch (_) {}

              const data: any = change.doc.data();
              const msg = (data.message || '').toLowerCase();
              const title = (data.title || '').toLowerCase();
              if (msg.includes('طلب') || title.includes('طلب') || data.type === 'order') {
                notificationAudioEngine.playForCategory('orders');
              } else if (msg.includes('حوال') || msg.includes('دفع') || msg.includes('سداد') || msg.includes('إيداع') || data.type === 'payment') {
                notificationAudioEngine.playForCategory('transfers');
              } else if (msg.includes('ارتباط') || msg.includes('مفتاح') || msg.includes('ربط') || data.type === 'link') {
                notificationAudioEngine.playForCategory('merchant_links');
              } else if (msg.includes('تجهيز') || msg.includes('طرد') || msg.includes('شحنة')) {
                notificationAudioEngine.playForCategory('preparation');
              } else if (msg.includes('توصيل') || msg.includes('سائق') || msg.includes('مندوب')) {
                notificationAudioEngine.playForCategory('delivery');
              } else if (msg.includes('مرتجع') || msg.includes('استرداد') || msg.includes('rma')) {
                notificationAudioEngine.playForCategory('returns');
              } else if (msg.includes('سند') || msg.includes('قبض') || msg.includes('عهدة')) {
                notificationAudioEngine.playForCategory('receipts');
              } else if (msg.includes('نقص') || msg.includes('مخزن') || msg.includes('إعادة طلب')) {
                notificationAudioEngine.playForCategory('low_stock');
              } else if (msg.includes('أمان') || msg.includes('تلاعب') || msg.includes('حظر') || msg.includes('دخول')) {
                notificationAudioEngine.playForCategory('security');
              } else {
                notificationAudioEngine.playRingtone('chime');
              }

              // Dispatch to OS notification dropdown & background popup once (no repetitive spam)
              if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
                try {
                  new Notification(data.title || 'إشعار جديد - JAM System Pro', {
                    body: data.message || '',
                    tag: notifId,
                    icon: './assets/icons/merchant-app-icon.png',
                    silent: true // Sound already played by notificationAudioEngine
                  });
                } catch (_) {}
              }
            }
          });
        }
        isInitialNotif = false;
      }, (error) => {
        handleFirestoreError(error, OperationType.LIST, 'notifications');
      });
    }

    return () => {
      unsubMaster();
      unsubNotifications();
    };
  }, [profile?.ownerId]);

  useEffect(() => {
    if (!profile?.ownerId || profile?.role === 'customer' || profile?.role === 'guest' || profile?.role === 'Guest') return;

    let netCount = 0;
    let prepCount = 0;

    // Listen for network orders + prep orders to update badge
    const qNet = query(
      collection(db, 'networkOrders'),
      where('ownerId', '==', profile.ownerId),
      where('status', 'in', ['pending', 'approved', 'prepping', 'ready'])
    );
    let isFirstNet = true;
    const unsubNet = onSnapshot(qNet, (snap) => {
      netCount = snap.size;
      setPendingOrdersCount(netCount + prepCount);
      if (!isFirstNet) {
        snap.docChanges().forEach(change => {
          if (change.type === 'added') {
            notificationAudioEngine.playForCategory('orders');
          }
        });
      }
      isFirstNet = false;
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'networkOrders');
    });

    let isFirstPrep = true;
    const qPrep = query(
      collection(db, 'warehousePrepOrders'),
      where('ownerId', '==', profile.ownerId),
      where('prepStatus', 'in', ['pending', 'in_progress'])
    );
    const unsubPrep = onSnapshot(qPrep, (prepSnap) => {
      prepCount = prepSnap.size;
      setPendingOrdersCount(netCount + prepCount);
      if (!isFirstPrep) {
        prepSnap.docChanges().forEach(change => {
          if (change.type === 'added') {
            notificationAudioEngine.playForCategory('preparation');
          }
        });
      }
      isFirstPrep = false;
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'warehousePrepOrders');
    });

    return () => {
      unsubNet();
      unsubPrep();
    };
  }, [profile?.ownerId]);

  // Real-time B2B Connection Requests listener for supplier sidebar badge
  useEffect(() => {
    const targetSupplierId = profile?.ownerId || profile?.uid;
    if (!targetSupplierId || profile?.role === 'customer' || profile?.role === 'guest' || profile?.role === 'Guest') return;

    const listenFn = b2bLinkageEngine?.listenPendingRequests || b2bLinkageEngine?.subscribeToPendingRequests;
    const unsubRequests = typeof listenFn === 'function'
      ? listenFn.call(b2bLinkageEngine, targetSupplierId, (requests: any) => {
          setPendingB2bRequestsCount(requests?.length || 0);
        })
      : () => {};

    const handleCustomUpdate = () => {
      // Trigger a re-sync if custom event fired
    };
    window.addEventListener('jam:b2b_connection_updated', handleCustomUpdate);

    return () => {
      if (typeof unsubRequests === 'function') unsubRequests();
      window.removeEventListener('jam:b2b_connection_updated', handleCustomUpdate);
    };
  }, [profile?.ownerId, profile?.uid]);

  useEffect(() => {
    if (!profile?.ownerId || profile?.role === 'customer' || profile?.role === 'guest' || profile?.role === 'Guest') return;
    
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayTimestamp = Timestamp.fromDate(today);

    const qSales = query(
      collection(db, 'sales'),
      where('ownerId', '==', profile.ownerId),
      where('createdAt', '>=', todayTimestamp)
    );

    const unsubSales = onSnapshot(qSales, (snapshot) => {
      let total = 0;
      let profit = 0;
      
      snapshot.docs.forEach(doc => {
        const data = doc.data();
        total += (data.total || 0);
        profit += (data.profit || 0);
      });
      setTodaySales(total);
      setTodayProfit(profit);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'sales');
    });

    const unsubVault = onSnapshot(doc(db, 'vaults', profile.ownerId), (doc) => {
      if (doc.exists()) {
        setVaultBalance(doc.data().balance || 0);
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `vaults/${profile.ownerId}`);
    });

    return () => {
      unsubSales();
      unsubVault();
    };
  }, [profile?.ownerId]);

  useEffect(() => {
    const scale = Number((fontSize / 13).toFixed(3));
    const rootFontPx = Number((16 * scale).toFixed(2));
    document.documentElement.style.setProperty('--base-font-size', `${fontSize}px`);
    document.documentElement.style.setProperty('--ui-scale', String(scale));
    document.documentElement.style.fontSize = `${rootFontPx}px`;
    localStorage.setItem('jam-font-size', fontSize.toString());

    let styleEl = document.getElementById('jam-global-zoom-style') as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'jam-global-zoom-style';
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = `
      html {
        font-size: ${rootFontPx}px !important;
      }
      body {
        font-size: ${fontSize}px !important;
      }
      .text-\\[8px\\] { font-size: ${(8 * scale).toFixed(2)}px !important; }
      .text-\\[9px\\] { font-size: ${(9 * scale).toFixed(2)}px !important; }
      .text-\\[10px\\] { font-size: ${(10 * scale).toFixed(2)}px !important; }
      .text-\\[11px\\] { font-size: ${(11 * scale).toFixed(2)}px !important; }
      .text-\\[12px\\] { font-size: ${(12 * scale).toFixed(2)}px !important; }
      .text-\\[13px\\] { font-size: ${(13 * scale).toFixed(2)}px !important; }
      .text-\\[14px\\] { font-size: ${(14 * scale).toFixed(2)}px !important; }
      .text-\\[15px\\] { font-size: ${(15 * scale).toFixed(2)}px !important; }
    `;
  }, [fontSize]);

  // اعتراض زر الرجوع (Hardware Back Button / Popstate) لإظهار رسالة تأكيد الخروج بدلاً من إغلاق البرنامج فجأة
  useEffect(() => {
    const triggerExitConfirm = () => {
      setIsExitConfirmModalOpen(true);
    };

    let backListenerPromise: any = null;
    if (Capacitor.isNativePlatform()) {
      backListenerPromise = App.addListener('backButton', () => {
        triggerExitConfirm();
      });
    }

    const handleNativeBackEvent = (e: Event) => {
      e.preventDefault();
      triggerExitConfirm();
    };
    window.addEventListener('jam-hardware-back-button', handleNativeBackEvent);

    try {
      window.history.pushState({ jamBackGuard: true }, '', window.location.href);
    } catch (_) {}
    const handlePopState = () => {
      try {
        window.history.pushState({ jamBackGuard: true }, '', window.location.href);
      } catch (_) {}
      triggerExitConfirm();
    };
    window.addEventListener('popstate', handlePopState);

    return () => {
      if (backListenerPromise) backListenerPromise.then((l: any) => l.remove()).catch(() => {});
      window.removeEventListener('jam-hardware-back-button', handleNativeBackEvent);
      window.removeEventListener('popstate', handlePopState);
    };
  }, []);

  useEffect(() => {
    const unread = notifications.find((n: any) => !n.read);
    if (unread && unread.id !== lastNotificationId) {
      setLastNotificationId(unread.id);
      // [MUTED & SILENCED FOR FOCUS BLOCK]
      // Incoming signals only push data silently into local states & database arrays
    }
  }, [notifications, lastNotificationId]);

  useEffect(() => {
    if (!profile?.ownerId || profile?.role === 'customer' || profile?.role === 'guest' || profile?.role === 'Guest') return;
    const q = query(
      collection(db, 'transactions'),
      where('ownerId', '==', profile.ownerId),
      limit(50)
    );
    return onSnapshot(q, (snapshot) => {
      const sorted = snapshot.docs
        .map(doc => ({ id: doc.id, ...doc.data() }))
        .sort((a: any, b: any) => {
          const dateA = a.createdAt instanceof Timestamp ? a.createdAt.toMillis() : 0;
          const dateB = b.createdAt instanceof Timestamp ? b.createdAt.toMillis() : 0;
          return dateB - dateA;
        });
      setLastOperations(sorted.slice(0, 5));
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'transactions');
    });
  }, [profile]);

  const handleUndo = async (operation: any) => {
    if (!(await inAppConfirm('هل أنت متأكد من التراجع عن هذه العملية؟ سيتم عكس الأثر المالي.', { title: 'التراجع عن العملية', confirmLabel: 'نعم، تنفيذ التراجع', danger: true }))) return;
    try {
      await addDoc(collection(db, 'transactions'), {
        ownerId: profile?.ownerId,
        type: operation.type === 'income' ? 'expense' : 'income',
        amount: operation.amount,
        category: 'undo',
        description: `تراجع عن: ${operation.description}`,
        isUndo: true,
        originalId: operation.id,
        createdAt: serverTimestamp()
      });

      await updateDoc(doc(db, 'transactions', operation.id), {
        isUndo: true
      });

      inAppAlert('✅ تم التراجع بنجاح', 'success');
    } catch (error) {
      console.error('Error undoing operation:', error);
    }
  };

  const handleFontSize = (delta: number) => {
    setFontSize(prev => Math.min(Math.max(prev + delta, 9), 24));
  };

  useEffect(() => {
    if (window.innerWidth <= 1024) {
      setIsSidebarOpen(false);
    }
  }, [location.pathname]);

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth > 1024) {
        setIsSidebarOpen(true);
      } else {
        setIsSidebarOpen(false);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };
    document.addEventListener('contextmenu', handleContextMenu);
    
    return () => {
      document.removeEventListener('contextmenu', handleContextMenu);
    };
  }, []);

  useEffect(() => {
    // Follow the theme set by App.tsx (Day Mode default)
    // No longer forcing dark mode here
    document.documentElement.removeAttribute('data-visual-theme');
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F2') {
        e.preventDefault();
        navigate('/dashboard');
      }
      if (e.ctrlKey && e.key === 'p') {
        e.preventDefault();
        window.print();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [navigate]);

  useEffect(() => {
    const fetchSettings = async () => {
      if (!profile?.ownerId) return;
      try {
        const docSnap = await getDoc(doc(db, 'settings', profile.ownerId));
        if (docSnap.exists()) {
          setShopSettings(docSnap.data() as any);
        }
      } catch (error) {
        console.warn('Error fetching settings (falling back to default):', error);
      }
    };
    fetchSettings();
  }, [profile?.ownerId]);

  const businessType = profile?.businessType || 'mobiles';
  const labels = BUSINESS_LABELS[businessType as keyof typeof BUSINESS_LABELS] || BUSINESS_LABELS.mobiles;

  const ALL_NAV_ITEMS_MAP: Record<string, NavItem> = {
    'dashboard': { id: 'dashboard', path: '/dashboard', icon: LayoutDashboard, label: 'لوحة التحكم', color: 'bg-brand-primary', iconColor: 'text-amber-400' },
    'sales': { id: 'sales', path: '/sales', icon: ShoppingCart, label: 'نقطة البيع', color: 'bg-emerald-500', iconColor: 'text-emerald-400' },
    'open-demand': { id: 'open-demand', path: '/open-demand', icon: Layers, label: 'سوق القطع', color: 'bg-amber-500', iconColor: 'text-amber-400' },
    'orders': { id: 'orders', path: '/orders', icon: ShoppingBag, label: 'الطلبيات', color: 'bg-indigo-500', iconColor: 'text-indigo-400' },
    'maintenance': { id: 'maintenance', path: '/maintenance', icon: Wrench, label: 'الصيانة والورشة', color: 'bg-orange-600', iconColor: 'text-amber-400' },
    'wholesale-pos': { id: 'wholesale-pos', path: '/wholesale-pos', icon: Store, label: 'مبيعات الجملة', color: 'bg-amber-600', iconColor: 'text-yellow-400' },
    'wholesale-purchases': { id: 'wholesale-purchases', path: '/wholesale-purchases', icon: ShoppingBasket, label: 'مشتريات الجملة', color: 'bg-blue-600', iconColor: 'text-sky-400' },
    'operations-customers': { id: 'operations-customers', path: '/operations-customers', icon: Sparkles, label: 'التجارة الذكية', color: 'bg-indigo-500', iconColor: 'text-cyan-400' },
    'mobile-balance': { id: 'mobile-balance', path: '/mobile-balance', icon: Smartphone, label: labels.balance || 'الرصيد والباقات', color: 'bg-sky-500', iconColor: 'text-sky-400', hideIfNotMobile: true, hideIfWholesale: true },
    'inventory': { id: 'inventory', path: '/inventory', icon: Package, label: 'المخزن', color: 'bg-amber-500', iconColor: 'text-amber-400' },
    'sim-cards-wh': { id: 'sim-cards-wh', path: '/sim-cards', icon: Cpu, label: 'الشرائح والبطائق', color: 'bg-purple-500', iconColor: 'text-purple-400' },
    'invoice-scanner': { id: 'invoice-scanner', path: '/invoice-scanner', icon: Camera, label: 'ماسح الفواتير', color: 'bg-indigo-500', iconColor: 'text-violet-400' },
    'warehouse-prep': { id: 'warehouse-prep', path: '/warehouse-prep', icon: ClipboardList, label: 'تجهيز المستودع', color: 'bg-indigo-650', iconColor: 'text-indigo-400' },
    'delivery': { id: 'delivery', path: '/delivery', icon: Truck, label: 'الأمانات والتوصيل', color: 'bg-amber-500', iconColor: 'text-emerald-400' },
    'shortages': { id: 'shortages', path: '/shortages', icon: AlertCircle, label: 'النواقص والعجز', color: 'bg-rose-600', iconColor: 'text-rose-400' },
    'inventory-match': { id: 'inventory-match', path: '/inventory-match', icon: ShieldCheck, label: 'الجرد والرقابة', color: 'bg-emerald-500', iconColor: 'text-teal-400' },
    'damaged': { id: 'damaged', path: '/damaged', icon: AlertCircle, label: 'التالف والفاقد', color: 'bg-rose-500', iconColor: 'text-red-400' },
    'returns': { id: 'returns', path: '/returns', icon: RotateCcw, label: 'المرتجعات والضمان', color: 'bg-amber-600', iconColor: 'text-amber-400' },
    'phone-reports': { id: 'phone-reports', path: '/phone-reports', icon: ShieldCheck, label: 'فحص الجوالات', color: 'bg-rose-600', iconColor: 'text-amber-400' },
    'reports': { id: 'reports', path: '/reports', icon: BarChart3, label: 'التقارير الشاملة', color: 'bg-amber-500', iconColor: 'text-blue-400' },
    'archive': { id: 'archive', path: '/archive', icon: History, label: 'أرشيف الفواتير', color: 'bg-slate-500', iconColor: 'text-slate-400' },
    'voucher-vault': { id: 'voucher-vault', path: '/voucher-vault', icon: ShieldCheck, label: 'الوثائق المحمية', color: 'bg-emerald-600', iconColor: 'text-emerald-400' },
    'notifications-center': { id: 'notifications-center', path: '/notifications-center', icon: Bell, label: 'الإشعارات', color: 'bg-amber-600', iconColor: 'text-amber-400' },
    'sim-cards': { id: 'sim-cards', path: '/sim-cards', icon: Smartphone, label: 'الشرائح والباقات', color: 'bg-purple-500', iconColor: 'text-purple-400', hideIfNotMobile: true, hideIfWholesale: true },
    'finances': { id: 'finances', path: '/finances', icon: Wallet, label: 'الخزائن', color: 'bg-blue-600', iconColor: 'text-emerald-400' },
    'bank-transfers': { id: 'bank-transfers', path: '/bank-transfers', icon: ArrowRightLeft, label: 'الإيداعات البنكية', color: 'bg-emerald-600', iconColor: 'text-teal-400' },
    'cash-drawer': { id: 'cash-drawer', path: '/cash-drawer', icon: Coins, label: 'إغلاق الدرج', color: 'bg-emerald-600', iconColor: 'text-amber-400' },
    'commissions': { id: 'commissions', path: '/commissions', icon: Gift, label: 'العمولات', color: 'bg-indigo-600', iconColor: 'text-purple-400' },
    'cashier': { id: 'cashier', path: '/cashier', icon: Coins, label: 'تسويات الصراف', color: 'bg-emerald-600', iconColor: 'text-amber-400' },
    'accounts': { id: 'accounts', path: '/accounts', icon: Landmark, label: 'الحسابات والقيود', color: 'bg-cyan-600', iconColor: 'text-cyan-400' },
    'smart-accounting': { id: 'smart-accounting', path: '/smart-accounting', icon: Scale, label: 'التدقيق المحاسبي', color: 'bg-amber-600', iconColor: 'text-amber-400' },
    'market': { id: 'market', path: '/market', icon: Crown, label: 'سوق الموردين', color: 'bg-amber-600', iconColor: 'text-amber-300' },
    'chat': { id: 'chat', path: '/chat', icon: MessageSquare, label: 'الدردشة', color: 'bg-pink-600', iconColor: 'text-pink-400' },
    'customers': { id: 'customers', path: '/customers', icon: UserCheck, label: 'العملاء والديون', color: 'bg-teal-500', iconColor: 'text-sky-400' },
    'suppliers': { id: 'suppliers', path: '/suppliers', icon: Building2, label: 'الموردين', color: 'bg-cyan-500', iconColor: 'text-cyan-400' },
    'users': { id: 'users', path: '/users', icon: Users, label: 'الموظفين', color: 'bg-indigo-500', iconColor: 'text-indigo-400', managerOnly: true },
    'engineer-accounts': { id: 'engineer-accounts', path: '/engineer-accounts', icon: Wrench, label: 'عقود المهندسين', color: 'bg-indigo-600', iconColor: 'text-orange-400' },
    'reels-manager': { id: 'reels-manager', path: '/reels-manager', icon: Video, label: 'العروض المرئية', color: 'bg-rose-400', iconColor: 'text-rose-400' },
    'owner-control': { id: 'owner-control', path: '/owner-control', icon: Activity, label: 'رقابة المالك', color: 'bg-rose-600', iconColor: 'text-red-500', managerOnly: true },
    'attendance': { id: 'attendance', path: '/attendance', icon: Clock, label: 'سجل الدوام', color: 'bg-blue-700', iconColor: 'text-blue-400', managerOnly: true },
    'activity-logs': { id: 'activity-logs', path: '/activity-logs', icon: ShieldCheck, label: 'سجل النشاط', color: 'bg-slate-700', iconColor: 'text-slate-400', managerOnly: true },
    'smart-import': { id: 'smart-import', path: '/smart-import', icon: Database, label: 'الاستيراد الذكي', color: 'bg-brand-primary', iconColor: 'text-cyan-400', managerOnly: true },
    'settings': { id: 'settings', path: '/settings', icon: SettingsIcon, label: 'الإعدادات', color: 'bg-slate-500', iconColor: 'text-slate-400' },
    'help': { id: 'help', path: '/help', icon: HelpCircle, label: 'المساعدة', color: 'bg-sky-500', iconColor: 'text-sky-400' },
    'superadmin': { id: 'superadmin', path: '/super-admin', icon: ShieldCheck, label: 'لوحة المبرمج', color: 'bg-rose-500', iconColor: 'text-rose-400', superAdminOnly: true },
  };

  const navGroups: NavGroup[] = navStructure.map(group => {
    return {
      title: group.title,
      items: group.items
        .map(itemId => ALL_NAV_ITEMS_MAP[itemId])
        .filter(Boolean)
    };
  });

  const isCurrentUserMasterOwner = isMasterProjectOwner(profile);

  const checkPermission = (item: NavItem, profile: any) => {
    // 🔒 HARD LOCK: Master Project Owner pages are STRICTLY forbidden for everyone except the verified Master Owner
    if (item.id === 'superadmin' || item.id === 'super-admin' || item.superAdminOnly || item.path === '/super-admin') {
      return isMasterProjectOwner(profile);
    }

    // 👑 Master Bypass: Full unconditional access for Master Project Owner (a777503191@gmail.com)
    if (isMasterProjectOwner(profile)) {
      return true;
    }
    if (!profile) return false;

    const roleLower = (profile.role || profile.userRole || '').toLowerCase();

    // 1. إذا كان الحساب المصنف "زبون" (customer) يتم حجب كافة اللوحات الإدارية فوراً
    if (roleLower === 'customer' || roleLower === 'retail_customer' || roleLower === 'client') return false;

    // 1.5. تطبيق مصفوفة الصلاحيات الموحدة للأدوار الـ 7 (مع بقاء التوافق الكامل مع الملاك والمدراء والحسابات القديمة)
    const canonicalStaffRole = resolveCanonicalStaffRole(roleLower);
    const isActualStoreOwner =
      Boolean(profile.isOwner) ||
      (Boolean(profile.uid) && Boolean(profile.ownerId) && profile.uid === profile.ownerId) ||
      ['owner', 'wholesaler', 'wholesale', 'distributor', 'retailer', 'retail', 'importer', 'master_wholesale', 'mega_wholesale'].includes(roleLower);

    if (!isActualStoreOwner && canonicalStaffRole && canonicalStaffRole !== 'store_manager') {
      return isNavItemAllowedForStaff(item.id, profile);
    }

    const isOwnerOrManager = isActualStoreOwner || canonicalStaffRole === 'store_manager';

    // Check if item is explicitly activated by OTA HotFix Patch (never for master-only items)
    const hotfixActiveModules = liveHotFixEngine.getActiveModuleOverrides();
    if (hotfixActiveModules.includes(item.id)) {
      return true;
    }

    // 2. إدارة شؤون الموظفين والصلاحيات والمستخدمين (users) تظهر للمدير والمشرف العام وصاحب المحل
    if (item.id === 'users') {
      return isOwnerOrManager;
    }

    // 3. إدارة الديون والزبائن وكشوف الحسابات (customers)
    if (item.id === 'customers') {
      return isOwnerOrManager || canonicalStaffRole === 'cashier' || canonicalStaffRole === 'treasury';
    }

    // 4. حماية وتأمين العمليات الحساسة كالخزنة، الحسابات، والموردين والتحكم المالي
    const sensitiveFinanceItems = ['finances', 'accounts', 'suppliers', 'owner-control', 'smart-import'];
    if (sensitiveFinanceItems.includes(item.id)) {
      return isOwnerOrManager || (canonicalStaffRole === 'treasury' && !['owner-control', 'smart-import'].includes(item.id));
    }

    return true;
  };

  const isUserOwnerOrManager = isMasterProjectOwner(profile) || isMasterProjectOwner(auth.currentUser) || (profile ? (
    (() => {
      const roleStr = ((profile.role || profile.userRole || '') as string).toLowerCase().trim();
      const canonical = resolveCanonicalStaffRole(roleStr);
      if (canonical && canonical !== 'store_manager' && !Boolean(profile.isOwner)) {
        return false;
      }
      return (
        canonical === 'store_manager' ||
        [
          'manager', 'store_manager', 'superadmin', 'owner', 'wholesaler', 'wholesale',
          'distributor', 'retailer', 'retail', 'importer',
          'master_wholesale', 'mega_wholesale', 'admin', 'developer'
        ].includes(roleStr) ||
        Boolean(profile.isOwner) ||
        (profile.uid && profile.ownerId && profile.uid === profile.ownerId) ||
        ['a777503191@gmail.com', 'joad7723@gmail.com', 'mm@gmail.com', 'qq77@gmail.com'].includes(profile.email?.toLowerCase() || '')
      );
    })()
  ) : false);

  const b2bTierPolicy = getB2BHubTierPolicy(profile, shopSettings);

  const filteredGroups = navGroups.map(group => ({
    ...group,
    items: group.items.filter((item: NavItem) => {
      // 🔒 HARD LOCK: Master Project Owner pages are STRICTLY forbidden for everyone except the verified Master Owner
      if (item.id === 'superadmin' || item.id === 'super-admin' || item.superAdminOnly || item.path === '/super-admin') {
        return isCurrentUserMasterOwner;
      }

      // 👑 Master Bypass: Master Owner sees all screens and sections unconditionally
      if (isCurrentUserMasterOwner) {
        return true;
      }
      // 0. Customer Restriction: Customers only see specific modules if allowed, or nothing in main layout
      const roleLower = (profile?.role || '').toLowerCase();
      if (roleLower === 'customer' || roleLower === 'retail_customer' || roleLower === 'client') return false;
      if (!checkPermission(item, profile)) return false;

      // 0.25. Retailer (Tier 4) commercial hierarchy lock: no B2B merchant-to-merchant wholesale selling
      if (b2bTierPolicy.isRetailerTier4 && item.id === 'wholesale-pos') {
        return false;
      }

      // 0.5. Automatic Business Type Hiding Rule (خاصية الاختفاء التلقائي)
      if (isModuleAutoHidden(item.id, profile)) return false;

      // 1. الخصوصية: هل الوحدة مفعلة لهذا المستخدم/المحل؟
      if (item.id === 'reels-manager') {
        const hasReelsAccess = profile?.is_promo_video_enabled !== false || isUserOwnerOrManager;
        if (!hasReelsAccess) return false;
      } else if (item.id === 'owner-control' || item.id === 'smart-import') {
        // لوحة رقابة المالك والاستيراد الذكي تظهر دائماً للملاك والمدراء
        if (!isUserOwnerOrManager) return false;
      } else {
        // إذا تم تحديد وحدات مخصصة بدقة من لوحة المبرمج
        if (profile?.enabledModules && profile.enabledModules.length > 0 && !profile.enabledModules.includes(item.id)) return false;
      }
      
      // 3. JAM Isolation & Role Hierarchy (الـ 7 أدوار الموحدة)
      if (!isUserOwnerOrManager && item.managerOnly) return false;

      const canonicalRole = resolveCanonicalStaffRole(roleLower);
      if (!isUserOwnerOrManager && canonicalRole) {
        if (!isNavItemAllowedForStaff(item.id, profile)) return false;
      }
      
      // 4. Interface Customization (SuperAdmin Control)
      if (profile?.interfaceCustomization?.desktopPages && profile.interfaceCustomization.desktopPages.length > 0) {
        const mapping: Record<string, string[]> = {
          'full_dashboard': ['dashboard'],
          'bulk_sales': ['wholesale-pos', 'wholesale-purchases'],
          'analytics': ['reports'],
          'hr_management': ['users', 'attendance'],
          'settings': ['settings'],
          'financial_center': ['finances', 'accounts', 'customers', 'suppliers'],
          'warehouse_control': ['inventory', 'warehouse', 'shortages', 'inventory-match', 'archive'],
          'system_logs': ['activity-logs']
        };

        const allowedNavIds = profile.interfaceCustomization.desktopPages.flatMap(customId => mapping[customId] || [customId]);
        
        if (!allowedNavIds.includes(item.id)) return false;
      }

      return true;
    })
  })).filter(group => {
    if ((group.title.includes('المبرمج') || group.title.includes('المطور') || group.title.includes('مالك المشروع')) && !isCurrentUserMasterOwner) {
      return false;
    }
    return group.items.length > 0;
  });

  // Deduplicated allowed nav items map
  const allowedNavItemsById = new Map<string, NavItem>();
  const seenNavPaths = new Set<string>();
  for (const g of filteredGroups) {
    for (const item of g.items) {
      if (item.id === 'sim-cards-wh' && allowedNavItemsById.has('sim-cards')) continue;
      if (!allowedNavItemsById.has(item.id) && !seenNavPaths.has(item.path)) {
        allowedNavItemsById.set(item.id, item);
        seenNavPaths.add(item.path);
      }
    }
  }
  const allAllowedUniqueItems: NavItem[] = Array.from(allowedNavItemsById.values());

  // Phase 5 Dual-Pillar Partitioning
  const erpFilteredGroups = filteredGroups
    .map(group => ({
      ...group,
      items: group.items.filter(item => getNavItemPillar(item.id) === 'erp')
    }))
    .filter(group => group.items.length > 0);

  const b2bFilteredGroups = filteredGroups
    .map(group => ({
      ...group,
      items: group.items.filter(item => getNavItemPillar(item.id) === 'b2b')
    }))
    .filter(group => group.items.length > 0);

  const erpItemsCount = erpFilteredGroups.reduce((sum, g) => sum + g.items.length, 0);
  const b2bItemsCount = b2bFilteredGroups.reduce((sum, g) => sum + g.items.length, 0);
  const hasErpPillar = erpItemsCount > 0;
  const hasB2bPillar = b2bItemsCount > 0;
  const effectiveWorkspacePillar: JamWorkspacePillar =
    hasErpPillar && hasB2bPillar
      ? activeWorkspacePillar
      : hasErpPillar
        ? 'erp'
        : 'b2b';

  // 6 Clean Collapsible Accordion Groups (respecting active pillar filter & deduplicated items)
  const ACCORDION_GROUP_DEFS: { id: string; title: string; icon: any; itemIds: string[] }[] = [
    {
      id: 'home',
      title: 'الرئيسية',
      icon: LayoutDashboard,
      itemIds: ['dashboard', 'notifications-center', 'chat', 'attendance']
    },
    {
      id: 'sales',
      title: 'المبيعات والـ POS',
      icon: ShoppingCart,
      itemIds: ['sales', 'wholesale-pos', 'mobile-balance', 'sim-cards', 'operations-customers', 'reels-manager']
    },
    {
      id: 'maintenance',
      title: 'الصيانة والأجهزة',
      icon: Wrench,
      itemIds: ['maintenance', 'engineer-accounts', 'phone-reports', 'returns']
    },
    {
      id: 'inventory',
      title: 'المخزون والمشتريات',
      icon: Package,
      itemIds: ['inventory', 'wholesale-purchases', 'suppliers', 'orders', 'market', 'open-demand', 'shortages', 'damaged', 'warehouse-prep', 'inventory-match', 'invoice-scanner', 'delivery']
    },
    {
      id: 'finance',
      title: 'الحسابات والتقارير',
      icon: Wallet,
      itemIds: ['customers', 'finances', 'cash-drawer', 'cashier', 'bank-transfers', 'accounts', 'smart-accounting', 'commissions', 'reports', 'archive', 'voucher-vault']
    },
    {
      id: 'settings',
      title: 'الإعدادات والإدارة',
      icon: SettingsIcon,
      itemIds: ['settings', 'users', 'owner-control', 'activity-logs', 'smart-import', 'help', 'superadmin']
    }
  ];

  const pillarAllowedItems = allAllowedUniqueItems.filter(item => {
    if (effectiveWorkspacePillar === 'all') return true;
    return getNavItemPillar(item.id) === effectiveWorkspacePillar;
  });

  const pillarAllowedById = new Map<string, NavItem>(pillarAllowedItems.map(i => [i.id, i]));
  const assignedAccordionIds = new Set<string>();

  const accordionGroups = ACCORDION_GROUP_DEFS.map(def => {
    const items: NavItem[] = [];
    for (const id of def.itemIds) {
      const found = pillarAllowedById.get(id);
      if (found) {
        items.push(found);
        assignedAccordionIds.add(id);
      }
    }
    return { ...def, items };
  }).filter(g => g.items.length > 0);

  // Append any remaining allowed items cleanly under the last group so nothing is ever lost
  const leftoverItems = pillarAllowedItems.filter(i => !assignedAccordionIds.has(i.id));
  if (leftoverItems.length > 0 && accordionGroups.length > 0) {
    accordionGroups[accordionGroups.length - 1].items.push(...leftoverItems);
  }

  // Record last 3 visited pages & automatically open only the active accordion group on route change
  useEffect(() => {
    const cleanPath = (location.pathname || '/dashboard').split('?')[0].split('#')[0] || '/dashboard';
    const matchedItem = allAllowedUniqueItems.find(i => i.path === cleanPath);
    if (matchedItem) {
      setRecentPagePaths(prev => {
        const next = [matchedItem.path, ...prev.filter(p => p !== matchedItem.path)].slice(0, 6);
        try {
          localStorage.setItem('jam_recent_nav_pages_v1', JSON.stringify(next));
        } catch {}
        return next;
      });
    }
    const matchedGroup = ACCORDION_GROUP_DEFS.find(g =>
      g.itemIds.some(id => {
        const nav = ALL_NAV_ITEMS_MAP[id];
        return nav && nav.path === cleanPath;
      })
    );
    if (matchedGroup) {
      setOpenAccordionId(matchedGroup.id);
    }
  }, [location.pathname]);

  // Resolve top 3 recently opened pages for the "الأكثر استخداماً" quick bar
  const recentNavItems: NavItem[] = (() => {
    const resolved: NavItem[] = [];
    for (const p of recentPagePaths) {
      const found = allAllowedUniqueItems.find(i => i.path === p);
      if (found && !resolved.some(r => r.id === found.id)) {
        resolved.push(found);
      }
      if (resolved.length >= 3) break;
    }
    if (resolved.length < 3) {
      for (const fallbackId of ['dashboard', 'sales', 'customers', 'maintenance', 'inventory']) {
        const found = allowedNavItemsById.get(fallbackId);
        if (found && !resolved.some(r => r.id === found.id)) {
          resolved.push(found);
        }
        if (resolved.length >= 3) break;
      }
    }
    return resolved.slice(0, 3);
  })();

  // Instant sidebar search across ALL allowed pages + Unified Settings sub-sections
  const SETTINGS_SUB_SEARCH_ITEMS: { id: string; label: string; path: string; sectionLabel: string; keywords: string }[] = [
    { id: 'set-general', label: 'بيانات المحل', path: '/settings?tab=general', sectionLabel: 'الإعدادات', keywords: 'اسم المحل شعار عنوان هاتف عام اعدادات' },
    { id: 'set-currency', label: 'العملات والصرف', path: '/settings?tab=currency', sectionLabel: 'الإعدادات', keywords: 'عملة صرف دولار سعودي تسعير اسعار' },
    { id: 'set-banking', label: 'البنوك والمحافظ', path: '/settings?tab=banking', sectionLabel: 'الإعدادات', keywords: 'بنك بنوك محفظة محافظ كريمي كاش حوالة حساب بنكي' },
    { id: 'set-print', label: 'الطباعة والفواتير', path: '/settings?tab=printing', sectionLabel: 'الإعدادات', keywords: 'طباعة فاتورة سند باركود طابعة حرارية' },
    { id: 'set-print-templates', label: 'قوالب الفواتير', path: '/settings?tab=print_templates', sectionLabel: 'الإعدادات', keywords: 'قالب قوالب تصميم فاتورة طباعة' },
    { id: 'set-warehouses', label: 'إدارة المخازن', path: '/settings?tab=warehouses', sectionLabel: 'الإعدادات', keywords: 'مخازن مستودع فروع اضافة مخزن' },
    { id: 'set-backup', label: 'النسخ الاحتياطي', path: '/settings?tab=backup', sectionLabel: 'الإعدادات', keywords: 'نسخ احتياطي استعادة سحابة جوجل درايف' },
    { id: 'set-security', label: 'الأمان والتدقيق', path: '/settings?tab=security', sectionLabel: 'الإعدادات', keywords: 'امان رمز حماية تدقيق صلاحيات كلمة مرور' },
    { id: 'set-notif', label: 'إعدادات الإشعارات', path: '/settings?tab=notifications', sectionLabel: 'الإعدادات', keywords: 'اشعارات تنبيهات صوت واتساب رسائل' },
  ];

  const normalizedSidebarQuery = sidebarSearchQuery.trim().toLowerCase();
  const sidebarSearchResults: { item: NavItem; sectionLabel: string; targetPath?: string }[] = (() => {
    if (!normalizedSidebarQuery) return [];
    const results: { item: NavItem; sectionLabel: string; targetPath?: string }[] = [];

    for (const def of ACCORDION_GROUP_DEFS) {
      for (const id of def.itemIds) {
        const navItem = allowedNavItemsById.get(id);
        if (!navItem) continue;
        const guideHint = (NAV_GUIDE_DESCRIPTIONS[id] || '').toLowerCase();
        const haystack = `${navItem.label} ${def.title} ${guideHint} ${id}`.toLowerCase();
        if (haystack.includes(normalizedSidebarQuery)) {
          results.push({ item: navItem, sectionLabel: def.title });
        }
      }
    }

    // Include unified Settings sub-tabs when Settings is accessible
    if (allowedNavItemsById.has('settings')) {
      for (const sub of SETTINGS_SUB_SEARCH_ITEMS) {
        const haystack = `${sub.label} ${sub.sectionLabel} ${sub.keywords}`.toLowerCase();
        if (haystack.includes(normalizedSidebarQuery)) {
          results.push({
            item: {
              id: sub.id,
              path: sub.path,
              icon: SettingsIcon,
              label: sub.label,
              color: 'bg-slate-500',
              iconColor: 'text-amber-400'
            },
            sectionLabel: sub.sectionLabel,
            targetPath: sub.path
          });
        }
      }
    }

    return results;
  })();

  const rawAllNavItems = [
    { id: 'dashboard', path: '/dashboard', label: 'لوحة التحكم الرئيسية', icon: LayoutDashboard, color: 'bg-brand-primary' },
    ...filteredGroups.flatMap(group => group.items)
  ];

  const allNavItems = rawAllNavItems.filter((item, index, self) => 
    index === self.findIndex(t => t.id === item.id)
  );

  const executeActualLogout = () => {
    // Extensive cleanup for security lockdown & session clearing
    FirebaseProjectRouter.clearUserSessionFast();
    localStorage.removeItem('jam_guest_recovery_force_owner');
    localStorage.removeItem('customerPhone');
    localStorage.removeItem('customerName');
    localStorage.removeItem('user_token');
    localStorage.removeItem('user_role');
    localStorage.removeItem('current_shop_id');
    localStorage.removeItem('jam_session_verified');
    localStorage.removeItem('jam_remembered_username');
    localStorage.removeItem('jam_remembered_password');
    localStorage.removeItem('jam_remember_me');
    localStorage.setItem('jam_user_logged_out', 'true');
    
    try {
      (window as any).__user_profile = null;
      localStorage.removeItem('jam_fast_auth_profile');
      localStorage.removeItem('jam_cached_user_profile');
      localStorage.removeItem('jam_sa_cloud_auth_v1');
    } catch {}
    sessionStorage.clear();
    sessionStorage.setItem('just_logged_out', 'true');
    
    auth.signOut().then(() => {
      const shopParam = new URLSearchParams(window.location.search).get('shop');
      if (shopParam) {
        window.location.href = `${window.location.origin}${window.location.pathname}?shop=${shopParam}#/login`;
      } else {
        window.location.href = `${window.location.origin}${window.location.pathname}#/login`;
      }
      window.location.reload();
    });
  };

  const handleLogout = () => {
    setIsExitConfirmModalOpen(true);
  };

  const [pinnedShortcuts, setPinnedShortcuts] = useState<string[]>(() => {
    const saved = localStorage.getItem('jam-pinned-shortcuts');
    return saved ? JSON.parse(saved) : ['sales', 'inventory', 'maintenance', 'smart-import'];
  });

  const availableShortcuts = allNavItems.filter(item => 
    !['dashboard', 'settings', 'help', 'super-admin', 'superadmin'].includes(item.id)
  );

  const activeShortcuts = pinnedShortcuts
    .map(id => allNavItems.find(item => item.id === id))
    .filter(Boolean) as NavItem[];

  const toggleShortcut = (id: string) => {
    setPinnedShortcuts(prev => {
      const next = prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id].slice(-4);
      localStorage.setItem('jam-pinned-shortcuts', JSON.stringify(next));
      return next;
    });
  };

  const activeShopId = profile?.ownerId || (profile as any)?.shopId || shopSettings?.shopId || shopSettings?.ownerId || profile?.uid || '';

  const mappedNotifications = notifications
    .filter((notif: any) => {
      if (!notif) return false;
      if (notif.ownerId && activeShopId && notif.ownerId !== activeShopId) return false;
      if (notif.shopId && activeShopId && notif.shopId !== activeShopId) return false;
      return true;
    })
    .map((notif: any) => {
      let category: 'FINANCIAL' | 'LOGISTICS' | 'NETWORK' = 'LOGISTICS';
      const typeLower = (notif.type || '').toLowerCase();
      const msgLower = (notif.message || '').toLowerCase();
      const titleLower = (notif.title || '').toLowerCase();

      if (typeLower === 'payment' || msgLower.includes('حوالة') || msgLower.includes('دفع') || msgLower.includes('سداد') || msgLower.includes('صرف')) {
        category = 'FINANCIAL';
      } else if (msgLower.includes('شبك') || msgLower.includes('توصيل') || msgLower.includes('سيرفر') || msgLower.includes('تحديث')) {
        category = 'NETWORK';
      } else {
        category = 'LOGISTICS';
      }

      let subCategory: 'orders_sales' | 'merchant_links' | 'chats_messages' | 'system_stock' = 'system_stock';
      if (typeLower.includes('order') || typeLower.includes('sale') || msgLower.includes('طلب') || titleLower.includes('طلب') || msgLower.includes('شراء') || msgLower.includes('تجهيز') || msgLower.includes('سلة')) {
        subCategory = 'orders_sales';
      } else if (typeLower.includes('link') || typeLower.includes('b2b') || msgLower.includes('ارتباط') || titleLower.includes('ارتباط') || msgLower.includes('مفتاح') || msgLower.includes('ربط')) {
        subCategory = 'merchant_links';
      } else if (typeLower.includes('chat') || typeLower.includes('message') || msgLower.includes('رسال') || titleLower.includes('رسال') || msgLower.includes('دردشة') || msgLower.includes('محادثة')) {
        subCategory = 'chats_messages';
      } else {
        subCategory = 'system_stock';
      }

      return {
        id: notif.id,
        title: notif.title || 'إشعار نظام',
        message: notif.message || '',
        category,
        subCategory,
        orderId: notif.orderId || notif.targetId || notif.id,
        keyId: notif.keyId || notif.linkId,
        linkRequestId: notif.linkRequestId || notif.requestId,
        senderId: notif.senderId || notif.fromUid || notif.customerId,
        senderName: notif.senderName || notif.customerName,
        isRead: !!notif.read || notif.status === 'read' || !!notif.isRead,
        createdAt: notif.createdAt
      };
    });

  const counters = {
    ordersSales: mappedNotifications.filter(n => n.subCategory === 'orders_sales' && !n.isRead).length,
    merchantLinks: mappedNotifications.filter(n => n.subCategory === 'merchant_links' && !n.isRead).length,
    chatsMessages: mappedNotifications.filter(n => n.subCategory === 'chats_messages' && !n.isRead).length,
    systemStock: mappedNotifications.filter(n => n.subCategory === 'system_stock' && !n.isRead).length,
    financial: mappedNotifications.filter(n => n.category === 'FINANCIAL' && !n.isRead).length,
    logistics: mappedNotifications.filter(n => n.category === 'LOGISTICS' && !n.isRead).length,
    network: mappedNotifications.filter(n => n.category === 'NETWORK' && !n.isRead).length,
    total: mappedNotifications.filter(n => !n.isRead).length
  };

  const handleMarkAsRead = async (id: string) => {
    try {
      const notifRef = doc(db, 'notifications', id);
      await updateDoc(notifRef, { read: true });
    } catch (err) {
      console.error('Failed to mark notification as read:', err);
    }
  };

  const isPortal = location.pathname === '/portal';
  const isDeliveryAgent = (profile?.role || '').toLowerCase() === 'delivery_agent' || (profile?.role || '').toLowerCase() === 'driver';
  const isCustomer = profile?.role === 'customer' || 
                     profile?.role === 'RETAIL_CUSTOMER' || 
                     profile?.role === 'Customer/Client' || 
                     profile?.role === 'Client' || 
                     profile?.role?.toLowerCase() === 'customer' || 
                     profile?.role?.toLowerCase() === 'client';

  const getPageThemeClass = () => {
    // Unify all layouts under the strict dual-mode theme to eliminate random colors and contrast issues
    return '';
  };

  if (isPortal || isCustomer || isDeliveryAgent) {
    return (
      <div className={`min-h-[100dvh] bg-[#0e1116] text-white overflow-x-clip select-none jam-app-shell ${isDeliveryAgent ? 'p-4 md:p-6' : ''} ${!showLegacyUIBorders ? 'hide-global-borders' : ''} ${!showLegacyLoadingSpinners ? 'kill-global-spinners' : ''} ${globalActionTimeout === 0 ? 'instant-mode' : ''}`}>
        {children}
      </div>
    );
  }

  const resolvedShopName = [
    shopSettings?.shopName,
    shopSettings?.storeName,
    shopSettings?.name,
    profile?.shopName,
    (profile as any)?.storeName,
    (profile as any)?.businessName,
    (profile?.role === 'owner' || profile?.role === 'manager') ? profile?.name : ''
  ]
    .map((v) => (typeof v === 'string' ? v.trim() : ''))
    .find((v) => v.length > 0 && v !== 'العصر الحديث للأنظمة المحاسبية (MEAS)') || 'JAM System Pro';

  return (
    <div className={`flex flex-col min-h-[100dvh] w-full font-sans rtl bg-app-bg overflow-x-clip ${isFakeFullscreen && !isNativeFullscreen ? 'jam-fake-fullscreen-scroll' : ''} ${getPageThemeClass()} jam-app-shell ${!showLegacyUIBorders ? 'hide-global-borders' : ''} ${!showLegacyLoadingSpinners ? 'kill-global-spinners' : ''} ${globalActionTimeout === 0 ? 'instant-mode' : ''}`}>
      {/* [DELETED] Global Connection Toast removed to satisfy global silence rule */}

      {/* 🔴 Consolidated Luxury Title Bar - Permanently mounted & sticky at top */}
      <div className="sticky top-0 z-[70] w-full">
      <JamLuxuryUnifiedHeader 
        profile={profile || ({
          uid: 'master-a777503191',
          name: shopSettings?.supervisorName || 'المالك المطور',
          role: 'owner',
          shopName: resolvedShopName
        } as any)}
        shopSettings={shopSettings}
        storeName={resolvedShopName}
        userRole={profile?.role || 'owner'}
        currentPageTitle={currentTitle}
        totalPendingTasks={counters.total}
        onMasterBellClick={() => setIsJamPanelOpen(!isJamPanelOpen)}
        isSidebarOpen={isSidebarOpen}
        onToggleSidebar={() => setIsSidebarOpen(!isSidebarOpen)}
        isDark={isDark}
        onToggleTheme={toggleTheme}
        onToggleOrdersDrawer={() => setShowOrdersDrawer(!showOrdersDrawer)}
        pendingOrdersCount={pendingOrdersCount}
        isFullscreen={isFullscreen || isFakeFullscreen}
        onToggleFullscreen={toggleFullscreen}
        isOrdersDrawerOpen={showOrdersDrawer}
        isJamPanelOpen={isJamPanelOpen}
        onLogout={() => setIsExitConfirmModalOpen(true)}
        onSync={() => {
          window.dispatchEvent(new CustomEvent('app-trigger-sync'));
        }}
        onOpenDailyShiftClose={() => setIsDailyShiftModalOpen(true)}
        onOpenVariantsSelector={() => setIsVariantsModalOpen(true)}
        onOpenSmartAccountant={() => setIsSmartAccountantOpen(true)}
        onOpenSearch={() => setIsCommandPaletteOpen(true)}
        onOpenKeyGen={() => {
          const email = (profile?.email || '').toLowerCase().trim();
          const role = (profile?.role || '').toLowerCase();
          const businessType = (profile?.businessType || '').toLowerCase();
          const status = (profile?.status || '').toLowerCase();
          const rank = (profile?.rank || '').toLowerCase();
          const hierarchyLevel = profile?.hierarchyLevel;

          const isRetail = role === 'retailer' || 
                           role === 'retail' || 
                           role === 'customer' || 
                           businessType === 'retail' || 
                           businessType === 'retailer' || 
                           status === 'retail' || 
                           status === 'retailer' || 
                           rank === 'retail' || 
                           rank === 'retailer' || 
                           hierarchyLevel === 4;

          if (isRetail) {
            alert('عذراً، محلات التجزئة محظورة تماماً من توليد مفاتيح الارتباط.');
            return;
          }

          const isImporter = role === 'importer' || businessType === 'importer' || hierarchyLevel === 1 || rank === 'importer';
          const isGrandWholesaler = role === 'master_wholesale' || role === 'mega_wholesale' || businessType === 'master_wholesale' || businessType === 'mega_wholesale' || hierarchyLevel === 2 || rank === 'master_wholesale' || rank === 'mega_wholesale';
          const isWholesaler = role === 'wholesaler' || role === 'wholesale' || role === 'supplier' || role === 'distributor' || businessType === 'wholesale' || businessType === 'wholesaler' || hierarchyLevel === 3 || rank === 'wholesale' || rank === 'wholesaler';
          const isManagerStaff = email.endsWith('@jam.com') || role === 'manager';
          const isSuperOrOwner = role === 'superadmin' || role === 'owner';

          if (isImporter || isGrandWholesaler || isWholesaler || isManagerStaff || isSuperOrOwner) {
            setIsKeyGenOpen(true);
          } else {
            alert('عذراً، توليد مفاتيح الارتباط متاح للمستوردين وتجار الجملة وإدارتهم فقط.');
          }
        }}
      />
      </div>

      {/* Golden Hijri and Gregorian DateTime Row for Mobile */}
      {profile && <MobileLayoutClock />}

      <div className="flex flex-1 relative min-w-0">
        {/* Floating Menu Button - Ergonomic Golden FAB for both Mobile & Desktop Screens */}
        {isSecured && (
          <div className="fixed bottom-5 right-5 sm:bottom-6 sm:right-6 z-[250] flex items-center gap-2">
            <button 
              onClick={() => setIsSidebarOpen(prev => !prev)}
              className={`p-3 sm:p-3.5 bg-gradient-to-r from-[#d4af37] via-yellow-400 to-[#ffd700] text-slate-950 rounded-2xl shadow-[0_8px_25px_rgba(212,175,55,0.45)] border-2 border-yellow-200 hover:scale-105 active:scale-95 transition-all duration-200 cursor-pointer flex items-center gap-2 group ${
                !isSidebarOpen ? 'animate-pulse' : ''
              }`}
              title={isSidebarOpen ? "إغلاق القائمة الجانبية" : "فتح القائمة الجانبية (مثل الأندرويد)"}
            >
              <Menu size={22} className="stroke-[3]" />
              <span className="hidden md:inline-block text-xs font-black tracking-tight text-slate-950">
                {isSidebarOpen ? "إغلاق القائمة ✕" : "القائمة الرئيسية ☰"}
              </span>
              
              {/* Tooltip */}
              <div className="absolute bottom-full mb-3 right-0 hidden group-hover:flex items-center z-[110] pointer-events-none">
                <div className="bg-slate-950 text-white text-xs font-black rounded-xl px-3 py-1.5 shadow-2xl border border-brand-primary/40 whitespace-nowrap">
                  {isSidebarOpen ? "إغلاق القائمة الجانبية (Ctrl+B)" : "فتح القائمة الجانبية (مثل الأندرويد) ☰"}
                </div>
              </div>
            </button>
          </div>
        )}

        {/* Collapsed Narrow Sidebar Icons (Sleek vertical desktop strip when sidebar is closed) */}
        {!isSidebarOpen && isSecured && (
          <aside 
            style={{
              background: '#090d16',
              borderLeft: '1px solid #1e293b'
            }}
            className="fixed inset-y-0 right-0 z-[85] w-14 md:w-16 flex flex-col items-center py-3 gap-2 flex-shrink-0 border-l border-white/5 hidden sm:flex justify-between overflow-hidden"
          >
            {/* Top Section: Toggle button to expand list */}
            <div className="flex flex-col items-center gap-3 w-full">
              <button 
                onClick={() => setIsSidebarOpen(true)}
                className="w-10 h-10 md:w-11 md:h-11 rounded-xl bg-gradient-to-r from-[#d4af37]/20 via-yellow-400/10 to-[#ffd700]/20 border-2 border-yellow-500/30 text-[#ffd700] hover:scale-105 hover:border-yellow-400 active:scale-95 transition-all duration-300 cursor-pointer flex items-center justify-center group relative"
                title="فتح القائمة الجانبية (نظام الكمبيوتر)"
              >
                <Menu size={18} className="stroke-[2.5]" />
                
                {/* Tooltip */}
                <div className="absolute right-full mr-3 top-1/2 -translate-y-1/2 hidden group-hover:flex items-center z-[110] pointer-events-none">
                  <div className="w-1.5 h-1.5 bg-slate-950 border-r border-t border-brand-primary/30 rotate-45 -mr-[4px] z-10" />
                  <div className="bg-slate-950 text-white text-[10px] md:text-xs font-black rounded-xl px-3 py-1.5 shadow-[0_4px_25px_rgba(0,0,0,0.6)] border border-brand-primary/40 whitespace-nowrap">
                    فتح القائمة الجانبية (نظام الكمبيوتر) ☰
                  </div>
                </div>
              </button>

              <div className="h-px w-8 bg-slate-800" />
            </div>

            {/* Middle Section: Scrollable active menu icons */}
            <div className="flex-1 w-full overflow-y-auto no-scrollbar flex flex-col items-center gap-2.5 py-2 px-1">
              {allNavItems.map(item => {
                const Icon = item.icon;
                const isActive = location.pathname === item.path;
                const isMarket = item.id === 'market';
                const hasB2bBadge = isMarket && pendingB2bRequestsCount > 0;
                return (
                  <div key={item.id} className="relative group flex items-center justify-center">
                    <button
                      onClick={() => navigate(item.path)}
                      className={`relative w-10 h-10 md:w-11 md:h-11 rounded-xl transition-all duration-250 flex items-center justify-center border-2 active:scale-95 cursor-pointer ${
                        isActive
                          ? 'bg-brand-primary/10 border-brand-primary text-brand-primary shadow-[0_0_12px_rgba(212,175,55,0.25)] font-black'
                          : 'bg-slate-900/50 border-slate-800 text-slate-400 hover:text-white hover:bg-slate-850 hover:border-slate-700'
                      }`}
                    >
                      <Icon size={18} className="flex-shrink-0" />
                      {hasB2bBadge && (
                        <span className="absolute -top-1.5 -right-1.5 flex items-center justify-center min-w-[17px] h-[17px] px-1 bg-gradient-to-r from-red-600 to-amber-500 text-white text-[9px] font-mono font-black rounded-full border border-white/20 animate-pulse shadow-md">
                          {pendingB2bRequestsCount}
                        </span>
                      )}
                    </button>
                    
                    {/* Tooltip */}
                    <div className="absolute right-full mr-3 top-1/2 -translate-y-1/2 hidden group-hover:flex items-center z-[110] pointer-events-none">
                      <div className="w-1.5 h-1.5 bg-slate-950 border-r border-t border-brand-primary/30 rotate-45 -mr-[4px] z-10" />
                      <div className="bg-slate-950 text-white text-[10px] md:text-xs font-black rounded-xl px-3 py-1.5 shadow-[0_4px_25px_rgba(0,0,0,0.6)] border border-brand-primary/40 whitespace-nowrap">
                        {item.label}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Bottom Section */}
            <div className="flex flex-col items-center gap-3 w-full">
              <div className="h-px w-8 bg-slate-800" />
              <div className="relative group flex items-center justify-center">
                <button
                  type="button"
                  onClick={() => {
                    const evt = new CustomEvent('app-trigger-sync');
                    window.dispatchEvent(evt);
                  }}
                  className="w-10 h-10 rounded-xl bg-slate-900/40 border border-slate-800 text-teal-400 hover:text-teal-300 hover:bg-slate-800 flex items-center justify-center transition-all cursor-pointer"
                >
                  <RefreshCw size={14} />
                </button>
                <div className="absolute right-full mr-3 top-1/2 -translate-y-1/2 hidden group-hover:flex items-center z-[110] pointer-events-none">
                  <div className="w-1.5 h-1.5 bg-slate-950 border-r border-t border-brand-primary/30 rotate-45 -mr-[4px] z-10" />
                  <div className="bg-slate-950 text-white text-[10px] md:text-xs font-black rounded-xl px-3 py-1.5 shadow-xl border border-brand-primary/40 whitespace-nowrap">
                    تحديث ومزامنة الصفحة 🔄
                  </div>
                </div>
              </div>
            </div>
          </aside>
        )}

        {/* Main Content (Shifted dynamically when sidebar is open or closed for seamless side-by-side view) */}
        <main className={`flex-1 flex flex-col min-w-0 bg-app-bg transition-all duration-300 ${
          isSidebarOpen && isSecured 
            ? 'sm:mr-64 md:mr-72' 
            : isSecured 
              ? 'sm:mr-14 md:mr-16' 
              : ''
        }`}>
          {/* Global Alerts Bar */}
          <AnimatePresence>
            {globalAlerts.length > 0 && (
              <motion.div 
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="bg-header-bg border-b border-white/10 overflow-hidden"
              >
                <div className="w-full max-w-[1920px] mx-auto px-4 py-2 flex items-center gap-4 overflow-x-auto no-scrollbar">
                  {globalAlerts.map((alert, idx) => (
                    <div 
                      key={`global-alert-${alert.id || idx}-${idx}`} 
                      className={`flex-shrink-0 flex items-center gap-2 px-3 py-1 rounded-lg text-[10px] font-bold border ${
                        alert.type === 'error' ? 'bg-danger/10 border-danger/20 text-danger' :
                        alert.type === 'warning' ? 'bg-orange-500/10 border-orange-500/20 text-orange-500' :
                        'bg-blue-500/10 border-blue-500/20 text-blue-400'
                      }`}
                    >
                      <AlertCircle size={12} />
                      {alert.message}
                    </div>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="flex-1 px-3 sm:px-4 lg:px-5 pt-2 sm:pt-2.5 pb-28">
            {/* Compact, Responsive Active Page Title Bar */}
            <div className="mb-2 flex flex-col gap-1.5" key={`title-wrapper-${location.pathname}`}>
              <div className="flex items-center justify-between gap-2 py-0.5 pb-1.5 border-b border-white/5">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-1 h-4 rounded-full bg-amber-400 shrink-0" />
                  <h1 className="text-[15px] sm:text-[17px] md:text-[19px] font-black text-amber-300 tracking-tight truncate leading-tight">
                    {currentTitle}
                  </h1>
                </div>

                <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                  {(location.pathname === '/' || location.pathname === '/dashboard') && (
                    <LiveExchangeRateMiniWidget
                      ownerId={profile?.ownerId || profile?.storeId || profile?.uid}
                      isDark={isDark}
                    />
                  )}

                  <button
                    type="button"
                    onClick={() => setIsVipModalOpen(true)}
                    className="h-8 sm:h-9 px-3 sm:px-3.5 bg-gradient-to-l from-amber-400/25 to-amber-500/15 hover:from-amber-400/35 hover:to-amber-500/25 text-amber-200 text-[11.5px] sm:text-[12.5px] font-black rounded-xl border border-amber-400/45 shadow-sm shadow-amber-500/10 flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-95 whitespace-nowrap shrink-0"
                    title="بوابة تطبيق الزبائن VIP"
                  >
                    <Crown size={14} className="text-amber-300 shrink-0" />
                    <span>تطبيق الزبائن VIP</span>
                  </button>
                </div>
              </div>

              {/* ⚡ شريط الاختصارات الـ 6 السريعة */}
              {profile && (
                <PageHeaderShortcuts
                  profile={profile}
                  variant="header"
                  onTriggerModalAction={(action) => {
                    if (action === 'daily_shift') {
                      setIsDailyShiftModalOpen(true);
                    } else {
                      setJamGlobalModalType(action);
                    }
                  }}
                />
              )}
            </div>

            {/* محتوى الصفحة الرئيسي مع تمرير حر وسلس عمودياً وأفقياً للجداول */}
            <div className="jam-page-body w-full min-w-0">
              {children}
              <OnboardingGuide profile={profile} />
              <CommandPalette isOpen={isCommandPaletteOpen} onClose={() => setIsCommandPaletteOpen(false)} />
            </div>

            {/* Beautiful, High-Contrast Copyright Footer */}
            <footer className="mt-8 pt-4 border-t border-gray-100 dark:border-white/5 text-center space-y-1.5 pb-4">
              <p className="text-xs font-black text-slate-400 dark:text-gray-400">
                جميع الحقوق محفوظة © {new Date().getFullYear()} <span className="text-brand-primary">JAM System Pro</span>
              </p>
              <p className="text-[10px] font-bold text-slate-500 dark:text-gray-500 max-w-md mx-auto leading-relaxed">
                المنصة الرقمية المتكاملة لربط وإدارة المحلات التجارية ومراكز الصيانة.
              </p>
              <p className="text-[10px] font-black text-slate-500 dark:text-gray-400">
                العصر الحديث للأنظمة المحاسبية (MEAS) | 772315106
              </p>
            </footer>
          </div>

          {/* 📢 شريط إعلانات المنتجات B2B للكمبيوتر على الجانب الأيسر للاستفادة من أطراف الشاشة */}
          <DesktopB2BAdsSidebar profile={profile} isDark={isDark} />
        </main>

        {/* Modern Live Notification Center & Floating Badge */}
        <NotificationManager profile={profile} shopSettings={shopSettings} />

        <AnimatePresence>
          {isSidebarOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsSidebarOpen(false)}
              className="fixed inset-0 bg-navy-950/60 backdrop-blur-sm z-[80] sm:hidden"
            />
          )}
        </AnimatePresence>

        {/* Sidebar Reorganized to Primary Right Side (Matches Screenshot 2) */}
        <aside 
          ref={sidebarRef}
          style={{
            background: '#090d16',
            borderLeft: '1px solid #1e293b'
          }}
          className={`fixed inset-y-0 right-0 z-[90] w-64 max-w-[82vw] sm:w-64 md:w-72 text-white transition-all duration-500 ease-in-out flex flex-col jam-sidebar ${
            isSidebarOpen ? 'translate-x-0' : 'translate-x-full'
          }`}
        >
          <div className="flex-1 flex flex-col min-h-0 overflow-y-auto custom-scrollbar">
            {/* Clean Compact Sidebar Header */}
            <div className="px-4 h-14 flex items-center justify-between border-b border-white/[0.06] shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#d4af37]/35 bg-black/40 shrink-0 overflow-hidden">
                  <img
                    src={SYSTEM_LOGO}
                    alt="Logo"
                    className="w-6 h-6 object-contain"
                    referrerPolicy="no-referrer"
                  />
                </div>
                <span
                  className="text-sm font-black tracking-tight text-amber-200 truncate"
                  title={resolvedShopName}
                >
                  {resolvedShopName}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setShowSidebarTools(prev => !prev)}
                className={`w-8 h-8 rounded-lg flex items-center justify-center border transition-colors cursor-pointer shrink-0 ${
                  showSidebarTools || isCustomizingNav
                    ? 'bg-amber-400/15 border-amber-400/40 text-amber-300'
                    : 'bg-white/[0.03] border-white/10 text-slate-400 hover:text-white hover:bg-white/[0.08]'
                }`}
                title="تخصيص حجم الخط وترتيب القائمة"
              >
                <SettingsIcon size={14} />
              </button>
            </div>

            {/* Collapsible Sidebar Display Tools (Zoom & Customizer — hidden by default to keep top clean) */}
            {(showSidebarTools || isCustomizingNav) && (
              <div className="px-4 py-2.5 border-b border-white/[0.06] bg-slate-950/60 space-y-2">
                <ChromeZoomControl
                  fontSize={fontSize}
                  onFontSizeChange={(newSize) => setFontSize(newSize)}
                  min={6.5}
                  max={24}
                  defaultSize={13}
                  resetSize={7.8}
                  step={0.65}
                />
                <button
                  type="button"
                  onClick={() => setIsCustomizingNav(prev => !prev)}
                  className={`w-full py-1.5 px-3 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer border ${
                    isCustomizingNav
                      ? 'bg-amber-400 text-slate-950 border-amber-300 font-black'
                      : 'bg-white/[0.04] hover:bg-white/[0.08] text-slate-300 border-white/10'
                  }`}
                >
                  <ArrowRightLeft size={12} />
                  <span>{isCustomizingNav ? 'حفظ وإغلاق الترتيب' : 'تعديل ترتيب القوائم'}</span>
                </button>
              </div>
            )}

            {/* 1. Instant Search Bar at Top of Sidebar */}
            {!isCustomizingNav && (
              <div className="px-3 pt-3 pb-2 space-y-2 shrink-0">
                <div className="relative">
                  <Search size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                  <input
                    type="text"
                    value={sidebarSearchQuery}
                    onChange={(e) => setSidebarSearchQuery(e.target.value)}
                    placeholder="ابحث عن صفحة أو إعداد..."
                    className="w-full h-9 pr-9 pl-8 rounded-lg bg-slate-900/90 border border-slate-700/80 focus:border-amber-400/70 text-xs font-semibold text-white placeholder-slate-500 outline-none transition-colors"
                  />
                  {sidebarSearchQuery && (
                    <button
                      type="button"
                      onClick={() => setSidebarSearchQuery('')}
                      aria-label="مسح البحث"
                      className="w-6 h-6 p-0.5 absolute left-1.5 top-1/2 -translate-y-1/2 rounded-md text-slate-400 hover:text-white hover:bg-white/10 flex items-center justify-center cursor-pointer"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>

                {/* Compact Single-Row Pillar Switcher (Default: الكل) */}
                {hasErpPillar && hasB2bPillar && !normalizedSidebarQuery && (
                  <div
                    className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-slate-900/90 border border-slate-800/90"
                    role="tablist"
                    aria-label="نطاق القائمة"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={effectiveWorkspacePillar === 'all'}
                      onClick={() => handleSelectWorkspacePillar('all')}
                      className={`py-1.5 px-1.5 rounded-md text-[11px] font-bold text-center whitespace-nowrap transition-colors cursor-pointer ${
                        effectiveWorkspacePillar === 'all'
                          ? 'bg-amber-400 text-slate-950 font-black'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      الكل
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={effectiveWorkspacePillar === 'erp'}
                      onClick={() => handleSelectWorkspacePillar('erp')}
                      className={`py-1.5 px-1.5 rounded-md text-[11px] font-bold text-center whitespace-nowrap transition-colors cursor-pointer ${
                        effectiveWorkspacePillar === 'erp'
                          ? 'bg-amber-400 text-slate-950 font-black'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      المحاسبة
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={effectiveWorkspacePillar === 'b2b'}
                      onClick={() => handleSelectWorkspacePillar('b2b')}
                      className={`py-1.5 px-1.5 rounded-md text-[11px] font-bold text-center whitespace-nowrap transition-colors cursor-pointer ${
                        effectiveWorkspacePillar === 'b2b'
                          ? 'bg-amber-400 text-slate-950 font-black'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      السوق
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Sidebar Body: Search Results OR Recently Used (3) + 6 Clean Collapsible Accordion Groups */}
            <div className="px-3 pb-4 pt-1 space-y-3">
              {isCustomizingNav ? (
                <>
                  <div className="p-2.5 bg-amber-500/10 border border-amber-500/20 rounded-xl flex flex-col gap-2">
                    <p className="text-[10px] font-bold text-amber-300 leading-normal text-right">
                      وضع تعديل القائمة: اسحب الصفحة أو استخدم الأسهم لتغيير الترتيب.
                    </p>
                    <button
                      onClick={resetNavStructure}
                      className="py-1 px-2.5 bg-red-500/10 border border-red-500/20 text-red-400 hover:bg-red-500 hover:text-white rounded-lg text-[10px] font-bold transition-all self-end flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw size={10} />
                      <span>ضبط افتراضي</span>
                    </button>
                  </div>
                  {filteredGroups.map(group => {
                    const isOpen = expandedGroups.includes(group.title);
                    return (
                      <div
                        key={group.title}
                        onDragOver={handleDragOverGroup}
                        onDrop={(e) => handleDropOnGroup(e, group.title)}
                        className="flex flex-col gap-1"
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            toggleGroup(group.title);
                          }}
                          className="flex items-center justify-between py-1.5 px-2.5 rounded-lg text-amber-300 bg-slate-900/70 border border-slate-800 w-full text-right cursor-pointer"
                        >
                          <span className="text-[11px] font-bold truncate">{group.title}</span>
                          {isOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                        </button>
                        {isOpen && (
                          <div className="flex flex-col gap-1">
                            {group.items.map((item, index) => (
                              <div
                                key={item.id}
                                draggable
                                onDragStart={(e) => handleDragStart(e, item.id, group.title)}
                                onDragOver={(e) => e.preventDefault()}
                                onDrop={(e) => handleDropOnItem(e, group.title, index)}
                                className="flex items-center justify-between p-2 rounded-lg bg-white/5 border border-white/10 gap-1.5 cursor-grab"
                              >
                                <span className="text-[11px] font-bold text-white truncate">{item.label}</span>
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => shiftItemIndex(item.id, group.title, 'up')}
                                    disabled={index === 0}
                                    className="p-1 bg-white/5 rounded text-white/60 hover:text-white disabled:opacity-20 cursor-pointer"
                                  >
                                    <ChevronUp size={11} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => shiftItemIndex(item.id, group.title, 'down')}
                                    disabled={index === group.items.length - 1}
                                    className="p-1 bg-white/5 rounded text-white/60 hover:text-white disabled:opacity-20 cursor-pointer"
                                  >
                                    <ChevronDown size={11} />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </>
              ) : normalizedSidebarQuery ? (
                /* Instant Search Results with Parent Section Label */
                <div className="space-y-1">
                  <div className="flex items-center justify-between px-1 pb-1">
                    <span className="text-[11px] font-bold text-slate-400">
                      نتائج البحث
                    </span>
                    <span className="text-[10px] font-mono text-amber-300 tabular-nums">
                      {sidebarSearchResults.length}
                    </span>
                  </div>
                  {sidebarSearchResults.length === 0 ? (
                    <div className="py-8 px-3 text-center rounded-xl bg-slate-900/50 border border-white/5">
                      <p className="text-xs font-bold text-slate-400">لا توجد صفحة مطابقة لـ «{sidebarSearchQuery}»</p>
                    </div>
                  ) : (
                    sidebarSearchResults.map(({ item, sectionLabel }) => (
                      <NavLink
                        key={`search-${item.id}`}
                        item={item}
                        sectionLabel={sectionLabel}
                        pathname={location.pathname}
                        unreadMessages={unreadMessages}
                        pendingB2bRequestsCount={pendingB2bRequestsCount}
                        fontSize={fontSize}
                        onClick={() => {
                          setSidebarSearchQuery('');
                          handleNavClick();
                        }}
                      />
                    ))
                  )}
                </div>
              ) : (
                <>
                  {/* 2. "الأكثر استخداماً" Compact Strip (Last 3 Opened Pages) */}
                  {recentNavItems.length > 0 && (
                    <div className="space-y-1.5 pb-2.5 border-b border-white/[0.06]">
                      <div className="flex items-center justify-between px-1">
                        <span className="text-[10.5px] font-bold text-slate-400">
                          الأكثر استخداماً
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-1">
                        {recentNavItems.map(item => {
                          const Icon = item.icon;
                          const isCurrent = location.pathname === item.path;
                          return (
                            <Link
                              key={`recent-${item.id}`}
                              to={item.path}
                              onClick={handleNavClick}
                              style={{ textDecoration: 'none' }}
                              className={`flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-lg border text-center transition-colors ${
                                isCurrent
                                  ? 'bg-amber-400/12 border-amber-400/40 text-amber-200'
                                  : 'bg-slate-900/70 border-white/[0.05] text-slate-300 hover:bg-white/[0.06] hover:text-white'
                              }`}
                            >
                              <Icon size={15} className={isCurrent ? 'text-amber-300' : item.iconColor || 'text-slate-400'} />
                              <span className="text-[10px] font-bold leading-tight truncate w-full">
                                {item.label}
                              </span>
                            </Link>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* 3. 6 Clear Collapsible Accordion Groups (Only Active Group Expanded by Default) */}
                  <div className="space-y-1.5">
                    {accordionGroups.map(group => {
                      const GroupIcon = group.icon;
                      const isOpen = openAccordionId === group.id;
                      const hasActiveChild = group.items.some(i => location.pathname === i.path);
                      return (
                        <div
                          key={group.id}
                          className={`rounded-xl border transition-colors ${
                            isOpen
                              ? 'bg-slate-900/55 border-amber-400/20'
                              : 'bg-transparent border-transparent hover:bg-white/[0.025]'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => setOpenAccordionId(curr => (curr === group.id ? '' : group.id))}
                            className="w-full flex items-center justify-between py-2.5 px-3 rounded-xl text-right cursor-pointer select-none transition-colors"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <GroupIcon
                                size={15}
                                className={isOpen || hasActiveChild ? 'text-amber-400 shrink-0' : 'text-slate-500 shrink-0'}
                              />
                              <span
                                className={`text-[12.5px] font-black truncate ${
                                  isOpen || hasActiveChild ? 'text-amber-300' : 'text-slate-300'
                                }`}
                              >
                                {group.title}
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <span className="text-[10px] font-mono text-slate-500 tabular-nums">
                                {group.items.length}
                              </span>
                              {isOpen ? (
                                <ChevronUp size={14} className="text-amber-400" />
                              ) : (
                                <ChevronDown size={14} className="text-slate-500" />
                              )}
                            </div>
                          </button>

                          {isOpen && (
                            <div className="px-1.5 pb-2 pt-0.5 flex flex-col gap-0.5">
                              {group.items.map(item => (
                                <NavLink
                                  key={`acc-${group.id}-${item.id}`}
                                  item={item}
                                  pathname={location.pathname}
                                  unreadMessages={unreadMessages}
                                  pendingB2bRequestsCount={pendingB2bRequestsCount}
                                  fontSize={fontSize}
                                  onClick={handleNavClick}
                                />
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Sidebar Footer (Socials & Logout) */}
          <div className="p-4 pb-6 bg-sidebar-bg/50 backdrop-blur-sm border-t border-brand-primary/10 space-y-3">
            {/* Official Social Channels Bar (Icons only on Mobile/Tablet, Text on Desktop lg+) */}
            <div className="grid grid-cols-4 gap-1.5" dir="rtl">
              <a
                href={officialLinks.telegramChannelUrl || 'https://t.me/jampronet'}
                target="_blank"
                rel="noreferrer"
                className="h-8 rounded-lg bg-sky-500/10 hover:bg-sky-500/20 border border-sky-500/25 text-sky-400 flex items-center justify-center gap-1 text-[9px] font-black transition-all active:scale-95"
                title="قناة تيليجرام الرسمية"
              >
                <Send size={13} />
                <span className="hidden lg:inline">تيليجرام</span>
              </a>
              <a
                href={officialLinks.whatsappChannelUrl || 'https://whatsapp.com/channel/0029VbE4Jzk8KMqgIy0UdM3B'}
                target="_blank"
                rel="noreferrer"
                className="h-8 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/25 text-emerald-400 flex items-center justify-center gap-1 text-[9px] font-black transition-all active:scale-95"
                title="قناة واتساب الرسمية"
              >
                <MessageSquare size={13} />
                <span className="hidden lg:inline">واتساب</span>
              </a>
              <a
                href={officialLinks.facebookPageUrl || 'https://www.facebook.com/share/1A56EEyqL6/'}
                target="_blank"
                rel="noreferrer"
                className="h-8 rounded-lg bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/25 text-blue-400 flex items-center justify-center gap-1 text-[9px] font-black transition-all active:scale-95"
                title="صفحة فيسبوك الرسمية"
              >
                <ExternalLink size={13} />
                <span className="hidden lg:inline">فيسبوك</span>
              </a>
              <a
                href={officialLinks.youtubeTutorialsUrl || 'https://www.youtube.com/@jamstore-h1c'}
                target="_blank"
                rel="noreferrer"
                className="h-8 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25 text-rose-400 flex items-center justify-center gap-1 text-[9px] font-black transition-all active:scale-95"
                title="قناة يوتيوب الرسمية للشروحات"
              >
                <Video size={13} />
                <span className="hidden lg:inline">يوتيوب</span>
              </a>
            </div>

            <div className="flex gap-2 w-full">
              <a 
                href="https://wa.me/967772315106?text=%D8%A7%D9%84%D8%B3%D9%84%D8%A7%D9%85%20%D8%B9%D9%84%D9%8A%D9%83%D9%85%20%D9%85%D8%B7%D9%88%D8%B1%20JAM%20System%20Pro%D8%8C%20%D8%A3%D8%AD%D8%AA%D8%A7%D8%AC%20%D8%A5%D9%84%D9%89%20%D8%AF%D8%B9%D9%85%20%D9%81%D9%86%D9%8A"
                target="_blank" 
                rel="noreferrer"
                className="flex-1 h-9 bg-green-500/10 hover:bg-green-500/20 text-green-500 rounded-xl flex items-center justify-center gap-1 hover:scale-[1.02] active:scale-95 transition-all border border-green-500/20 shadow-md text-[10px] font-black px-1"
                title="تواصل مباشر عبر الواتساب"
              >
                <MessageSquare size={14} />
                <span>تواصل مباشر</span>
              </a>

              <button 
                onClick={handleLogout}
                className="flex-1 h-9 bg-red-500/10 text-red-500 rounded-xl flex items-center justify-center gap-1 hover:bg-red-500 hover:text-white transition-all border border-red-500/20 text-[10px] font-black shadow-md shadow-red-500/5 group px-1 text-center"
                title="تسجيل الخروج الرسمي"
              >
                <LogOut size={14} className="group-hover:translate-x-0.5 transition-transform" />
                <span>تسجيل الخروج</span>
              </button>
            </div>

            <div className="text-center pt-2 border-t border-white/5">
               <p className="text-[8px] font-black text-sidebar-text/30 uppercase tracking-widest mb-1 text-center">Developed By</p>
               <div className="flex flex-col gap-0.5 text-center">
                  <p className="text-[9px] font-bold text-sidebar-text/50">MODERN ERA FOR ACCOUNTING SYSTEMS (MEAS)</p>
                  <p className="text-[11px] font-black text-brand-primary tracking-[0.15em]">772315106</p>
               </div>
            </div>
          </div>
        </aside>
      </div>

      <OrdersDrawer 
        isOpen={showOrdersDrawer} 
        onClose={() => setShowOrdersDrawer(false)} 
        profile={profile} 
      />

      <VaultModal 
        isOpen={isVaultModalOpen}
        onClose={() => setIsVaultModalOpen(false)}
        ownerId={profile?.ownerId || ''}
      />

      <AnimatePresence>
        {isProcessing && showLegacyLoadingSpinners && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[9999] bg-navy-900/80 backdrop-blur-md flex flex-col items-center justify-center text-center p-6"
          >
            <div className="space-y-6">
              <div className="w-24 h-24 border-4 border-brand-primary/20 border-t-brand-primary rounded-full animate-spin mx-auto" />
              <h3 className="text-2xl font-black text-white">{processingMessage}</h3>
              <p className="text-gray-400 text-sm">يرجى الانتظار، جاري تنفيذ العملية بأمان...</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      {isSecured && (
        <>
          <BubbleChat profile={profile} />
          <JamQuickScratchPad />
          <JamFloatingActionDock />
        </>
      )}
      <JamSidePanelWithNotifications 
        isOpen={isJamPanelOpen}
        onClose={() => setIsJamPanelOpen(false)}
        notifications={mappedNotifications}
        counters={counters}
        transientToast={transientToast}
        onMarkAsRead={handleMarkAsRead}
        profile={profile}
      />
      <JamGlobalFinancialModals 
        profile={profile}
        isOpen={jamGlobalModalType !== null}
        type={jamGlobalModalType}
        onClose={() => setJamGlobalModalType(null)}
        onSuccess={(message) => {
          setTransientToast({ show: true, message });
          setTimeout(() => setTransientToast(null), 5000);
        }}
      />
      <AnimatePresence>
        {isVipModalOpen && (
          <VipActivationModal 
            isOpen={isVipModalOpen}
            onClose={() => setIsVipModalOpen(false)}
            profile={profile}
          />
        )}
      </AnimatePresence>

      {/* ⏳ Daily 3-Day Trial / Expiration Warning Card Modal */}
      <TrialExpirationNoticeModal profile={profile} />

      {/* 🤖 ✨ المحاسب الذكي - AI Smart Accountant Drawer */}
      <AnimatePresence>
        {profile && isSmartAccountantOpen && (
          <SmartAIAccountantModal
            isOpen={isSmartAccountantOpen}
            onClose={() => setIsSmartAccountantOpen(false)}
            profile={profile}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {activeToast && (
          <motion.div
            initial={{ opacity: 0, y: 50, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            className="fixed bottom-6 right-6 left-6 md:left-auto md:w-96 z-50 bg-[#0d1527] border-2 border-[#cf8a3c]/30 text-white p-4 rounded-2xl shadow-2xl flex items-start gap-3 backdrop-blur-md"
          >
            <div className={`p-2 rounded-xl ${activeToast.type === 'offline' ? 'bg-amber-500/15 text-amber-500 animate-pulse' : 'bg-emerald-500/15 text-emerald-500'}`}>
              <AlertCircle size={20} />
            </div>
            <div className="flex-1 text-right">
              <h4 className="text-xs font-black tracking-wider text-[#cf8a3c]">
                {activeToast.type === 'offline' ? 'مذكرة اتصال أوفلاين' : 'مذكرة نظام البث'}
              </h4>
              <p className="text-xs font-bold text-gray-200 mt-1 leading-relaxed">
                {activeToast.message}
              </p>
            </div>
            <button
              onClick={() => setActiveToast(null)}
              className="text-gray-400 hover:text-white transition-colors"
            >
              <X size={16} />
            </button>
          </motion.div>
        )}
        {/* 🗝️ Premium Metallic Key Generator Modal */}
        <AnimatePresence>
          {isKeyGenOpen && (() => {
            const email = (profile?.email || '').toLowerCase().trim();
            const role = (profile?.role || '').toLowerCase();
            const businessType = (profile?.businessType || '').toLowerCase();
            const status = (profile?.status || '').toLowerCase();
            const rank = (profile?.rank || '').toLowerCase();
            const hierarchyLevel = profile?.hierarchyLevel;

            const isRetail = role === 'retailer' || 
                             role === 'retail' || 
                             businessType === 'retail' || 
                             businessType === 'retailer' || 
                             status === 'retail' || 
                             status === 'retailer' || 
                             rank === 'retail' || 
                             rank === 'retailer' || 
                             hierarchyLevel === 4;

            if (isRetail) return null;

            const isImporter = role === 'importer' || businessType === 'importer' || hierarchyLevel === 1 || rank === 'importer';
            const isGrandWholesaler = role === 'master_wholesale' || role === 'mega_wholesale' || businessType === 'master_wholesale' || businessType === 'mega_wholesale' || hierarchyLevel === 2 || rank === 'master_wholesale' || rank === 'mega_wholesale';
            const isWholesaler = role === 'wholesaler' || role === 'wholesale' || role === 'supplier' || role === 'distributor' || businessType === 'wholesale' || businessType === 'wholesaler' || hierarchyLevel === 3 || rank === 'wholesale' || rank === 'wholesaler';
            const isManagerStaff = email.endsWith('@jam.com') || role === 'manager';
            const isSuperOrOwner = role === 'superadmin' || role === 'owner';

            if (!(isImporter || isGrandWholesaler || isWholesaler || isManagerStaff || isSuperOrOwner)) {
              return null;
            }

            return (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-[1000] bg-navy-950/80 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto"
              >
                <motion.div
                  initial={{ scale: 0.95, y: 20 }}
                  animate={{ scale: 1, y: 0 }}
                  exit={{ scale: 0.95, y: 20 }}
                  className={`w-full max-w-lg rounded-3xl border p-6 text-right space-y-6 ${
                    isDark 
                      ? 'bg-slate-950 border-white/10 text-white shadow-[0_0_50px_rgba(245,158,11,0.05)]' 
                      : 'bg-white border-slate-200 text-slate-800 shadow-[0_10px_30px_rgba(0,0,0,0.08)]'
                  }`}
                  dir="rtl"
                >
                {/* Header */}
                <div className="flex items-center justify-between border-b pb-4 border-gray-100 dark:border-white/5">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-amber-500/10 rounded-xl flex items-center justify-center text-amber-500">
                      <KeyRound size={20} className="animate-pulse" />
                    </div>
                    <div>
                      <h3 className="text-base font-black">بوابة توليد مفاتيح الارتباط الذكية (B2B)</h3>
                      <p className="text-[10px] text-gray-400 font-bold">توليد وصياغة روابط آمنة لتوصيل سلة المبيعات والائتمان المالي</p>
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      setIsKeyGenOpen(false);
                      setGeneratedKey('');
                      setCopySuccess(false);
                    }}
                    className="p-2 hover:bg-gray-100 dark:hover:bg-white/5 rounded-full transition-all text-gray-400"
                  >
                    <X size={16} />
                  </button>
                </div>

                {/* Form Content */}
                {!generatedKey ? (
                  <div className="space-y-4">
                    {/* Task Type */}
                    <div className="space-y-1.5">
                      <label className="text-xs font-black text-slate-400 dark:text-gray-300">نوع عملية المفتاح (Task Type):</label>
                      <select
                        value={keyTaskType}
                        onChange={(e) => setKeyTaskType(e.target.value)}
                        className="w-full px-4 py-2.5 rounded-xl text-xs font-bold bg-gray-50 dark:bg-navy-900 border border-slate-200 dark:border-white/10 text-slate-800 dark:text-white focus:border-amber-500 outline-none"
                      >
                        <option value="new">ارتباط جديد ومصادقة فورية</option>
                        <option value="renew">تجديد الارتباط القائم وترقية الذمة</option>
                      </select>
                    </div>

                    {/* Duration */}
                    <div className="space-y-1.5">
                      <label className="text-xs font-black text-slate-400 dark:text-gray-300">صلاحية ومدة المفتاح (Key Duration):</label>
                      <select
                        value={keyDuration}
                        onChange={(e) => setKeyDuration(e.target.value)}
                        className="w-full px-4 py-2.5 rounded-xl text-xs font-bold bg-gray-50 dark:bg-navy-900 border border-slate-200 dark:border-white/10 text-slate-800 dark:text-white focus:border-amber-500 outline-none"
                      >
                        <option value="month">شهر واحد (30 يوماً)</option>
                        <option value="year">عام كامل (365 يوماً)</option>
                        <option value="unlimited">دائم (صلاحية مفتوحة)</option>
                      </select>
                    </div>

                    {/* Permissions/Type Checkboxes */}
                    <div className="space-y-2">
                      <label className="text-xs font-black text-slate-400 dark:text-gray-300 block">الصلاحيات والقنوات المفعلة بالارتباط:</label>
                      <div className="grid grid-cols-2 gap-3">
                        {[
                          { key: 'cash', label: 'دفع نقدي (كاش)' },
                          { key: 'credit', label: 'حساب دين (ائتمان مالي)' },
                          { key: 'transfer', label: 'حوالات مستندات مالية' },
                          { key: 'jamPay', label: 'JAM Pay الإلكتروني' }
                        ].map((item) => (
                          <label
                            key={item.key}
                            className={`flex items-center gap-2.5 p-3 rounded-xl border cursor-pointer select-none transition-all ${
                              keyPermissions[item.key as keyof typeof keyPermissions]
                                ? 'bg-amber-500/10 border-amber-500/40 text-amber-500 font-extrabold'
                                : 'bg-gray-50 dark:bg-navy-900/40 border-slate-200 dark:border-white/5 text-slate-400 dark:text-gray-400'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={keyPermissions[item.key as keyof typeof keyPermissions]}
                              onChange={(e) => setKeyPermissions({
                                ...keyPermissions,
                                [item.key]: e.target.checked
                              })}
                              className="hidden"
                            />
                            <span className="w-4 h-4 rounded border flex items-center justify-center text-[10px] font-black">
                              {keyPermissions[item.key as keyof typeof keyPermissions] ? '✓' : ''}
                            </span>
                            <span className="text-xs">{item.label}</span>
                          </label>
                        ))}
                      </div>
                    </div>

                    {/* Conditional Credit Logic (الدين) */}
                    <AnimatePresence>
                      {keyPermissions.credit && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          className="overflow-hidden"
                        >
                          <div className="p-4 bg-amber-500/5 border border-amber-500/20 rounded-2xl space-y-4 text-right">
                            <span className="text-xs font-black text-amber-500 block border-b border-amber-500/10 pb-1.5">🛡️ إعدادات الائتمان المالي الإضافية:</span>
                            
                            {/* Account creation agreement */}
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold text-slate-600 dark:text-gray-300">هل توافق على إنشاء حساب للعميل مالك المفتاح؟</span>
                              <label className="relative inline-flex items-center cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={approveClientAccount}
                                  onChange={(e) => setApproveClientAccount(e.target.checked)}
                                  className="sr-only peer"
                                />
                                <div className="w-9 h-5 bg-gray-200 dark:bg-slate-700 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-0.5 after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-amber-500"></div>
                              </label>
                            </div>

                            {/* Credit limit */}
                            <div className="space-y-1">
                              <label className="text-[11px] font-black text-slate-500 dark:text-gray-300 block">نسبة سقف الائتمان (YER):</label>
                              <input
                                type="number"
                                placeholder="أدخل سقف الائتمان بالريال اليمني"
                                value={creditLimit}
                                onChange={(e) => setCreditLimit(e.target.value)}
                                className="w-full px-3.5 py-2 rounded-xl text-xs font-mono font-bold bg-white dark:bg-navy-950 border border-slate-200 dark:border-white/10 text-slate-800 dark:text-white outline-none focus:border-amber-500"
                              />
                            </div>

                            {/* Installment toggle */}
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold text-slate-600 dark:text-gray-300">نظام التقسيط وجدولة المستحقات آلياً:</span>
                              <label className="relative inline-flex items-center cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={installmentSystem}
                                  onChange={(e) => setInstallmentSystem(e.target.checked)}
                                  className="sr-only peer"
                                />
                                <div className="w-9 h-5 bg-gray-200 dark:bg-slate-700 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-0.5 after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-amber-500"></div>
                              </label>
                            </div>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>

                    {/* Actions */}
                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={handleGenerateKey}
                        className="w-full py-3 bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 font-black text-xs rounded-xl hover:scale-[1.01] active:scale-95 transition-all shadow-lg shadow-amber-500/10 flex items-center justify-center gap-2 cursor-pointer border-none"
                      >
                        <span>🗝️ صياغة وتوليد مفتاح الارتباط الذكي</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  /* Generated Key View */
                  <div className="space-y-4 text-center py-4">
                    <div className="w-16 h-16 bg-emerald-500/10 rounded-full flex items-center justify-center text-emerald-400 mx-auto mb-2">
                      <Check size={32} className="animate-bounce" />
                    </div>
                    <h4 className="text-sm font-black text-emerald-500">تم توليد وتشفير مفتاح الارتباط بنجاح!</h4>
                    <p className="text-[11px] text-slate-500 dark:text-gray-400 max-w-sm mx-auto">
                      قم بنسخ هذا المفتاح وإرساله لشركائك الموزعين أو تجار التجزئة ليربطوا فوراً بكتالوجك ويرسلوا إليك سرياً الحوالات والديون والطلبات.
                    </p>

                    <div className="p-4 bg-gray-50 dark:bg-navy-950 border border-slate-200 dark:border-white/10 rounded-2xl flex items-center justify-between gap-4">
                      <span className="font-mono text-sm font-black text-slate-800 dark:text-amber-400 select-all tracking-wider">
                        {generatedKey}
                      </span>
                      <button
                        onClick={() => {
                          navigator.clipboard.writeText(generatedKey);
                          setCopySuccess(true);
                          setTimeout(() => setCopySuccess(false), 2000);
                        }}
                        className={`px-4 py-2 text-xs font-black rounded-xl border transition-all cursor-pointer ${
                          copySuccess
                            ? 'bg-emerald-500 text-white border-emerald-500'
                            : 'bg-amber-500/15 text-amber-500 border-amber-500/30 hover:bg-amber-500/25'
                        }`}
                      >
                        {copySuccess ? '✓ تم النسخ' : '📋 نسخ'}
                      </button>
                    </div>

                    <div className="pt-2 flex justify-end gap-2.5">
                      <button
                        onClick={() => {
                          setGeneratedKey('');
                          setCopySuccess(false);
                        }}
                        className="px-4 py-2 text-xs font-bold text-slate-500 hover:text-slate-700 dark:text-gray-400 dark:hover:text-white rounded-xl bg-gray-100 dark:bg-white/5 border-none cursor-pointer"
                      >
                        توليد مفتاح آخر
                      </button>
                      <button
                        onClick={() => {
                          setIsKeyGenOpen(false);
                          setGeneratedKey('');
                          setCopySuccess(false);
                        }}
                        className="px-5 py-2 text-xs font-black bg-slate-900 hover:bg-slate-800 text-white dark:bg-white dark:text-slate-950 dark:hover:bg-gray-100 rounded-xl border-none cursor-pointer"
                      >
                        إغلاق النافذة
                      </button>
                    </div>
                  </div>
                )}
              </motion.div>
            </motion.div>
          )})()}
        </AnimatePresence>
      </AnimatePresence>

      {/* Quick Global Command Palette (Ctrl+K / Cmd+K) */}
      <CommandPalette 
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        profile={profile}
      />

      {/* Daily / Shift Close Modal */}
      {profile && (
        <DailyShiftCloseModal
          isOpen={isDailyShiftModalOpen}
          onClose={() => setIsDailyShiftModalOpen(false)}
          currentUser={profile}
          onConfirmShiftClose={handleConfirmShiftClose}
        />
      )}

      {/* Controlled Shift-End & Secure Logout Modal */}
      {profile && (
        <ShiftEndModal
          isOpen={isShiftEndModalOpen}
          onClose={() => setIsShiftEndModalOpen(false)}
          onConfirmLogout={() => {
            setIsShiftEndModalOpen(false);
            handleLogout();
          }}
          shopId={profile.ownerId || (profile as any)?.shopId || 'master'}
          shopName={shopSettings?.shopName || profile?.shopName || 'Dukaana JAM'}
          cashierName={profile.fullName || profile.username || 'Hojjetaa'}
        />
      )}

      {/* Lightweight Cross B2B Wholesale Market Modal Overlay */}
      <CrossB2BWholesaleMarketModal
        isOpen={isCrossB2BMarketOpen}
        onClose={() => setIsCrossB2BMarketOpen(false)}
        profile={profile}
      />

      {/* 📱 5 App Variants (Editions) Selector & Inspector Modal */}
      <AppVariantsSelectorModal
        isOpen={isVariantsModalOpen}
        onClose={() => setIsVariantsModalOpen(false)}
        userProfile={profile}
      />

      {/* 🚪 Smart Exit / Logout Confirmation with Active Media Player Options */}
      <AppExitConfirmModal
        isOpen={isExitConfirmModalOpen}
        onClose={() => setIsExitConfirmModalOpen(false)}
        onConfirmExit={({ keepAudioInBackground }) => {
          setIsExitConfirmModalOpen(false);
          if (keepAudioInBackground) {
            if ((window as any).AndroidNativeBridge?.minimizeToBackground) {
              (window as any).AndroidNativeBridge.minimizeToBackground();
              return;
            }
            if (Capacitor.isNativePlatform()) {
              App.minimizeApp().catch(() => {});
              return;
            }
            if ((window as any).electronAPI?.minimize) {
              (window as any).electronAPI.minimize();
              return;
            }
            return;
          }
          executeActualLogout();
          if ((window as any).AndroidNativeBridge?.exitAppNow) {
            (window as any).AndroidNativeBridge.exitAppNow();
          } else if (Capacitor.isNativePlatform()) {
            App.exitApp();
          }
        }}
        appTitle="تطبيق التجار JAM System Pro"
      />

      {/* ⚡ Live Hot-Patch Background Interceptor & Security Guard */}
      <HotPatchSecurityGuard />
    </div>
  );
}

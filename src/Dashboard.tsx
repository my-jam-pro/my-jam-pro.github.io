import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  TrendingUp, 
  Wrench, 
  Package, 
  DollarSign, 
  AlertCircle,
  CheckCircle2,
  Clock,
  ArrowLeft,
  Download,
  ShieldCheck,
  ShoppingBasket,
  Database,
  Users,
  Book,
  LayoutDashboard,
  Smartphone,
  CreditCard,
  Store,
  HelpCircle,
  History,
  RotateCcw,
  BarChart3,
  Settings,
  AlertTriangle,
  Bell,
  Eye,
  ClipboardList,
  Wallet,
  ArrowUpRight,
  ArrowDownLeft,
  Banknote,
  Truck,
  Activity,
  ShieldAlert,
  Archive,
  WifiOff,
  BellRing,
  ChevronLeft,
  Printer,
  FileText,
  Filter,
  Calendar,
  Search,
  Sparkles,
  RefreshCw,
  UserCheck,
  ChevronDown,
  Coins,
  FileCheck,
  Zap,
  Gift,
  QrCode,
  Megaphone,
  ChevronUp,
  Crown,
  Send
} from 'lucide-react';
import LiveExchangeRateMiniWidget from './components/LiveExchangeRateMiniWidget';
import { shareVoucherReceipt } from './utils/voucherPrintShare';
import MultiCurrencyCashDeskModal from './components/MultiCurrencyCashDeskModal';
import UsedDeviceInspectionModal from './components/UsedDeviceInspectionModal';
import TechnicianCustodyModal from './components/TechnicianCustodyModal';
import LinkageNetworkAlertsModal from './components/LinkageNetworkAlertsModal';
import DynamicPresenceModal from './components/DynamicPresenceModal';
import VipActivationModal from './components/VipActivationModal';
import { subscribeToMultiCurrencyDesks } from './services/multiCurrencyCashDeskService';
import { MultiCurrencyCashDesk } from './types';
import { 
  collection, 
  query, 
  onSnapshot, 
  where, 
  limit, 
  orderBy, 
  Timestamp, 
  addDoc, 
  updateDoc, 
  doc, 
  serverTimestamp, 
  setDoc, 
  runTransaction, 
  increment, 
  getDocs, 
  getDoc 
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { MaintenanceOrder, InventoryItem, Transaction, UserProfile, Sale } from './types';
import { isModuleAutoHidden } from './utils/businessPermissions';
import { MultiTenantService } from './services/multiTenantService';
import { motion, AnimatePresence } from 'motion/react';
import QuickActionModal from './components/QuickActionModal';
import CurtainDrawer from './components/CurtainDrawer';
import { QuarantinePanel } from './components/QuarantinePanel';
import { QuickBalanceForm, QuickMaintenanceForm, QuickInventoryForm, QuickDebtAccountVoucherForm, QuickExpenseVoucherForm, QuickSimSaleForm, QuickCommissionVoucherForm } from './components/QuickForms';
import MiniPendingOperationsWidget from './components/MiniPendingOperationsWidget';
import { ComprehensiveFinancialDrawer } from './components/ComprehensiveFinancialDrawer';
import DailyShiftCloseModal, { ShiftCloseReport } from './components/DailyShiftCloseModal';
import { EmployeeFilterSelector } from './components/EmployeeFilterSelector';
import { BUSINESS_LABELS } from './constants/labels';
import { useConnectivity } from './hooks/useConnectivity';
import { getSafeCachedLicense } from './services/securityService';
import { isMasterProjectOwner } from './services/accountPrefixService';
import { JamWorkspaceDualHub } from './components/JamWorkspaceDualHub';
import {
  DashboardInstantModalAction,
  canUserSeeButtonOperationCounts,
  incrementButtonOperationCount,
  getButtonOperationCountsMap
} from './components/PageHeaderShortcuts';
import { 
  AreaChart, 
  Area, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer 
} from 'recharts';

interface DashboardProps {
  profile: UserProfile | null;
}

export default function Dashboard({ profile }: DashboardProps) {
  const navigate = useNavigate();
  const isOnline = useConnectivity();

  // Role Checks: Store Owner vs Isolated Employee
  const isUserAdminOrOwner = profile ? (
    ['manager', 'superadmin', 'owner', 'admin', 'developer'].includes((profile.role || '').toLowerCase()) ||
    ['a777503191@gmail.com'].includes((profile.email || '').toLowerCase())
  ) : false;

  useEffect(() => {
    if (profile?.role === 'delivery_agent') {
      navigate('/delivery');
    }
  }, [profile, navigate]);

  // Main State
  const [orders, setOrders] = useState<MaintenanceOrder[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [visibleInvLimit, setVisibleInvLimit] = useState(20);
  const [vaults, setVaults] = useState<any[]>([]);
  const [allTransactions, setAllTransactions] = useState<Transaction[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [recentSales, setRecentSales] = useState<Sale[]>([]);
  const [b2bOrders, setB2bOrders] = useState<any[]>([]);
  const [allMaintenanceOrders, setAllMaintenanceOrders] = useState<any[]>([]);
  const [storeEmployees, setStoreEmployees] = useState<any[]>([]);
  const [selectedEmployeeFilter, setSelectedEmployeeFilter] = useState<string>('ALL');

  // Drawer and Modal States
  const [isFinancialDrawerOpen, setIsFinancialDrawerOpen] = useState(false);
  const [activeModal, setActiveModal] = useState<'balance' | 'maintenance' | 'sale' | 'purchase' | 'debts' | 'expense' | 'sims' | 'commissions' | null>(null);
  const [dashboardShortcuts, setDashboardShortcuts] = useState<string[]>(['sale', 'maintenance', 'balance', 'inventory']);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [isStatsLoading, setIsStatsLoading] = useState(true);
  const [statsError, setStatsError] = useState(false);
  
  // 🌟 نظام التبويب المزدوج (Two-Tab Layout): العمليات ونقاط البيع vs الإدارة والمؤشرات
  const [dashboardActiveTab, setDashboardActiveTab] = useState<'operations' | 'management'>('operations');
  const [isB2bBannerCollapsed, setIsB2bBannerCollapsed] = useState(false);

  // 🌟 محاور النظام المتقدمة (Axes 2, 3, 4 Modals & States)
  const [isMultiCurrencyDeskModalOpen, setIsMultiCurrencyDeskModalOpen] = useState(false);
  const [isUsedInspectionModalOpen, setIsUsedInspectionModalOpen] = useState(false);
  const [isTechnicianCustodyModalOpen, setIsTechnicianCustodyModalOpen] = useState(false);
  const [isLinkageAlertsModalOpen, setIsLinkageAlertsModalOpen] = useState(false);
  const [isDynamicPresenceModalOpen, setIsDynamicPresenceModalOpen] = useState(false);
  const [isVipModalOpen, setIsVipModalOpen] = useState(false);
  const [cashDesks, setCashDesks] = useState<MultiCurrencyCashDesk[]>([]);

  // Subscribe to Multi-Currency Cash Desks
  useEffect(() => {
    if (!profile?.ownerId) return;
    const unsub = subscribeToMultiCurrencyDesks(profile.ownerId, (desks) => {
      setCashDesks(desks);
    });
    return () => unsub();
  }, [profile?.ownerId]);

  // Statement & Report Modal States
  const [statementModalType, setStatementModalType] = useState<'customer' | 'supplier' | null>(null);
  const [statementFilter, setStatementFilter] = useState<'purchases' | 'returns' | 'totals' | 'payments' | null>('totals');
  const [allCustomers, setAllCustomers] = useState<any[]>([]);
  const [allSuppliers, setAllSuppliers] = useState<any[]>([]);
  const [selectedEntityId, setSelectedEntityId] = useState<string>('');
  const [statementResults, setStatementResults] = useState<any[]>([]);
  const [statementTotals, setStatementTotals] = useState({ totalPurchases: 0, totalReturns: 0, totalPayments: 0, finalDebt: 0 });
  const [loadingStatement, setLoadingStatement] = useState(false);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [isSavingStatement, setIsSavingStatement] = useState(false);
  const [saveSuccessMessage, setSaveSuccessMessage] = useState<string | null>(null);

  // Load Store Employees for Owner Filter & Staff Isolation (كل محل تظهر له حق موظفيه فقط)
  useEffect(() => {
    const effectiveOwnerId = profile?.ownerId || profile?.shopId || profile?.uid;
    if (!effectiveOwnerId) return;

    const userShopId = profile?.shopId || profile?.storeId;
    const qUsers = (profile?.role !== 'owner' && profile?.role !== 'superadmin' && userShopId)
      ? query(collection(db, 'users'), where('ownerId', '==', effectiveOwnerId), where('shopId', '==', userShopId))
      : query(collection(db, 'users'), where('ownerId', '==', effectiveOwnerId));

    const unsub = onSnapshot(qUsers, (snap) => {
      const emps = snap.docs.map(d => ({ id: d.id, ...d.data() })).filter((u: any) => {
        const role = (u.role || '').toLowerCase();
        return role !== 'customer' && role !== 'client' && role !== 'superadmin' && u.status !== 'deleted' && u.isDeleted !== true;
      });
      setStoreEmployees(emps);
    }, (err) => console.warn('Employees listener fallback:', err));
    return () => unsub();
  }, [profile?.ownerId, profile?.shopId, profile?.role, profile?.uid]);

  // Load Customers & Suppliers (Filtered by shop for tenant isolation)
  useEffect(() => {
    if (!profile?.ownerId) return;
    
    // Customers subscription
    const unsubCust = onSnapshot(
      query(collection(db, 'customers'), where('ownerId', '==', profile.ownerId)),
      (snapshot) => {
        let custs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        const userShopId = profile.shopId || profile.storeId;
        if (profile.role !== 'owner' && profile.role !== 'superadmin' && userShopId) {
          custs = custs.filter((c: any) => !c.shopId || c.shopId === userShopId || c.storeId === userShopId || c.store_id === userShopId);
        }
        setAllCustomers(custs);
      }
    );

    // Suppliers subscription
    const unsubSupp = onSnapshot(
      query(collection(db, 'suppliers'), where('ownerId', '==', profile.ownerId)),
      (snapshot) => {
        let sups = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        const userShopId = profile.shopId || profile.storeId;
        if (profile.role !== 'owner' && profile.role !== 'superadmin' && userShopId) {
          sups = sups.filter((s: any) => !s.shopId || s.shopId === userShopId || s.storeId === userShopId || s.store_id === userShopId);
        }
        setAllSuppliers(sups);
      }
    );

    return () => {
      unsubCust();
      unsubSupp();
    };
  }, [profile?.ownerId, profile?.role, profile?.shopId, profile?.storeId]);

  // Core Data Subscription (Sales, Transactions, Maintenance, Inventory, Vaults, B2B)
  useEffect(() => {
    if (!profile?.ownerId) return;

    if (!navigator.onLine) {
      // Offline fallback from local storage cache
      try {
        const cachedSales = localStorage.getItem(`jam_dash_sales_${profile.ownerId}`);
        const cachedTrans = localStorage.getItem(`jam_dash_trans_${profile.ownerId}`);
        const cachedOrders = localStorage.getItem(`jam_dash_orders_${profile.ownerId}`);
        const cachedInv = localStorage.getItem(`jam_dash_inventory_${profile.ownerId}`);
        const cachedVaults = localStorage.getItem(`jam_dash_vaults_${profile.ownerId}`);
        const cachedB2b = localStorage.getItem(`jam_dash_b2b_${profile.ownerId}`);
        const cachedMaintAll = localStorage.getItem(`jam_dash_maint_all_${profile.ownerId}`);

        if (cachedSales) setRecentSales(JSON.parse(cachedSales));
        if (cachedTrans) setTransactions(JSON.parse(cachedTrans));
        if (cachedOrders) setOrders(JSON.parse(cachedOrders));
        if (cachedInv) setInventory(JSON.parse(cachedInv));
        if (cachedVaults) setVaults(JSON.parse(cachedVaults));
        if (cachedB2b) setB2bOrders(JSON.parse(cachedB2b));
        if (cachedMaintAll) setAllMaintenanceOrders(JSON.parse(cachedMaintAll));
        setIsStatsLoading(false);
      } catch (e) {
        setIsStatsLoading(false);
      }
      return;
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayTimestamp = Timestamp.fromDate(today);

    // 1. Sales Subscription
    const salesQ = query(
      collection(db, 'sales'),
      where('ownerId', '==', profile.ownerId),
      where('createdAt', '>=', todayTimestamp),
      orderBy('createdAt', 'desc')
    );
    const unsubSales = onSnapshot(salesQ, (snapshot) => {
      let sales = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Sale));
      const userShopId = profile.shopId || profile.storeId;
      if (profile.role !== 'owner' && profile.role !== 'superadmin' && userShopId) {
        sales = sales.filter((s: any) => s.shopId === userShopId || s.storeId === userShopId || s.store_id === userShopId);
      }
      setRecentSales(sales);
      setIsStatsLoading(false);
    }, (err) => {
      console.warn('Sales subscription fallback:', err);
      setIsStatsLoading(false);
    });

    // 2. Transactions Subscription
    const transQ = query(
      collection(db, 'transactions'),
      where('ownerId', '==', profile.ownerId),
      orderBy('createdAt', 'desc'),
      limit(150)
    );
    const unsubTrans = onSnapshot(transQ, (snapshot) => {
      let trans = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Transaction));
      const userShopId = profile.shopId || profile.storeId;
      if (profile.role !== 'owner' && profile.role !== 'superadmin' && userShopId) {
        trans = trans.filter((t: any) => t.shopId === userShopId || t.storeId === userShopId || t.store_id === userShopId);
      }
      setAllTransactions(trans);
      setTransactions(trans.filter(t => {
        if (!t.createdAt) return false;
        const d = (t.createdAt as any).toDate ? (t.createdAt as any).toDate() : new Date(t.createdAt as any);
        return d >= today;
      }));
    }, (err) => console.warn('Transactions subscription fallback:', err));

    // 3. Maintenance Orders Subscription
    const maintQ = query(
      collection(db, 'maintenanceOrders'),
      where('ownerId', '==', profile.ownerId),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    const unsubMaint = onSnapshot(maintQ, (snapshot) => {
      let maintList = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as MaintenanceOrder));
      const userShopId = profile.shopId || profile.storeId;
      if (profile.role !== 'owner' && profile.role !== 'superadmin' && userShopId) {
        maintList = maintList.filter((m: any) => m.shopId === userShopId || m.storeId === userShopId || m.store_id === userShopId);
      }
      setAllMaintenanceOrders(maintList);
      setOrders(maintList.filter(m => m.status !== 'delivered'));
    }, (err) => console.warn('Maintenance subscription fallback:', err));

    // 4. Inventory Subscription
    const invQ = query(
      collection(db, 'inventory'),
      where('ownerId', '==', profile.ownerId),
      limit(visibleInvLimit)
    );
    const unsubInv = onSnapshot(invQ, (snapshot) => {
      let invList = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as InventoryItem));
      const userShopId = profile.shopId || profile.storeId;
      if (profile.role !== 'owner' && profile.role !== 'superadmin' && userShopId) {
        invList = invList.filter((i: any) => i.shopId === userShopId || i.storeId === userShopId || i.store_id === userShopId);
      }
      setInventory(invList);
    }, (err) => console.warn('Inventory subscription fallback:', err));

    // 5. Vaults / Cash Boxes Subscription
    const sId = profile.storeId || profile.ownerId || 'main_store';
    const qVaults = query(collection(db, 'stores', sId, 'vaults'));
    const unsubVaults = onSnapshot(qVaults, (snap) => {
      const vList = snap.docs.map(doc => {
        const d = doc.data();
        return {
          id: doc.id,
          name: d.name || 'الصندوق الرئيسي',
          type: d.type || 'cash',
          currency: d.currency || 'YER',
          balance: parseFloat(d.balance) || 0
        };
      });
      setVaults(vList);
    }, (err) => console.warn('Vaults subscription fallback:', err));

    // 6. B2B / Market Orders Subscription
    const b2bQ = query(
      collection(db, 'orders'),
      where('store_id', '==', sId)
    );
    const unsubB2b = onSnapshot(b2bQ, (snapshot) => {
      const ordersList = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setB2bOrders(ordersList);
    }, (err) => console.warn('B2B subscription fallback:', err));

    return () => {
      unsubSales();
      unsubTrans();
      unsubMaint();
      unsubInv();
      unsubVaults();
      unsubB2b();
    };
  }, [profile?.ownerId, profile?.role, profile?.shopId, profile?.storeId, visibleInvLimit]);

  // Employee Isolation vs Owner Full View filtering
  // If current user is employee: automatically isolate to his own operations
  // If current user is owner: filter by selectedEmployeeFilter ('ALL' or specific employee uid)
  const activeEmployeeTargetId = !isUserAdminOrOwner
    ? (profile?.uid || '')
    : (selectedEmployeeFilter !== 'ALL' ? selectedEmployeeFilter : null);

  const selectedEmployeeObj = storeEmployees.find(e => (e.id === activeEmployeeTargetId || e.uid === activeEmployeeTargetId));
  const selectedEmployeeName = selectedEmployeeObj?.name || selectedEmployeeObj?.displayName || '';

  // Filtered datasets based on employee isolation
  const displaySales = useMemo(() => {
    if (!activeEmployeeTargetId) return recentSales;
    return recentSales.filter(s => 
      s.userId === activeEmployeeTargetId || 
      (s as any).employeeId === activeEmployeeTargetId || 
      (s as any).cashierId === activeEmployeeTargetId ||
      (s as any).createdBy === activeEmployeeTargetId
    );
  }, [recentSales, activeEmployeeTargetId]);

  const displayTransactions = useMemo(() => {
    if (!activeEmployeeTargetId) return transactions;
    return transactions.filter(t => 
      t.userId === activeEmployeeTargetId || 
      (t as any).employeeId === activeEmployeeTargetId || 
      (t as any).operatorEmail === selectedEmployeeObj?.email
    );
  }, [transactions, activeEmployeeTargetId, selectedEmployeeObj]);

  const displayMaintenance = useMemo(() => {
    if (!activeEmployeeTargetId) return allMaintenanceOrders;
    return allMaintenanceOrders.filter(m => 
      m.technicianId === activeEmployeeTargetId || 
      (m as any).assignedTo === activeEmployeeTargetId ||
      (m as any).employeeId === activeEmployeeTargetId
    );
  }, [allMaintenanceOrders, activeEmployeeTargetId]);

  // Compute Unified Metrics
  const unifiedStats = useMemo(() => {
    const totalSalesSum = displaySales.reduce((sum, s) => sum + (Number(s.total) || 0), 0);
    const cashSalesSum = displaySales.filter(s => s.paymentMethod === 'cash' || !s.paymentMethod).reduce((sum, s) => sum + (Number(s.total) || 0), 0);
    const debtSalesSum = displaySales.filter(s => s.paymentMethod === 'debt').reduce((sum, s) => sum + (Number(s.total) || 0), 0);
    const transferSalesSum = displaySales.filter(s => s.paymentMethod === 'transfer' || s.paymentMethod === 'bank').reduce((sum, s) => sum + (Number(s.total) || 0), 0);
    const marketSalesSum = b2bOrders.reduce((sum, o) => sum + (Number(o.total || o.totalAmount) || 0), 0);

    const totalProfitSum = displaySales.reduce((sum, s) => {
      if (s.profit !== undefined) return sum + s.profit;
      const cost = (s.items || []).reduce((acc, i) => acc + ((i.cost || 0) * (i.quantity || 1)), 0);
      return sum + Math.max(0, s.total - cost);
    }, 0);

    const marginPercent = totalSalesSum > 0 ? (totalProfitSum / totalSalesSum) * 100 : 0;

    const outgoingsSum = displayTransactions
      .filter(t => t.type === 'expense' || t.category === 'purchase' || t.category?.includes('مصروف'))
      .reduce((sum, t) => sum + (Number(t.amount) || 0), 0);

    const adjustmentsSum = allTransactions
      .filter(t => t.category?.includes('تسوية') || t.description?.includes('تسوية'))
      .reduce((sum, t) => sum + (Number(t.amount) || 0), 0);

    const totalCashInBoxes = vaults
      .filter(v => v.type === 'cash')
      .reduce((sum, v) => sum + (parseFloat(v.balance) || 0), 0);

    const totalBankBalance = vaults
      .filter(v => v.type === 'bank')
      .reduce((sum, v) => sum + (parseFloat(v.balance) || 0), 0);

    return {
      overallSales: totalSalesSum,
      cashSales: cashSalesSum,
      debtSales: debtSalesSum,
      transferSales: transferSalesSum,
      marketSales: marketSalesSum,
      totalProfit: totalProfitSum,
      marginPercent,
      outgoings: outgoingsSum,
      adjustments: adjustmentsSum,
      totalCashInBoxes,
      totalBankBalance
    };
  }, [displaySales, displayTransactions, b2bOrders, allTransactions, vaults]);

  // Weekly Sales Chart Data Simulation
  const chartData = [
    { name: 'السبت', sales: Math.round(unifiedStats.overallSales * 0.7) + 300, profit: Math.round(unifiedStats.totalProfit * 0.7) + 50 },
    { name: 'الأحد', sales: Math.round(unifiedStats.overallSales * 0.85) + 420, profit: Math.round(unifiedStats.totalProfit * 0.85) + 80 },
    { name: 'الاثنين', sales: Math.round(unifiedStats.overallSales * 0.6) + 210, profit: Math.round(unifiedStats.totalProfit * 0.6) + 40 },
    { name: 'الثلاثاء', sales: Math.round(unifiedStats.overallSales * 0.95) + 550, profit: Math.round(unifiedStats.totalProfit * 0.95) + 110 },
    { name: 'الأربعاء', sales: Math.round(unifiedStats.overallSales * 0.8) + 390, profit: Math.round(unifiedStats.totalProfit * 0.8) + 75 },
    { name: 'الخميس', sales: Math.round(unifiedStats.overallSales * 1.1) + 680, profit: Math.round(unifiedStats.totalProfit * 1.1) + 140 },
    { name: 'الجمعة (اليوم)', sales: unifiedStats.overallSales || 500, profit: unifiedStats.totalProfit || 100 },
  ];

  // State for Daily Shift Close Modal
  const [isShiftModalOpen, setIsShiftModalOpen] = useState(false);

  // 🔒 صلاحية رؤية عدد العمليات على الأزرار في لوحة التحكم محصورة بمالك المشروع أو ملاك المحلات فقط
  const canSeeButtonOpCounts = useMemo(
    () => canUserSeeButtonOperationCounts(profile, '/dashboard'),
    [profile]
  );

  const [buttonOpsMap, setButtonOpsMap] = useState<Record<string, number>>(() =>
    getButtonOperationCountsMap(profile)
  );

  useEffect(() => {
    const syncOps = () => setButtonOpsMap(getButtonOperationCountsMap(profile));
    window.addEventListener('jam:button-ops-updated', syncOps);
    return () => window.removeEventListener('jam:button-ops-updated', syncOps);
  }, [profile]);

  const handleTriggerDashboardInstantModal = (modalAction: DashboardInstantModalAction) => {
    switch (modalAction) {
      case 'sale':
        setActiveModal('sale');
        break;
      case 'purchase':
        setActiveModal('purchase');
        break;
      case 'expense':
        setActiveModal('expense');
        break;
      case 'debts':
        setActiveModal('debts');
        break;
      case 'balance':
        setActiveModal('balance');
        break;
      case 'maintenance':
        setActiveModal('maintenance');
        break;
      case 'sims':
        setActiveModal('sims');
        break;
      case 'commissions':
        setActiveModal('commissions');
        break;
      case 'customer_statement':
        setStatementModalType('customer');
        setStatementFilter('totals');
        setSelectedEntityId('');
        setStatementResults([]);
        break;
      case 'supplier_statement':
        setStatementModalType('supplier');
        setStatementFilter('totals');
        setSelectedEntityId('');
        setStatementResults([]);
        break;
      case 'shift_reconciliation':
        setIsShiftModalOpen(true);
        break;
      case 'used_inspection':
        setIsUsedInspectionModalOpen(true);
        break;
      case 'tech_custody':
        setIsTechnicianCustodyModalOpen(true);
        break;
      default:
        break;
    }
  };

  useEffect(() => {
    try {
      const pending = sessionStorage.getItem('jam_pending_dashboard_modal') as DashboardInstantModalAction | null;
      if (pending) {
        sessionStorage.removeItem('jam_pending_dashboard_modal');
        handleTriggerDashboardInstantModal(pending);
      }
    } catch (_) {}

    const onInstantModalEvent = (e: Event) => {
      const modal = (e as CustomEvent)?.detail?.modal as DashboardInstantModalAction | undefined;
      if (modal) {
        handleTriggerDashboardInstantModal(modal);
      }
    };
    window.addEventListener('jam:open-dashboard-instant-modal', onInstantModalEvent);
    return () => window.removeEventListener('jam:open-dashboard-instant-modal', onInstantModalEvent);
  }, []);

  const liveCountsMap = useMemo<Record<string, number>>(() => {
    const expenseCount = displayTransactions.filter((t) => t.type === 'expense').length;
    const voucherCount = displayTransactions.filter((t) => t.type === 'income').length;
    return {
      quick_sale: displaySales.length,
      sales_pos: displaySales.length,
      quick_purchase: displayTransactions.filter((t) => (t.category || '').includes('شراء')).length,
      modal_expense: expenseCount,
      expenses: expenseCount,
      modal_voucher: voucherCount,
      quick_debts: allCustomers.filter((c) => Number(c.debt) > 0).length,
      quick_cust_stmt: allCustomers.length,
      customers: allCustomers.length,
      quick_supp_stmt: allSuppliers.length,
      suppliers: allSuppliers.length,
      quick_maintenance: displayMaintenance.length,
      maintenance: displayMaintenance.length,
      inventory: inventory.length,
      market: b2bOrders.length,
      orders: orders.length
    };
  }, [
    displaySales.length,
    displayTransactions,
    allCustomers,
    allSuppliers.length,
    displayMaintenance.length,
    inventory.length,
    b2bOrders.length,
    orders.length
  ]);

  // Manual End-of-Day Clearance / Shift Close
  const handleOpenEOD = () => {
    setIsShiftModalOpen(true);
  };

  const handleConfirmShiftClose = async (report: ShiftCloseReport) => {
    if (!profile) return;
    const targetOwnerId = profile.ownerId || profile.uid;
    try {
      setIsStatsLoading(true);
      await addDoc(collection(db, 'shiftCloses'), {
        ...report,
        ownerId: targetOwnerId,
        createdAt: serverTimestamp()
      });

      const variance = Number(report.difference) || 0;
      const actualCashInDrawer = Math.max(0, Number(report.actualCash) || 0);

      // تسجيل فرق الجرد الفعلي فقط (فائض أو عجز) دون تصفير الصندوق قسرياً
      if (variance !== 0) {
        await addDoc(collection(db, 'transactions'), {
          ownerId: targetOwnerId,
          type: variance > 0 ? 'income' : 'expense',
          amount: Math.abs(variance),
          category: 'تسوية الفروقات المالي',
          description: `${variance > 0 ? 'فائض' : 'عجز'} جرد إقفال الوردية (${report.shiftType}) بواسطة ${report.closedByName}`,
          boxId: 'CASH_BOX',
          createdAt: serverTimestamp()
        });
      }

      const customRef = doc(db, 'stores', targetOwnerId, 'customBoxes', 'CASH_BOX');
      await setDoc(customRef, {
        id: 'CASH_BOX',
        boxName: 'صندوق النقد الرئيسي (الكاش)',
        type: 'cash',
        balance: actualCashInDrawer,
        ownerId: targetOwnerId,
        updatedAt: serverTimestamp()
      }, { merge: true });
    } catch (err: any) {
      console.error('Shift close error:', err);
    } finally {
      setIsStatsLoading(false);
    }
  };

  const handlePrintStatement = () => {
    if (!selectedEntityId) return;
    const entity = statementModalType === 'customer' 
      ? allCustomers.find(c => c.id === selectedEntityId) 
      : allSuppliers.find(s => s.id === selectedEntityId);
    if (!entity) return;

    const todayStr = new Date().toLocaleDateString('ar-YE');
    const timeStr = new Date().toLocaleTimeString('ar-YE');
    const currentDebt = Number(entity?.debt) || 0;

    // Filter relevant transactions for this entity if any
    const entityTrans = allTransactions.filter(t => {
      const matchEntity = statementModalType === 'customer'
        ? (t.customerId === selectedEntityId || (t as any).customer_id === selectedEntityId || t.customerName === entity.name)
        : (t.supplierId === selectedEntityId || (t as any).supplier_id === selectedEntityId || t.supplierName === entity.name);
      
      if (!matchEntity) return false;
      if (!t.createdAt) return true;
      const d = (t.createdAt as any).toDate ? (t.createdAt as any).toDate() : new Date(t.createdAt as any);
      if (dateFrom && d < new Date(dateFrom)) return false;
      if (dateTo && d > new Date(dateTo + 'T23:59:59')) return false;
      return true;
    });

    const pageCss = `
      @page {
        size: A4 portrait;
        margin: 10mm;
      }
      @media print {
        body {
          visibility: hidden !important;
          margin: 0 !important;
          padding: 0 !important;
          background: #ffffff !important;
          color: #000000 !important;
        }
        #printableArea, #printableArea * {
          visibility: visible !important;
        }
        #printableArea {
          position: absolute !important;
          left: 0 !important;
          top: 0 !important;
          width: 100% !important;
          margin: 0 !important;
          padding: 16px !important;
          background: #ffffff !important;
          color: #000000 !important;
        }
        .no-print, aside, header, footer, button, nav, .sidebar, [role="dialog"], .fixed {
          display: none !important;
        }
      }
    `;

    const titleText = statementModalType === 'customer' ? 'كشف حساب عميل تفصيلي' : 'كشف حساب مورد تفصيلي';

    const contentHtml = `
      <div style="font-family: 'Cairo', 'Tajawal', sans-serif; direction: rtl; max-width: 800px; margin: 0 auto; padding: 15px; color: #000000; background: #ffffff;">
        <div style="border-bottom: 2px solid #0f172a; padding-bottom: 12px; margin-bottom: 15px; display: flex; justify-content: space-between; align-items: flex-start;">
          <div>
            <h1 style="font-size: 22px; font-weight: 900; margin: 0 0 4px 0; color: #0f172a;">JAM SYSTEM PRO</h1>
            <p style="font-size: 14px; font-weight: bold; margin: 0; color: #475569;">${titleText}</p>
          </div>
          <div style="text-align: left; font-size: 11px; color: #475569; line-height: 1.5;">
            <div>تاريخ الإصدار: <b>${todayStr}</b></div>
            <div>الوقت: <b>${timeStr}</b></div>
            <div>نطاق التاريخ: <b>${dateFrom || 'البداية'} &larr; ${dateTo || 'الآن'}</b></div>
          </div>
        </div>

        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px 16px; margin-bottom: 15px; display: flex; justify-content: space-between; align-items: center;">
          <div>
            <div style="font-size: 15px; font-weight: 900; color: #0f172a;">الاسم: ${entity.name}</div>
            <div style="font-size: 12px; color: #64748b; margin-top: 2px;">الهاتف: ${entity.phone || 'غير مسجل'}</div>
          </div>
          <div style="text-align: left;">
            <div style="font-size: 11px; color: #64748b; font-weight: bold;">صافي الرصيد الحالي</div>
            <div style="font-size: 18px; font-weight: 900; color: ${currentDebt > 0 ? '#b91c1c' : '#15803d'};">
              ${currentDebt.toLocaleString()} YER
            </div>
          </div>
        </div>

        <table style="width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 11px;">
          <thead>
            <tr style="background-color: #f1f5f9; border-bottom: 2px solid #cbd5e1;">
              <th style="padding: 8px 10px; text-align: right; font-weight: 900;">التاريخ</th>
              <th style="padding: 8px 10px; text-align: right; font-weight: 900;">البيان / نوع الحركة</th>
              <th style="padding: 8px 10px; text-align: left; font-weight: 900;">المبلغ (YER)</th>
              <th style="padding: 8px 10px; text-align: center; font-weight: 900;">طريقة السداد</th>
            </tr>
          </thead>
          <tbody>
            ${entityTrans.length === 0 ? `
              <tr>
                <td colspan="4" style="padding: 20px; text-align: center; color: #64748b; font-weight: bold; border-bottom: 1px solid #e2e8f0;">
                  لا توجد حركات تفصيلية سابقة مسجلة في هذا النطاق الزمني.
                </td>
              </tr>
            ` : entityTrans.map((tx: any) => {
              const d = tx.createdAt ? ((tx.createdAt as any).toDate ? (tx.createdAt as any).toDate() : new Date(tx.createdAt)) : new Date();
              return `
                <tr style="border-bottom: 1px solid #e2e8f0;">
                  <td style="padding: 8px 10px;">${d.toLocaleDateString('ar-YE')}</td>
                  <td style="padding: 8px 10px; font-weight: bold;">${tx.description || (tx.type === 'income' ? 'سداد / قبض' : 'مسحوبات / مشتريات')}</td>
                  <td style="padding: 8px 10px; text-align: left; font-weight: bold; font-family: monospace;">${(tx.amount || 0).toLocaleString()}</td>
                  <td style="padding: 8px 10px; text-align: center;">${tx.paymentMethod === 'cash' ? 'نقداً' : tx.paymentMethod === 'debt' ? 'آجل' : 'بنكي'}</td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>

        <div style="margin-top: 30px; border-top: 1px solid #e2e8f0; padding-top: 15px; display: flex; justify-content: space-between; font-size: 11px; color: #475569;">
          <div style="text-align: center; width: 180px;">
            <div>توقيع وختم المحاسب</div>
            <div style="margin-top: 40px; border-bottom: 1px dashed #94a3b8;"></div>
          </div>
          <div style="text-align: center; width: 180px;">
            <div>توقيع المستلم / العميل</div>
            <div style="margin-top: 40px; border-bottom: 1px dashed #94a3b8;"></div>
          </div>
        </div>

        <div style="text-align: center; margin-top: 30px; font-size: 10px; color: #94a3b8; border-top: 1px solid #f1f5f9; padding-top: 8px;">
          نظام JAM System Pro لإدارة المنشآت التجارية | العصر الحديث للأنظمة المحاسبية (MEAS) (772315106)
        </div>
      </div>
    `;

    // Inject into printableArea
    let printArea = document.getElementById('printableArea');
    if (!printArea) {
      printArea = document.createElement('div');
      printArea.id = 'printableArea';
      printArea.className = 'printableArea';
      document.body.appendChild(printArea);
    }
    printArea.innerHTML = `
      <style>${pageCss}</style>
      ${contentHtml}
    `;

    // Hidden iframe setup
    let iframe = document.getElementById('jam-print-iframe') as HTMLIFrameElement;
    if (!iframe) {
      iframe = document.createElement('iframe');
      iframe.id = 'jam-print-iframe';
      iframe.style.position = 'fixed';
      iframe.style.left = '-9999px';
      iframe.style.top = '0';
      iframe.style.width = '800px';
      iframe.style.height = '1000px';
      iframe.style.border = 'none';
      iframe.style.opacity = '0.01';
      iframe.style.zIndex = '-999';
      document.body.appendChild(iframe);
    }

    const fullHtml = `
      <!DOCTYPE html>
      <html lang="ar" dir="rtl">
        <head>
          <meta charset="utf-8">
          <title>${titleText} - ${entity.name}</title>
          <style>
            @import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;900&family=Tajawal:wght@400;700;900&display=swap');
            ${pageCss}
            body {
              visibility: visible !important;
              margin: 0;
              padding: 15px;
              background: #ffffff;
              color: #000000;
              direction: rtl;
            }
            .no-print { display: none !important; }
          </style>
        </head>
        <body>
          <div id="printableArea">
            ${contentHtml}
          </div>
        </body>
      </html>
    `;

    const iframeDoc = iframe.contentWindow?.document || iframe.contentDocument;
    if (iframeDoc) {
      iframeDoc.open();
      iframeDoc.write(fullHtml);
      iframeDoc.close();
    }

    const isAndroidOrApp = typeof window !== 'undefined' && 
      (navigator.userAgent.includes('Android') || (window as any).Capacitor?.isNativePlatform?.() || !!(window as any).Android);

    if (isAndroidOrApp) {
      setTimeout(() => {
        window.focus();
        window.print();
      }, 150);
    } else {
      setTimeout(() => {
        try {
          if (iframe.contentWindow) {
            iframe.contentWindow.focus();
            iframe.contentWindow.print();
          } else {
            window.focus();
            window.print();
          }
        } catch (e) {
          console.warn('Iframe print failed, falling back to window.print():', e);
          window.focus();
          window.print();
        }
      }, 200);
    }
  };

  const businessType = profile?.businessType || 'mobiles';
  const labels = BUSINESS_LABELS[businessType as keyof typeof BUSINESS_LABELS] || BUSINESS_LABELS.mobiles;

  return (
    <div 
      id="dashboard-root-view"
      className="space-y-2.5 sm:space-y-3 animate-fade-in pb-10 text-right min-h-screen bg-slate-50/70 dark:bg-slate-950 font-sans text-slate-900 dark:text-slate-100" 
      dir="rtl"
    >
      {/* 1. Header Bar: Daylight Top Control Deck */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-2.5 sm:p-3 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        
        {/* Left Side: Store Brand */}
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-500 to-amber-600 text-white flex items-center justify-center font-black text-lg shadow-md shadow-amber-500/20 shrink-0">
            ⚡
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight">
                {(profile?.shopName || 'لوحة تحكم المتجر').replace(/\s*\([^)]*(مالك|عام|جملة|تجزئة|موظف|فني|محلي|مدمج|صاحب)[^)]*\)/gi, '').trim()}
              </h1>
              {!isOnline && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-800 flex items-center gap-1">
                  <WifiOff size={11} /> محلي (أوفلاين)
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Right Side: Employee Isolation Selector & Grand Breakdown Drawer Button */}
        <div className="flex items-center gap-2 flex-wrap justify-start lg:justify-end">
          
          {/* Employee Filter / Isolation Badge (يظهر للمالك والمدير فقط ويقتصر على موظفي المحل) */}
          <EmployeeFilterSelector
            profile={profile}
            employees={storeEmployees}
            selectedEmployeeId={selectedEmployeeFilter}
            onSelectEmployee={setSelectedEmployeeFilter}
            isOwnerOrManager={isUserAdminOrOwner}
          />

          {/* Prominent Button: Grand Breakdown Drawer */}
          <button
            id="btn-open-grand-drawer"
            onClick={() => setIsFinancialDrawerOpen(true)}
            className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-indigo-700 hover:from-indigo-700 hover:to-indigo-800 text-white font-black text-xs shadow-md shadow-indigo-500/20 flex items-center gap-1.5 transition-transform active:scale-95 cursor-pointer"
          >
            <BarChart3 size={15} />
            <span>📊 درج الإجماليات الشامل</span>
          </button>

          {/* 🟢 باركود الحضور اللحظي للمحل (مخصص للمالك والمشرفين ومحجوب تماماً عن العمال) */}
          {isUserAdminOrOwner && (
            <button
              id="btn-open-dynamic-presence"
              onClick={() => setIsDynamicPresenceModalOpen(true)}
              className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-xs shadow-md shadow-emerald-500/25 flex items-center gap-1.5 transition-transform active:scale-95 cursor-pointer border border-emerald-400/40"
              title="عرض باركود الحضور اللحظي المتغير (Rolling OTP) لمسحه بواسطة عمال المحل"
            >
              <QrCode size={16} className="text-emerald-300 animate-pulse" />
              <span>🟢 باركود الحضور اللحظي للمحل</span>
            </button>
          )}

          <MiniPendingOperationsWidget profile={profile} />
        </div>
      </div>

      {/* 🧭 المرحلة 5: محورَا العمل داخل Jam Store (القسم المحاسبي ERP & POS + قسم السوق والربط B2B Hub) */}
      <JamWorkspaceDualHub
        profile={profile}
        counts={{
          sales: displaySales.length,
          inventory: inventory.length,
          maintenance: orders.length,
          customers: allCustomers.length,
          employees: storeEmployees.length,
          b2bOrders: b2bOrders.length
        }}
      />

      {/* 🌟 شريط التبويب المزدوج (Two-Tab Switcher Deck) */}
      <div className="flex items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-1.5 shadow-sm">
        <div className="flex items-center gap-1.5 w-full sm:w-auto">
          {/* Tab 1: Operations */}
          <button
            type="button"
            id="tab-btn-operations"
            onClick={() => setDashboardActiveTab('operations')}
            className={`flex-1 sm:flex-initial px-4 py-2 rounded-xl font-black text-xs sm:text-sm flex items-center justify-center gap-2 transition-all cursor-pointer ${
              dashboardActiveTab === 'operations'
                ? 'bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 shadow-md shadow-amber-500/20'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Zap size={15} className={dashboardActiveTab === 'operations' ? 'text-slate-950' : 'text-amber-500'} />
            <span>⚡ تبويب العمليات ونقاط البيع السريعة</span>
            {canSeeButtonOpCounts && (
              <span className={`text-[10px] px-1.5 py-0.5 rounded-md font-mono tabular-nums ${
                dashboardActiveTab === 'operations' ? 'bg-black/20 text-slate-950 font-black' : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
              }`}>
                {displaySales.length}
              </span>
            )}
          </button>

          {/* Tab 2: Management */}
          <button
            type="button"
            id="tab-btn-management"
            onClick={() => setDashboardActiveTab('management')}
            className={`flex-1 sm:flex-initial px-4 py-2 rounded-xl font-black text-xs sm:text-sm flex items-center justify-center gap-2 transition-all cursor-pointer ${
              dashboardActiveTab === 'management'
                ? 'bg-gradient-to-r from-indigo-600 to-indigo-700 text-white shadow-md shadow-indigo-500/20'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <BarChart3 size={15} className={dashboardActiveTab === 'management' ? 'text-white' : 'text-indigo-500'} />
            <span>📊 تبويب الإدارة والمؤشرات المالية</span>
            <span className={`text-[10px] px-1.5 py-0.5 rounded-md font-mono ${
              dashboardActiveTab === 'management' ? 'bg-white/20 text-white font-black' : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
            }`}>
              PRO
            </span>
          </button>
        </div>

        <div className="hidden md:flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-bold px-2">
          <span>وضع العرض:</span>
          <span className="font-mono text-emerald-600 dark:text-emerald-400 font-black">
            {dashboardActiveTab === 'operations' ? 'كاشير وعمليات سريعة' : 'رقابة ومؤشرات شاملة'}
          </span>
        </div>
      </div>

      {/* 📢 شريط إخباري وإعلانات تجار B2B هادئ وقابل للطي (Collapsible B2B News & Linkage Banner) */}
      <div className="bg-gradient-to-r from-slate-900 via-amber-950/40 to-slate-900 border border-amber-500/25 rounded-2xl px-3 py-2 text-white shadow-sm flex items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <span className="p-1.5 rounded-xl bg-amber-500 text-slate-950 font-black text-[10px] flex items-center gap-1 shrink-0 shadow-sm">
            <Megaphone size={13} />
            <span>عروض B2B</span>
          </span>
          {!isB2bBannerCollapsed ? (
            <div className="flex items-center gap-2 truncate">
              <span className="text-amber-300 font-bold text-xs">شبكة الموردين وتخفيضات الجملة:</span>
              <span className="text-slate-300 text-xs truncate">
                تصفح أحدث عروض شاشات وقطع غيار الهواتف والإلكترونيات بأسعار الجملة المباشرة من كبار الموردين.
              </span>
            </div>
          ) : (
            <span className="text-slate-400 text-[11px]">شريط عروض وتخفيضات التجار مدمج (انقر للتوسيع)</span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setIsLinkageAlertsModalOpen(true)}
            className="px-2.5 py-1 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 rounded-xl text-[11px] font-bold transition-all cursor-pointer"
          >
            تصفح العروض ⚡
          </button>
          <button
            type="button"
            onClick={() => setIsB2bBannerCollapsed(!isB2bBannerCollapsed)}
            className="p-1 text-slate-400 hover:text-white rounded-lg transition-colors cursor-pointer"
            title={isB2bBannerCollapsed ? 'توسيع الشريط' : 'طي الشريط'}
          >
            {isB2bBannerCollapsed ? <ChevronDown size={15} /> : <ChevronUp size={15} />}
          </button>
        </div>
      </div>

      {/* تم إخفاء الاختصارات الـ 6 العلوية داخل لوحة التحكم وتخصيصها لبقية الصفحات فقط */}

      {/* 🌟 محتوى تبويب الإدارة: المحاور وصناديق العملات وكروت المؤشرات */}
      {dashboardActiveTab === 'management' && (
        <div className="space-y-3 animate-fade-in">
          {/* 🌟 لوحة محاور النظام المتطورة (Core System Axes Deck: 1, 2, 3, 4) */}
          <div className="bg-gradient-to-r from-slate-900 via-navy-950 to-slate-900 border border-gold-500/30 rounded-2xl p-3 sm:p-3.5 shadow-lg text-white">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-3 border-b border-white/10">
          <div className="flex items-center gap-3">
            <span className="p-2 rounded-2xl bg-gold-500/20 text-gold-400 border border-gold-500/30 font-black text-sm">
              👑 JAM CORE AXES
            </span>
            <div>
              <h2 className="text-sm sm:text-base font-black text-white flex items-center gap-2">
                <span>المحاور التشغيلية المعتمدة (العصر الحديث للأنظمة المحاسبية (MEAS))</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                  نشط 100%
                </span>
              </h2>
              <p className="text-[11px] text-slate-400 font-medium">
                فواتير هجينة • تتبع IMEI • صناديق العملات الثلاثة • أسعار الصرف الحية
              </p>
            </div>
          </div>

          {/* المحور الرابع: شريط أسعار الصرف الحية المباشر */}
          <div className="flex items-center gap-2">
            <LiveExchangeRateMiniWidget ownerId={profile?.ownerId || 'master'} isDark={true} />
          </div>
        </div>

        {/* الصف السفلي: أرصدة صناديق العملات الثلاثة + أزرار الاختصارات */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 pt-3">
          {/* صندوق الريال اليمني */}
          <div className="bg-black/30 border border-white/5 rounded-2xl p-3 flex items-center justify-between">
            <div className="text-right">
              <span className="text-[10px] text-slate-400 font-bold block">صندوق الريال اليمني (YER)</span>
              <span className="text-base font-black font-mono text-emerald-400">
                {(cashDesks.find(d => d.currency === 'YER')?.balance ?? 0).toLocaleString()} <span className="text-[10px]">ر.ي</span>
              </span>
            </div>
            <button
              type="button"
              onClick={() => setIsMultiCurrencyDeskModalOpen(true)}
              className="px-2.5 py-1 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 rounded-xl text-[10px] font-black transition-all cursor-pointer"
            >
              إدارة 💰
            </button>
          </div>

          {/* صندوق الريال السعودي */}
          <div className="bg-black/30 border border-white/5 rounded-2xl p-3 flex items-center justify-between">
            <div className="text-right">
              <span className="text-[10px] text-slate-400 font-bold block">صندوق الريال السعودي (SAR)</span>
              <span className="text-base font-black font-mono text-cyan-400">
                {(cashDesks.find(d => d.currency === 'SAR')?.balance ?? 0).toLocaleString()} <span className="text-[10px]">ر.س</span>
              </span>
            </div>
            <button
              type="button"
              onClick={() => setIsMultiCurrencyDeskModalOpen(true)}
              className="px-2.5 py-1 bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-500/40 rounded-xl text-[10px] font-black transition-all cursor-pointer"
            >
              إدارة 💰
            </button>
          </div>

          {/* صندوق الدولار الأمريكي */}
          <div className="bg-black/30 border border-white/5 rounded-2xl p-3 flex items-center justify-between">
            <div className="text-right">
              <span className="text-[10px] text-slate-400 font-bold block">صندوق الدولار الأمريكي (USD)</span>
              <span className="text-base font-black font-mono text-amber-400">
                {(cashDesks.find(d => d.currency === 'USD')?.balance ?? 0).toLocaleString()} <span className="text-[10px]">$</span>
              </span>
            </div>
            <button
              type="button"
              onClick={() => setIsMultiCurrencyDeskModalOpen(true)}
              className="px-2.5 py-1 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 rounded-xl text-[10px] font-black transition-all cursor-pointer"
            >
              إدارة 💰
            </button>
          </div>

          {/* أزرار العمليات السريعة للمحاور */}
          <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
            <button
              type="button"
              onClick={() => setIsUsedInspectionModalOpen(true)}
              className="flex-1 py-2 px-2 bg-gradient-to-r from-emerald-600/30 to-teal-600/30 hover:from-emerald-600/40 hover:to-teal-600/40 text-emerald-300 border border-emerald-500/40 rounded-2xl text-[11px] font-black flex items-center justify-center gap-1 transition-all cursor-pointer text-center"
              title="فحص وضمان جهاز مستعمل وإصدار عقد استلام وإخلاء مسؤولية"
            >
              <FileCheck size={13} />
              <span>فحص مستعمل</span>
            </button>
            <button
              type="button"
              onClick={() => setIsTechnicianCustodyModalOpen(true)}
              className="flex-1 py-2 px-2 bg-gradient-to-r from-purple-600/30 to-indigo-600/30 hover:from-purple-600/40 hover:to-indigo-600/40 text-purple-300 border border-purple-500/40 rounded-2xl text-[11px] font-black flex items-center justify-center gap-1 transition-all cursor-pointer text-center"
              title="إدارة عهد الفنيين وقطع الغيار"
            >
              <Wrench size={13} />
              <span>عهد الفنيين</span>
            </button>
            <button
              type="button"
              onClick={() => setIsShiftModalOpen(true)}
              className="flex-1 py-2 px-2 bg-gradient-to-r from-emerald-600/30 to-lime-600/30 hover:from-emerald-600/40 hover:to-lime-600/40 text-lime-300 border border-lime-500/40 rounded-2xl text-[11px] font-black flex items-center justify-center gap-1 transition-all cursor-pointer text-center shadow-sm"
              title="سند تسوية وإغلاق الدرج واليومية - كشف الفايدة والعجز"
            >
              <Coins size={13} />
              <span>الفايدة والعجز</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveModal('commissions')}
              className="flex-1 py-2 px-2 bg-gradient-to-r from-indigo-600/30 to-pink-600/30 hover:from-indigo-600/40 hover:to-pink-600/40 text-pink-300 border border-pink-500/40 rounded-2xl text-[11px] font-black flex items-center justify-center gap-1 transition-all cursor-pointer text-center shadow-sm"
              title="سند قيد وصرف العمولات الفوري"
            >
              <Gift size={13} />
              <span>العمولات</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/sales')}
              className="py-2 px-3 bg-gold-500 hover:bg-gold-400 text-slate-950 font-black rounded-2xl text-[11px] flex items-center justify-center gap-1 transition-all cursor-pointer shadow-md"
              title="فتح كاشير المبيعات ونقاط البيع"
            >
              <span>POS</span>
              <ArrowLeft size={13} />
            </button>
          </div>
        </div>
      </div>

      {/* 2. Top Summary KPI Cards (High Contrast Daylight Metrics) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        
        {/* Card 1: Today's Total Sales */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-3.5 sm:p-4 shadow-sm hover:shadow-md transition-shadow relative overflow-hidden group">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-black text-slate-600 dark:text-slate-400">
              إجمالي مبيعات اليوم ⚡
            </span>
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400 flex items-center justify-center font-bold">
              <ShoppingBasket size={18} />
            </div>
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-xl sm:text-2xl font-black font-mono text-emerald-600 dark:text-emerald-400">
              {unifiedStats.overallSales.toLocaleString()}
            </span>
            <span className="text-[11px] font-bold text-slate-400">ر.ي</span>
          </div>
          <div className="mt-2.5 flex items-center justify-between text-[10px] text-slate-500 pt-2 border-t border-slate-100 dark:border-slate-800">
            <span>نقد: <strong className="text-slate-800 dark:text-slate-200 font-mono">{unifiedStats.cashSales.toLocaleString()}</strong></span>
            <span>دين: <strong className="text-amber-600 dark:text-amber-400 font-mono">{unifiedStats.debtSales.toLocaleString()}</strong></span>
          </div>
        </div>

        {/* Card 2: Cash in Drawer / Hand */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-3.5 sm:p-4 shadow-sm hover:shadow-md transition-shadow relative overflow-hidden group">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-black text-slate-600 dark:text-slate-400">
              رصيد الكاش في الدرج 💵
            </span>
            <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/40 dark:text-amber-400 flex items-center justify-center font-bold">
              <Wallet size={18} />
            </div>
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-xl sm:text-2xl font-black font-mono text-amber-600 dark:text-amber-400">
              {unifiedStats.totalCashInBoxes.toLocaleString()}
            </span>
            <span className="text-[11px] font-bold text-slate-400">ر.ي</span>
          </div>
          {MultiTenantService.canViewFinancialReportsAndVaults(profile) ? (
            <div className="mt-2.5 flex items-center justify-between text-[10px] text-slate-500 pt-2 border-t border-slate-100 dark:border-slate-800">
              <span>البنوك: <strong className="text-indigo-600 dark:text-indigo-400 font-mono">{unifiedStats.totalBankBalance.toLocaleString()}</strong></span>
              <button 
                onClick={() => setIsFinancialDrawerOpen(true)}
                className="text-amber-600 dark:text-amber-400 font-black hover:underline"
              >
                تفصيل الخزينة ←
              </button>
            </div>
          ) : (
            <div className="mt-2.5 flex items-center justify-between text-[10px] text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
              <span>🔒 الخزائن الرئيسية محمية</span>
              <span>عهدة الموظف</span>
            </div>
          )}
        </div>

        {/* Card 3: Today's Net Profit (Protected by Store RBAC canViewCostPrice) or Completed Tasks (Employee View) */}
        {MultiTenantService.canViewCostPrice(profile) ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-3.5 sm:p-4 shadow-sm hover:shadow-md transition-shadow relative overflow-hidden group">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-black text-slate-600 dark:text-slate-400">
                صافي أرباح اليوم (الفايدة) 💸
              </span>
              <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/40 dark:text-indigo-400 flex items-center justify-center font-bold">
                <TrendingUp size={18} />
              </div>
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-xl sm:text-2xl font-black font-mono text-indigo-600 dark:text-indigo-400">
                {unifiedStats.totalProfit.toLocaleString()}
              </span>
              <span className="text-[11px] font-bold text-slate-400">ر.ي</span>
            </div>
            <div className="mt-2.5 flex items-center justify-between text-[10px] text-slate-500 pt-2 border-t border-slate-100 dark:border-slate-800">
              <span>الهامش: <strong className="text-indigo-600 font-mono">{unifiedStats.marginPercent.toFixed(1)}%</strong></span>
              <span className="text-emerald-600 font-bold">محسوب بالتكلفة ✓</span>
            </div>
          </div>
        ) : (
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-3.5 sm:p-4 shadow-sm hover:shadow-md transition-shadow relative overflow-hidden group">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-black text-slate-600 dark:text-slate-400">
                فواتيرك المنجزة اليوم 📋
              </span>
              <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/40 dark:text-indigo-400 flex items-center justify-center font-bold">
                <CheckCircle2 size={18} />
              </div>
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-xl sm:text-2xl font-black font-mono text-indigo-600 dark:text-indigo-400">
                {displaySales.length}
              </span>
              <span className="text-[11px] font-bold text-slate-400">عملية بيع</span>
            </div>
            <div className="mt-2.5 flex items-center justify-between text-[10px] text-slate-500 pt-2 border-t border-slate-100 dark:border-slate-800">
              <span>عهدتك النقدية: <strong className="text-emerald-600 font-mono">{unifiedStats.cashSales.toLocaleString()}</strong></span>
              <span className="text-slate-400">كاشير نشط</span>
            </div>
          </div>
        )}

        {/* Card 4: Maintenance & Shortages Alert (or Inventory Alert for Wholesalers/Importers) */}
        {!isModuleAutoHidden('maintenance', profile) ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-3.5 sm:p-4 shadow-sm hover:shadow-md transition-shadow relative overflow-hidden group">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-black text-slate-600 dark:text-slate-400">
                أجهزة الصيانة والنواقص 🔧
              </span>
              <div className="w-8 h-8 rounded-xl bg-orange-50 text-orange-600 dark:bg-orange-950/40 dark:text-orange-400 flex items-center justify-center font-bold">
                <Wrench size={18} />
              </div>
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-xl sm:text-2xl font-black font-mono text-orange-600 dark:text-orange-400">
                {orders.length}
              </span>
              <span className="text-[11px] font-bold text-slate-400">جهاز قيد العمل</span>
            </div>
            <div className="mt-2.5 flex items-center justify-between text-[10px] text-slate-500 pt-2 border-t border-slate-100 dark:border-slate-800">
              <span>نواقص المخزون: <strong className="text-rose-600 font-mono">{inventory.filter(i => i.stock <= (i.minStock || 0)).length}</strong></span>
              <button 
                onClick={() => navigate('/maintenance')}
                className="text-orange-600 dark:text-orange-400 font-black hover:underline cursor-pointer"
              >
                فتح الصيانة ←
              </button>
            </div>
          </div>
        ) : (
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-3.5 sm:p-4 shadow-sm hover:shadow-md transition-shadow relative overflow-hidden group">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-black text-slate-600 dark:text-slate-400">
                نواقص المخزون والتوريد 📦
              </span>
              <div className="w-8 h-8 rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400 flex items-center justify-center font-bold">
                <Package size={18} />
              </div>
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-xl sm:text-2xl font-black font-mono text-rose-600 dark:text-rose-400">
                {inventory.filter(i => i.stock <= (i.minStock || 0)).length}
              </span>
              <span className="text-xs font-bold text-slate-400">صنف بحاجة للطلب</span>
            </div>
            <div className="mt-3 flex items-center justify-between text-[11px] text-slate-500 pt-2 border-t border-slate-100 dark:border-slate-800">
              <span>إجمالي الأصناف: <strong className="text-slate-900 dark:text-white font-mono">{inventory.length}</strong></span>
              <button 
                onClick={() => navigate('/inventory')}
                className="text-rose-600 dark:text-rose-400 font-black hover:underline cursor-pointer"
              >
                فتح المخزن ←
              </button>
            </div>
          </div>
        )}

      </div>
    </div>
  )}

  {/* 🌟 محتوى تبويب العمليات ونقاط البيع السريعة: أزرار العمليات والفواتير السريعة */}
  {dashboardActiveTab === 'operations' && (
    <div className="space-y-3 animate-fade-in">
      {/* 3. Quick Action Buttons (Daylight Optimized Palette) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
            <span className="w-7 h-7 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center text-xs">
              ⚡
            </span>
            أزرار العمليات السريعة والفواتير الفورية
          </h3>
          <span className="text-xs text-slate-400 font-bold hidden sm:inline">
            اضغط لتسجيل فاتورة أو سند فوري
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-8 gap-3">
          
          {/* Action 1: Instant Sale */}
          <button
            id="btn-quick-sale"
            onClick={() => {
              incrementButtonOperationCount(profile, 'quick_sale');
              setActiveModal('sale');
            }}
            className="relative flex flex-col items-center justify-center p-3.5 rounded-2xl bg-emerald-50/70 hover:bg-emerald-100/70 dark:bg-emerald-950/30 dark:hover:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/60 transition-all active:scale-95 group cursor-pointer"
          >
            {canSeeButtonOpCounts && (
              <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded-md bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-[9px] font-mono font-black tabular-nums">
                {displaySales.length + (Number(buttonOpsMap['quick_sale']) || 0)}
              </span>
            )}
            <div className="w-11 h-11 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-md shadow-emerald-600/20 group-hover:scale-105 transition-transform">
              <ShoppingBasket size={20} />
            </div>
            <span className="text-xs font-black text-slate-900 dark:text-white mt-2">فاتورة مبيع</span>
            <span className="text-[10px] text-emerald-700 dark:text-emerald-400 font-bold">تجزئة سريعة</span>
          </button>

          {/* Action 2: Mobile Balance */}
          {!isModuleAutoHidden('mobile-balance', profile) && (
            <button
              id="btn-quick-balance"
              onClick={() => {
                incrementButtonOperationCount(profile, 'quick_balance');
                setActiveModal('balance');
              }}
              className="relative flex flex-col items-center justify-center p-3.5 rounded-2xl bg-amber-50/70 hover:bg-amber-100/70 dark:bg-amber-950/30 dark:hover:bg-amber-950/50 border border-amber-200 dark:border-amber-800/60 transition-all active:scale-95 group cursor-pointer"
            >
              {canSeeButtonOpCounts && (
                <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded-md bg-amber-500/20 text-amber-400 border border-amber-500/30 text-[9px] font-mono font-black tabular-nums">
                  {Number(buttonOpsMap['quick_balance']) || 0}
                </span>
              )}
              <div className="w-11 h-11 rounded-2xl bg-amber-500 text-slate-950 flex items-center justify-center shadow-md shadow-amber-500/20 group-hover:scale-105 transition-transform">
                <Smartphone size={20} />
              </div>
              <span className="text-xs font-black text-slate-900 dark:text-white mt-2">{labels.balance}</span>
              <span className="text-[10px] text-amber-700 dark:text-amber-400 font-bold">شحن مباشر</span>
            </button>
          )}

          {/* Action 3: Maintenance Order */}
          {!isModuleAutoHidden('maintenance', profile) && (
            <button
              id="btn-quick-maintenance"
              onClick={() => {
                incrementButtonOperationCount(profile, 'quick_maintenance');
                setActiveModal('maintenance');
              }}
              className="relative flex flex-col items-center justify-center p-3.5 rounded-2xl bg-blue-50/70 hover:bg-blue-100/70 dark:bg-blue-950/30 dark:hover:bg-blue-950/50 border border-blue-200 dark:border-blue-800/60 transition-all active:scale-95 group cursor-pointer"
            >
              {canSeeButtonOpCounts && (
                <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded-md bg-blue-500/20 text-blue-400 border border-blue-500/30 text-[9px] font-mono font-black tabular-nums">
                  {displayMaintenance.length + (Number(buttonOpsMap['quick_maintenance']) || 0)}
                </span>
              )}
              <div className="w-11 h-11 rounded-2xl bg-blue-600 text-white flex items-center justify-center shadow-md shadow-blue-600/20 group-hover:scale-105 transition-transform">
                <Wrench size={20} />
              </div>
              <span className="text-xs font-black text-slate-900 dark:text-white mt-2">استلام صيانة</span>
              <span className="text-[10px] text-blue-700 dark:text-blue-400 font-bold">كشف وفحص</span>
            </button>
          )}

          {/* Action 4: Quick Purchase */}
          <button
            id="btn-quick-purchase"
            onClick={() => {
              incrementButtonOperationCount(profile, 'quick_purchase');
              setActiveModal('purchase');
            }}
            className="relative flex flex-col items-center justify-center p-3.5 rounded-2xl bg-rose-50/70 hover:bg-rose-100/70 dark:bg-rose-950/30 dark:hover:bg-rose-950/50 border border-rose-200 dark:border-rose-800/60 transition-all active:scale-95 group cursor-pointer"
          >
            {canSeeButtonOpCounts && (
              <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded-md bg-rose-500/20 text-rose-400 border border-rose-500/30 text-[9px] font-mono font-black tabular-nums">
                {(liveCountsMap['quick_purchase'] || 0) + (Number(buttonOpsMap['quick_purchase']) || 0)}
              </span>
            )}
            <div className="w-11 h-11 rounded-2xl bg-rose-600 text-white flex items-center justify-center shadow-md shadow-rose-600/20 group-hover:scale-105 transition-transform">
              <Package size={20} />
            </div>
            <span className="text-xs font-black text-slate-900 dark:text-white mt-2">فاتورة شراء</span>
            <span className="text-[10px] text-rose-700 dark:text-rose-400 font-bold">وارد بضاعة</span>
          </button>

          {/* Action 5: SIM Management */}
          {!isModuleAutoHidden('sim-cards', profile) && (
            <button
              id="btn-quick-sims"
              onClick={() => {
                incrementButtonOperationCount(profile, 'quick_sims');
                setActiveModal('sims');
              }}
              className="relative flex flex-col items-center justify-center p-3.5 rounded-2xl bg-purple-50/70 hover:bg-purple-100/70 dark:bg-purple-950/30 dark:hover:bg-purple-950/50 border border-purple-200 dark:border-purple-800/60 transition-all active:scale-95 group cursor-pointer"
            >
              {canSeeButtonOpCounts && (
                <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded-md bg-purple-500/20 text-purple-400 border border-purple-500/30 text-[9px] font-mono font-black tabular-nums">
                  {Number(buttonOpsMap['quick_sims']) || 0}
                </span>
              )}
              <div className="w-11 h-11 rounded-2xl bg-purple-600 text-white flex items-center justify-center shadow-md shadow-purple-600/20 group-hover:scale-105 transition-transform">
                <CreditCard size={20} />
              </div>
              <span className="text-xs font-black text-slate-900 dark:text-white mt-2">بيع شريحة</span>
              <span className="text-[10px] text-purple-700 dark:text-purple-400 font-bold">سند تفعيل SIM</span>
            </button>
          )}

          {/* Action 6: Record Expense */}
          <button
            id="btn-quick-expense"
            onClick={() => {
              incrementButtonOperationCount(profile, 'modal_expense');
              setActiveModal('expense');
            }}
            className="relative flex flex-col items-center justify-center p-3.5 rounded-2xl bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700/80 border border-slate-300/80 dark:border-slate-700 transition-all active:scale-95 group cursor-pointer"
          >
            {canSeeButtonOpCounts && (
              <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded-md bg-amber-500/20 text-amber-400 border border-amber-500/30 text-[9px] font-mono font-black tabular-nums">
                {(liveCountsMap['modal_expense'] || 0) + (Number(buttonOpsMap['modal_expense']) || 0)}
              </span>
            )}
            <div className="w-11 h-11 rounded-2xl bg-slate-700 text-white flex items-center justify-center shadow-md shadow-slate-700/20 group-hover:scale-105 transition-transform">
              <Wallet size={20} />
            </div>
            <span className="text-xs font-black text-slate-900 dark:text-white mt-2">تسجيل مصروف</span>
            <span className="text-[10px] text-slate-500 font-bold">سند مصروف/خرج</span>
          </button>

          {/* Action 7: Customer Statement */}
          <button
            id="btn-customer-statement"
            onClick={() => {
              incrementButtonOperationCount(profile, 'quick_cust_stmt');
              setStatementModalType('customer');
              setStatementFilter('totals');
              setSelectedEntityId('');
              setStatementResults([]);
            }}
            className="relative flex flex-col items-center justify-center p-3.5 rounded-2xl bg-teal-50/70 hover:bg-teal-100/70 dark:bg-teal-950/30 dark:hover:bg-teal-950/50 border border-teal-200 dark:border-teal-800/60 transition-all active:scale-95 group cursor-pointer"
          >
            {canSeeButtonOpCounts && (
              <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded-md bg-teal-500/20 text-teal-400 border border-teal-500/30 text-[9px] font-mono font-black tabular-nums">
                {allCustomers.length + (Number(buttonOpsMap['quick_cust_stmt']) || 0)}
              </span>
            )}
            <div className="w-11 h-11 rounded-2xl bg-teal-600 text-white flex items-center justify-center shadow-md shadow-teal-600/20 group-hover:scale-105 transition-transform">
              <FileText size={20} />
            </div>
            <span className="text-xs font-black text-slate-900 dark:text-white mt-2">كشف عميل</span>
            <span className="text-[10px] text-teal-700 dark:text-teal-400 font-bold">مطابقة ديون</span>
          </button>

          {/* Action 8: Supplier Statement */}
          <button
            id="btn-supplier-statement"
            onClick={() => {
              incrementButtonOperationCount(profile, 'quick_supp_stmt');
              setStatementModalType('supplier');
              setStatementFilter('totals');
              setSelectedEntityId('');
              setStatementResults([]);
            }}
            className="relative flex flex-col items-center justify-center p-3.5 rounded-2xl bg-cyan-50/70 hover:bg-cyan-100/70 dark:bg-cyan-950/30 dark:hover:bg-cyan-950/50 border border-cyan-200 dark:border-cyan-800/60 transition-all active:scale-95 group cursor-pointer"
          >
            {canSeeButtonOpCounts && (
              <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded-md bg-cyan-500/20 text-cyan-400 border border-cyan-500/30 text-[9px] font-mono font-black tabular-nums">
                {allSuppliers.length + (Number(buttonOpsMap['quick_supp_stmt']) || 0)}
              </span>
            )}
            <div className="w-11 h-11 rounded-2xl bg-cyan-600 text-white flex items-center justify-center shadow-md shadow-cyan-600/20 group-hover:scale-105 transition-transform">
              <Printer size={20} />
            </div>
            <span className="text-xs font-black text-slate-900 dark:text-white mt-2">كشف مورد</span>
            <span className="text-[10px] text-cyan-700 dark:text-cyan-400 font-bold">مستحقات وفواتير</span>
          </button>

          {/* Action 9: الفايدة والعجز (تسوية وإغلاق الدرج) */}
          <button
            id="btn-cash-drawer-reconciliation"
            onClick={() => {
              incrementButtonOperationCount(profile, 'daily_shift');
              setIsShiftModalOpen(true);
            }}
            className="relative flex flex-col items-center justify-center p-3.5 rounded-2xl bg-emerald-500/10 hover:bg-emerald-500/20 dark:bg-emerald-950/40 dark:hover:bg-emerald-950/60 border border-emerald-500/30 transition-all active:scale-95 group cursor-pointer shadow-sm"
          >
            {canSeeButtonOpCounts && (
              <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded-md bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-[9px] font-mono font-black tabular-nums">
                {Number(buttonOpsMap['daily_shift']) || 0}
              </span>
            )}
            <div className="w-11 h-11 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-md shadow-emerald-600/20 group-hover:scale-105 transition-transform">
              <Coins size={20} />
            </div>
            <span className="text-xs font-black text-slate-900 dark:text-white mt-2">الفايدة والعجز</span>
            <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold">سند تسوية الدرج</span>
          </button>

          {/* Action 10: منظومة العمولات والسلة */}
          <button
            id="btn-commissions-management"
            onClick={() => {
              incrementButtonOperationCount(profile, 'quick_commissions');
              setActiveModal('commissions');
            }}
            className="relative flex flex-col items-center justify-center p-3.5 rounded-2xl bg-indigo-500/10 hover:bg-indigo-500/20 dark:bg-indigo-950/40 dark:hover:bg-indigo-950/60 border border-indigo-500/30 transition-all active:scale-95 group cursor-pointer shadow-sm"
          >
            {canSeeButtonOpCounts && (
              <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded-md bg-indigo-500/20 text-indigo-400 border border-indigo-500/30 text-[9px] font-mono font-black tabular-nums">
                {Number(buttonOpsMap['quick_commissions']) || 0}
              </span>
            )}
            <div className="w-11 h-11 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-md shadow-indigo-600/20 group-hover:scale-105 transition-transform">
              <Gift size={20} />
            </div>
            <span className="text-xs font-black text-slate-900 dark:text-white mt-2">منظومة العمولات</span>
            <span className="text-[10px] text-indigo-600 dark:text-indigo-400 font-bold">سند قيد وصرف عمولة</span>
          </button>

        </div>
      </div>
    </div>
  )}

  {/* 🌟 محتوى تبويب الإدارة: منحنى الأداء والمؤشرات المالية المباشرة */}
  {dashboardActiveTab === 'management' && (
    <div className="space-y-3 animate-fade-in">
      {/* 4. Chart & Live Analytics Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        
        {/* Left 2 Cols: Sales Performance Chart */}
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                <TrendingUp size={18} className="text-indigo-600 dark:text-indigo-400" />
                منحنى أداء المبيعات والأرباح الأسبوعي
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                رصد حركة النشاط اليومي وتدفق السيولة النقدية في وضع النهار
              </p>
            </div>
            <span className="text-xs font-black px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300">
              تحديث حي ✓
            </span>
          </div>

          <div className="h-64 w-full pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData}>
                <defs>
                  <linearGradient id="daylightSalesGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.25}/>
                    <stop offset="95%" stopColor="#4f46e5" stopOpacity={0}/>
                  </linearGradient>
                  <linearGradient id="daylightProfitGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.25}/>
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" opacity={0.6} />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#64748b', fontWeight: 600 }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#64748b', fontWeight: 600 }} />
                <Tooltip 
                  contentStyle={{ 
                    borderRadius: '16px', 
                    border: '1px solid #e2e8f0', 
                    backgroundColor: '#ffffff',
                    color: '#0f172a',
                    boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.1)',
                    fontSize: '12px',
                    fontWeight: 700
                  }}
                />
                <Area type="monotone" dataKey="sales" name="المبيعات" stroke="#4f46e5" strokeWidth={3} fillOpacity={1} fill="url(#daylightSalesGradient)" />
                <Area type="monotone" dataKey="profit" name="الأرباح" stroke="#10b981" strokeWidth={2.5} fillOpacity={1} fill="url(#daylightProfitGradient)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Right 1 Col: Live Financial & Cloud Status Overview */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 shadow-sm flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-slate-900 dark:text-white font-black text-xs">
                <span className="p-1 rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-950/40 dark:text-indigo-400">
                  <Activity size={15} />
                </span>
                <span>المؤشرات المالية السريعة اليوم</span>
              </div>
              <span className="text-[10px] font-black text-emerald-500 font-mono">
                مباشر ●
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="bg-slate-50 dark:bg-slate-800/80 p-2.5 rounded-xl border border-slate-200/60 dark:border-slate-700/60 text-right">
                <span className="text-[10px] text-slate-400 font-bold block">مبيعات اليوم</span>
                <span className="text-xs font-black font-mono text-indigo-600 dark:text-indigo-400 mt-0.5 block">
                  {displaySales.reduce((acc, s) => acc + (s.finalAmount || s.totalAmount || 0), 0).toLocaleString()} ر.ي
                </span>
              </div>

              <div className="bg-slate-50 dark:bg-slate-800/80 p-2.5 rounded-xl border border-slate-200/60 dark:border-slate-700/60 text-right">
                <span className="text-[10px] text-slate-400 font-bold block">عمليات الصيانة</span>
                <span className="text-xs font-black font-mono text-amber-600 dark:text-amber-400 mt-0.5 block">
                  {orders.length} جهاز نشط
                </span>
              </div>
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/80 p-2.5 rounded-xl border border-slate-200/60 dark:border-slate-700/60 flex items-center justify-between text-xs">
              <span className="text-slate-400 font-bold text-[11px]">مستوى المخزون الحرج:</span>
              <span className="font-black text-amber-500 font-mono text-xs">
                {inventory.filter(i => (i.stock || 0) <= (i.minStock || 5)).length} أصناف
              </span>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between mt-2">
            <span className="text-xs font-bold text-slate-500">حالة الربط والمزامنة:</span>
            <span className="text-xs font-black text-emerald-600 flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" /> متصل وآمن 100%
            </span>
          </div>
        </div>

      </div>
    </div>
  )}

  {/* 🌟 محتوى تبويب العمليات: جداول العمليات اللحظية والمبيعات والصيانة والمخزون */}
  {dashboardActiveTab === 'operations' && (
    <div className="space-y-3 animate-fade-in">
      {/* 5. Live Operations Tables: Recent Sales, B2B Orders, and Maintenance */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        
        {/* Table 1: Recent Sales Transactions */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3 border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                <ShoppingBasket size={18} className="text-emerald-600" />
                آخر عمليات البيع اليوم {canSeeButtonOpCounts ? `(${displaySales.length})` : ''}
              </h3>
              <button 
                onClick={() => navigate('/sales')} 
                className="text-xs font-black text-emerald-600 hover:underline"
              >
                الكل ←
              </button>
            </div>

            <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1 custom-scrollbar">
              {displaySales.slice(0, 8).map((sale) => (
                <div 
                  key={sale.id}
                  className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-100 dark:border-slate-800 flex items-center justify-between hover:border-emerald-300 transition-colors"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 flex items-center justify-center font-bold text-xs">
                      #{sale.id.slice(-4)}
                    </div>
                    <div>
                      <p className="text-xs font-black text-slate-800 dark:text-slate-200">
                        {sale.customerName || 'عميل نقدي'}
                      </p>
                      <span className="text-[10px] text-slate-400 font-bold">
                        {(sale.items || []).length} أصناف • {sale.paymentMethod === 'debt' ? 'آجل (دين)' : 'نقد (كاش)'}
                      </span>
                    </div>
                  </div>
                  <div className="text-left">
                    <span className="text-xs font-black font-mono text-emerald-600 dark:text-emerald-400 block">
                      {(Number(sale.total) || 0).toLocaleString()} ر.ي
                    </span>
                  </div>
                </div>
              ))}

              {displaySales.length === 0 && (
                <div className="text-center py-12 text-slate-400">
                  <ShoppingBasket size={32} className="mx-auto mb-2 opacity-40" />
                  <p className="text-xs font-bold">لا توجد مبيعات مسجلة لهذا النطاق اليوم بعد.</p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Table 2: Maintenance Tickets */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3 border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Wrench size={18} className="text-orange-500" />
                أحدث كشوفات الصيانة {canSeeButtonOpCounts ? `(${displayMaintenance.length})` : ''}
              </h3>
              <button 
                onClick={() => navigate('/maintenance')} 
                className="text-xs font-black text-orange-600 hover:underline"
              >
                الكل ←
              </button>
            </div>

            <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1 custom-scrollbar">
              {displayMaintenance.slice(0, 8).map((order) => {
                const statusMap: Record<string, { label: string, color: string }> = {
                  'pending': { label: 'بانتظار الفحص', color: 'bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300' },
                  'working': { label: 'تحت الإصلاح', color: 'bg-blue-100 text-blue-800 dark:bg-blue-950/40 dark:text-blue-300' },
                  'completed': { label: 'جاهز للتسليم', color: 'bg-purple-100 text-purple-800 dark:bg-purple-950/40 dark:text-purple-300' },
                  'delivered': { label: 'تم التسليم', color: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300' }
                };
                const st = statusMap[order.status] || { label: 'قيد المعالجة', color: 'bg-slate-100 text-slate-700' };

                return (
                  <div 
                    key={order.id}
                    onClick={() => navigate('/maintenance')}
                    className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-100 dark:border-slate-800 flex items-center justify-between hover:border-orange-300 transition-colors cursor-pointer"
                  >
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`text-[9px] font-black px-2 py-0.5 rounded-full ${st.color}`}>
                          {st.label}
                        </span>
                        <span className="text-[10px] text-slate-400 font-mono">#{order.id.slice(-4)}</span>
                      </div>
                      <p className="text-xs font-black text-slate-800 dark:text-slate-200">
                        {order.customerName || 'عميل'} - <span className="text-orange-600 dark:text-orange-400">{order.device || 'هاتف'}</span>
                      </p>
                    </div>
                    <div className="text-left">
                      <span className="text-xs font-black font-mono text-orange-600 dark:text-orange-400 block">
                        {(order.cost || 0).toLocaleString()} ر.ي
                      </span>
                    </div>
                  </div>
                );
              })}

              {displayMaintenance.length === 0 && (
                <div className="text-center py-12 text-slate-400">
                  <Wrench size={32} className="mx-auto mb-2 opacity-40" />
                  <p className="text-xs font-bold">لا توجد أوامر صيانة مسجلة حالياً.</p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Table 3: Low Stock & Inventory Alerts */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3 border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Package size={18} className="text-blue-600" />
                المخزون والنواقص العاجلة
              </h3>
              <button 
                onClick={() => navigate('/inventory')} 
                className="text-xs font-black text-blue-600 hover:underline"
              >
                المخزن ←
              </button>
            </div>

            <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1 custom-scrollbar">
              {inventory.slice(0, 8).map((item) => {
                const isLow = Number(item.stock) <= (item.minStock || 0);
                return (
                  <div 
                    key={item.id}
                    className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-100 dark:border-slate-800 flex items-center justify-between hover:border-blue-300 transition-colors"
                  >
                    <div>
                      <p className="text-xs font-black text-slate-800 dark:text-slate-200">
                        {item.name}
                      </p>
                      <span className="text-[10px] text-slate-400 font-bold">
                        القسم: {item.category || 'عام'}
                      </span>
                    </div>
                    <div className="text-left">
                      <span className={`text-xs font-black font-mono block ${isLow ? 'text-rose-600' : 'text-slate-900 dark:text-white'}`}>
                        {item.stock} {isLow ? '⚠️ منخفض' : 'قطعة'}
                      </span>
                      <span className="text-[10px] text-emerald-600 font-bold font-mono">
                        {(Number(item.price) || 0).toLocaleString()} ر.ي
                      </span>
                    </div>
                  </div>
                );
              })}

              {inventory.length === 0 && (
                <div className="text-center py-12 text-slate-400">
                  <Package size={32} className="mx-auto mb-2 opacity-40" />
                  <p className="text-xs font-bold">لا توجد منتجات مسجلة في المخزن بعد.</p>
                </div>
              )}
            </div>
          </div>
        </div>

      </div>
    </div>
  )}

  {/* 6. Comprehensive Financial Breakdown Drawer */}
      <ComprehensiveFinancialDrawer
        isOpen={isFinancialDrawerOpen}
        onClose={() => setIsFinancialDrawerOpen(false)}
        profile={profile}
        unifiedStats={unifiedStats}
        vaults={vaults}
        inventory={inventory}
        allCustomers={allCustomers}
        allSuppliers={allSuppliers}
        selectedEmployeeName={selectedEmployeeName}
        isOwnerView={isUserAdminOrOwner}
        onTriggerEOD={handleOpenEOD}
      />

      {/* 6.1 Daily Shift & End-of-Day Close Modal */}
      {profile && (
        <DailyShiftCloseModal
          isOpen={isShiftModalOpen}
          onClose={() => setIsShiftModalOpen(false)}
          currentUser={profile}
          onConfirmShiftClose={handleConfirmShiftClose}
        />
      )}

      {/* 7. Quick Modals & Popups for Sale, Purchase, Balance, Maintenance */}
      <QuickActionModal
        isOpen={activeModal === 'balance'}
        onClose={() => setActiveModal(null)}
        title={labels.balance}
        icon={<Smartphone size={24} />}
        themeColor="bg-amber-500"
      >
        <QuickBalanceForm profile={profile} onSuccess={() => setActiveModal(null)} />
      </QuickActionModal>

      <QuickActionModal
        isOpen={activeModal === 'maintenance'}
        onClose={() => setActiveModal(null)}
        title={labels.maintenance}
        icon={<Wrench size={24} />}
        themeColor="bg-blue-600"
      >
        <QuickMaintenanceForm profile={profile} onSuccess={() => setActiveModal(null)} />
      </QuickActionModal>

      <CurtainDrawer
        isOpen={activeModal === 'sale'}
        onClose={() => setActiveModal(null)}
        title="فاتورة مبيع سريعة"
        icon={<ShoppingBasket size={24} />}
      >
        <QuickInventoryForm profile={profile} type="sale" onSuccess={() => setActiveModal(null)} />
      </CurtainDrawer>

      <CurtainDrawer
        isOpen={activeModal === 'purchase'}
        onClose={() => setActiveModal(null)}
        title="فاتورة شراء سريعة"
        icon={<Package size={18} />}
      >
        <QuickInventoryForm profile={profile} type="purchase" onSuccess={() => setActiveModal(null)} />
      </CurtainDrawer>

      <QuickActionModal
        isOpen={activeModal === 'debts'}
        onClose={() => setActiveModal(null)}
        title="سند إدارة الديون والحسابات"
        icon={<CreditCard size={18} />}
      >
        <QuickDebtAccountVoucherForm
          profile={profile}
          customers={allCustomers}
          onSuccess={() => setActiveModal(null)}
          onOpenFullLedger={() => {
            setActiveModal(null);
            navigate('/customers');
          }}
        />
      </QuickActionModal>

      <QuickActionModal
        isOpen={activeModal === 'expense'}
        onClose={() => setActiveModal(null)}
        title="سند المصروفات والقبض والصرف"
        icon={<Wallet size={18} />}
      >
        <QuickExpenseVoucherForm
          profile={profile}
          onSuccess={() => setActiveModal(null)}
          onOpenFullFinances={() => {
            setActiveModal(null);
            navigate('/finances');
          }}
        />
      </QuickActionModal>

      <QuickActionModal
        isOpen={activeModal === 'sims'}
        onClose={() => setActiveModal(null)}
        title="سند بيع وتفعيل شريحة فوري"
        icon={<CreditCard size={18} />}
      >
        <QuickSimSaleForm
          profile={profile}
          onSuccess={() => setActiveModal(null)}
          onOpenFullSims={() => {
            setActiveModal(null);
            navigate('/sim-cards');
          }}
        />
      </QuickActionModal>

      <QuickActionModal
        isOpen={activeModal === 'commissions'}
        onClose={() => setActiveModal(null)}
        title="سند قيد وصرف العمولات"
        icon={<Gift size={18} />}
      >
        <QuickCommissionVoucherForm
          profile={profile}
          employees={storeEmployees}
          onSuccess={() => setActiveModal(null)}
          onOpenFullCommissions={() => {
            setActiveModal(null);
            navigate('/commissions');
          }}
        />
      </QuickActionModal>

      {/* 8. Account Statement Generator Modal for Customers & Suppliers (بأسلوب السند المالي التقليدي المدمج) */}
      <AnimatePresence>
        {statementModalType && (
          <div
            className="fixed inset-0 z-[150] flex items-center justify-center p-2 sm:p-4 bg-black/25 animate-fade-in"
            dir="rtl"
            onClick={() => setStatementModalType(null)}
          >
            <motion.div
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-[520px] max-h-[86vh] flex flex-col bg-[#0f141e] text-white rounded-2xl border-2 border-[#d4af37] shadow-[0_20px_60px_rgba(0,0,0,0.75)] overflow-hidden text-right"
            >
              <div className="m-1.5 flex flex-col flex-1 min-h-0 border border-dashed border-[#d4af37]/45 rounded-xl overflow-hidden bg-[#131926]">
                {/* Modal Header */}
                <div className="px-3.5 py-2.5 bg-gradient-to-l from-[#1a2234] via-[#151c2c] to-[#1a2234] border-b-2 border-[#d4af37]/40 flex items-center justify-between shrink-0">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-[#d4af37]/15 border border-[#d4af37]/50 flex items-center justify-center text-[#d4af37]">
                      {statementModalType === 'customer' ? <FileText size={16} /> : <Printer size={16} />}
                    </div>
                    <div>
                      <h3 className="text-sm font-black text-[#f5d77f]">
                        {statementModalType === 'customer' ? 'سند مطابقة وكشف حساب عميل' : 'سند مطابقة وكشف حساب مورد'}
                      </h3>
                      <p className="text-[10px] text-amber-200/80 font-bold">
                        اختر نوع الحساب والاسم لعرض الكشف الفوري والطباعة والإرسال
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStatementModalType(null)}
                    className="w-7 h-7 rounded-lg bg-rose-500/10 hover:bg-rose-500/25 border border-rose-500/30 text-rose-400 flex items-center justify-center transition-colors cursor-pointer"
                  >
                    ✕
                  </button>
                </div>

                {/* شريط تبديل نوع الحساب داخل نفس السند */}
                <div className="px-3 py-2 bg-[#0b0f17] border-b border-slate-800 grid grid-cols-2 gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => { setStatementModalType('customer'); setSelectedEntityId(''); }}
                    className={`py-1.5 rounded-lg text-[11px] font-black transition-all cursor-pointer ${
                      statementModalType === 'customer' ? 'bg-[#d4af37] text-slate-950' : 'bg-slate-900 text-slate-300 hover:text-white'
                    }`}
                  >
                    حساب عميل / تاجر
                  </button>
                  <button
                    type="button"
                    onClick={() => { setStatementModalType('supplier'); setSelectedEntityId(''); }}
                    className={`py-1.5 rounded-lg text-[11px] font-black transition-all cursor-pointer ${
                      statementModalType === 'supplier' ? 'bg-[#d4af37] text-slate-950' : 'bg-slate-900 text-slate-300 hover:text-white'
                    }`}
                  >
                    حساب مورد
                  </button>
                </div>

                {/* Entity Picker */}
                <div className="p-3.5 space-y-3 overflow-y-auto overflow-x-hidden flex-1 custom-scrollbar">
                  <div>
                    <label className="block text-[11px] font-black text-[#f5d77f] mb-1">
                      {statementModalType === 'customer' ? 'اختر العميل من القائمة المعتمدة:' : 'اختر المورد من القائمة المعتمدة:'}
                    </label>
                    <select
                      value={selectedEntityId}
                      onChange={(e) => setSelectedEntityId(e.target.value)}
                      className="w-full p-2.5 rounded-xl bg-[#0b0f17] text-white border border-slate-700 focus:border-[#d4af37] font-bold text-xs outline-none"
                    >
                      <option value="">-- اختر الاسم من القائمة المعتمدة --</option>
                      {statementModalType === 'customer' ? (
                        allCustomers.map(c => (
                          <option key={c.id} value={c.id}>
                            {c.name} {Number(c.debt) > 0 ? `(الرصيد: ${Number(c.debt).toLocaleString()} YER)` : '(خالي من الديون)'}
                          </option>
                        ))
                      ) : (
                        allSuppliers.map(s => (
                          <option key={s.id} value={s.id}>
                            {s.name} {Number(s.debt) > 0 ? `(المستحق: ${Number(s.debt).toLocaleString()} YER)` : '(لا توجد مستحقات)'}
                          </option>
                        ))
                      )}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[10px] font-black text-[#f5d77f] mb-1">من تاريخ</label>
                      <input
                        type="date"
                        value={dateFrom}
                        onChange={(e) => setDateFrom(e.target.value)}
                        className="w-full p-2 rounded-xl bg-[#0b0f17] text-white border border-slate-700 font-bold text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-black text-[#f5d77f] mb-1">إلى تاريخ</label>
                      <input
                        type="date"
                        value={dateTo}
                        onChange={(e) => setDateTo(e.target.value)}
                        className="w-full p-2 rounded-xl bg-[#0b0f17] text-white border border-slate-700 font-bold text-xs"
                      />
                    </div>
                  </div>

                  {/* Statement Summary */}
                  {!selectedEntityId ? (
                    <div className="text-center py-6 bg-[#0b0f17]/60 rounded-xl border border-slate-800/80">
                      <Filter size={22} className="mx-auto text-[#d4af37]/50 mb-1.5" />
                      <p className="text-[11px] font-bold text-slate-300">
                        اختر {statementModalType === 'customer' ? 'العميل' : 'المورد'} أعلاه لإظهار الرصيد ومطابقة السند فوراً.
                      </p>
                    </div>
                  ) : (
                    (() => {
                      const entity = statementModalType === 'customer'
                        ? allCustomers.find(c => c.id === selectedEntityId)
                        : allSuppliers.find(s => s.id === selectedEntityId);
                      const currentDebt = Number(entity?.debt) || 0;

                      return (
                        <div className="p-3 bg-[#0b0f17] rounded-xl border border-[#d4af37]/40 flex justify-between items-center">
                          <div>
                            <h4 className="text-xs font-black text-white">{entity?.name}</h4>
                            <span className="text-[10px] text-amber-300/80 font-mono">{entity?.phone || 'لا يوجد هاتف'}</span>
                          </div>
                          <div className="text-left">
                            <span className="text-[10px] font-bold text-[#f5d77f] block">صافي الرصيد المعتمد</span>
                            <span className={`text-base font-black font-mono ${currentDebt > 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
                              {currentDebt.toLocaleString()} ر.ي
                            </span>
                          </div>
                        </div>
                      );
                    })()
                  )}
                </div>

                {/* Footer */}
                <div className="p-3 bg-[#0b0f17] border-t border-slate-800 flex flex-wrap gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handlePrintStatement}
                    disabled={!selectedEntityId}
                    className="flex-1 py-2.5 bg-gradient-to-r from-[#d4af37] to-amber-500 disabled:opacity-40 text-slate-950 font-black rounded-xl text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                  >
                    <Printer size={15} /> طباعة كشف الحساب
                  </button>
                  <button
                    type="button"
                    disabled={!selectedEntityId}
                    onClick={() => {
                      const entity = statementModalType === 'customer'
                        ? allCustomers.find(c => c.id === selectedEntityId)
                        : allSuppliers.find(s => s.id === selectedEntityId);
                      if (!entity) return;
                      const currentDebt = Number(entity.debt) || 0;
                      shareVoucherReceipt({
                        title: statementModalType === 'customer' ? 'سند مطابقة وكشف حساب عميل' : 'سند مطابقة وكشف حساب مورد',
                        voucherTypeLabel: statementModalType === 'customer' ? 'كشف حساب عميل' : 'كشف حساب مورد',
                        storeName: (profile as any)?.storeName || (profile as any)?.shopName || 'JAM System Pro',
                        customerName: entity.name,
                        customerPhone: entity.phone || '',
                        totalAmount: currentDebt,
                        remainingAmount: currentDebt,
                        currency: 'ر.ي',
                        fields: [
                          { label: 'نوع الحساب', value: statementModalType === 'customer' ? 'حساب عميل / تاجر' : 'حساب مورد' },
                          { label: 'نطاق الكشف', value: `${dateFrom || 'البداية'} -> ${dateTo || 'الآن'}` },
                          { label: 'حالة الرصيد', value: currentDebt > 0 ? 'مديونية قائمة' : 'خالي من المديونية' }
                        ],
                        notes: 'يرجى مطابقة الرصيد الموضح أعلاه وإشعارنا في حال وجود أي ملاحظة.'
                      });
                    }}
                    className="px-3.5 py-2.5 bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 disabled:opacity-40 text-emerald-300 font-black rounded-xl text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                  >
                    <Send size={14} /> إرسال الكشف
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatementModalType(null)}
                    className="px-3.5 py-2.5 bg-slate-800 text-slate-200 font-bold rounded-xl text-xs hover:bg-slate-700 transition-colors cursor-pointer"
                  >
                    إغلاق
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* 🌟 المحور الثالث: نافذة الرقابة النقدية الذكية وتعدد صناديق العملات */}
      <MultiCurrencyCashDeskModal
        isOpen={isMultiCurrencyDeskModalOpen}
        onClose={() => setIsMultiCurrencyDeskModalOpen(false)}
        ownerId={profile?.ownerId || 'master'}
        shopId={profile?.shopId || profile?.storeId || ''}
        performedBy={profile?.name || 'المدير'}
      />

      {/* 🌟 المحور الثاني: نافذة فحص وضمان الجهاز المستعمل وعقد إخلاء المسؤولية */}
      <UsedDeviceInspectionModal
        isOpen={isUsedInspectionModalOpen}
        onClose={() => setIsUsedInspectionModalOpen(false)}
        ownerId={profile?.ownerId || 'master'}
        shopId={profile?.shopId || profile?.storeId || ''}
        shopName={profile?.shopName || 'العصر الحديث للأنظمة المحاسبية (MEAS)'}
        customerName=""
        customerPhone=""
      />

      {/* 🌟 المحور الثاني: نافذة عهد الفنيين والورشة */}
      {isTechnicianCustodyModalOpen && (
        <TechnicianCustodyModal
          isOpen={isTechnicianCustodyModalOpen}
          onClose={() => setIsTechnicianCustodyModalOpen(false)}
          ownerId={profile?.ownerId || 'master'}
          shopId={profile?.shopId || profile?.storeId || ''}
          engineers={storeEmployees}
          inventory={inventory}
        />
      )}

      {/* 🌟 المحور الرابع: نافذة إشعارات وتنبيهات شبكة الموردين الحية */}
      <LinkageNetworkAlertsModal
        isOpen={isLinkageAlertsModalOpen}
        onClose={() => setIsLinkageAlertsModalOpen(false)}
        ownerId={profile?.ownerId || 'master'}
      />

      {/* 🟢 باركود الحضور اللحظي المتغير للمحل (Rolling OTP Presence Modal) */}
      <DynamicPresenceModal
        isOpen={isDynamicPresenceModalOpen}
        onClose={() => setIsDynamicPresenceModalOpen(false)}
        profile={profile}
        shopId={profile?.ownerId || profile?.storeId || 'master'}
        shopName={profile?.shopName || 'المحل الرئيسي'}
      />

      {/* 🔱 بوابة تطبيق الزبائن VIP */}
      {isVipModalOpen && (
        <VipActivationModal
          isOpen={isVipModalOpen}
          onClose={() => setIsVipModalOpen(false)}
          profile={profile}
        />
      )}
    </div>
  );
}

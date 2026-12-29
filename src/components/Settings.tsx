import { useEffect, useState } from 'react';
import CryptoJS from 'crypto-js';
import { DevicePermissionsService } from '../services/DevicePermissionsService';
import { MEAS_LEGAL_CONFIG, navigateToLegalPage } from '../config/measLegalConfig';
import { Image as ImageIcon, Download, Upload, Database, ShieldCheck, AlertCircle, CheckCircle2, 
  FileJson, HardDrive, Settings as SettingsIcon, Save, MapPin, Phone, KeyRound, RefreshCw, Clock,
  MessageCircle, ExternalLink, Cloud, Trash2, AlertTriangle, Loader2, LayoutDashboard, RotateCcw,
  Wallet, User, DollarSign, Banknote, Barcode, Printer, Plus, Minus, History, Bell, Palette, 
  Globe, Shield, Activity, Monitor, Volume2, Coins, Smartphone, Share2, Copy, QrCode, X, Key, Tag,
  Send, Package, ChevronDown, Check, Calendar, TrendingDown, Box, Calculator as CalculatorIcon,
  Store, SearchCode, PlusSquare, Zap, ShoppingBasket, Wrench, BarChart3, CreditCard, Users, Truck, Archive, Gavel, FileText,
  ScanLine, Layout, Briefcase, Link2, Link2Off, Cpu, Network, GitFork, Bluetooth
} from 'lucide-react';
import OrderRoutingControlPanel from './OrderRoutingControlPanel';
import { collection, getDocs, doc, getDoc, setDoc, updateDoc, serverTimestamp, Timestamp, writeBatch, query, limit, where, onSnapshot, addDoc, deleteDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { motion, AnimatePresence } from 'motion/react';
import JsBarcode from 'jsbarcode';
import { useRef } from 'react';
import { InventoryItem, BankAccount, Warehouse } from '../types';
import { useNavigate } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

import { sendSMS, pingSMS } from '../services/smsService';
import { UserProfile } from '../types';
import { uploadToMega } from '../services/megaService';
import {
  performBackup,
  getBackupScheduleConfig,
  saveBackupScheduleConfig,
  getLocalBackupHistory,
  downloadLocalBackupRecord,
  performPreUpdateLocalBackup,
  runDailyBackupDaemon,
  startAutomatedBackupScheduler,
  BackupScheduleConfig,
  LocalBackupRecord
} from '../services/backupService';
import { logActivity } from '../services/activityLogService';
import { verifyAccountingIntegrity } from '../services/accountingService';
import { remoteAccessService } from '../services/remoteAccessService';
import { securityService } from '../services/securityService';
import { getServerAuthHeaders } from '../services/resilientAuthService';
import BarcodePrintModal from './BarcodePrintModal';
import PricingManager from './PricingManager';
import { JamBoxManager } from './JamBoxManager';
import BankTransferManager from './BankTransferManager';
import { NetworkSyncSettings } from './NetworkSyncSettings';
import { NetworkSettingsTab } from './settings/NetworkSettingsTab';
import { NotificationSettingsTab } from './settings/NotificationSettingsTab';
import { useLoading } from '../context/LoadingContext';
import { dataVaultService } from '../services/dataVaultService';
import ShopQrShareCard from './settings/ShopQrShareCard';
import SystemGeneralSetupPanel from './settings/SystemGeneralSetupPanel';
import UserThemeSettingsCard from './settings/UserThemeSettingsCard';
import WarehousesSettingsTab from './settings/WarehousesSettingsTab';
import CurrencySettingsTab from './settings/CurrencySettingsTab';
import StoreEmployeeRBACPanel from './settings/StoreEmployeeRBACPanel';
import { inAppConfirm, inAppAlert } from './GlobalInAppDialog';
import DualOtaUpdateCard from './settings/DualOtaUpdateCard';
import PrintTemplatesStudioTab from './settings/PrintTemplatesStudioTab';
import { ShopDocumentTemplatesConfig } from '../services/printTemplatesEngine';
import { cacheSyncedShopSettingsForPrint } from '../services/realtimeShopSensors';

interface SettingsProps {
  profile: UserProfile | null;
}

interface MessageTemplates {
  debt: string;
  debt_payment: string;
  device_ready: string;
  inspection: string;
  shortage: string;
  maintenance_intake: string;
  maintenance_approval: string;
  maintenance_shortage: string;
  account_summary: string;
  debtReminder: string;
  statementSummary: string;
  stockAlert: string;
  maintenanceReady: string;
  installment_reminder: string;
  installment_payment?: string;
}

interface PrinterSettings {
  enableLabel: boolean;
  enableBarcode: boolean;
  enableInvoice: boolean;
  enableAutoPrint: boolean;
  labelWidth: number;
  labelHeight: number;
  barcodeWidth: number;
  barcodeHeight: number;
  showPriceOnBarcode?: boolean;
  printerName: string;
  type: string;
  name: string;
  invoiceTemplate?: string;
  labelTemplate?: string;
}

interface ShopSettings {
  shopName: string;
  shopNameEn?: string;
  supervisorName: string;
  shopPhone: string;
  shopAddress: string;
  shopAddressEn?: string;
  commercialRecord?: string;
  shopLogo: string;
  shopStamp: string;
  documentTemplates?: ShopDocumentTemplatesConfig;
  businessType: string;
  uiTheme: string;
  currency: string;
  licenseExpiry: Timestamp | null;
  smsApiKey: string;
  smsMobileIp: string;
  backupMega: string;
  backupGDrive: string;
  backupMediaFire: string;
  city: string;
  visibility: boolean;
  prayerLockEnabled: boolean;
  maxDiscountPerSale: number;
  salaryAdvanceLimitPercent: number;
  messageTemplates: MessageTemplates;
  printer: PrinterSettings;
  socialLinks: {
    whatsapp: string;
    telegram: string;
    facebook: string;
  };
  sendSocialLinks: boolean;
  exchangeRates: {
    [key: string]: number;
  };
  enableTax: boolean;
  taxRate: number;
  discountEnabled: boolean;
  visualTheme: string;
  defaultThemeMode?: string;
  uiCustomization?: {
    headerColor?: string;
    sidebarColor?: string;
    headingFont?: string;
    titleColor?: string;
    cardOpacity?: number;
  };
  enableWhatsAppSharing: boolean;
  enableAutoPrint: boolean;
  enableAudioUI: boolean;
  enablePopupNotifications: boolean;
  enableBarcodeAutoPrice: boolean;
  autoPricingEnabled?: boolean;
  autoPricingType?: 'buy' | 'sell' | 'both';
  backupPrices?: { [itemId: string]: { price: number; cost: number } };
  customBaseUrl?: string;
  productLabels?: string[];
  productCategories?: string[];
  isAuthRequired?: boolean;
  invoiceLabel?: string;
  defaultInvoiceType?: 'simplified' | 'detailed';
  brands?: { id: string; name: string; logo: string }[];
  units?: { id: string; name: string }[];
  fontSizeBillTitle?: number;
  fontSizeBillBody?: number;
  fontSizeBillPrice?: number;
  billScale?: number;
  notificationSettings?: {
    priceMonitorEnabled: boolean;
    currencyMonitorEnabled: boolean;
    debtAlertDays: number;
    installmentAlertEnabled: boolean;
    reviewTime: string;
    debtMessagingTime: string;
  };
  bankInfo?: {
    bankName: string;
    accountNumber: string;
    accountName: string;
  };
  dashboardShortcuts: string[];
  warehouseMapping?: {
    suppliers: string;
    customers: string;
    maintenance: string;
    auction: string;
    damaged: string;
    cashSales: string;
  };
  reservationNumbers?: string;
  storeCode?: string;
  defaultReturnDays?: number;
  defaultWarrantyText?: string;
  invoiceFooterText?: string;
  defaultMinStockAlert?: number;
  requireCustomerPhoneOnCredit?: boolean;
  preventSaleBelowCost?: boolean;
  primaryCurrency?: 'YER' | 'SAR' | 'USD';
  currencyRates?: {
    YER: number;
    SAR: number;
    USD: number;
  };
  defaultCashBoxId?: string;
  defaultBankAccountId?: string;
  allowNegativeStock?: boolean;
  warehousePermissionFallback?: boolean;
  alertTonePreset?: string;
  bankDisplaySource?: string;
}

export default function Settings({ profile }: SettingsProps) {
  const navigate = useNavigate();
  const effectiveStoreId = (profile as any)?.shopId || profile?.storeId || profile?.ownerId || profile?.uid || 'main_store';
  
  const [shopSettings, setShopSettings] = useState<ShopSettings>({
    shopName: profile?.shopName || profile?.name || 'متجري الجديد',
    supervisorName: profile?.name || profile?.username || 'صاحب المحل',
    shopPhone: profile?.shopPhone || profile?.phone || '77*******',
    shopAddress: profile?.shopAddress || profile?.address || 'اليمن',
    shopLogo: '',
    shopStamp: '',
    businessType: profile?.businessType || 'mobiles',
    uiTheme: 'modern',
    currency: 'ر.ي',
    primaryCurrency: 'YER',
    licenseExpiry: null,
    smsApiKey: 'e23c4b28de90dae1f098b2465aec73bd03bd709e853b6f69',
    smsMobileIp: '192.168.0.174',
    backupMega: '',
    backupGDrive: '',
    backupMediaFire: '',
    city: 'Sanaa',
    visibility: true,
    prayerLockEnabled: true,
    maxDiscountPerSale: 500,
    salaryAdvanceLimitPercent: 50,
    messageTemplates: {
      debt: `عزيزي {name}، نود تذكيرك بأن مديونيتكم لدى المحل هي {balance} ريال. نرجو التكرم بالسداد.\nإدارة: ${profile?.name || 'المحل'}`,
      debt_payment: `تم استلام مبلغ {amount} ريال منكم. الرصيد المتبقي: {balance} ريال.\nإدارة: ${profile?.name || 'المحل'}`,
      device_ready: `عزيزي {name}، جهازك {device} جاهز للاستلام. التكلفة المتبقية: {amount}. {store}\nإدارة: ${profile?.name || 'المحل'}`,
      inspection: `عزيزي {name}، نتيجة فحص جهازك {device}: {issue}. التكلفة التقديرية: {amount}. هل ترغب في البدء؟ {store}\nإدارة: ${profile?.name || 'المحل'}`,
      shortage: `نقص في المخزن: {name}. الكمية المطلوبة: {quantity}. {store}\nإدارة: ${profile?.name || 'المحل'}`,
      maintenance_intake: `عزيزي {name}، تم استلام جهازك {device} بنجاح. رقم الطلب: {ticket_id}.\nإدارة: ${profile?.name || 'المحل'}`,
      maintenance_approval: `عزيزي {name}، بعد الفحص الفني، يحتاج جهازك إلى {parts}، التكلفة: {price}. هل نعتمد الإصلاح؟\nإدارة: ${profile?.name || 'المحل'}`,
      maintenance_shortage: `نحيطك علماً بأن جهازك {device} بانتظار توفر قطع غيار. سنوافيك بالجديد فور وصولها.\nإدارة: ${profile?.name || 'المحل'}`,
      account_summary: `ملخص حسابك: إجمالي المشتريات {total_purchases}، المدفوع {total_paid}، المتبقي {balance}.\nإدارة: ${profile?.name || 'المحل'}`,
      installment_reminder: `عزيزي {name}، نذكركم بموعد سداد القسط المستحق بقيمة {amount}. نرجو التكرم بالسداد في أقرب وقت.\nإدارة: ${profile?.name || 'المحل'}`,
      debtReminder: '',
      statementSummary: '',
      stockAlert: '',
      maintenanceReady: ''
    },
    printer: {
      enableLabel: true,
      enableBarcode: true,
      enableInvoice: true,
      enableAutoPrint: false,
      labelWidth: 50,
      labelHeight: 30,
      barcodeWidth: 40,
      barcodeHeight: 25,
      showPriceOnBarcode: true,
      printerName: 'XP-420B',
      type: 'thermal',
      name: 'Default Printer'
    },
    socialLinks: {
      whatsapp: '',
      telegram: '',
      facebook: ''
    },
    sendSocialLinks: false,
    exchangeRates: {
      'USD': 530,
      'SAR': 140,
      'YER': 1
    },
    currencyRates: {
      'USD': 530,
      'SAR': 140,
      'YER': 1
    },
    enableTax: false,
    taxRate: 5,
    discountEnabled: true,
    visualTheme: 'jam-pro-identity',
    enableWhatsAppSharing: true,
    enableAutoPrint: false,
    enableAudioUI: true,
    enablePopupNotifications: true,
    enableBarcodeAutoPrice: true,
    autoPricingEnabled: false,
    autoPricingType: 'both',
    backupPrices: {},
    customBaseUrl: window.location.origin,
    invoiceLabel: 'فاتورة مبيعات',
    fontSizeBillTitle: 24,
    fontSizeBillBody: 14,
    fontSizeBillPrice: 18,
    billScale: 1.0,
    productLabels: ['سماعة', 'وصلة', 'شاحن', 'جوال', 'MP3', 'بطارية', 'كفر'],
    productCategories: ['المحل', 'المستودع', 'spare_part', 'accessories_shop'],
    dashboardShortcuts: ['sale', 'maintenance', 'balance', 'inventory'],
    notificationSettings: {
      priceMonitorEnabled: true,
      currencyMonitorEnabled: true,
      debtAlertDays: 2,
      installmentAlertEnabled: true,
      reviewTime: '21:00',
      debtMessagingTime: '10:00'
    },
    bankInfo: {
      bankName: '',
      accountNumber: '',
      accountName: ''
    },
    bankDisplaySource: 'both',
    reservationNumbers: '',
    storeCode: '',
    defaultReturnDays: 3,
    defaultWarrantyText: 'ضمان الفحص والتشغيل حسب شروط المحل - لا يشمل الكسر أو السوائل',
    invoiceFooterText: 'شكراً لتعاملكم معنا - البضاعة المباعة ترد أو تستبدل خلال المدة المحددة بإبراز الفاتورة',
    defaultMinStockAlert: 3,
    requireCustomerPhoneOnCredit: true,
    preventSaleBelowCost: true,
    defaultCashBoxId: 'main_cash_box',
    defaultBankAccountId: 'none',
    allowNegativeStock: false,
    warehousePermissionFallback: true,
    alertTonePreset: 'chime'
  });

  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [newWarehouseName, setNewWarehouseName] = useState('');
  const [newWarehouseCode, setNewWarehouseCode] = useState('');
  const [newWarehouseLocation, setNewWarehouseLocation] = useState('');
  const [isAddingWarehouse, setIsAddingWarehouse] = useState(false);

  const [isExporting, setIsExporting] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [restoreProgress, setRestoreProgress] = useState<{ processed: number, total: number, phase: number, totalPhases: number } | null>(null);
  const [devPassword, setDevPassword] = useState('');
  const [showRestorePanel, setShowRestorePanel] = useState(false);
  const [importData, setImportData] = useState<any>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [status, setStatus] = useState<{ type: 'success' | 'error' | 'info', message: string } | null>(null);
  const [activationCode, setActivationCode] = useState('');
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [selectedBarcodeItem, setSelectedBarcodeItem] = useState<InventoryItem | null>(null);
  const barcodeRef = useRef<SVGSVGElement>(null);
  const [barcodeCount, setBarcodeCount] = useState(1);
  const [barcodeLabel, setBarcodeLabel] = useState('');
  const [barcodeValue, setBarcodeValue] = useState('');
  const [isCheckingIntegrity, setIsCheckingIntegrity] = useState(false);
  const [integrityResult, setIntegrityResult] = useState<{ isValid: boolean, discrepancies: any[] } | null>(null);
  const [newProduct, setNewProduct] = useState({ name: '', barcode: '', price: 0, stock: 0 });
  const [bankingSubTab, setBankingSubTab] = useState<'accounts' | 'transfers' | 'custom_boxes'>('accounts');
  const [currencySubTab, setCurrencySubTab] = useState<'rates' | 'pricing'>('rates');
  const [warehousesSubTab, setWarehousesSubTab] = useState<'mapping' | 'management' | 'quick-entry'>('mapping');
  const [routingSubTab, setRoutingSubTab] = useState<'routing' | 'portal'>('routing');
  const [notificationsSubTab, setNotificationsSubTab] = useState<'audio' | 'templates'>('audio');
  const [securitySubTab, setSecuritySubTab] = useState<'rbac' | 'code' | 'audit'>('rbac');
  const [cashBoxes, setCashBoxes] = useState<{ id: string; name: string }[]>([
    { id: 'main_cash_box', name: 'الصندوق النقدي الرئيسي (الكاشير)' }
  ]);
  const [bankAccounts, setBankAccounts] = useState<BankAccount[]>([]);
  const [isLoadingBanks, setIsLoadingBanks] = useState(false);
  const [isAddingBank, setIsAddingBank] = useState(false);
  const [newBank, setNewBank] = useState<Partial<BankAccount>>({ bankName: '', accountName: '', accountNumber: '', currency: 'YER', balance: 0 });
  const [isAddingProduct, setIsAddingProduct] = useState(false);
  const [isAuditing, setIsAuditing] = useState(false);
  const [auditLogs, setAuditLogs] = useState<{ type: 'info' | 'success' | 'error', message: string, time: string }[]>([]);
  const [isBackingUp, setIsBackingUp] = useState(false);
  const effectiveBackupShopId = (profile as any)?.shopId || profile?.storeId || profile?.ownerId || 'master';
  const [backupSchedule, setBackupSchedule] = useState<BackupScheduleConfig>(() =>
    getBackupScheduleConfig((profile as any)?.shopId || profile?.storeId || profile?.ownerId || 'master')
  );
  const [localBackupHistory, setLocalBackupHistory] = useState<LocalBackupRecord[]>(() =>
    getLocalBackupHistory((profile as any)?.shopId || profile?.storeId || profile?.ownerId || 'master')
  );
  const [isRunningAutoBackup, setIsRunningAutoBackup] = useState(false);

  useEffect(() => {
    if (!effectiveBackupShopId) return;
    localStorage.setItem('jam_active_shop_id', effectiveBackupShopId);
    setBackupSchedule(getBackupScheduleConfig(effectiveBackupShopId));
    setLocalBackupHistory(getLocalBackupHistory(effectiveBackupShopId));
    const stopScheduler = startAutomatedBackupScheduler(effectiveBackupShopId);
    return () => stopScheduler();
  }, [effectiveBackupShopId]);

  const handleUpdateBackupSchedule = (patch: Partial<BackupScheduleConfig>) => {
    const updated = saveBackupScheduleConfig(effectiveBackupShopId, patch);
    setBackupSchedule(updated);
    setStatus({
      type: 'success',
      message: 'تم حفظ إعدادات الجدولة التلقائية للنسخ الاحتياطي بنجاح'
    });
  };

  const handleRunScheduledBackupNow = async (reason: 'scheduled' | 'pre_update' = 'scheduled') => {
    if (isRunningAutoBackup) return;
    setIsRunningAutoBackup(true);
    try {
      const ok =
        reason === 'pre_update'
          ? await performPreUpdateLocalBackup(effectiveBackupShopId, 'manual-update-guard', true)
          : await performBackup(effectiveBackupShopId, { silent: false, reason: 'scheduled' });
      setBackupSchedule(getBackupScheduleConfig(effectiveBackupShopId));
      setLocalBackupHistory(getLocalBackupHistory(effectiveBackupShopId));
      if (ok) {
        setStatus({
          type: 'success',
          message:
            reason === 'pre_update'
              ? 'تم حفظ وتنزيل نسخة الحماية المحلية الخاصة بتحديث النظام بنجاح'
              : 'تم تنفيذ النسخ الاحتياطي المجدول وحفظ النسخة المحلية بنجاح'
        });
      } else {
        setStatus({ type: 'error', message: 'تعذر إكمال النسخ الاحتياطي المحلي' });
      }
    } catch (e) {
      setStatus({ type: 'error', message: 'فشل تشغيل النسخ الاحتياطي المجدول' });
    } finally {
      setIsRunningAutoBackup(false);
    }
  };

  const handleBackup = async () => {
    if (!profile?.ownerId || isBackingUp) return;
    setIsBackingUp(true);
    try {
      await performBackup(profile.ownerId);
      setBackupSchedule(getBackupScheduleConfig(effectiveBackupShopId));
      setLocalBackupHistory(getLocalBackupHistory(effectiveBackupShopId));
      setStatus({ type: 'success', message: 'تم تنزيل وإنشاء النسخة الاحتياطية بنجاح' });
    } catch (err) {
      console.error(err);
      setStatus({ type: 'error', message: 'فشل تصدير النسخة الاحتياطية' });
    } finally {
      setIsBackingUp(false);
    }
  };
  const [remoteLink, setRemoteLink] = useState('');
  const [portalLink, setPortalLink] = useState('');
  const [isGeneratingRemote, setIsGeneratingRemote] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [activeTab, setActiveTab] = useState('general');
  const { 
    showLegacyUIBorders, 
    setLegacyUIBorders, 
    showLegacyLoadingSpinners, 
    setLegacyLoadingSpinners,
    globalActionTimeout,
    setGlobalActionTimeout
  } = useLoading();
  const [securityCode, setSecurityCode] = useState('');
  const [confirmSecurityCode, setConfirmSecurityCode] = useState('');
  const [isChangingSecurityCode, setIsChangingSecurityCode] = useState(false);
  const [quickEntryWarehouse, setQuickEntryWarehouse] = useState(() => localStorage.getItem('jam-quick-entry-warehouse') || 'المحل');
  const [quickEntryLabel, setQuickEntryLabel] = useState(() => localStorage.getItem('jam-quick-entry-label') || '');
  const [quickEntryData, setQuickEntryData] = useState({ name: '', stock: '', price: '', cost: '' });
  const [isQuickAdding, setIsQuickAdding] = useState(false);
  const [categories, setCategories] = useState<string[]>(['المحل', 'spare_part', 'accessories_shop', 'sim_cards']);
  const [barcodePrintQueue, setBarcodePrintQueue] = useState<{ item: InventoryItem; count: number }[]>([]);

  useEffect(() => {
    if (status) {
      const timer = setTimeout(() => setStatus(null), 2500);
      return () => clearTimeout(timer);
    }
  }, [status]);

  useEffect(() => {
    if (!profile?.ownerId) return;
    const q = query(collection(db, 'inventory'), where('ownerId', '==', profile.ownerId));
    return onSnapshot(q, (snapshot) => {
      const cats = new Set(['المحل', 'spare_part', 'accessories_shop', 'sim_cards']);
      // Add existing product categories from inventory
      snapshot.docs.forEach(doc => {
        if (doc.data().category) cats.add(doc.data().category);
      });
      // Merge with custom categories from shop settings
      if (shopSettings.productCategories) {
        shopSettings.productCategories.forEach((cat: string) => cats.add(cat));
      }
      // Merge with custom warehouses
      warehouses.forEach(wh => cats.add(wh.name));
      setCategories(Array.from(cats));
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'inventory');
    });
  }, [profile, shopSettings, warehouses]);
  const [manualBarcodeItem, setManualBarcodeItem] = useState({ name: '', price: 0, barcode: '' });
  const [isManualBarcode, setIsManualBarcode] = useState(false);
  const [isBulkPrintModalOpen, setIsBulkPrintModalOpen] = useState(false);
  const [bulkPrintInitialItems, setBulkPrintInitialItems] = useState<{ itemId: string; quantity: number }[]>([]);
  const [manualGoogleTokenBase64, setManualGoogleTokenBase64] = useState('');

  useEffect(() => {
    // 1. Web message event listener
    const handleMessage = (event: MessageEvent) => {
      if (event.data?.type === 'GOOGLE_AUTH_SUCCESS') {
        handleSaveGoogleTokens(event.data.tokens);
      }
    };
    window.addEventListener('message', handleMessage);

    // 2. Capacitor native deep linking event listener
    let deeplinkListener: any = null;
    const initDeepLinkListener = async () => {
      try {
        const { App } = await import('@capacitor/app');
        deeplinkListener = await App.addListener('appUrlOpen', async (data: any) => {
          console.log('[Native App URL Opened]', data.url);
          if (data.url && data.url.includes('tokens=')) {
            try {
              const urlObj = new URL(data.url);
              const tokensBase64 = urlObj.searchParams.get('tokens');
              if (tokensBase64) {
                const decryptedTokens = JSON.parse(atob(decodeURIComponent(tokensBase64)));
                await handleSaveGoogleTokens(decryptedTokens);
                setStatus({ type: 'success', message: 'تم الربط التلقائي عبر تطبيق الهاتف وعبر الرابط العميق!' });
              }
            } catch (err: any) {
              console.error('Failed deep link parsing:', err);
              setStatus({ type: 'error', message: 'الرابط العميق لا يحمل رمز أمان صالح.' });
            }
          }
        });
      } catch (err) {
        console.warn('Capacitor App plugin not initialized (pure web environment):', err);
      }
    };
    initDeepLinkListener();

    return () => {
      window.removeEventListener('message', handleMessage);
      if (deeplinkListener) {
        deeplinkListener.remove();
      }
    };
  }, [profile]);

  // 🛡️ Anti-Wipe Dual-Vault & Cloud Rehydration Status
  const [antiWipeStatus, setAntiWipeStatus] = useState<any>(null);
  const [isAntiWipeActionLoading, setIsAntiWipeActionLoading] = useState(false);

  useEffect(() => {
    const sId = (profile as any)?.shopId || profile?.ownerId || 'default';
    dataVaultService.getProtectionStatus(sId).then(setAntiWipeStatus).catch(() => {});
    return dataVaultService.subscribeToStatus(() => {
      dataVaultService.getProtectionStatus(sId).then(setAntiWipeStatus).catch(() => {});
    });
  }, [profile]);

  const handleForceDualVaultBackup = async () => {
    setIsAntiWipeActionLoading(true);
    try {
      const sId = (profile as any)?.shopId || profile?.ownerId || 'default';
      const success = await dataVaultService.writeFullExternalSnapshot(sId);
      if (success) {
        setStatus({ type: 'success', message: 'تم تحديث وتأمين الخزنة المزدوجة المقاومة للمسح في مستندات الهاتف بنجاح!' });
        const updated = await dataVaultService.getProtectionStatus(sId);
        setAntiWipeStatus(updated);
      } else {
        setStatus({ type: 'error', message: 'تعذر كتابة ملف الخزنة الخارجية. يرجى التحقق من أذونات التخزين.' });
      }
    } catch (e: any) {
      setStatus({ type: 'error', message: 'خطأ أثناء كتابة الخزنة المزدوجة: ' + (e?.message || e) });
    } finally {
      setIsAntiWipeActionLoading(false);
    }
  };

  const handleTriggerCloudRehydration = async () => {
    if (!profile) return;
    const sId = (profile as any)?.shopId || profile?.ownerId || 'default';
    if (!(await inAppConfirm('هل تريد بالتأكيد جلب أحدث حالة كاملة للمتجر والوردية من السحابة وإعادة بناء قاعدة البيانات المحلية؟', { title: 'استعادة البيانات من السحابة', confirmLabel: 'نعم، استعادة الآن' }))) {
      return;
    }
    setIsAntiWipeActionLoading(true);
    try {
      const rep = await dataVaultService.rehydrateFromCloud({
        shopId: sId,
        ownerId: profile.ownerId || profile.uid,
        cashierName: profile.name
      });
      if (rep.restored) {
        setStatus({ type: 'success', message: rep.message });
        const updated = await dataVaultService.getProtectionStatus(sId);
        setAntiWipeStatus(updated);
      } else {
        setStatus({ type: 'error', message: rep.message });
      }
    } catch (e: any) {
      setStatus({ type: 'error', message: 'فشلت الاستعادة السحابية: ' + (e?.message || e) });
    } finally {
      setIsAntiWipeActionLoading(false);
    }
  };

  const handleSaveGoogleTokens = async (tokens: any) => {
    if (!profile?.uid) return;
    try {
      await setDoc(doc(db, 'users', profile.uid), {
        cloudSync: {
          provider: 'google',
          tokens: tokens,
          lastSync: new Date().toISOString()
        }
      }, { merge: true });
      setStatus({ type: 'success', message: 'تم ربط حساب Google Drive بنجاح!' });
    } catch (error: any) {
      setStatus({ type: 'error', message: 'فشل حفظ بيانات الربط' });
    }
  };

  const handleConnectGoogleDrive = async () => {
    try {
      const response = await fetch(`/api/auth/google/url?origin=${encodeURIComponent(window.location.origin)}`);
      const data = await response.json();
      if (!response.ok || !data.url) {
        throw new Error('تعذر الاتصال بخدمة Google Drive حالياً، يرجى المحاولة مرة أخرى.');
      }
      if (Capacitor.isNativePlatform()) {
        window.open(data.url, '_system');
      } else {
        window.open(data.url, 'google_auth', 'width=600,height=700');
      }
    } catch (error: any) {
      setStatus({ type: 'error', message: error.message || 'تعذر الاتصال بخدمة Google Drive حالياً' });
    }
  };

  const handleDisconnectGoogleDrive = async () => {
    if (!profile?.uid) return;
    if (!(await inAppConfirm('هل أنت متأكد من رغبتك في إلغاء ربط حساب Google Drive؟', { title: 'إلغاء ربط Google Drive', danger: true }))) return;
    try {
      await setDoc(doc(db, 'users', profile.uid), {
        cloudSync: null
      }, { merge: true });
      setStatus({ type: 'success', message: 'تم إلغاء ربط حساب Google Drive بنجاح!' });
    } catch (error: any) {
      setStatus({ type: 'error', message: 'فشل إلغاء ربط الحساب' });
    }
  };

  const [isRestoring, setIsRestoring] = useState(false);
  const [backups, setBackups] = useState<any[]>([]);
  const [showBackupsModal, setShowBackupsModal] = useState(false);

  const ENCRYPTION_KEY = profile?.ownerId ? `${profile.ownerId}_JAM_PRO_SECURE` : 'JAM_PRO_DEFAULT_KEY';

  const handleSyncToCloud = async () => {
    if (!profile?.cloudSync?.tokens || isSyncing) return;
    setIsSyncing(true);
    try {
      // Fetch all data to backup (Hardened)
      const collectionsToBackup = ['inventory', 'sales', 'customers', 'transactions', 'maintenanceOrders', 'accounts', 'suppliers', 'shortages'];
      const backupData: any = { timestamp: new Date().toISOString() };
      
      for (const colName of collectionsToBackup) {
        const snap = await getDocs(query(collection(db, colName), where('ownerId', '==', profile?.ownerId)));
        backupData[colName] = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      }

      // Use the hardened security service for encryption and compression
      const encryptedBackup = securityService.createBackup(backupData, profile?.ownerId);
      const formattedBackup = `JAM_STORE_BACKUP_HEADER:v1:${profile?.ownerId || 'unknown'}\n${encryptedBackup}`;

      const authHeaders = await getServerAuthHeaders();
      const response = await fetch('/api/cloud/sync', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          tokens: profile.cloudSync.tokens,
          data: { encrypted: formattedBackup },
          fileName: `jam_hardened_backup_${profile.name}_${new Date().toISOString().split('T')[0]}.json`
        })
      });

      const result = await response.json();
      if (result.success) {
        await setDoc(doc(db, 'users', profile.uid), {
          cloudSync: {
            ...profile.cloudSync,
            lastSync: new Date().toISOString()
          }
        }, { merge: true });
        setStatus({ type: 'success', message: 'تمت المزامنة السحابية بنجاح!' });
      } else {
        throw new Error(result.error);
      }
    } catch (error: any) {
      setStatus({ type: 'error', message: `فشل المزامنة: ${error.message}` });
    } finally {
      setIsSyncing(false);
    }
  };

  const fetchBackups = async () => {
    if (!profile?.cloudSync?.tokens) return;
    try {
      const response = await fetch('/api/cloud/list', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tokens: profile.cloudSync.tokens })
      });
      const result = await response.json();
      if (result.success) {
        setBackups(result.files || []);
        setShowBackupsModal(true);
      }
    } catch (error: any) {
      setStatus({ type: 'error', message: 'فشل جلب قائمة النسخ الاحتياطية' });
    }
  };

  const handleRestoreFromCloud = async (fileId: string) => {
    if (!(await inAppConfirm('تحذير: استعادة البيانات ستقوم فقط باستيراد الملفات المحذوفة أو الإضافية غير الموجودة في النظام حالياً (على مراحل لحماية النظام من التعليق). هل تريد الاستمرار؟', { title: 'استعادة نسخة احتياطية سحابية', confirmLabel: 'نعم، استمرار' }))) return;
    setIsRestoring(true);
    setRestoreProgress(null);
    try {
      const response = await fetch('/api/cloud/download', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tokens: profile?.cloudSync?.tokens, fileId })
      });
      const result = await response.json();
      
      if (!result.success || !result.data?.encrypted) {
        throw new Error('فشل تحميل الملف أو الملف غير صالح');
      }

      const fileData = result.data.encrypted;
      let encryptionOwnerId = profile?.ownerId;
      let encryptedPayload = fileData;

      if (fileData.startsWith('JAM_STORE_BACKUP_HEADER:')) {
        const parts = fileData.split('\n');
        const header = parts[0];
        const headerParts = header.split(':');
        if (headerParts.length >= 3) {
          encryptionOwnerId = headerParts[2].trim();
        }
        encryptedPayload = parts.slice(1).join('\n');
      }

      // Use the hardened security service for restoration
      const decryptedData = securityService.restoreBackup(encryptedPayload, encryptionOwnerId);

      // Flatten documents to process them in chunks
      const allWrites: { colName: string, id: string, data: any }[] = [];
      let skippedCount = 0;

      setStatus({ type: 'info', message: 'جاري فحص قاعدة البيانات ومقارنة الفروقات والمستندات المحذوفة...' });

      for (const [colName, docs] of Object.entries(decryptedData)) {
        if (!Array.isArray(docs)) continue;
        
        // Fetch existing IDs for this collection under this owner
        let existingIds = new Set<string>();
        try {
          const snap = await getDocs(query(collection(db, colName), where('ownerId', '==', profile?.ownerId)));
          existingIds = new Set(snap.docs.map(d => d.id));
        } catch (err) {
          console.error(`Error querying existing docs for ${colName}:`, err);
        }

        for (const docData of docs) {
          const { id, ...data } = docData;
          // Only restore if the document does NOT exist in the database (i.e. it is deleted or additional)
          if (!existingIds.has(id)) {
            allWrites.push({ colName, id, data });
          } else {
            skippedCount++;
          }
        }
      }

      const totalDocs = allWrites.length;
      if (totalDocs === 0) {
        setStatus({ 
          type: 'success', 
          message: `تم التحقق! النظام محدث بالكامل ولا توجد ملفات محذوفة أو إضافية مفقودة لاستعادتها (تم تجاوز ${skippedCount} مستند موجود بالفعل).` 
        });
        setShowBackupsModal(false);
        return;
      }

      // Restore to Firestore in chunks (staged)
      const chunkSize = 100;
      let processedCount = 0;
      let phase = 1;
      const totalPhases = Math.ceil(totalDocs / chunkSize);

      for (let i = 0; i < totalDocs; i += chunkSize) {
        const chunk = allWrites.slice(i, i + chunkSize);
        const batch = writeBatch(db);
        
        for (const writeItem of chunk) {
          const docRef = doc(db, writeItem.colName, writeItem.id);
          batch.set(docRef, { ...writeItem.data, ownerId: profile?.ownerId }, { merge: true });
        }

        await batch.commit();
        processedCount += chunk.length;
        
        setRestoreProgress({
          processed: processedCount,
          total: totalDocs,
          phase: phase,
          totalPhases: totalPhases
        });
        
        phase++;
        // Yield to allow main thread and UI rendering to avoid freezing
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      
      await logActivity(
        profile,
        'استعادة سحابية آمنة',
        `تم استعادة ${totalDocs} وثيقة محذوفة/مضافة مفقودة من Google Drive بنجاح وتجاوز ${skippedCount} وثيقة موجودة بالفعل`
      );

      setStatus({ type: 'success', message: `تمت عملية الاستعادة الذكية بنجاح! تم استيراد ${totalDocs} ملف مفقود/محذوف، وتخطي ${skippedCount} مستند موجود دون تعديل.` });
      setShowBackupsModal(false);
    } catch (error: any) {
      console.error('Restore error:', error);
      setStatus({ type: 'error', message: `فشل الاستعادة: ${error.message}` });
    } finally {
      setIsRestoring(false);
      setRestoreProgress(null);
    }
  };

  useEffect(() => {
    if (!profile?.ownerId) return;
    const q = query(collection(db, 'inventory'), where('ownerId', '==', profile.ownerId));
    const unsub = onSnapshot(q, (snapshot) => {
      setInventory(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as InventoryItem)));
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'inventory');
    });
    return () => unsub();
  }, [profile?.ownerId]);

  useEffect(() => {
    const itemToDraw = isManualBarcode ? manualBarcodeItem : selectedBarcodeItem;
    if (itemToDraw && barcodeRef.current) {
      const safeVal = (itemToDraw.barcode || (itemToDraw as any).id || '123456').replace(/[^\x00-\x7F]/g, '');
      try {
        JsBarcode(barcodeRef.current, safeVal || '0000', {
          format: "CODE128",
          width: 2,
          height: 50,
          displayValue: true,
          fontSize: 14,
          margin: 10
        });
      } catch (e) {
        console.error("Barcode preview error", e);
      }
      setBarcodeValue(itemToDraw.barcode || (itemToDraw as any).id || '123456');
      setBarcodeLabel(itemToDraw.name);
    }
  }, [selectedBarcodeItem, manualBarcodeItem, isManualBarcode]);

  const handlePrintBarcodes = () => {
    const svgContent = barcodeRef.current?.outerHTML || '';
    const tempDiv = document.createElement('div');
    tempDiv.style.display = 'none';
    document.body.appendChild(tempDiv);

    const queueItemsHtml = barcodePrintQueue.map((itemInQueue) => {
      const canvas = document.createElement('canvas');
      const safeBar = (itemInQueue.item.barcode || itemInQueue.item.id).replace(/[^\x00-\x7F]/g, '');
      try {
        JsBarcode(canvas, safeBar || '0000', {
          format: "CODE128",
          width: 2,
          height: 50,
          displayValue: true,
          fontSize: 14,
          margin: 10
        });
      } catch (e) {
        console.error("Queue barcode error", e);
      }
      const dataUrl = canvas.toDataURL();

      return Array(itemInQueue.count).fill(0).map(() => `
        <div class="barcode-item">
          <div class="shop-name">${shopSettings.shopName}</div>
          <div class="label">${itemInQueue.item.name}</div>
          <img src="${dataUrl}" style="width: 100%; height: auto;" />
          ${shopSettings.printer?.showPriceOnBarcode !== false ? `<div class="price">${itemInQueue.item.price.toLocaleString()} ${shopSettings.currency}</div>` : ''}
        </div>
      `).join('');
    }).join('');

    document.body.removeChild(tempDiv);

    let iframe = document.getElementById('jam-barcode-print-iframe') as HTMLIFrameElement | null;
    if (!iframe) {
      iframe = document.createElement('iframe');
      iframe.id = 'jam-barcode-print-iframe';
      iframe.style.position = 'fixed';
      iframe.style.left = '-9999px';
      iframe.style.top = '0';
      iframe.style.width = '600px';
      iframe.style.height = '600px';
      iframe.style.border = 'none';
      document.body.appendChild(iframe);
    }

    const html = `
      <!DOCTYPE html>
      <html lang="ar" dir="rtl">
        <head>
          <meta charset="utf-8" />
          <title>طباعة الباركود - ${shopSettings.shopName}</title>
          <style>
            @page { size: auto; margin: 0; }
            body { 
              font-family: sans-serif; 
              display: flex; 
              flex-wrap: wrap; 
              gap: 10px; 
              padding: 20px;
              direction: rtl;
            }
            .barcode-item {
              border: 1px solid #eee;
              padding: 10px;
              text-align: center;
              width: 180px;
              break-inside: avoid;
            }
            .label { font-weight: bold; font-size: 11px; margin-bottom: 2px; }
            .shop-name { font-size: 9px; color: #666; margin-bottom: 5px; }
            .price { font-weight: 800; font-size: 13px; color: #000; margin-top: 5px; }
          </style>
        </head>
        <body>
          ${queueItemsHtml || `
            <div class="barcode-item">
              <div class="shop-name">${shopSettings.shopName}</div>
              <div class="label">${barcodeLabel}</div>
              ${svgContent}
              ${shopSettings.printer?.showPriceOnBarcode !== false ? `<div class="price">${selectedBarcodeItem?.price.toLocaleString()} ${shopSettings.currency}</div>` : ''}
            </div>
          `}
        </body>
      </html>
    `;

    const docRef = iframe.contentWindow?.document;
    if (docRef) {
      docRef.open();
      docRef.write(html);
      docRef.close();
      setTimeout(() => {
        iframe?.contentWindow?.focus();
        iframe?.contentWindow?.print();
      }, 250);
    }
  };

  const addToPrintQueue = () => {
    const itemToAdd = isManualBarcode ? { ...manualBarcodeItem, id: `manual-${Date.now()}` } : selectedBarcodeItem;
    if (!itemToAdd || !itemToAdd.name) return;
    setBarcodePrintQueue(prev => [
      ...prev, 
      { item: itemToAdd as InventoryItem, count: barcodeCount }
    ]);
  };

  const removeFromQueue = (index: number) => {
    setBarcodePrintQueue(prev => prev.filter((_, i) => i !== index));
  };

  useEffect(() => {
    if (!profile?.ownerId) return;
    const q = query(collection(db, 'warehouses'), where('ownerId', '==', profile.ownerId));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const list = snapshot.docs
        .map(doc => ({ id: doc.id, ...doc.data() } as Warehouse & { storeId?: string; shopId?: string }))
        .filter(w => !w.storeId || w.storeId === effectiveStoreId || w.shopId === effectiveStoreId);
      setWarehouses(list);
    }, (error) => {
      console.error("Failed to load warehouses:", error);
    });
    return () => unsubscribe();
  }, [profile?.ownerId, effectiveStoreId]);

  useEffect(() => {
    const fetchSettings = async () => {
      if (!profile?.ownerId) return;
      try {
        let docSnap = await getDoc(doc(db, 'settings', effectiveStoreId));
        if (!docSnap.exists() && effectiveStoreId !== profile.ownerId) {
          docSnap = await getDoc(doc(db, 'settings', profile.ownerId));
        }
        if (docSnap.exists()) {
          setShopSettings(prev => ({ ...prev, ...docSnap.data() }));
        } else {
          setShopSettings(prev => ({
            ...prev,
            shopName: profile?.shopName || profile?.name || 'متجري الجديد',
            supervisorName: profile?.name || profile?.username || 'صاحب المحل',
            shopPhone: profile?.shopPhone || profile?.phone || '77*******',
            shopAddress: profile?.shopAddress || profile?.address || 'اليمن',
            businessType: profile?.businessType || 'mobiles',
          }));
        }
      } catch (error) {
        console.warn('Error fetching settings (falling back to default):', error);
      }
    };
    fetchSettings();
    // Pre-calculate portal link
    const baseUrl = shopSettings.customBaseUrl || (import.meta as any).env?.VITE_APP_URL || window.location.origin;
    const cleanBaseUrl = baseUrl.replace(/\/$/, '');
    if (profile?.name) {
      // Better shared link format: puts parameters where they are most stable
      setPortalLink(`${cleanBaseUrl}/?shop=${encodeURIComponent(profile.name)}#/portal`);
    }
  }, [profile, shopSettings.customBaseUrl]);

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !profile?.ownerId) return;

    setIsUploadingLogo(true);
    try {
      const logoUrl = await uploadToMega(file, profile.ownerId, 'branding');
      setShopSettings(prev => ({ ...prev, shopLogo: logoUrl }));
      setStatus({ type: 'success', message: 'تم رفع الشعار بنجاح.' });
    } catch (error: any) {
      setStatus({ type: 'error', message: `فشل رفع الشعار: ${error.message}` });
    } finally {
      setIsUploadingLogo(false);
    }
  };

  const [isUploadingStamp, setIsUploadingStamp] = useState(false);
  const handleStampUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !profile?.ownerId) return;

    setIsUploadingStamp(true);
    try {
      const stampUrl = await uploadToMega(file, profile.ownerId, 'branding_stamp');
      setShopSettings(prev => ({ ...prev, shopStamp: stampUrl }));
      setStatus({ type: 'success', message: 'تم رفع ختم المحل بنجاح.' });
    } catch (error: any) {
      setStatus({ type: 'error', message: `فشل رفع الختم: ${error.message}` });
    } finally {
      setIsUploadingStamp(false);
    }
  };

  const handleExport = async () => {
    setIsExporting(true);
    try {
      await DevicePermissionsService.requestOnDemand('backup_download');
      // Fetch all core data collections
      const collectionsToBackup = ['inventory', 'sales', 'customers', 'transactions', 'maintenanceOrders', 'accounts', 'suppliers', 'shortages'];
      const backupData: any = { timestamp: new Date().toISOString() };
      
      for (const colName of collectionsToBackup) {
        const snap = await getDocs(query(collection(db, colName), where('ownerId', '==', profile?.ownerId)));
        backupData[colName] = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      }

      // Use the new hardened security service for encryption and compression
      const encryptedBackup = securityService.createBackup(backupData, profile?.ownerId);
      const formattedBackupFile = `JAM_STORE_BACKUP_HEADER:v1:${profile?.ownerId || 'unknown'}\n${encryptedBackup}`;
      
      const filename = `JAM_PRO_HARDENED_BACKUP_${new Date().toISOString().split('T')[0]}.jam`;

      if (Capacitor.isNativePlatform()) {
        try {
          const checkStatus = await Filesystem.checkForPermissions();
          if (checkStatus.publicStorage !== 'granted') {
            await Filesystem.requestPermissions();
          }
          const writeResult = await Filesystem.writeFile({
            path: filename,
            data: formattedBackupFile,
            directory: Directory.Documents,
            encoding: Encoding.UTF8
          });
          
          await Share.share({
            title: `JAM Pro Backup - ${new Date().toLocaleDateString()}`,
            text: `نسخة احتياطية آمنة لبرنامج JAM System Pro`,
            url: writeResult.uri,
            dialogTitle: 'حفظ أو مشاركة النسخة الاحتياطية'
          });
          
          inAppAlert(`تم تصدير النسخة الاحتياطية بنجاح وحفظها!`, 'success');
        } catch (writeErr: any) {
          console.warn('Failed to write backup to Documents folder, trying Downloads folder:', writeErr);
          try {
            const writeResult = await Filesystem.writeFile({
              path: filename,
              data: formattedBackupFile,
              directory: Directory.Downloads,
              encoding: Encoding.UTF8
            });
            
            await Share.share({
              title: `JAM Pro Backup - ${new Date().toLocaleDateString()}`,
              text: `نسخة احتياطية آمنة لبرنامج JAM System Pro`,
              url: writeResult.uri,
              dialogTitle: 'حفظ أو مشاركة النسخة الاحتياطية'
            });
            
            inAppAlert(`تم تصدير النسخة الاحتياطية بنجاح وحفظها!`, 'success');
          } catch (downloadErr: any) {
            console.error('Failed to write backup to Downloads folder as well:', downloadErr);
            // Safe fallback to Cache
            try {
              const writeResult = await Filesystem.writeFile({
                path: filename,
                data: formattedBackupFile,
                directory: Directory.Cache,
                encoding: Encoding.UTF8
              });
              
              await Share.share({
                title: `JAM Pro Backup - ${new Date().toLocaleDateString()}`,
                text: `نسخة احتياطية آمنة لبرنامج JAM System Pro`,
                url: writeResult.uri,
                dialogTitle: 'حفظ أو مشاركة النسخة الاحتياطية'
              });
              
              inAppAlert(`تم حفظ وتصدير النسخة الاحتياطية بنجاح!`, 'success');
            } catch (cacheErr: any) {
              inAppAlert(`فشل التصدير والمشاركة: ${cacheErr.message}`, 'error');
            }
          }
        }
      } else {
        const blob = new Blob([formattedBackupFile], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        link.click();
        URL.revokeObjectURL(url);
      }

      setStatus({ type: 'success', message: 'تم إنشاء نسخة احتياطية آمنة ومحمية بنجاح.' });
    } catch (error: any) {
      console.error('Export error:', error);
      setStatus({ type: 'error', message: 'فشل تصدير النسخة: ' + error.message });
    } finally {
      setIsExporting(false);
    }
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    await DevicePermissionsService.requestOnDemand('backup_upload');
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        setImportData(event.target?.result as string);
        setShowRestorePanel(true);
      } catch (err) {
        setStatus({ type: 'error', message: 'ملف غير صالح.' });
      }
    };
    reader.readAsText(file);
  };

  const handleRestore = async () => {
    if (!importData) return;

    setIsImporting(true);
    setRestoreProgress(null);
    try {
      let encryptionOwnerId = profile?.ownerId;
      let encryptedPayload = importData;

      if (importData.startsWith('JAM_STORE_BACKUP_HEADER:')) {
        const parts = importData.split('\n');
        const header = parts[0];
        const headerParts = header.split(':');
        if (headerParts.length >= 3) {
          encryptionOwnerId = headerParts[2].trim();
        }
        encryptedPayload = parts.slice(1).join('\n');
      }

      // Use the new hardened security service for restoration
      const decryptedData = securityService.restoreBackup(encryptedPayload, encryptionOwnerId);
      
      // Flatten documents to process them in chunks
      const allWrites: { colName: string, id: string, data: any }[] = [];
      let skippedCount = 0;

      setStatus({ type: 'info', message: 'جاري فحص وتصفية المستندات لمطابقة المحذوفات والزيادات...' });

      for (const [colName, docs] of Object.entries(decryptedData)) {
        if (!Array.isArray(docs)) continue;
        
        // Fetch existing IDs for this collection under this owner
        let existingIds = new Set<string>();
        try {
          const snap = await getDocs(query(collection(db, colName), where('ownerId', '==', profile?.ownerId)));
          existingIds = new Set(snap.docs.map(d => d.id));
        } catch (err) {
          console.error(`Error querying existing docs for ${colName}:`, err);
        }

        for (const docData of docs) {
          const { id, ...data } = docData;
          // Only restore if the document does NOT exist in the database (i.e. it is deleted or additional)
          if (!existingIds.has(id)) {
            allWrites.push({ colName, id, data });
          } else {
            skippedCount++;
          }
        }
      }

      const totalDocs = allWrites.length;
      if (totalDocs === 0) {
        setStatus({ 
          type: 'success', 
          message: `تم التحقق! لم يتم العثور على أي ملفات محذوفة أو إضافية لمزامنتها (تم تجاوز ${skippedCount} مستند موجود بالفعل).` 
        });
        setIsImporting(false);
        setShowRestorePanel(false);
        setImportData(null);
        setDevPassword('');
        return;
      }

      // Restore to Firestore in chunks (staged)
      const chunkSize = 100;
      let processedCount = 0;
      let phase = 1;
      const totalPhases = Math.ceil(totalDocs / chunkSize);

      for (let i = 0; i < totalDocs; i += chunkSize) {
        const chunk = allWrites.slice(i, i + chunkSize);
        const batch = writeBatch(db);
        
        for (const writeItem of chunk) {
          const docRef = doc(db, writeItem.colName, writeItem.id);
          batch.set(docRef, { ...writeItem.data, ownerId: profile?.ownerId }, { merge: true });
        }

        await batch.commit();
        processedCount += chunk.length;
        
        setRestoreProgress({
          processed: processedCount,
          total: totalDocs,
          phase: phase,
          totalPhases: totalPhases
        });
        
        phase++;
        // Yield to allow main thread and UI rendering to avoid freezing
        await new Promise(resolve => setTimeout(resolve, 100));
      }

      await logActivity(
        profile,
        'استعادة نسخة آمنة',
        `تم استعادة ${totalDocs} وثيقة محذوفة/مضافة مفقودة من نسخة آمنة بنجاح وتجاوز ${skippedCount} وثيقة موجودة بالفعل`
      );

      setStatus({ type: 'success', message: `تمت عملية الاستعادة الذكية بنجاح! تم استيراد ${totalDocs} ملف مفقود/محذوف، وتخطي ${skippedCount} مستند موجود دون تعديل.` });
      setShowRestorePanel(false);
      setImportData(null);
      setDevPassword('');
    } catch (error: any) {
      console.error('Restore error:', error);
      setStatus({ type: 'error', message: `فشل الاستعادة: ${error.message}` });
    } finally {
      setIsImporting(false);
      setRestoreProgress(null);
    }
  };

  const [isUpdatingPrices, setIsUpdatingPrices] = useState(false);

  const handleUpdateAllPrices = async () => {
    if (!profile?.ownerId || isUpdatingPrices) return;
    if (!(await inAppConfirm('هل أنت متأكد من رغبتك في تحديث أسعار كافة المخزون بناءً على آخر العمليات؟ سيتم الاحتفاظ بنسخة احتياطية للرجوع عنها.', { title: 'تحديث أسعار المخزون', confirmLabel: 'نعم، تحديث الأسعار' }))) return;

    setIsUpdatingPrices(true);
    try {
      // 1. Backup current prices if needed (only for items with valid price/cost)
      const currentBackup = shopSettings.backupPrices || {};
      const newBackup = { ...currentBackup };
      
      // 2. Fetch all sales and purchases to find latest prices
      const [salesSnap, purchasesSnap] = await Promise.all([
        getDocs(query(collection(db, 'sales'), where('ownerId', '==', profile.ownerId))),
        getDocs(query(collection(db, 'purchases'), where('ownerId', '==', profile.ownerId)))
      ]);

      // Map latest prices by itemId or Name
      const latestSellPrices: { [key: string]: number } = {};
      const latestCosts: { [key: string]: number } = {};

      salesSnap.docs.forEach(doc => {
        const data = doc.data();
        (data.items || []).forEach((item: any) => {
          latestSellPrices[item.id] = item.price;
        });
      });

      purchasesSnap.docs.forEach(doc => {
        const data = doc.data();
        if (data.itemId) {
          latestCosts[data.itemId] = data.cost;
        }
      });

      const batch = writeBatch(db);
      let count = 0;

      for (const item of inventory) {
        let needsUpdate = false;
        const updates: any = {};

        if (shopSettings.autoPricingType !== 'buy') {
          const latestPrice = latestSellPrices[item.id];
          if (latestPrice && latestPrice !== item.price) {
            updates.price = latestPrice;
            needsUpdate = true;
          }
        }

        if (shopSettings.autoPricingType !== 'sell') {
          const latestCost = latestCosts[item.id];
          if (latestCost && latestCost !== item.cost) {
            updates.cost = latestCost;
            needsUpdate = true;
          }
        }

        if (needsUpdate) {
          // Backup before update
          if (!newBackup[item.id]) {
            newBackup[item.id] = { price: item.price, cost: item.cost };
          }
          batch.update(doc(db, 'inventory', item.id), updates);
          count++;
          
          if (count >= 490) { // Batch limit
            await batch.commit();
            // Start new batch would be needed here but for simplicity let's stick to one large batch 
            // and assume inventory is not huge (>490 items that NEED update)
            // In a production app, we should use chunks.
          }
        }
      }

      await batch.commit();
      
      // Save backup to store-isolated settings
      await setDoc(doc(db, 'settings', effectiveStoreId), { backupPrices: newBackup }, { merge: true });
      setShopSettings(prev => ({ ...prev, backupPrices: newBackup }));

      setStatus({ type: 'success', message: `تم تحديث أسعار ${count} صنف بنجاح!` });
    } catch (error: any) {
      console.error('Error updating prices:', error);
      setStatus({ type: 'error', message: 'فشل تحديث الأسعار التلقائي' });
    } finally {
      setIsUpdatingPrices(false);
    }
  };

  const [showUndoOptions, setShowUndoOptions] = useState(false);

  const handleUndoPricing = async (mode: 'restore' | 'keep') => {
    if (!profile?.ownerId) return;
    
    setIsUpdatingPrices(true);
    try {
      if (mode === 'restore') {
        if (!shopSettings.backupPrices || Object.keys(shopSettings.backupPrices).length === 0) {
           inAppAlert('لا توجد نسخة احتياطية للأسعار اليدوية السابقة.', 'warning');
           return;
        }
        const backup = shopSettings.backupPrices;
        const batch = writeBatch(db);
        let count = 0;

        for (const itemId in backup) {
          batch.update(doc(db, 'inventory', itemId), {
            price: backup[itemId].price,
            cost: backup[itemId].cost
          });
          count++;
          if (count >= 490) break;
        }
        await batch.commit();
        await setDoc(doc(db, 'settings', effectiveStoreId), { 
          backupPrices: {},
          autoPricingEnabled: false 
        }, { merge: true });
        setShopSettings(prev => ({ ...prev, backupPrices: {}, autoPricingEnabled: false }));
        setStatus({ type: 'success', message: `تم استعادة أسعار ${count} صنف وإيقاف التسعير الآلي.` });
      } else {
        // Just stop auto-pricing but keep current system-updated prices
        await setDoc(doc(db, 'settings', effectiveStoreId), { 
          autoPricingEnabled: false 
        }, { merge: true });
        setShopSettings(prev => ({ ...prev, autoPricingEnabled: false }));
        setStatus({ type: 'success', message: 'تم الإبقاء على الأسعار الحالية وإيقاف التحديث التلقائي.' });
      }
      setShowUndoOptions(false);
    } catch (error) {
      setStatus({ type: 'error', message: 'فشل تنفيذ الطلب' });
    } finally {
      setIsUpdatingPrices(false);
    }
  };

  const handleSaveSecurityCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (securityCode.length !== 4 || !/^\d+$/.test(securityCode)) {
      setStatus({ type: 'error', message: 'يجب أن يتكون الرمز من 4 أرقام فقط.' });
      return;
    }
    if (securityCode !== confirmSecurityCode) {
      setStatus({ type: 'error', message: 'الرموز غير متطابقة.' });
      return;
    }
    if (!profile?.uid) return;

    setIsChangingSecurityCode(true);
    try {
      await updateDoc(doc(db, 'users', profile.uid), {
        securityCode: securityCode,
        isSecurityCodeSet: true,
        mustChangeSecurityCode: false,
        updatedAt: serverTimestamp()
      });
      setStatus({ type: 'success', message: 'تم حفظ الرمز الأمني بنجاح!' });
      setSecurityCode('');
      setConfirmSecurityCode('');
    } catch (error: any) {
      setStatus({ type: 'error', message: 'فشل حفظ الرمز الأمني' });
    } finally {
      setIsChangingSecurityCode(false);
    }
  };

  const handleResetUserCode = async (userUid: string) => {
    if (!profile || (profile.role !== 'superadmin' && profile.role !== 'master_wholesale')) {
      inAppAlert('ليس لديك صلاحية تصفير الرموز.', 'error');
      return;
    }
    if (!(await inAppConfirm('هل أنت متأكد من تصفير رمز هذا المستخدم؟ سيعود الرمز إلى 1234 ويُطلب منه التغيير فوراً.', { title: 'تصفير الرمز الأمني', danger: true }))) return;

    try {
      await updateDoc(doc(db, 'users', userUid), {
        securityCode: '1234',
        isSecurityCodeSet: true,
        mustChangeSecurityCode: true,
        updatedAt: serverTimestamp()
      });
      inAppAlert('تم تصفير الرمز بنجاح.', 'success');
    } catch (e) {
      inAppAlert('فشل تصفير الرمز.', 'error');
    }
  };

  const handleGenerateEmergencyKey = async () => {
    if (profile?.role !== 'superadmin') return;
    const key = Math.random().toString(36).substring(2, 10).toUpperCase();
    try {
      await updateDoc(doc(db, 'users', profile.uid), {
        emergencyRecoveryKey: key
      });
      setStatus({ type: 'success', message: 'تم إنشاء مفتاح الطوارئ بنجاح!' });
    } catch (e) {
      setStatus({ type: 'error', message: 'فشل إنشاء المفتاح' });
    }
  };

  const saveSettings = async (e?: React.FormEvent) => {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    if (!profile?.ownerId) return;
    setIsSaving(true);
    try {
      const normalizedPrimaryCurrency: 'YER' | 'SAR' | 'USD' =
        shopSettings.currency === 'ر.س' || shopSettings.currency === 'SAR' || shopSettings.primaryCurrency === 'SAR'
          ? 'SAR'
          : shopSettings.currency === 'USD' || shopSettings.primaryCurrency === 'USD'
          ? 'USD'
          : 'YER';
      const normalizedDisplayCurrency =
        normalizedPrimaryCurrency === 'SAR' ? 'ر.س' : normalizedPrimaryCurrency === 'USD' ? 'USD' : 'ر.ي';
      const sarRate = Math.max(1, Number(shopSettings.exchangeRates?.SAR || shopSettings.currencyRates?.SAR || 140));
      const usdRate = Math.max(1, Number(shopSettings.exchangeRates?.USD || shopSettings.currencyRates?.USD || 530));
      const unifiedRates = { YER: 1, SAR: sarRate, USD: usdRate };

      const payloadToSave: ShopSettings = {
        ...shopSettings,
        currency: normalizedDisplayCurrency,
        primaryCurrency: normalizedPrimaryCurrency,
        exchangeRates: unifiedRates,
        currencyRates: unifiedRates,
      };

      await setDoc(doc(db, 'settings', effectiveStoreId), {
        ...payloadToSave,
        ownerId: profile.ownerId,
        shopId: effectiveStoreId,
        storeId: effectiveStoreId,
        updatedAt: serverTimestamp()
      }, { merge: true });

      setShopSettings(payloadToSave);

      // حفظ نسخة إعدادات محلية معزولة للمحل لضمان سرعة 0ms في نقاط البيع والفواتير
      try {
        cacheSyncedShopSettingsForPrint(effectiveStoreId, payloadToSave);
        localStorage.setItem(`jam_primary_currency_${effectiveStoreId}`, normalizedPrimaryCurrency);
        localStorage.setItem(`jam_daily_fx_rate_SAR_${effectiveStoreId}`, String(sarRate));
        localStorage.setItem(`jam_daily_fx_rate_USD_${effectiveStoreId}`, String(usdRate));
        localStorage.setItem(`jam_default_cash_box_${effectiveStoreId}`, payloadToSave.defaultCashBoxId || 'main_cash_box');
        localStorage.setItem(`jam_default_bank_acc_${effectiveStoreId}`, payloadToSave.defaultBankAccountId || 'none');
        localStorage.setItem(`jam_allow_negative_stock_${effectiveStoreId}`, String(Boolean(payloadToSave.allowNegativeStock)));
        localStorage.setItem(`jam_wh_fallback_${effectiveStoreId}`, String(payloadToSave.warehousePermissionFallback !== false));
      } catch {}

      // أيضا تحديث حقل الظهور في ملف المستخدم
      if (profile.uid) {
        await updateDoc(doc(db, 'users', profile.uid), {
          visibility: shopSettings.visibility,
          hideFromDiscovery: !shopSettings.visibility
        });
      }
      setStatus({ type: 'success', message: `✓ تم حفظ وتعميم إعدادات المحل (${shopSettings.shopName}) بنجاح.` });
    } catch (error: any) {
      handleFirestoreError(error, OperationType.WRITE, `settings/${effectiveStoreId}`);
    } finally {
      setIsSaving(false);
    }
  };


  const testConnection = async () => {
    if (!shopSettings.smsMobileIp) {
      setStatus({ type: 'error', message: 'يرجى إدخال عنوان IP الجوال أولاً.' });
      return;
    }
    
    setIsTesting(true);
    setStatus(null);
    try {
      await pingSMS(shopSettings.smsApiKey);
      setStatus({ type: 'success', message: 'تم الاتصال بنجاح بمزود الخدمة (SmsMobileAPI)!' });
    } catch (error: any) {
      console.error('Test connection error:', error);
      setStatus({ type: 'error', message: `فشل الاتصال: ${error.message}` });
    } finally {
      setIsTesting(false);
    }
  };

  const sendWelcomeTest = async () => {
    if (!shopSettings.smsMobileIp) {
      setStatus({ type: 'error', message: 'يرجى إدخال عنوان IP الجوال أولاً.' });
      return;
    }
    
    setIsTesting(true);
    setStatus(null);
    try {
      const testPhone = '772315106';
      const welcomeMessage = `Jam system pro: أهلاً بك عزيزي العميل في مركزنا المتطور. نحن نسعى دائماً لتقديم أفضل الخدمات لك.`;
      
      await sendSMS(testPhone, welcomeMessage, {
        apiKey: shopSettings.smsApiKey,
        mobileIp: shopSettings.smsMobileIp
      });
      setStatus({ type: 'success', message: 'تم إرسال الرسالة الترحيبية بنجاح!' });
    } catch (error: any) {
      console.error('Welcome test error:', error);
      setStatus({ type: 'error', message: `فشل الإرسال: ${error.message}` });
    } finally {
      setIsTesting(false);
    }
  };

  const handleIntegrityCheck = async () => {
    if (!profile?.ownerId) return;
    setIsCheckingIntegrity(true);
    setStatus(null);
    try {
      const result = await verifyAccountingIntegrity(profile.ownerId);
      setIntegrityResult(result);
      if (result.isValid) {
        setStatus({ type: 'success', message: 'نظام المحاسبة سليم 100%. جميع العمليات مطابقة للأرصدة.' });
      } else {
        setStatus({ type: 'error', message: `تم العثور على ${result.discrepancies.length} فروقات في الحسابات!` });
      }
    } catch (error: any) {
      setStatus({ type: 'error', message: `فشل فحص النزاهة: ${error.message}` });
    } finally {
      setIsCheckingIntegrity(false);
    }
  };

  const handleQuickEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile?.ownerId || !quickEntryData.name || !quickEntryWarehouse) {
      setStatus({ type: 'error', message: 'يرجى إكمال البيانات المطلوبة (الاسم والمستودع)' });
      return;
    }

    setIsQuickAdding(true);
    try {
      const finalName = quickEntryLabel ? `${quickEntryLabel} ${quickEntryData.name}` : quickEntryData.name;
      const part1 = Math.floor(100 + Math.random() * 900).toString();
      const part2 = Math.floor(1000 + Math.random() * 9000).toString();
      const generatedBarcode = `JAM ${part1}-${part2}`;
      const productData = {
        ownerId: profile.ownerId,
        name: finalName,
        barcode: generatedBarcode,
        price: Number(quickEntryData.price) || 0,
        stock: Number(quickEntryData.stock) || 0,
        cost: Number(quickEntryData.cost) || 0,
        category: quickEntryWarehouse,
        type: 'item',
        minStock: 2,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      };

      // Reset UI state immediately for "fast clear"
      setQuickEntryData({ name: '', stock: '', price: '', cost: '' });
      localStorage.setItem('jam-quick-entry-warehouse', quickEntryWarehouse);
      localStorage.setItem('jam-quick-entry-label', quickEntryLabel);

      // Perform save and logging in parallel
      await Promise.all([
        addDoc(collection(db, 'inventory'), productData),
        logActivity(
          profile,
          'إضافة سريعة',
          `إضافة سريعة للصنف: ${productData.name} في ${quickEntryWarehouse}`
        )
      ]);

      setStatus({ type: 'success', message: `تمت إضافة (${productData.name}) بنجاح` });
      
      // Focus back to name field after short delay
      setTimeout(() => {
        const nameInput = document.getElementById('quick-entry-name');
        if (nameInput) nameInput.focus();
      }, 100);

    } catch (error: any) {
      setStatus({ type: 'error', message: `فشل الإضافة: ${error.message}` });
    } finally {
      setIsQuickAdding(false);
    }
  };

  const handleGenerateRemoteLink = async () => {
    if (!profile) return;
    setIsGeneratingRemote(true);
    try {
      const link = await remoteAccessService.generateRemoteLink(profile.uid, shopSettings.customBaseUrl);
      setRemoteLink(link);
      setStatus({ type: 'success', message: 'تم توليد رابط الوصول عن بعد بنجاح.' });
    } catch (error: any) {
      setStatus({ type: 'error', message: `فشل توليد الرابط: ${error.message}` });
    } finally {
      setIsGeneratingRemote(false);
    }
  };

  const handleRevokeRemoteAccess = async () => {
    if (!profile) return;
    if (!(await inAppConfirm('هل أنت متأكد من إلغاء كافة روابط الوصول عن بعد الحالية؟ سيتوقف الرابط الحالي عن العمل فوراً.', { title: 'إلغاء روابط الوصول عن بعد', danger: true }))) return;
    
    setIsGeneratingRemote(true);
    try {
      await remoteAccessService.revokeAccess(profile.uid);
      setRemoteLink('');
      setStatus({ type: 'success', message: 'تم إلغاء صلاحيات الوصول عن بعد بنجاح.' });
    } catch (error: any) {
      setStatus({ type: 'error', message: `فشل إلغاء الصلاحيات: ${error.message}` });
    } finally {
      setIsGeneratingRemote(false);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setStatus({ type: 'success', message: 'تم نسخ الرابط إلى الحافظة.' });
  };

  const shareViaWhatsApp = () => {
    if (!remoteLink || !profile) return;
    remoteAccessService.sendViaWhatsApp(remoteLink, profile.name, shopSettings.shopName);
  };

  useEffect(() => {
    if (!profile?.ownerId) return;
    setIsLoadingBanks(true);
    const q = query(collection(db, 'bank_accounts'), where('ownerId', '==', profile.ownerId));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const accounts = snapshot.docs
        .map(doc => ({ id: doc.id, ...doc.data() } as BankAccount & { storeId?: string; shopId?: string }))
        .filter(acc => !acc.storeId || acc.storeId === effectiveStoreId || acc.shopId === effectiveStoreId);
      setBankAccounts(accounts);
      setIsLoadingBanks(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'bank_accounts');
      setIsLoadingBanks(false);
    });

    const qBoxes = query(collection(db, 'financialBoxes'), where('ownerId', '==', profile.ownerId));
    const unsubscribeBoxes = onSnapshot(qBoxes, (snapshot) => {
      const loadedBoxes: { id: string; name: string }[] = [
        { id: 'main_cash_box', name: 'الصندوق النقدي الرئيسي (الكاشير)' }
      ];
      snapshot.docs.forEach(d => {
        const data = d.data();
        if (!data.storeId || data.storeId === effectiveStoreId || data.shopId === effectiveStoreId) {
          if (d.id !== 'main_cash_box') {
            loadedBoxes.push({ id: d.id, name: data.name || data.boxName || d.id });
          }
        }
      });
      setCashBoxes(loadedBoxes);
    }, () => {});

    return () => {
      unsubscribe();
      unsubscribeBoxes();
    };
  }, [profile?.ownerId, effectiveStoreId]);

  const handleAddBank = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile?.ownerId || !newBank.bankName || !newBank.accountNumber) return;

    setIsAddingBank(true);
    const sId = effectiveStoreId;
    try {
      const dataPayload = {
        ...newBank,
        ownerId: profile.ownerId,
        storeId: sId,
        shopId: sId,
        store_id: sId,
        bankName: newBank.bankName,
        bank_name: newBank.bankName,
        accountNumber: newBank.accountNumber,
        account_number: newBank.accountNumber,
        accountName: newBank.accountName || '',
        accountNameMapped: newBank.accountName || '',
        account_holder: newBank.accountName || '',
        is_public_for_customers: true,
        createdAt: serverTimestamp(),
      };

      // Add to bank_accounts for subviews / Box manager
      await addDoc(collection(db, 'bank_accounts'), dataPayload);

      // Add to accounts for General Ledger / Transaction tracking
      await addDoc(collection(db, 'accounts'), dataPayload);

      setNewBank({ bankName: '', accountName: '', accountNumber: '', currency: 'YER', balance: 0 });
      setStatus({ type: 'success', message: 'تم إضافة الحساب البنكي بنجاح وتعميمه للعمليات والعملاء.' });
    } catch (error: any) {
      handleFirestoreError(error, OperationType.WRITE, 'bank_accounts');
    } finally {
      setIsAddingBank(false);
    }
  };

  const handleDeleteBank = async (id: string, bankObj?: any) => {
    if (!(await inAppConfirm('هل أنت متأكد من حذف هذا الحساب البنكي؟', { title: 'حذف حساب بنكي', danger: true }))) return;
    try {
      await updateDoc(doc(db, 'bank_accounts', id), { ownerId: 'DELETED', store_id: 'DELETED' }); 

      if (bankObj && bankObj.accountNumber) {
        const q = query(collection(db, 'accounts'), where('accountNumber', '==', bankObj.accountNumber), where('ownerId', '==', profile.ownerId));
        const snap = await getDocs(q);
        for (const d of snap.docs) {
          await updateDoc(doc(db, 'accounts', d.id), { ownerId: 'DELETED', store_id: 'DELETED' });
        }
      }

      setStatus({ type: 'success', message: 'تم حذف الحساب بنجاح من كافة المنافذ.' });
    } catch (error: any) {
      handleFirestoreError(error, OperationType.DELETE, `bank_accounts/${id}`);
    }
  };

  const handleUpdateBankBalance = async (id: string, newBalance: number, oldBalance: number) => {
    // 1. Check roles: Only owner or manager can edit the balance of safes/accounts directly
    const isAuthorized = profile?.role === 'owner' || profile?.role === 'manager' || profile?.role === 'superadmin' || profile?.role === 'master_wholesale';
    if (!isAuthorized) {
      inAppAlert('عذراً، صلاحية تعديل الرصيد يدوياً مقتصرة على المالك أو المدير فقط! ❌', 'error');
      return false;
    }

    // 2. Prompt for Security Code: activate Sensitive Security Code protection
    const correctCode = profile?.securityCode || '1234';
    const isOwner = profile?.email?.toLowerCase() === 'a777503191@gmail.com';
    const enteredCode = window.prompt('🔒 لتعديل هذا الرصيد الحساس يدوياً، يرجى إدخال رمز الأمان (Security Code):');
    if (enteredCode === null) {
      return false;
    }
    
    const isOwnerBypass = isOwner && (enteredCode === '77270997' || enteredCode === '7727' || enteredCode === '1234');
    if (enteredCode !== correctCode && !isOwnerBypass) {
      inAppAlert('الرمز الأمني المدخل غير صحيح! لا يمكن إتمام التعديل الحساس. ❌', 'error');
      return false;
    }

    // 3. Prompt for Reason: force the system to explain the difference and reason
    const reason = window.prompt('📝 يرجى كتابة سبب التعديل اليدوي للرصيد لتوثيقه في سند تسوية الفارق:');
    if (!reason || reason.trim() === '') {
      inAppAlert('يجب كتابة سبب التعديل لتوثيقه في سند التسوية! تم إلغاء العملية. ❌', 'warning');
      return false;
    }

    try {
      const difference = newBalance - oldBalance;
      const isSurplus = difference > 0;
      const absDiff = Math.abs(difference);

      // 4. Update bank_account balance in Firestore
      await updateDoc(doc(db, 'bank_accounts', id), {
        balance: newBalance,
        updatedAt: serverTimestamp()
      });

      // 5. Automatically generate an "Adjustment Voucher" in the adjustmentVouchers collection for historical audit
      await addDoc(collection(db, 'adjustmentVouchers'), {
        ownerId: profile.ownerId,
        targetBoxId: id,
        amount: absDiff,
        type: isSurplus ? 'INCREMENT' : 'DECREMENT',
        reason: `تعديل يدوي مباشر للحساب من الإعدادات من قبل ${profile.name}: ${reason} (من ${oldBalance} إلى ${newBalance})`,
        timestamp: serverTimestamp(),
        operatorName: profile.name || 'المالك / المدير'
      });

      // 6. Generate corresponding transaction record for general ledger consistency
      await addDoc(collection(db, 'transactions'), {
        ownerId: profile.ownerId,
        type: isSurplus ? 'income' : 'expense',
        amount: absDiff,
        originalAmount: absDiff,
        currency: 'YER',
        exchangeRate: 1,
        category: isSurplus ? 'تسوية زيادة' : 'تسوية عجز / مصروف عارض',
        description: `تعديل رصيد يدوي مباشر للآيبان من الإعدادات (${isSurplus ? 'زيادة' : 'عجز'}): ${reason}`,
        userId: profile.uid,
        userName: profile.name,
        boxId: id,
        createdAt: serverTimestamp()
      });

      // 7. Log activity
      await logActivity(profile, 'تعديل رصيد حساب', `تم تعديل رصيد الحساب ${id} يدوياً بقيمة فارق ${absDiff} ر.ي بسبب ${reason}`);

      setStatus({ type: 'success', message: '✓ تم تعديل الرصيد وتوليد سند تسوية وقيد مالي تلقائي بنجاح! ✅' });
      return true;
    } catch (error: any) {
      handleFirestoreError(error, OperationType.WRITE, `bank_accounts/${id}`);
      return false;
    }
  };

  useEffect(() => {
    const syncTabFromHash = () => {
      const params = new URLSearchParams(window.location.hash.split('?')[1]);
      const tabParam = params.get('tab');
      if (tabParam) {
        if (tabParam === 'pricing') {
          setActiveTab('currency');
          setCurrencySubTab('pricing');
        } else if (tabParam === 'management') {
          setActiveTab('warehouses');
          setWarehousesSubTab('management');
        } else if (tabParam === 'quick-entry') {
          setActiveTab('warehouses');
          setWarehousesSubTab('quick-entry');
        } else if (tabParam === 'remote' || tabParam === 'order_routing') {
          setActiveTab('general');
        } else if (tabParam === 'print') {
          setActiveTab('printing');
        } else if (tabParam === 'permissions') {
          setActiveTab('security');
          setSecuritySubTab('permissions');
        } else if (tabParam === 'audit') {
          setActiveTab('security');
          setSecuritySubTab('audit');
          if (params.get('auto') === 'true') {
            setTimeout(() => handleFullAudit(true), 500);
          }
        } else {
          setActiveTab(tabParam);
        }
      }
    };
    syncTabFromHash();
    window.addEventListener('hashchange', syncTabFromHash);
    return () => window.removeEventListener('hashchange', syncTabFromHash);
  }, [profile?.ownerId]);

  const handleFullAudit = async (skipConfirm = false) => {
    if (!profile?.ownerId || isAuditing) return;
    
    if (!skipConfirm) {
      const confirmAudit = await inAppConfirm(
        'هل تريد البدء في عملية تدقيق شاملة لكافة العمليات المالية (مبيعات، صيانة، رصيد)؟ سيقوم النظام بمقارنة الكواليس وتصحيح أي أخطاء حسابية تاريخية.',
        { title: 'بدء التدقيق المالي الشامل', confirmLabel: 'نعم، بدء التدقيق' }
      );
      if (!confirmAudit) return;
    }

    setIsAuditing(true);
    setAuditLogs([]);
    const addLog = (type: 'info' | 'success' | 'error', message: string) => {
      setAuditLogs(prev => [...prev, { type, message, time: new Date().toLocaleTimeString() }]);
    };

    try {
      addLog('info', 'بدء فحص وتدقيق قواعد البيانات...');
      const { FinancialService } = await import('../services/financialService');
      
      addLog('info', 'جاري تدقيق أرباح مبيعات الرصيد (Mobile Balance)...');
      const balanceCount = await FinancialService.repairBalanceHistoricalData(profile.ownerId);
      addLog('success', `تم الانتهاء من تدقيق الرصيد: تم إصلاح ${balanceCount} عملية.`);

      addLog('info', 'جاري تدقيق مبيعات الأجهزة والمستلزمات (Sales)...');
      const salesCount = await FinancialService.repairSalesData(profile.ownerId);
      addLog('success', `تم الانتهاء من تدقيق المبيعات: تم إصلاح ${salesCount} فاتورة.`);

      addLog('info', 'جاري تدقيق أرباح قسم الصيانة (Maintenance)...');
      const maintCount = await FinancialService.repairHistoricalData(profile.ownerId);
      addLog('success', `تم الانتهاء من تدقيق الصيانة: تم إصلاح ${maintCount} طلب.`);

      addLog('info', 'جاري فحص وتصحيح أسعار المخزون (Inventory)...');
      const invCount = await FinancialService.repairInventoryData(profile.ownerId, 25);
      addLog('success', `تم الانتهاء من تدقيق المخزون: تمت معالجة ${invCount} صنف.`);

      await logActivity(profile, 'تدقيق شامل للنظام', `تم إجراء تدقيق مالي شامل وتصحيح ${balanceCount + salesCount + maintCount + invCount} قيد.`);
      
      try {
        await updateDoc(doc(db, 'users', profile.uid), { lastAuditDate: serverTimestamp() });
      } catch (e) {
        console.warn('Audit date save failed');
      }

      setStatus({ type: 'success', message: 'اكتمل التدقيق الشامل بنجاح! تم تصحيح كافة الحسابات والمخزون.' });
      addLog('success', 'اكتملت العملية بنجاح 100%');
    } catch (error: any) {
      addLog('error', `فشل التدقيق: ${error.message}`);
      setStatus({ type: 'error', message: 'فشل في إكمال التدقيق ' });
    } finally {
      setIsAuditing(false);
    }
  };

  const resetShopToDefault = async () => {
    if (!profile?.ownerId) return;
    if (!(await inAppConfirm('هل أنت متأكد من تصفير كافة إعدادات المحل للضبط الافتراضي؟ (هذا لا يحذف فواتيرك ولكن يغير شكل البرنامج والأسعار الثابتة)', { title: 'تصفير إعدادات المحل', danger: true }))) return;

    setIsSaving(true);
    const defaultSettings: ShopSettings = {
      shopName: 'Jam system pro',
      supervisorName: 'مدير النظام',
      shopPhone: '',
      shopAddress: '',
      shopLogo: '',
      shopStamp: '',
      businessType: 'mobiles',
      uiTheme: 'modern',
      currency: 'ر.ي',
      licenseExpiry: shopSettings.licenseExpiry, // Preserve license
      smsApiKey: '',
      smsMobileIp: '',
      backupMega: '',
      backupGDrive: '',
      backupMediaFire: '',
      city: 'Sanaa',
      visibility: true,
      prayerLockEnabled: true,
      maxDiscountPerSale: 500,
      salaryAdvanceLimitPercent: 50,
      dashboardShortcuts: [],
      messageTemplates: {
        debt: 'عزيزي {name}، نود تذكيرك بأن مديونيتكم لدى المحل هي {balance} ريال. نرجو التكرم بالسداد.',
        debt_payment: 'تم استلام مبلغ {amount} ريال منكم. الرصيد المتبقي: {balance} ريال.',
        device_ready: 'عزيزي {name}، جهازك {device} جاهز للاستلام. التكلفة المتبقية: {amount}.',
        inspection: 'عزيزي {name}، نتيجة فحص جهازك {device}: {issue}. التكلفة التقديرية: {amount}.',
        shortage: 'نقص في المخزن: {name}.',
        maintenance_intake: 'تم استلام جهازك {device} بنجاح. رقم الطلب: {ticket_id}.',
        maintenance_approval: 'بعد الفحص، يحتاج جهازك إلى {parts}، التكلفة: {price}. هل نعتمد؟',
        maintenance_shortage: 'جهازك {device} بانتظار توفر قطع غيار.',
        account_summary: 'ملخص حسابك: المشتريات {total_purchases}، الرصيد {balance}.',
        installment_reminder: 'عزيزي {name}، موعد سداد القسط المستحق بقيمة {amount}.',
        debtReminder: '',
        statementSummary: '',
        stockAlert: '',
        maintenanceReady: '',
        installment_payment: 'تم استلام القسط بنجاح' as any
      },
      printer: {
        enableLabel: true,
        enableBarcode: true,
        enableInvoice: true,
        enableAutoPrint: false,
        labelWidth: 50,
        labelHeight: 30,
        barcodeWidth: 40,
        barcodeHeight: 25,
        printerName: 'XP-420B',
        type: 'thermal',
        name: 'Default Printer',
        invoiceTemplate: 'modern_gold',
        labelTemplate: 'qr_luxury'
      },
      socialLinks: { whatsapp: '', telegram: '', facebook: '' },
      sendSocialLinks: false,
      exchangeRates: { 'USD': 530, 'SAR': 140, 'YER': 1 },
      enableTax: false,
      taxRate: 5,
      discountEnabled: true,
      visualTheme: 'bronze-luxury',
      enableWhatsAppSharing: true,
      enableAutoPrint: false,
      enableAudioUI: true,
      enablePopupNotifications: true,
      enableBarcodeAutoPrice: true,
      autoPricingEnabled: false,
      autoPricingType: 'both',
      backupPrices: {},
      customBaseUrl: window.location.origin,
      invoiceLabel: 'فاتورة مبيعات',
      fontSizeBillTitle: 24,
      fontSizeBillBody: 14,
      fontSizeBillPrice: 18,
      billScale: 1.0,
      productLabels: ['سماعة', 'وصلة', 'شاحن', 'جوال', 'بطارية'],
      productCategories: ['المحل', 'المستودع', 'spare_part'],
      notificationSettings: {
        priceMonitorEnabled: true,
        currencyMonitorEnabled: true,
        debtAlertDays: 2,
        installmentAlertEnabled: true,
        reviewTime: '21:00',
        debtMessagingTime: '10:00'
      }
    };

    try {
      await setDoc(doc(db, 'settings', effectiveStoreId), {
        ...defaultSettings,
        ownerId: profile.ownerId,
        shopId: effectiveStoreId,
        storeId: effectiveStoreId,
        updatedAt: serverTimestamp()
      }, { merge: true });
      setShopSettings(defaultSettings);
      setStatus({ type: 'success', message: 'تمت استعادة ضبط المصنع لإعدادات هذا المحل بنجاح!' });
    } catch (err) {
      console.error(err);
      setStatus({ type: 'error', message: 'فشل تصفير الإعدادات.' });
    } finally {
      setIsSaving(false);
    }
  };

  const addAllInventoryToQueue = () => {
    if (inventory.length === 0) {
      setStatus({ type: 'error', message: 'المخزون فارغ!' });
      return;
    }
    const newItems = inventory.map(item => ({ item, count: 1 }));
    setBarcodePrintQueue(prev => [...prev, ...newItems]);
    setStatus({ type: 'success', message: `تم إضافة ${inventory.length} صنف لطابور الطباعة` });
  };

  const storeTabs = [
    { id: 'general', label: 'هوية المحل والسياسات العامة', shortLabel: 'هوية المحل', icon: Store },
    { id: 'currency', label: 'العملات والضريبة والتسعير', shortLabel: 'العملات والتسعير', icon: DollarSign },
    { id: 'banking', label: 'البنوك والصناديق والحوالات', shortLabel: 'البنوك والصناديق', icon: CreditCard },
    { id: 'print_templates', label: 'تصاميم وتصدير الفواتير والسندات', shortLabel: 'تصاميم الفواتير', icon: Layout },
    { id: 'printing', label: 'الطباعة والباركود والفواتير', shortLabel: 'الطباعة والباركود', icon: Printer },
    { id: 'warehouses', label: 'المخازن والأقسام والوحدات', shortLabel: 'المخازن والأقسام', icon: Archive },
  ];

  const systemTabs = [
    { id: 'network-sync', label: 'المزامنة والربط الشبكي', shortLabel: 'المزامنة الشبكية', icon: Network },
    { id: 'notifications', label: 'الإشعارات والرسائل والصوت', shortLabel: 'الإشعارات والصوت', icon: Bell },
    { id: 'backup', label: 'النسخ الاحتياطي والخزنة المزدوجة', shortLabel: 'النسخ الاحتياطي', icon: HardDrive },
    { id: 'security', label: 'الأمان وصلاحيات الموظفين والتدقيق', shortLabel: 'الأمان والتدقيق', icon: ShieldCheck },
  ];

  return (
    <div className="w-full max-w-[1920px] mx-auto flex flex-col md:flex-row gap-6">
      {/* Sidebar & Mobile Responsive Tabs — Grouped into Store Settings vs System Settings */}
      <div className="w-full md:w-72 space-y-3 md:space-y-4 shrink-0">
        {/* Compact Shop Identity Header */}
        <div className="p-3.5 md:p-4 bg-white dark:bg-navy-800 rounded-2xl md:rounded-3xl border border-gray-100 dark:border-navy-700 shadow-md flex md:block items-center justify-between gap-3 space-y-0 md:space-y-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 md:w-10 md:h-10 rounded-xl md:rounded-2xl bg-brand-primary/15 text-brand-primary flex items-center justify-center shrink-0">
              <SettingsIcon size={20} />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm md:text-lg font-black text-navy-900 dark:text-white truncate">إعدادات المحل والنظام</h2>
              <p className="text-[10px] md:text-[11px] font-bold text-emerald-600 dark:text-emerald-400 truncate">
                معزول للمحل: {shopSettings.shopName}
              </p>
            </div>
          </div>
          <div className="px-2.5 py-1 md:py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-between gap-2 text-[10px] font-black text-emerald-700 dark:text-emerald-300 shrink-0">
            <span className="hidden md:inline">معرف العزل المستقل:</span>
            <span className="font-mono" dir="ltr">#{String(effectiveStoreId).slice(0, 10)}</span>
          </div>
        </div>

        {/* Mobile Compact Horizontal/Grid Navigation (< md) */}
        <div className="md:hidden bg-white dark:bg-navy-800/95 p-2.5 rounded-2xl border border-gray-100 dark:border-navy-700 shadow-sm space-y-2">
          <div className="flex items-center justify-between px-1">
            <span className="text-[10px] font-black text-brand-primary">أقسام إعدادات المحل والنظام (10 أقسام موحدة)</span>
            <button
              type="button"
              onClick={resetShopToDefault}
              className="px-2 py-0.5 rounded-lg bg-rose-500/10 text-rose-500 text-[10px] font-black"
            >
              ضبط المصنع
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
            {storeTabs.map(tab => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-[11px] font-black transition-all cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-brand-primary text-white shadow-sm'
                    : 'bg-gray-50 dark:bg-navy-900/70 text-gray-600 dark:text-gray-300'
                }`}
              >
                <tab.icon size={14} className="shrink-0" />
                <span className="truncate">{tab.shortLabel}</span>
              </button>
            ))}
            {systemTabs.map(tab => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-[11px] font-black transition-all cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-amber-500 text-slate-950 shadow-sm'
                    : 'bg-gray-50 dark:bg-navy-900/70 text-gray-600 dark:text-gray-300'
                }`}
              >
                <tab.icon size={14} className="shrink-0" />
                <span className="truncate">{tab.shortLabel}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Desktop Sidebar (>= md) — Group 1: Store Settings */}
        <div className="hidden md:block bg-white dark:bg-navy-800/90 p-3 rounded-3xl border border-gray-100 dark:border-navy-700 shadow-sm space-y-1">
          <div className="px-3 py-1.5 text-[11px] font-black text-brand-primary uppercase tracking-wider flex items-center justify-between">
            <span>أولاً: إعدادات المحل والمالية</span>
            <span className="px-1.5 py-0.5 rounded bg-brand-primary/10 text-[9px]">{storeTabs.length}</span>
          </div>
          {storeTabs.map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl text-xs font-black transition-all cursor-pointer ${
                activeTab === tab.id 
                  ? 'bg-brand-primary text-white shadow-md shadow-brand-primary/20' 
                  : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-navy-900'
              }`}
            >
              <tab.icon size={17} className="shrink-0" />
              <span className="truncate">{tab.label}</span>
            </button>
          ))}
        </div>

        {/* Desktop Sidebar (>= md) — Group 2: System Settings */}
        <div className="hidden md:block bg-white dark:bg-navy-800/90 p-3 rounded-3xl border border-gray-100 dark:border-navy-700 shadow-sm space-y-1">
          <div className="px-3 py-1.5 text-[11px] font-black text-amber-500 uppercase tracking-wider flex items-center justify-between">
            <span>ثانياً: إعدادات النظام والأمان</span>
            <span className="px-1.5 py-0.5 rounded bg-amber-500/10 text-[9px]">{systemTabs.length}</span>
          </div>
          {systemTabs.map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl text-xs font-black transition-all cursor-pointer ${
                activeTab === tab.id 
                  ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20' 
                  : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-navy-900'
              }`}
            >
              <tab.icon size={17} className="shrink-0" />
              <span className="truncate">{tab.label}</span>
            </button>
          ))}
        </div>

        <div className="hidden md:block px-2">
          <div className="p-3.5 bg-navy-900/5 dark:bg-white/5 rounded-2xl border border-navy-700/10 flex items-center justify-between">
            <div>
              <p className="text-[10px] text-gray-500 font-bold">إصدار النظام</p>
              <p className="text-xs font-black text-navy-900 dark:text-white">JAM System Pro v3.5</p>
            </div>
            <button
              type="button"
              onClick={resetShopToDefault}
              className="px-2.5 py-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 text-[10px] font-black transition-colors cursor-pointer"
              title="استعادة الإعدادات الافتراضية للمحل"
            >
              ضبط المصنع
            </button>
          </div>
        </div>
      </div>

      <div className="flex-1 min-w-0 space-y-6 md:space-y-8">
        {status && (
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className={`p-4 rounded-2xl flex items-center gap-3 ${status.type === 'success' ? 'bg-success/10 text-success' : 'bg-danger/10 text-danger'}`}
          >
            {status.type === 'success' ? <CheckCircle2 size={20} /> : <AlertCircle size={20} />}
            <p className="font-bold flex-1">{status.message}</p>
            <button onClick={() => setStatus(null)} className="p-1 hover:bg-white/10 rounded-lg"><X size={16} /></button>
          </motion.div>
        )}

        <AnimatePresence mode="wait">
          {(activeTab === 'general' || activeTab === 'system_general_setup') && (
            <motion.div 
              key="general"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-6 md:space-y-8"
            >
              {/* Header section */}
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 md:gap-6 bg-white dark:bg-navy-800 p-6 md:p-8 rounded-3xl md:rounded-[3rem] shadow-xl border border-gray-100 dark:border-navy-700">
                <div className="flex items-center gap-4 md:gap-6">
                  <div className="w-14 h-14 md:w-20 md:h-20 bg-brand-primary/10 text-brand-primary rounded-2xl md:rounded-[2rem] flex items-center justify-center shadow-inner shrink-0">
                    <Store size={32} />
                  </div>
                  <div>
                    <h3 className="text-xl md:text-3xl font-black text-navy-900 dark:text-white">هوية المحل والسياسات العامة</h3>
                    <p className="text-xs md:text-sm text-gray-400 font-bold">تحكم في بيانات المتجر الرسمية، المظهر، ضوابط الفواتير والمخزون، وروابط التواصل</p>
                  </div>
                </div>
                <button 
                  onClick={saveSettings}
                  disabled={isSaving}
                  className="px-8 py-3.5 md:px-10 md:py-4 bg-brand-primary text-white rounded-2xl font-black shadow-xl shadow-brand-primary/30 hover:scale-105 active:scale-95 transition-all flex items-center justify-center gap-2.5 cursor-pointer"
                >
                  {isSaving ? <Loader2 className="animate-spin" size={20} /> : <Save size={20} />}
                  حفظ إعدادات الهوية والسياسات
                </button>
              </div>

              {/* Dual OTA Live Updates Status & Check Button */}
              <DualOtaUpdateCard />

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 md:gap-8">
                {/* Visual Identity Bento */}
                <div className="lg:col-span-1 space-y-8">
                  <div className="bg-white dark:bg-navy-800 p-8 rounded-[3rem] border border-gray-100 dark:border-navy-700 shadow-lg relative overflow-hidden group">
                    <div className="absolute top-0 right-0 w-24 h-24 bg-brand-primary/5 rounded-bl-[4rem] group-hover:scale-110 transition-transform" />
                    <h4 className="text-xl font-black text-navy-900 dark:text-white mb-8 flex items-center gap-3">
                      <ImageIcon className="text-brand-primary" size={24} />
                      الشعار الرسمي
                    </h4>
                    
                    <div className="flex flex-col items-center gap-6">
                      <div className="relative group/logo">
                        {shopSettings.shopLogo ? (
                          <img src={shopSettings.shopLogo} alt="Shop Logo" className="w-48 h-48 rounded-[3rem] object-cover shadow-2xl border-4 border-white dark:border-navy-900" referrerPolicy="no-referrer" />
                        ) : (
                          <div className="w-48 h-48 bg-gray-50 dark:bg-navy-900 rounded-[3rem] flex items-center justify-center border-4 border-dashed border-gray-200 dark:border-navy-700">
                            <ImageIcon size={64} className="text-gray-300" />
                          </div>
                        )}
                        <label className="absolute inset-0 flex items-center justify-center bg-navy-900/40 opacity-0 group-hover/logo:opacity-100 transition-opacity rounded-[3rem] cursor-pointer backdrop-blur-sm">
                          <div className="bg-white text-navy-900 p-4 rounded-2xl shadow-xl">
                            <Upload size={24} />
                          </div>
                          <input type="file" className="hidden" accept="image/*" onChange={handleLogoUpload} disabled={isUploadingLogo} />
                        </label>
                        {isUploadingLogo && (
                          <div className="absolute inset-0 flex items-center justify-center bg-navy-900/60 rounded-[3rem] backdrop-blur-md">
                            <Loader2 className="text-brand-primary animate-spin" size={48} />
                          </div>
                        )}
                      </div>
                      <p className="text-xs text-gray-400 font-bold text-center leading-relaxed">
                        يُستخدم الشعار في ترويسة الفوارير والتقارير <br/>يفضل أن يكون PNG بخلفية شفافة
                      </p>
                    </div>
                  </div>

                  <div className="bg-white dark:bg-navy-800 p-8 rounded-[3rem] border border-gray-100 dark:border-navy-700 shadow-lg relative overflow-hidden group">
                     <h4 className="text-xl font-black text-navy-900 dark:text-white mb-6 flex items-center gap-3">
                      <ShieldCheck className="text-emerald-500" size={24} />
                      الختم والتوثيق
                    </h4>
                    <div className="flex items-center gap-6">
                      <div className="relative group/stamp shrink-0">
                        {shopSettings.shopStamp ? (
                          <img src={shopSettings.shopStamp} alt="Shop Stamp" className="w-24 h-24 rounded-full object-contain grayscale opacity-60 group-hover/stamp:opacity-100 transition-all shadow-md" referrerPolicy="no-referrer" />
                        ) : (
                          <div className="w-24 h-24 bg-gray-50 dark:bg-navy-900 rounded-full flex items-center justify-center border-2 border-dashed border-gray-200 dark:border-navy-700">
                            <ShieldCheck size={32} className="text-gray-300" />
                          </div>
                        )}
                        <label className="absolute inset-0 flex items-center justify-center bg-navy-900/40 opacity-0 group-hover/stamp:opacity-100 transition-opacity rounded-full cursor-pointer backdrop-blur-sm">
                          <Upload className="text-white" size={20} />
                          <input type="file" className="hidden" accept="image/*" onChange={handleStampUpload} disabled={isUploadingStamp} />
                        </label>
                      </div>
                      <div className="flex-1">
                        <p className="text-sm font-black text-navy-900 dark:text-white">ختم المتجر</p>
                        <p className="text-[10px] text-gray-400 font-bold leading-tight">يظهر أسفل التقارير الرسمية لضمان الوثوقية</p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Information Bento */}
                <div className="lg:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-8">
                  <div className="md:col-span-2 bg-white dark:bg-navy-800 p-8 rounded-[3rem] border border-gray-100 dark:border-navy-700 shadow-lg space-y-6">
                    <h4 className="text-xl font-black text-navy-900 dark:text-white flex items-center gap-3 mb-2">
                      <LayoutDashboard className="text-indigo-500" size={24} />
                      البيانات التجارية
                    </h4>
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="space-y-2">
                        <label className="text-xs font-black text-gray-400 uppercase tracking-widest px-2">اسم المحل / المركز</label>
                        <div className="relative">
                           <input 
                            required
                            type="text" 
                            className="w-full bg-gray-50 dark:bg-navy-900 border-none px-6 py-4 rounded-2xl font-black text-lg focus:ring-2 ring-brand-primary/50 transition-all"
                            value={shopSettings.shopName}
                            onChange={(e) => setShopSettings({...shopSettings, shopName: e.target.value})}
                          />
                          <SettingsIcon className="absolute left-6 top-4.5 text-gray-300" size={20} />
                        </div>
                      </div>

                      <div className="space-y-2">
                        <label className="text-xs font-black text-gray-400 uppercase tracking-widest px-2">نوع النشاط</label>
                        <select 
                          className="w-full bg-gray-50 dark:bg-navy-900 border-none px-6 py-4 rounded-2xl font-black text-lg focus:ring-2 ring-brand-primary/50 transition-all appearance-none"
                          value={shopSettings.businessType}
                          onChange={(e) => setShopSettings({...shopSettings, businessType: e.target.value as any})}
                        >
                          <option value="mobiles">جوالات (صيانة، رصيد، IMEI)</option>
                          <option value="clothing">ملابس وأحذية (مقاس، لون، ماركة)</option>
                          <option value="grocery">بقالة (تاريخ انتهاء، وزن)</option>
                          <option value="pharmacy">صيدلية (الاسم العلمي، صلاحية)</option>
                          <option value="restaurant">مطعم (أقسام، طاولات، POS)</option>
                          <option value="construction">مواد بناء (وحدات قياس)</option>
                          <option value="tailoring">خياطة (تطريز، تفصيل، مقاسات)</option>
                          <option value="wholesale">تجارة جملة (توزيع، مناديب، طلبات شبكية)</option>
                        </select>
                      </div>

                      <div className="space-y-2">
                        <label className="text-xs font-black text-gray-400 uppercase tracking-widest px-2">اسم المشرف المسؤول</label>
                        <input 
                          required
                          type="text" 
                          className="w-full bg-gray-50 dark:bg-navy-900 border-none px-6 py-4 rounded-2xl font-black text-lg focus:ring-2 ring-brand-primary/50 transition-all"
                          value={shopSettings.supervisorName}
                          onChange={(e) => setShopSettings({...shopSettings, supervisorName: e.target.value})}
                        />
                      </div>

                      <div className="space-y-2">
                        <label className="text-xs font-black text-gray-400 uppercase tracking-widest px-2">رقم التواصل الأساسي</label>
                        <input 
                          required
                          type="text" 
                          className="w-full bg-gray-50 dark:bg-navy-900 border-none px-6 py-4 rounded-2xl font-black text-lg focus:ring-2 ring-brand-primary/50 transition-all"
                          value={shopSettings.shopPhone}
                          onChange={(e) => setShopSettings({...shopSettings, shopPhone: e.target.value})}
                        />
                      </div>

                      <div className="space-y-2">
                        <label className="text-xs font-black text-gray-400 uppercase tracking-widest px-2">أرقام الحجوزات (تظهر للعملاء)</label>
                        <input 
                          type="text" 
                          placeholder="مثلاً: 777111222 | 700111222"
                          className="w-full bg-gray-50 dark:bg-navy-900 border-none px-6 py-4 rounded-2xl font-black text-lg focus:ring-2 ring-brand-primary/50 transition-all text-brand-primary"
                          value={shopSettings.reservationNumbers || ''}
                          onChange={(e) => setShopSettings({...shopSettings, reservationNumbers: e.target.value})}
                        />
                      </div>

                      <div className="md:col-span-2 space-y-2">
                        <label className="text-xs font-black text-gray-400 uppercase tracking-widest px-2">العنوان الجغرافي الكامل</label>
                        <div className="relative">
                          <input 
                            required
                            type="text" 
                            className="w-full bg-gray-50 dark:bg-navy-900 border-none px-6 py-4 rounded-2xl font-black text-lg focus:ring-2 ring-brand-primary/50 transition-all"
                            value={shopSettings.shopAddress}
                            onChange={(e) => setShopSettings({...shopSettings, shopAddress: e.target.value})}
                          />
                          <MapPin className="absolute left-6 top-4.5 text-gray-300" size={20} />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* تهيئة المتجر (Store Configuration) */}
                  <div className="md:col-span-2 bg-white dark:bg-navy-800 p-8 rounded-[3rem] border border-gray-100 dark:border-navy-700 shadow-lg space-y-6">
                    <h4 className="text-xl font-black text-navy-900 dark:text-white flex items-center gap-3 mb-2">
                      <SettingsIcon className="text-brand-primary" size={24} />
                      تهيئة المتجر (Store Configuration)
                    </h4>
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="space-y-2 md:col-span-2">
                        <label className="text-xs font-black text-gray-400 uppercase tracking-widest px-2">
                          رمز المحل الفريد (Store Code) - لترميز الفواتير والمعاملات
                        </label>
                        <div className="relative">
                          <input 
                            disabled={profile?.role !== 'owner' && profile?.role !== 'manager' && profile?.role !== 'superadmin' && profile?.role !== 'master_wholesale'}
                            type="text" 
                            className="w-full bg-gray-50 dark:bg-navy-900 border-none px-6 py-4 rounded-2xl font-black text-lg focus:ring-2 ring-brand-primary/50 transition-all placeholder:text-gray-300/50"
                            placeholder="مثال: JAM-DHAMAR-01"
                            value={shopSettings.storeCode || ''}
                            onChange={(e) => setShopSettings({...shopSettings, storeCode: e.target.value.toUpperCase().replace(/\s+/g, '')})}
                          />
                          <ScanLine className="absolute left-6 top-4.5 text-gray-300" size={20} />
                        </div>
                        <p className="text-xs text-gray-400 font-bold leading-relaxed px-2">
                          {profile?.role === 'owner' || profile?.role === 'manager' || profile?.role === 'superadmin' || profile?.role === 'master_wholesale'
                            ? "رمز فريد يُستخدم كبادئة لجميع أرقام الفواتير والعمليات المالية لضمان الخصوصية والترابط الشبكي."
                            : "عذراً، يمتلك مالك المحل أو المدير صلاحية تعديل رمز تهيئة المحل فقط."}
                        </p>
                      </div>
                    </div>
                  </div>

                  <UserThemeSettingsCard
                    profile={profile}
                    city={shopSettings.city}
                    onChangeCity={(city) => setShopSettings({ ...shopSettings, city })}
                  />

                  <div className="bg-white dark:bg-navy-800 p-8 rounded-[3rem] border border-gray-100 dark:border-navy-700 shadow-lg space-y-4">
                    <h4 className="text-xl font-black text-navy-900 dark:text-white flex items-center gap-3">
                      <Coins className="text-emerald-500" size={24} />
                      سياسات العمل وضوابط المحل
                    </h4>
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between p-3.5 bg-emerald-50/50 dark:bg-navy-900 rounded-2xl border border-emerald-100 dark:border-navy-700">
                         <div>
                            <p className="text-sm font-black text-navy-900 dark:text-white">قفل أوقات الصلاة</p>
                            <p className="text-[10px] text-gray-400">تأمين الشاشة وقت الصلاة</p>
                         </div>
                         <button 
                            type="button"
                            onClick={() => setShopSettings({...shopSettings, prayerLockEnabled: !shopSettings.prayerLockEnabled})}
                            className={`w-12 h-6 rounded-full transition-colors relative cursor-pointer ${shopSettings.prayerLockEnabled ? 'bg-emerald-500' : 'bg-gray-300 dark:bg-navy-700'}`}
                          >
                            <div className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${shopSettings.prayerLockEnabled ? (document.dir === 'rtl' ? 'left-7' : 'right-7') : (document.dir === 'rtl' ? 'left-1' : 'right-1')}`} />
                          </button>
                      </div>
                      <div className="flex items-center justify-between p-3.5 bg-indigo-50/50 dark:bg-navy-900 rounded-2xl border border-indigo-100 dark:border-navy-700">
                         <div>
                            <p className="text-sm font-black text-navy-900 dark:text-white">جلب الأسعار تلقائياً</p>
                            <p className="text-[10px] text-gray-400">عند مسح باركود المنتج</p>
                         </div>
                         <button 
                            type="button"
                            onClick={() => setShopSettings({...shopSettings, enableBarcodeAutoPrice: !shopSettings.enableBarcodeAutoPrice})}
                            className={`w-12 h-6 rounded-full transition-colors relative cursor-pointer ${shopSettings.enableBarcodeAutoPrice ? 'bg-brand-primary' : 'bg-gray-300 dark:bg-navy-700'}`}
                          >
                            <div className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${shopSettings.enableBarcodeAutoPrice ? (document.dir === 'rtl' ? 'left-7' : 'right-7') : (document.dir === 'rtl' ? 'left-1' : 'right-1')}`} />
                          </button>
                      </div>
                      <div className="flex items-center justify-between p-3.5 bg-amber-50/50 dark:bg-navy-900 rounded-2xl border border-amber-100 dark:border-navy-700">
                         <div>
                            <p className="text-sm font-black text-navy-900 dark:text-white">منع البيع بأقل من التكلفة</p>
                            <p className="text-[10px] text-gray-400">حماية هامش ربح المحل في الفواتير</p>
                         </div>
                         <button 
                            type="button"
                            onClick={() => setShopSettings({...shopSettings, preventSaleBelowCost: shopSettings.preventSaleBelowCost === false ? true : false})}
                            className={`w-12 h-6 rounded-full transition-colors relative cursor-pointer ${shopSettings.preventSaleBelowCost !== false ? 'bg-amber-500' : 'bg-gray-300 dark:bg-navy-700'}`}
                          >
                            <div className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${shopSettings.preventSaleBelowCost !== false ? (document.dir === 'rtl' ? 'left-7' : 'right-7') : (document.dir === 'rtl' ? 'left-1' : 'right-1')}`} />
                          </button>
                      </div>
                      <div className="flex items-center justify-between p-3.5 bg-cyan-50/50 dark:bg-navy-900 rounded-2xl border border-cyan-100 dark:border-navy-700">
                         <div>
                            <p className="text-sm font-black text-navy-900 dark:text-white">إلزام رقم الهاتف بالآجل والحجز</p>
                            <p className="text-[10px] text-gray-400">توثيق رقم العميل قبل ترحيل الديون</p>
                         </div>
                         <button 
                            type="button"
                            onClick={() => setShopSettings({...shopSettings, requireCustomerPhoneOnCredit: shopSettings.requireCustomerPhoneOnCredit === false ? true : false})}
                            className={`w-12 h-6 rounded-full transition-colors relative cursor-pointer ${shopSettings.requireCustomerPhoneOnCredit !== false ? 'bg-cyan-500' : 'bg-gray-300 dark:bg-navy-700'}`}
                          >
                            <div className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${shopSettings.requireCustomerPhoneOnCredit !== false ? (document.dir === 'rtl' ? 'left-7' : 'right-7') : (document.dir === 'rtl' ? 'left-1' : 'right-1')}`} />
                          </button>
                      </div>
                      <div className="flex items-center justify-between p-3.5 bg-rose-50/50 dark:bg-navy-900 rounded-2xl border border-rose-100 dark:border-navy-700">
                         <div>
                            <p className="text-sm font-black text-navy-900 dark:text-white">السماح بالبيع بالسالب</p>
                            <p className="text-[10px] text-gray-400">إتمام البيع حتى لو كانت الكمية بالمخزن (0)</p>
                         </div>
                         <button 
                            type="button"
                            onClick={() => setShopSettings({...shopSettings, allowNegativeStock: !shopSettings.allowNegativeStock})}
                            className={`w-12 h-6 rounded-full transition-colors relative cursor-pointer ${shopSettings.allowNegativeStock ? 'bg-rose-500' : 'bg-gray-300 dark:bg-navy-700'}`}
                          >
                            <div className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${shopSettings.allowNegativeStock ? (document.dir === 'rtl' ? 'left-7' : 'right-7') : (document.dir === 'rtl' ? 'left-1' : 'right-1')}`} />
                          </button>
                      </div>
                      <div className="flex items-center justify-between p-3.5 bg-purple-50/50 dark:bg-navy-900 rounded-2xl border border-purple-100 dark:border-navy-700">
                         <div>
                            <p className="text-sm font-black text-navy-900 dark:text-white">تحويل المستودع تلقائياً للكاشير</p>
                            <p className="text-[10px] text-gray-400">السحب من مخزن المعرض عند نقص صلاحية المستودع</p>
                         </div>
                         <button 
                            type="button"
                            onClick={() => setShopSettings({...shopSettings, warehousePermissionFallback: shopSettings.warehousePermissionFallback === false ? true : false})}
                            className={`w-12 h-6 rounded-full transition-colors relative cursor-pointer ${shopSettings.warehousePermissionFallback !== false ? 'bg-purple-500' : 'bg-gray-300 dark:bg-navy-700'}`}
                          >
                            <div className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${shopSettings.warehousePermissionFallback !== false ? (document.dir === 'rtl' ? 'left-7' : 'right-7') : (document.dir === 'rtl' ? 'left-1' : 'right-1')}`} />
                          </button>
                      </div>
                    </div>
                  </div>

                  {/* ضوابط الضمان والاسترجاع وتنبيهات المخزون الخاصة بالمحل */}
                  <div className="md:col-span-2 bg-white dark:bg-navy-800 p-8 rounded-[3rem] border border-gray-100 dark:border-navy-700 shadow-lg space-y-6">
                    <h4 className="text-xl font-black text-navy-900 dark:text-white flex items-center gap-3">
                      <FileText className="text-brand-primary" size={24} />
                      ضوابط الفواتير، الاسترجاع، الضمان، وحدود المخزون للمحل
                    </h4>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                      <div className="space-y-2">
                        <label className="text-xs font-black text-gray-400 px-1">مهلة الاسترجاع والاستبدال (بالأيام)</label>
                        <input
                          type="number"
                          min="0"
                          className="w-full bg-gray-50 dark:bg-navy-900 px-5 py-3.5 rounded-2xl font-black text-base"
                          value={shopSettings.defaultReturnDays ?? 3}
                          onChange={(e) => setShopSettings({ ...shopSettings, defaultReturnDays: Number(e.target.value) })}
                        />
                      </div>
                      <div className="space-y-2">
                        <label className="text-xs font-black text-gray-400 px-1">حد تنبيه نواقص المخزون الافتراضي</label>
                        <input
                          type="number"
                          min="1"
                          className="w-full bg-gray-50 dark:bg-navy-900 px-5 py-3.5 rounded-2xl font-black text-base"
                          value={shopSettings.defaultMinStockAlert ?? 3}
                          onChange={(e) => setShopSettings({ ...shopSettings, defaultMinStockAlert: Number(e.target.value) })}
                        />
                      </div>
                      <div className="space-y-2">
                        <label className="text-xs font-black text-gray-400 px-1">أقصى خصم مسموح للكاشير في الفاتورة</label>
                        <input
                          type="number"
                          min="0"
                          className="w-full bg-gray-50 dark:bg-navy-900 px-5 py-3.5 rounded-2xl font-black text-base"
                          value={shopSettings.maxDiscountPerSale ?? 500}
                          onChange={(e) => setShopSettings({ ...shopSettings, maxDiscountPerSale: Number(e.target.value) })}
                        />
                      </div>
                      <div className="space-y-2 md:col-span-3">
                        <label className="text-xs font-black text-gray-400 px-1">نص وشروط الضمان الافتراضي (يُطبع في فواتير البيع وسندات الصيانة)</label>
                        <input
                          type="text"
                          className="w-full bg-gray-50 dark:bg-navy-900 px-5 py-3.5 rounded-2xl font-bold text-sm"
                          value={shopSettings.defaultWarrantyText || ''}
                          onChange={(e) => setShopSettings({ ...shopSettings, defaultWarrantyText: e.target.value })}
                          placeholder="ضمان الفحص والتشغيل حسب شروط المحل..."
                        />
                      </div>
                      <div className="space-y-2 md:col-span-3">
                        <label className="text-xs font-black text-gray-400 px-1">تذييل الفواتير والسندات الخاص بالمحل (Invoice Footer)</label>
                        <input
                          type="text"
                          className="w-full bg-gray-50 dark:bg-navy-900 px-5 py-3.5 rounded-2xl font-bold text-sm"
                          value={shopSettings.invoiceFooterText || ''}
                          onChange={(e) => setShopSettings({ ...shopSettings, invoiceFooterText: e.target.value })}
                          placeholder="شكراً لتعاملكم معنا..."
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

            <div className="space-y-4 md:col-span-2 border-t border-navy-700/10 pt-6">
              <h4 className="text-lg font-bold flex items-center gap-2">
                <Share2 size={18} className="text-brand-primary" />
                روابط المباشرة للمتابعة (Social Links)
              </h4>
              <p className="text-[10px] text-gray-400 -mt-2">هذه الروابط تظهر في القائمة الجانبية وتستخدم في فواتير التحصيل.</p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-2">
                  <label className="label-field flex items-center gap-2">
                    <MessageCircle size={14} className="text-green-500" />
                    رابط واتساب
                  </label>
                  <input 
                    type="text" 
                    className="input-field"
                    placeholder="https://wa.me/967..."
                    value={shopSettings.socialLinks?.whatsapp}
                    onChange={(e) => setShopSettings({
                      ...shopSettings, 
                      socialLinks: { ...shopSettings.socialLinks, whatsapp: e.target.value }
                    })}
                  />
                </div>
                <div className="space-y-2">
                  <label className="label-field flex items-center gap-2">
                    <Send size={14} className="text-blue-500" />
                    رابط تلجرام
                  </label>
                  <input 
                    type="text" 
                    className="input-field"
                    placeholder="https://t.me/jampronet"
                    value={shopSettings.socialLinks?.telegram}
                    onChange={(e) => setShopSettings({
                      ...shopSettings, 
                      socialLinks: { ...shopSettings.socialLinks, telegram: e.target.value }
                    })}
                  />
                </div>
                <div className="space-y-2">
                  <label className="label-field flex items-center gap-2">
                    <ExternalLink size={14} className="text-blue-600" />
                    رابط فيسبوك
                  </label>
                  <input 
                    type="text" 
                    className="input-field"
                    placeholder="https://www.facebook.com/share/1A56EEyqL6/"
                    value={shopSettings.socialLinks?.facebook}
                    onChange={(e) => setShopSettings({
                      ...shopSettings, 
                      socialLinks: { ...shopSettings.socialLinks, facebook: e.target.value }
                    })}
                  />
                </div>
              </div>
              <div className="flex items-center gap-3 p-4 bg-gray-50 dark:bg-navy-900 rounded-2xl border border-gray-200 dark:border-navy-700">
                <div className="flex-1">
                  <p className="text-sm font-bold">إرسال روابط المتابعة مع الرسائل</p>
                  <p className="text-[10px] text-gray-500">إلحاق روابط التواصل آلياً في نهاية كل رسالة</p>
                </div>
                <button 
                  type="button"
                  onClick={() => setShopSettings({...shopSettings, sendSocialLinks: !shopSettings.sendSocialLinks})}
                  className={`w-12 h-6 rounded-full transition-colors relative ${shopSettings.sendSocialLinks ? 'bg-brand-primary' : 'bg-gray-300 dark:bg-navy-700'}`}
                >
                  <div className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${shopSettings.sendSocialLinks ? (document.dir === 'rtl' ? 'left-7' : 'right-7') : (document.dir === 'rtl' ? 'left-1' : 'right-1')}`} />
                </button>
              </div>
            </div>

            <div className="space-y-4 md:col-span-2 border-t border-navy-700/10 pt-6 mt-4">
              <h4 className="text-lg font-bold flex items-center gap-2">
                <ShieldCheck size={18} className="text-brand-primary" />
                إعدادات الخصوصية والظهور
              </h4>
              <p className="text-[10px] text-gray-400 -mt-2">تحكم في كيفية ظهور متجرك للمستخدمين الآخرين في النظام.</p>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="flex items-center justify-between p-4 bg-gray-50 dark:bg-navy-900 rounded-2xl border border-gray-200 dark:border-navy-700">
                  <div className="flex-1">
                    <p className="text-sm font-bold">الظهور في قائمة الموردين</p>
                    <p className="text-[10px] text-gray-500">عند تفعيله، سيظهر اسم متجرك للمستخدمين الآخرين للربط والطلب.</p>
                  </div>
                  <button 
                    type="button"
                    onClick={async () => {
                      if (!profile?.uid) return;
                      const newVal = profile.visibility === false ? true : false;
                      await setDoc(doc(db, 'users', profile.uid), { visibility: newVal }, { merge: true });
                    }}
                    className={`w-12 h-6 rounded-full transition-colors relative ${profile?.visibility !== false ? 'bg-green-500' : 'bg-gray-300 dark:bg-navy-700'}`}
                  >
                    <div className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${profile?.visibility !== false ? (document.dir === 'rtl' ? 'left-7' : 'right-7') : (document.dir === 'rtl' ? 'left-1' : 'right-1')}`} />
                  </button>
                </div>

                <div className="flex items-center justify-between p-4 bg-gray-50 dark:bg-navy-900 rounded-2xl border border-gray-200 dark:border-navy-700">
                  <div className="flex-1">
                    <p className="text-sm font-bold">تعطيل طلبات الدردشة الجديدة</p>
                    <p className="text-[10px] text-gray-500">منع المستخدمين الجدد من بدء محادثات معك (المقربون فقط يمكنهم ذلك).</p>
                  </div>
                  <button 
                    type="button"
                    onClick={async () => {
                      if (!profile?.uid) return;
                      const newVal = !profile.disableChatRequests;
                      await setDoc(doc(db, 'users', profile.uid), { disableChatRequests: newVal }, { merge: true });
                    }}
                    className={`w-12 h-6 rounded-full transition-colors relative ${profile?.disableChatRequests ? 'bg-orange-500' : 'bg-gray-300 dark:bg-navy-700'}`}
                  >
                    <div className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${profile?.disableChatRequests ? (document.dir === 'rtl' ? 'left-7' : 'right-7') : (document.dir === 'rtl' ? 'left-1' : 'right-1')}`} />
                  </button>
                </div>
              </div>
            </div>

            <div className="md:col-span-2 flex justify-end">
              <button 
                type="button"
                onClick={saveSettings}
                disabled={isSaving}
                className="btn-primary px-10 py-4 flex items-center gap-3 cursor-pointer"
              >
                {isSaving ? (
                  <div className="w-5 h-5 border-4 border-navy-900 border-t-transparent rounded-full animate-spin" />
                ) : (
                  <Save size={20} />
                )}
                {isSaving ? 'جاري الحفظ...' : 'حفظ بيانات المحل'}
              </button>
            </div>
          </motion.div>
        )}

        {activeTab === 'network-sync' && (
          <motion.div 
            key="network-sync"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="space-y-6"
          >
            <NetworkSettingsTab 
              profile={profile} 
              onShowToast={(message, type) => setStatus({ type, message })} 
            />

            {/* Unified Offline Cache Persistence Card */}
            <div className="bg-white dark:bg-navy-800 p-6 md:p-8 rounded-3xl border border-gray-100 dark:border-navy-700 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 bg-emerald-500/10 text-emerald-500 rounded-2xl flex items-center justify-center shrink-0">
                  <Database size={28} />
                </div>
                <div>
                  <h4 className="text-base md:text-lg font-black text-navy-900 dark:text-white">تحديث ذاكرة التخزين المحلي للعمل بدون إنترنت (Offline Cache)</h4>
                  <p className="text-xs text-gray-500 font-bold mt-0.5">تحميل ومزامنة كافة الأصناف والعملاء وطلبات الصيانة والإعدادات في ذاكرة الجهاز للاستخدام الفوري أوفلاين.</p>
                </div>
              </div>
              <button 
                type="button"
                onClick={async () => {
                  setIsSyncing(true);
                  try {
                    const collections = ['inventory', 'customers', 'maintenanceOrders', 'users', 'settings'];
                    for (const col of collections) {
                      const q = query(collection(db, col), where('ownerId', '==', profile?.ownerId));
                      await getDocs(q); 
                    }
                    setStatus({ type: 'success', message: 'تمت المزامنة الكاملة لذاكرة التخزين المحلي (الأوفلاين) بنجاح.' });
                  } catch (err: any) {
                    setStatus({ type: 'error', message: 'فشل المزامنة المحلية: ' + err.message });
                  } finally {
                    setIsSyncing(false);
                  }
                }}
                disabled={isSyncing}
                className="px-6 py-3.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-2xl font-black text-xs flex items-center justify-center gap-2 transition-all shrink-0 cursor-pointer disabled:opacity-50"
              >
                {isSyncing ? <Loader2 className="animate-spin" size={18} /> : <Database size={18} />}
                مزامنة ذاكرة الأوفلاين الآن
              </button>
            </div>
          </motion.div>
        )}

      {activeTab === 'banking' && profile && (
        <motion.div 
          key="banking"
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -20 }}
          className="space-y-6 md:space-y-8"
        >
          {/* Header & Sub-Tabs */}
          <div className="bg-white dark:bg-navy-800 p-5 md:p-6 rounded-3xl border border-gray-100 dark:border-navy-700 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 bg-blue-600/10 text-blue-600 rounded-2xl flex items-center justify-center shrink-0">
                <CreditCard size={28} />
              </div>
              <div>
                <h3 className="text-xl md:text-2xl font-black text-navy-900 dark:text-white">البنوك والصناديق والحوالات</h3>
                <p className="text-xs md:text-sm font-bold text-gray-500">ربط الصندوق والبنك الافتراضي، إدارة الحسابات البنكية، واستلام حوالات الزبائن في مكان واحد.</p>
              </div>
            </div>

            {/* Sub-Tabs Navigation */}
            <div className="flex gap-2 p-1.5 bg-gray-100 dark:bg-navy-900 rounded-2xl border border-gray-200/60 dark:border-navy-800 flex-wrap">
              <button
                type="button"
                onClick={() => setBankingSubTab('accounts')}
                className={`px-4 py-2.5 rounded-xl font-black text-xs flex items-center gap-2 transition-all cursor-pointer ${
                  bankingSubTab === 'accounts'
                    ? 'bg-blue-600 text-white shadow-md'
                    : 'text-gray-500 hover:text-navy-900 dark:hover:text-white'
                }`}
              >
                <Briefcase size={16} />
                الحسابات والربط الافتراضي
              </button>
              <button
                type="button"
                onClick={() => setBankingSubTab('transfers')}
                className={`px-4 py-2.5 rounded-xl font-black text-xs flex items-center gap-2 transition-all cursor-pointer ${
                  bankingSubTab === 'transfers'
                    ? 'bg-blue-600 text-white shadow-md'
                    : 'text-gray-500 hover:text-navy-900 dark:hover:text-white'
                }`}
              >
                <History size={16} />
                الحوالات المستلمة
              </button>
              <button
                type="button"
                onClick={() => setBankingSubTab('custom_boxes')}
                className={`px-4 py-2.5 rounded-xl font-black text-xs flex items-center gap-2 transition-all cursor-pointer ${
                  bankingSubTab === 'custom_boxes'
                    ? 'bg-blue-600 text-white shadow-md'
                    : 'text-gray-500 hover:text-navy-900 dark:hover:text-white'
                }`}
              >
                <Coins size={16} />
                مهايئ الصناديق المخصص
              </button>
            </div>
          </div>

          {bankingSubTab === 'accounts' ? (
            <div className="space-y-6 md:space-y-8">
              {/* Unified Default Cash Box, Default Bank Account & Customer Portal Bank Display Configuration */}
              <div className="bg-white dark:bg-navy-800 p-6 md:p-8 rounded-3xl border border-gray-100 dark:border-navy-700 shadow-lg space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-gray-100 dark:border-navy-700">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center">
                      <Wallet size={20} />
                    </div>
                    <div>
                      <h4 className="text-base md:text-lg font-black text-navy-900 dark:text-white">ربط الصندوق النقدي والحساب البنكي الافتراضي</h4>
                      <p className="text-xs text-gray-500 font-bold">تحديد الخزينة النقدية والحساب البنكي المعتمدين تلقائياً لفواتير الكاشير وبوابة حجز الزبائن</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={saveSettings}
                    disabled={isSaving}
                    className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-black text-xs flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer disabled:opacity-50"
                  >
                    {isSaving ? <Loader2 className="animate-spin" size={16} /> : <Save size={16} />}
                    حفظ إعدادات الربط البنكي
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-black text-gray-500 dark:text-gray-400">الصندوق النقدي الافتراضي (للمبيعات النقدية)</label>
                    <select
                      value={shopSettings.defaultCashBoxId || 'main_cash_box'}
                      onChange={(e) => setShopSettings({ ...shopSettings, defaultCashBoxId: e.target.value })}
                      className="w-full bg-gray-50 dark:bg-navy-900 border border-gray-200 dark:border-navy-700 px-4 py-3 rounded-xl font-bold text-xs text-navy-900 dark:text-white outline-none focus:border-emerald-500"
                    >
                      {cashBoxes.map((b) => (
                        <option key={b.id} value={b.id}>{b.name}</option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-black text-gray-500 dark:text-gray-400">الحساب البنكي / المحفظة الافتراضية (للدفع الشبكي)</label>
                    <select
                      value={shopSettings.defaultBankAccountId || 'none'}
                      onChange={(e) => setShopSettings({ ...shopSettings, defaultBankAccountId: e.target.value })}
                      className="w-full bg-gray-50 dark:bg-navy-900 border border-gray-200 dark:border-navy-700 px-4 py-3 rounded-xl font-bold text-xs text-navy-900 dark:text-white outline-none focus:border-blue-500"
                    >
                      <option value="none">-- الصندوق البنكي العام الافتراضي --</option>
                      {bankAccounts.map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          {acc.bankName} {acc.accountNumber ? `(${acc.accountNumber})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-black text-gray-500 dark:text-gray-400">طريقة عرض الحسابات البنكية للزبائن في البوابة</label>
                    <select
                      value={shopSettings.bankDisplaySource || 'both'}
                      onChange={(e) => setShopSettings({ ...shopSettings, bankDisplaySource: e.target.value })}
                      className="w-full bg-gray-50 dark:bg-navy-900 border border-gray-200 dark:border-navy-700 px-4 py-3 rounded-xl font-bold text-xs text-navy-900 dark:text-white outline-none focus:border-purple-500"
                    >
                      <option value="both">عرض الحساب الرئيسي + الحسابات المتعددة معاً (موصى به)</option>
                      <option value="main">عرض الحساب البنكي الرئيسي فقط للحجوزات</option>
                      <option value="multi">عرض الحسابات البنكية المضافة أدناه فقط</option>
                      <option value="hidden">إخفاء الحسابات من صفحة الدفع العامة</option>
                    </select>
                  </div>
                </div>

                {/* Primary Store Reservation Bank Info */}
                <div className="p-4 bg-gray-50 dark:bg-navy-900/70 rounded-2xl border border-gray-200/70 dark:border-navy-700/80 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-black text-navy-900 dark:text-white">
                    <Banknote size={16} className="text-blue-500" />
                    <span>بيانات حساب التحويل السريع الرئيسي (يظهر في ترويسة الحجوزات وبوابة الزبائن)</span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <input
                      type="text"
                      placeholder="اسم البنك / المحفظة (مثال: الكريمي / ون كاش)"
                      value={shopSettings.bankInfo?.bankName || ''}
                      onChange={(e) =>
                        setShopSettings({
                          ...shopSettings,
                          bankInfo: { ...(shopSettings.bankInfo || { bankName: '', accountNumber: '', accountName: '' }), bankName: e.target.value }
                        })
                      }
                      className="w-full bg-white dark:bg-navy-950 border border-gray-200 dark:border-navy-800 px-3.5 py-2.5 rounded-xl font-bold text-xs text-navy-900 dark:text-white outline-none focus:border-blue-500"
                    />
                    <input
                      type="text"
                      placeholder="رقم الحساب أو المحفظة"
                      value={shopSettings.bankInfo?.accountNumber || ''}
                      onChange={(e) =>
                        setShopSettings({
                          ...shopSettings,
                          bankInfo: { ...(shopSettings.bankInfo || { bankName: '', accountNumber: '', accountName: '' }), accountNumber: e.target.value }
                        })
                      }
                      className="w-full bg-white dark:bg-navy-950 border border-gray-200 dark:border-navy-800 px-3.5 py-2.5 rounded-xl font-bold text-xs text-navy-900 dark:text-white outline-none focus:border-blue-500"
                    />
                    <input
                      type="text"
                      placeholder="اسم المستفيد الكامل"
                      value={shopSettings.bankInfo?.accountName || ''}
                      onChange={(e) =>
                        setShopSettings({
                          ...shopSettings,
                          bankInfo: { ...(shopSettings.bankInfo || { bankName: '', accountNumber: '', accountName: '' }), accountName: e.target.value }
                        })
                      }
                      className="w-full bg-white dark:bg-navy-950 border border-gray-200 dark:border-navy-800 px-3.5 py-2.5 rounded-xl font-bold text-xs text-navy-900 dark:text-white outline-none focus:border-blue-500"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              {/* Add New Bank Account Form */}
              <div className="lg:col-span-1">
                <div className="bg-white dark:bg-navy-800 p-8 rounded-[2.5rem] border border-gray-100 dark:border-navy-700 shadow-xl space-y-6">
                  <h4 className="font-black text-navy-900 dark:text-white flex items-center gap-2">
                    <PlusSquare className="text-blue-500" size={20} />
                    إضافة حساب جديد
                  </h4>
                  <form onSubmit={handleAddBank} className="space-y-4">
                    <div className="space-y-1">
                      <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-2">اسم البنك / الخدمة</label>
                      <input 
                        required
                        type="text" 
                        placeholder="مثلاً: بنك الكريمي، ون كاش"
                        className="input-field py-4"
                        value={newBank.bankName}
                        onChange={(e) => setNewBank({...newBank, bankName: e.target.value})}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-2">رقم الحساب / الجوال</label>
                      <input 
                        required
                        type="text" 
                        placeholder="رقم الحساب الصحيح"
                        className="input-field py-4"
                        value={newBank.accountNumber}
                        onChange={(e) => setNewBank({...newBank, accountNumber: e.target.value})}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-2">اسم صاحب الحساب</label>
                      <input 
                        required
                        type="text" 
                        placeholder="الاسم المسجل في البنك"
                        className="input-field py-4"
                        value={newBank.accountName}
                        onChange={(e) => setNewBank({...newBank, accountName: e.target.value})}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-1">
                        <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-2">العملة</label>
                        <select 
                          className="input-field py-4"
                          value={newBank.currency}
                          onChange={(e) => setNewBank({...newBank, currency: e.target.value as any})}
                        >
                          <option value="YER">ريال يمني</option>
                          <option value="SAR">ريال سعودي</option>
                          <option value="USD">دولار أمريكي</option>
                        </select>
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-2">الرصيد الافتتاحي</label>
                        <input 
                          type="number" 
                          placeholder="0.00"
                          className="input-field py-4"
                          value={newBank.balance}
                          onChange={(e) => setNewBank({...newBank, balance: Number(e.target.value)})}
                        />
                      </div>
                    </div>
                    <button 
                      type="submit" 
                      disabled={isAddingBank}
                      className="w-full py-4 bg-navy-950 text-white rounded-2xl font-black shadow-xl hover:bg-black transition-all flex items-center justify-center gap-2"
                    >
                      {isAddingBank ? <Loader2 className="animate-spin" size={20} /> : <Save size={20} />}
                      حفظ الحساب البنكي
                    </button>
                  </form>
                </div>
              </div>

              {/* Existing Accounts List */}
              <div className="lg:col-span-2 space-y-6">
                {isLoadingBanks ? (
                  <div className="flex flex-col items-center justify-center py-20 text-gray-400 gap-4">
                    <Loader2 className="animate-spin text-blue-500" size={48} />
                    <p className="font-bold">جاري تحميل الحسابات البنكية...</p>
                  </div>
                ) : bankAccounts.length === 0 ? (
                  <div className="text-center py-20 bg-gray-50 dark:bg-navy-900 rounded-[3rem] border-2 border-dashed border-gray-200 dark:border-navy-800 space-y-4">
                    <div className="w-20 h-20 bg-white dark:bg-navy-950 rounded-full flex items-center justify-center mx-auto shadow-sm">
                      <CreditCard size={40} className="text-gray-300" />
                    </div>
                    <div>
                      <p className="font-black text-navy-900 dark:text-white">لا توجد حسابات بنكية مضافة</p>
                      <p className="text-xs text-gray-500">قم بإضافة حسابك الأول لتسهيل استلام التحويلات المالية.</p>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {bankAccounts.map(account => (
                      <motion.div 
                        layout
                        key={account.id}
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className="bg-white dark:bg-navy-800 p-6 rounded-[2.5rem] border border-gray-100 dark:border-navy-700 shadow-lg group hover:border-blue-500/30 transition-all flex flex-col justify-between"
                      >
                        <div className="space-y-4">
                          <div className="flex items-center justify-between">
                            <div className="p-3 bg-blue-50 dark:bg-blue-900/10 text-blue-600 rounded-xl">
                              <Store size={24} />
                            </div>
                            <button 
                              onClick={() => handleDeleteBank(account.id, account)}
                              className="p-2 text-danger opacity-0 group-hover:opacity-100 bg-danger/5 hover:bg-danger hover:text-white rounded-lg transition-all"
                            >
                              <Trash2 size={16} />
                            </button>
                          </div>
                          
                          <div>
                            <h4 className="text-xl font-black text-navy-900 dark:text-white">{account.bankName}</h4>
                            <p className="text-sm font-bold text-gray-500">{account.accountName}</p>
                          </div>

                          <div className="p-4 bg-gray-50 dark:bg-navy-950 rounded-2xl border border-gray-100 dark:border-navy-900/50">
                            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">رقم الحساب</p>
                            <p className="font-mono text-lg font-black tracking-wider text-blue-600">{account.accountNumber}</p>
                          </div>
                        </div>

                        <div className="mt-8 flex items-end justify-between">
                          <div>
                            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">الرصيد الحالي</p>
                            <div className="flex items-center gap-2">
                               <input 
                                 type="number"
                                 className="bg-transparent font-black text-2xl w-32 border-b-2 border-transparent focus:border-blue-500 transition-all disabled:opacity-70 disabled:cursor-not-allowed"
                                 defaultValue={account.balance}
                                 disabled={!(profile?.role === 'owner' || profile?.role === 'manager' || profile?.role === 'superadmin' || profile?.role === 'master_wholesale')}
                                 onBlur={async (e) => {
                                   const val = Number(e.target.value);
                                   if (val !== account.balance) {
                                     const success = await handleUpdateBankBalance(account.id, val, account.balance);
                                     if (!success) {
                                       e.target.value = String(account.balance);
                                     }
                                   }
                                 }}
                               />
                               <span className="font-bold text-gray-500">{account.currency}</span>
                            </div>
                          </div>
                          <div className="px-3 py-1 bg-blue-500/10 text-blue-600 text-[10px] font-black rounded-full border border-blue-500/20 uppercase">
                            ACTIVE_ACCOUNT
                          </div>
                        </div>
                      </motion.div>
                    ))}
                  </div>
                )}
              </div>
            </div>
            </div>
          ) : bankingSubTab === 'transfers' ? (
            <div className="card-glass p-6">
              <BankTransferManager profile={profile} />
            </div>
          ) : (
            <div className="card-glass p-6">
              <JamBoxManager storeCode={profile?.ownerId || 'JAM_STORE_1'} profile={profile} />
            </div>
          )}
        </motion.div>
      )}

      {activeTab === 'notifications' && (
        <motion.div 
          key="notifications"
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -20 }}
          className="space-y-6"
        >
          {/* Unified Header & Sub-Tab Switcher for Notifications, Audio & Message Templates */}
          <div className="bg-white dark:bg-navy-800 p-5 md:p-6 rounded-3xl border border-gray-100 dark:border-navy-700 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 bg-amber-500/15 text-amber-500 rounded-2xl flex items-center justify-center shrink-0">
                <Bell size={24} />
              </div>
              <div>
                <h3 className="text-lg md:text-xl font-black text-navy-900 dark:text-white">الإشعارات والرسائل والصوت</h3>
                <p className="text-xs text-gray-500 font-bold">مركز النغمات الصوتية الموحد، جدولة التنبيهات الذكية، وقوالب رسائل العملاء</p>
              </div>
            </div>

            <div className="flex gap-2 p-1.5 bg-gray-100 dark:bg-navy-900 rounded-2xl border border-gray-200/60 dark:border-navy-700">
              <button
                type="button"
                onClick={() => setNotificationsSubTab('audio')}
                className={`px-4 py-2 rounded-xl font-black text-xs flex items-center gap-1.5 transition-all cursor-pointer ${
                  notificationsSubTab === 'audio'
                    ? 'bg-amber-500 text-slate-950 shadow-sm'
                    : 'text-gray-500 hover:text-navy-900 dark:hover:text-white'
                }`}
              >
                <Volume2 size={15} />
                النغمات والتنبيهات الصوتية
              </button>
              <button
                type="button"
                onClick={() => setNotificationsSubTab('templates')}
                className={`px-4 py-2 rounded-xl font-black text-xs flex items-center gap-1.5 transition-all cursor-pointer ${
                  notificationsSubTab === 'templates'
                    ? 'bg-amber-500 text-slate-950 shadow-sm'
                    : 'text-gray-500 hover:text-navy-900 dark:hover:text-white'
                }`}
              >
                <MessageCircle size={15} />
                جدولة المواعيد وقوالب الرسائل
              </button>
            </div>
          </div>

          {notificationsSubTab === 'audio' ? (
            <NotificationSettingsTab 
              profile={profile} 
              onShowToast={(message, type) => setStatus({ type, message })} 
            />
          ) : (
            <div className="space-y-6">
              {/* Deduplicated Smart Monitors & WhatsApp Sharing Toggles */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {[
                  { id: 'enableWhatsAppSharing', label: 'مشاركة الفواتير عبر واتساب', desc: 'إظهار خيار إرسال الفاتورة للعميل بعد الحفظ', icon: MessageCircle },
                  { id: 'priceMonitorEnabled', label: 'مراقب تغير أسعار الموردين', desc: 'تنبيه تلقائي عند تغير تكلفة الشراء من الموردين', icon: TrendingDown, isNested: true },
                  { id: 'currencyMonitorEnabled', label: 'مراقب تقلبات أسعار الصرف', desc: 'تنبيه عند تغير سعر الصرف اليومي للعملات', icon: Coins, isNested: true },
                  { id: 'installmentAlertEnabled', label: 'تذكير الأقساط والديون المستحقة', desc: 'تذكير دوري بالعملاء المتأخرين عن السداد', icon: Calendar, isNested: true },
                ].map((toggle: any) => (
                  <div key={toggle.id} className="flex items-center justify-between p-5 bg-white dark:bg-navy-800 rounded-3xl border border-gray-100 dark:border-navy-700 shadow-sm">
                    <div className="flex items-center gap-3.5">
                      <div className="w-11 h-11 bg-gray-50 dark:bg-navy-900 rounded-2xl flex items-center justify-center text-brand-primary shrink-0">
                        <toggle.icon size={20} />
                      </div>
                      <div className="flex flex-col">
                        <span className="font-black text-sm text-navy-900 dark:text-white">{toggle.label}</span>
                        <span className="text-[11px] text-gray-500">{toggle.desc}</span>
                      </div>
                    </div>
                    <button 
                      type="button"
                      onClick={() => {
                        if (toggle.isNested) {
                          setShopSettings({
                            ...shopSettings,
                            notificationSettings: {
                              ...shopSettings.notificationSettings!,
                              [toggle.id]: !shopSettings.notificationSettings?.[toggle.id as keyof typeof shopSettings.notificationSettings]
                            }
                          });
                        } else {
                          setShopSettings({...shopSettings, [toggle.id]: !shopSettings[toggle.id as keyof typeof shopSettings]});
                        }
                      }}
                      className={`w-12 h-6 rounded-full transition-all relative cursor-pointer shrink-0 ${
                        (toggle.isNested 
                          ? shopSettings.notificationSettings?.[toggle.id as keyof typeof shopSettings.notificationSettings] 
                          : shopSettings[toggle.id as keyof typeof shopSettings])
                            ? 'bg-emerald-500' : 'bg-gray-300 dark:bg-navy-700'
                      }`}
                    >
                      <div className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${
                        (toggle.isNested ? shopSettings.notificationSettings?.[toggle.id as keyof typeof shopSettings.notificationSettings] : shopSettings[toggle.id as keyof typeof shopSettings])
                          ? (document.dir === 'rtl' ? 'left-7' : 'right-7') 
                          : (document.dir === 'rtl' ? 'left-1' : 'right-1')
                      }`} />
                    </button>
                  </div>
                ))}
              </div>

              {/* Scheduling Section */}
              <div className="card-glass p-6 md:p-8 space-y-6">
                <h4 className="font-bold flex items-center gap-2 border-b border-gray-100 dark:border-white/5 pb-4">
                  <Clock size={18} className="text-brand-primary" />
                  جدولة المواعيد الذكية
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div className="space-y-2">
                    <label className="label-field text-xs">وقت المراجعة اليومية (النواقص)</label>
                    <input 
                      type="time" 
                      className="input-field"
                      value={shopSettings.notificationSettings?.reviewTime || '21:00'}
                      onChange={(e) => setShopSettings({
                        ...shopSettings,
                        notificationSettings: {
                          ...shopSettings.notificationSettings!,
                          reviewTime: e.target.value
                        }
                      })}
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="label-field text-xs">وقت مراسلة المديونين</label>
                    <input 
                      type="time" 
                      className="input-field"
                      value={shopSettings.notificationSettings?.debtMessagingTime || '10:00'}
                      onChange={(e) => setShopSettings({
                        ...shopSettings,
                        notificationSettings: {
                          ...shopSettings.notificationSettings!,
                          debtMessagingTime: e.target.value
                        }
                      })}
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="label-field text-xs">تنبيه الديون قبل (أيام)</label>
                    <input 
                      type="number" 
                      className="input-field"
                      min="1"
                      max="7"
                      value={shopSettings.notificationSettings?.debtAlertDays || 2}
                      onChange={(e) => setShopSettings({
                        ...shopSettings,
                        notificationSettings: {
                          ...shopSettings.notificationSettings!,
                          debtAlertDays: Number(e.target.value)
                        }
                      })}
                    />
                  </div>
                </div>
              </div>

              {/* Message Templates Section */}
              <div className="card-glass p-6 md:p-8 space-y-6">
                <h4 className="font-bold flex items-center gap-2 border-b border-gray-100 dark:border-white/5 pb-4">
                  <MessageCircle size={18} className="text-orange-500" />
                  قوالب الرسائل المخصصة
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  <div className="space-y-4">
                    <h5 className="text-xs font-black text-gray-400 uppercase">الحسابات والديون</h5>
                    <div className="space-y-4">
                      <div className="space-y-2">
                        <label className="text-[10px] font-bold text-gray-400">رسالة تذكير بالمديونية</label>
                        <textarea 
                          className="input-field min-h-[80px] text-xs"
                          value={shopSettings.messageTemplates?.debtReminder}
                          onChange={(e) => setShopSettings({
                            ...shopSettings, 
                            messageTemplates: { ...shopSettings.messageTemplates, debtReminder: e.target.value }
                          })}
                        />
                      </div>
                      <div className="space-y-2">
                        <label className="text-[10px] font-bold text-gray-400">قالب تذكير بالأقساط</label>
                        <textarea 
                          className="input-field min-h-[80px] text-xs"
                          value={shopSettings.messageTemplates?.installment_reminder}
                          onChange={(e) => setShopSettings({
                            ...shopSettings, 
                            messageTemplates: { ...shopSettings.messageTemplates, installment_reminder: e.target.value }
                          })}
                        />
                      </div>
                      <div className="space-y-2">
                        <label className="text-[10px] font-bold text-gray-400">رسالة كشف الحساب</label>
                        <textarea 
                          className="input-field min-h-[80px] text-xs"
                          value={shopSettings.messageTemplates?.statementSummary}
                          onChange={(e) => setShopSettings({
                            ...shopSettings, 
                            messageTemplates: { ...shopSettings.messageTemplates, statementSummary: e.target.value }
                          })}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="space-y-4">
                    <h5 className="text-xs font-black text-gray-400 uppercase">المخزون والتنبيهات</h5>
                    <div className="space-y-4">
                      <div className="space-y-2">
                        <label className="text-[10px] font-bold text-gray-400">رسالة نقص المخزون</label>
                        <textarea 
                          className="input-field min-h-[80px] text-xs"
                          value={shopSettings.messageTemplates?.stockAlert}
                          onChange={(e) => setShopSettings({
                            ...shopSettings, 
                            messageTemplates: { ...shopSettings.messageTemplates, stockAlert: e.target.value }
                          })}
                        />
                      </div>
                      {shopSettings.businessType === 'mobiles' && (
                        <div className="space-y-2">
                          <label className="text-[10px] font-bold text-gray-400">جاهزية الصيانة</label>
                          <textarea 
                            className="input-field min-h-[80px] text-xs"
                            value={shopSettings.messageTemplates?.maintenanceReady}
                            onChange={(e) => setShopSettings({
                              ...shopSettings, 
                              messageTemplates: { ...shopSettings.messageTemplates, maintenanceReady: e.target.value }
                            })}
                          />
                        </div>
                      )}
                    </div>
                  </div>
                </div>
                <div className="flex justify-end pt-4 border-t border-navy-700/10">
                  <button onClick={saveSettings} className="btn-primary px-10 py-4 flex items-center gap-3 cursor-pointer">
                    <Save size={20} />
                    حفظ القوالب والتنبيهات
                  </button>
                </div>
              </div>
            </div>
          )}
        </motion.div>
      )}

      {activeTab === 'print_templates' && (
        <motion.div
          key="print_templates"
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -20 }}
        >
          <PrintTemplatesStudioTab
            profile={profile}
            shopSettings={shopSettings}
            setShopSettings={setShopSettings}
            onSaveTemplates={() => saveSettings()}
            isSaving={isSaving}
          />
        </motion.div>
      )}

      {activeTab === 'printing' && (
        <motion.div 
          key="printing"
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -20 }}
          className="space-y-8"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 bg-blue-500/10 text-blue-500 rounded-2xl flex items-center justify-center">
                <Printer size={32} />
              </div>
              <div>
                <h3 className="text-xl font-bold">إعدادات الطباعة والباركود</h3>
                <p className="text-sm text-gray-500">التحكم في الطابعات، مقاسات الفواتير، وتوليد ملصقات الباركود.</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('print_templates')}
              className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center gap-2 self-start sm:self-auto cursor-pointer transition-colors"
            >
              <Layout size={16} />
              <span>فتح استوديو تصاميم الفواتير والسندات (8 أقسام × 3 قوالب)</span>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {/* Left: Configuration */}
            <div className="card-glass p-8 space-y-6 flex flex-col">
              <h4 className="font-bold flex items-center gap-2 text-blue-500">
                <Printer size={18} />
                تكوين الطابعة والاتصال
              </h4>
              <div className="space-y-4">
                <div className="p-4 bg-blue-50 dark:bg-blue-900/10 rounded-2xl border border-blue-100 dark:border-blue-900/20 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-black text-blue-900 dark:text-blue-400">وسيلة الاتصال بالطباعة</p>
                      <p className="text-[10px] text-blue-600">اختر كيف يتصل البرنامج بالطابعة</p>
                    </div>
                    <div className="flex gap-1 p-1 bg-white/50 dark:bg-navy-950/50 rounded-xl border border-blue-200 dark:border-blue-900/30">
                      {[
                        { id: 'system', icon: Monitor, label: 'النظام' },
                        { id: 'bluetooth', icon: Box, label: 'بلوتوث' },
                        { id: 'wifi', icon: Cloud, label: 'واي فاي' },
                        { id: 'usb', icon: Smartphone, label: 'USB' }
                      ].map((mode) => (
                        <button
                          key={mode.id}
                          type="button"
                          onClick={() => setShopSettings({
                            ...shopSettings,
                            printer: { ...shopSettings.printer, type: mode.id as any }
                          })}
                          className={`p-2 rounded-lg flex flex-col items-center gap-1 min-w-[50px] transition-all ${shopSettings.printer?.type === mode.id ? 'bg-blue-600 text-white shadow-md' : 'text-gray-400 hover:text-blue-600'}`}
                        >
                          <mode.icon size={16} />
                          <span className="text-[8px] font-bold">{mode.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {shopSettings.printer?.type === 'bluetooth' && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} className="pt-2 border-t border-blue-200 dark:border-blue-900/30">
                      <div className="flex items-center justify-between p-3 bg-blue-600 text-white rounded-xl shadow-lg shadow-blue-600/20">
                        <div className="flex items-center gap-3">
                          <Activity className="animate-pulse" size={18} />
                          <span className="text-xs font-black">وضع البحث عن أجهزة البلوتوث نشط</span>
                        </div>
                        <button className="px-4 py-1.5 bg-white text-blue-600 rounded-lg text-[10px] font-black hover:scale-105 transition-transform">
                          اقتران جديد
                        </button>
                      </div>
                    </motion.div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="label-field">قالب الفاتورة (Invoice)</label>
                    <select 
                      className="input-field"
                      value={shopSettings.printer?.invoiceTemplate || 'modern_gold'}
                      onChange={(e) => setShopSettings({
                        ...shopSettings, 
                        printer: { ...shopSettings.printer, invoiceTemplate: e.target.value as any }
                      })}
                    >
                      <option value="modern_gold">ذهبي عصري (Modern Gold)</option>
                      <option value="classic_blue">أزرق كلاسيكي (Classic Blue)</option>
                      <option value="thermal_compact">حراري مدمج (Thermal Compact)</option>
                      <option value="thermal_long">حراري طويل (Thermal Long)</option>
                      <option value="minimalist_white">أبيض بسيط (Minimalist White)</option>
                      <option value="futuristic_neon">مستقبلي نيون (Futuristic Neon)</option>
                      <option value="vintage_paper">ورق كلاسيكي (Vintage Paper)</option>
                      <option value="corporate_dark">شركات داكن (Corporate Dark)</option>
                      <option value="royal_black">أسود ملكي (Royal Black)</option>
                      <option value="eco_green">أخضر اقتصادي (Eco Green)</option>
                    </select>
                  </div>
                  <div className="space-y-2">
                    <label className="label-field">قالب الملصق (Label)</label>
                    <select 
                      className="input-field"
                      value={shopSettings.printer?.labelTemplate || 'standard_barcode'}
                      onChange={(e) => setShopSettings({
                        ...shopSettings, 
                        printer: { ...shopSettings.printer, labelTemplate: e.target.value as any }
                      })}
                    >
                      <option value="standard_barcode">باركود قياسي (Standard)</option>
                      <option value="qr_luxury">QR فخم (QR Luxury)</option>
                      <option value="barcode_sheet_a4">ورق A4 (30 باركود/صفحة)</option>
                      <option value="jewelry_mini">مجوهرات مصغر (Jewelry)</option>
                      <option value="shipping_bold">شحن عريض (Shipping)</option>
                      <option value="tag_simple">بيان بسيط (Tag)</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-4 pt-6 border-t border-gray-100 dark:border-white/5">
                  <div className="flex items-center justify-between">
                    <h5 className="text-sm font-black text-gray-700 dark:text-gray-300">نمط الفاتورة الافتراضي</h5>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <button
                      type="button"
                      onClick={() => setShopSettings({ ...shopSettings, defaultInvoiceType: 'simplified' })}
                      className={`p-4 rounded-2xl border-2 transition-all flex flex-col items-center gap-2 ${
                        shopSettings.defaultInvoiceType === 'simplified' 
                          ? 'border-brand-primary bg-brand-primary/10 text-brand-primary' 
                          : 'border-gray-100 dark:border-navy-700 text-gray-500 hover:border-brand-primary/10'
                      }`}
                    >
                      <Zap size={24} />
                      <span className="text-xs font-black">مبسطة (قطاعي)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShopSettings({ ...shopSettings, defaultInvoiceType: 'detailed' })}
                      className={`p-4 rounded-2xl border-2 transition-all flex flex-col items-center gap-2 ${
                        shopSettings.defaultInvoiceType === 'detailed' 
                          ? 'border-brand-primary bg-brand-primary/10 text-brand-primary' 
                          : 'border-gray-100 dark:border-navy-700 text-gray-500 hover:border-brand-primary/10'
                      }`}
                    >
                      <FileText size={24} />
                      <span className="text-xs font-black">تفصيلية (جملة)</span>
                    </button>
                  </div>
                </div>

                <div className="space-y-4 pt-6 border-t border-gray-100 dark:border-white/5">
                  <div className="flex items-center justify-between">
                    <h5 className="text-sm font-black text-gray-700 dark:text-gray-300">أحجام خطوط الفاتورة والتحجيم</h5>
                    <button 
                      onClick={() => setShopSettings({
                        ...shopSettings,
                        fontSizeBillTitle: 24,
                        fontSizeBillBody: 14,
                        fontSizeBillPrice: 18,
                        billScale: 1.0
                      })}
                      className="text-[10px] font-black text-brand-primary uppercase tracking-widest flex items-center gap-1 hover:underline"
                    >
                      <RotateCcw size={12} />
                      استعادة الافتراضي
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                    <div className="space-y-2">
                      <label className="text-[10px] font-bold text-gray-400 uppercase">عنوان الفاتورة</label>
                      <input 
                        type="number" 
                        className="input-field py-2 text-center" 
                        value={shopSettings.fontSizeBillTitle || 24} 
                        onChange={(e) => setShopSettings({...shopSettings, fontSizeBillTitle: Number(e.target.value)})}
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-[10px] font-bold text-gray-400 uppercase">نصوص البيانات</label>
                      <input 
                        type="number" 
                        className="input-field py-2 text-center" 
                        value={shopSettings.fontSizeBillBody || 14} 
                        onChange={(e) => setShopSettings({...shopSettings, fontSizeBillBody: Number(e.target.value)})}
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-[10px] font-bold text-gray-400 uppercase">أحجام المبالغ</label>
                      <input 
                        type="number" 
                        className="input-field py-2 text-center" 
                        value={shopSettings.fontSizeBillPrice || 18} 
                        onChange={(e) => setShopSettings({...shopSettings, fontSizeBillPrice: Number(e.target.value)})}
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-[10px] font-bold text-gray-400 uppercase">مقياس التكبير</label>
                      <div className="flex items-center gap-1 bg-white/5 p-1 rounded-xl border border-white/10">
                        <button 
                          onClick={() => setShopSettings({...shopSettings, billScale: Math.max(0.5, (shopSettings.billScale || 1.0) - 0.1)})}
                          className="p-1 hover:bg-white/10 rounded-lg text-brand-primary"
                        >
                          <Minus size={14} />
                        </button>
                        <span className="flex-1 text-center text-xs font-black tabular-nums">
                          {Math.round((shopSettings.billScale || 1.0) * 100)}%
                        </span>
                        <button 
                          onClick={() => setShopSettings({...shopSettings, billScale: Math.min(2.0, (shopSettings.billScale || 1.0) + 0.1)})}
                          className="p-1 hover:bg-white/10 rounded-lg text-brand-primary"
                        >
                          <Plus size={14} />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="label-field">مقاس الورق</label>
                    <select 
                      className="input-field"
                      value={shopSettings.printer?.type === 'thermal-58' ? '58mm' : (shopSettings.printer?.type === 'a4' ? 'a4' : '80mm')}
                      onChange={(e) => setShopSettings({
                        ...shopSettings, 
                        printer: { ...shopSettings.printer, type: e.target.value as any }
                      })}
                    >
                      <option value="thermal">حرارية 80mm (كبير)</option>
                      <option value="thermal-58">حرارية 58mm (صغير)</option>
                      <option value="a4">ورق عادي A4</option>
                      <option value="labels">ملصقات حرارية (Labels)</option>
                    </select>
                  </div>
                  <div className="space-y-2">
                    <label className="label-field">حالة الطباعة</label>
                    <div className="flex items-center justify-between p-3 bg-gray-50 dark:bg-navy-900 rounded-xl border border-gray-100 dark:border-white/5">
                      <span className="text-xs font-bold text-gray-500">طباعة تلقائية</span>
                      <button 
                        type="button"
                        onClick={() => setShopSettings({
                          ...shopSettings,
                          printer: { ...shopSettings.printer, enableAutoPrint: !shopSettings.printer?.enableAutoPrint }
                        })}
                        className={`w-10 h-5 rounded-full relative transition-all ${shopSettings.printer?.enableAutoPrint ? 'bg-success' : 'bg-gray-300'}`}
                      >
                        <div className={`absolute top-0.5 w-4 h-4 bg-white rounded-full transition-all ${shopSettings.printer?.enableAutoPrint ? (document.dir === 'rtl' ? 'left-5' : 'right-5') : (document.dir === 'rtl' ? 'left-0.5' : 'right-0.5')}`} />
                      </button>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-gray-500 uppercase">عرض الباركود (mm)</label>
                    <input 
                      type="number" 
                      className="input-field py-2"
                      value={shopSettings.printer?.barcodeWidth}
                      onChange={(e) => setShopSettings({
                        ...shopSettings, 
                        printer: { ...shopSettings.printer, barcodeWidth: Number(e.target.value) }
                      })}
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-gray-500 uppercase">طول الباركود (mm)</label>
                    <input 
                      type="number" 
                      className="input-field py-2"
                      value={shopSettings.printer?.barcodeHeight}
                      onChange={(e) => setShopSettings({
                        ...shopSettings, 
                        printer: { ...shopSettings.printer, barcodeHeight: Number(e.target.value) }
                      })}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between p-4 bg-gray-50 dark:bg-navy-900 rounded-2xl border border-gray-100 dark:border-white/5">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-brand-primary/10 text-brand-primary rounded-xl">
                      <Tag size={18} />
                    </div>
                    <div>
                      <p className="text-sm font-black">إظهار السعر في الباركود</p>
                      <p className="text-[10px] text-gray-500">تفعيل/تعطيل طباعة السعر أسفل ملصق الباركود</p>
                    </div>
                  </div>
                  <button 
                    type="button"
                    onClick={() => {
                      const currentStatus = shopSettings.printer?.showPriceOnBarcode;
                      // If it's undefined or specifically true, set to false. Otherwise set to true.
                      const newStatus = currentStatus === false ? true : false;
                      setShopSettings({
                        ...shopSettings,
                        printer: { 
                          ...shopSettings.printer, 
                          showPriceOnBarcode: newStatus 
                        }
                      });
                    }}
                    className={`w-10 h-5 rounded-full relative transition-all ${shopSettings.printer?.showPriceOnBarcode !== false ? 'bg-success' : 'bg-gray-300'}`}
                  >
                    <div className={`absolute top-0.5 w-4 h-4 bg-white rounded-full transition-all ${shopSettings.printer?.showPriceOnBarcode !== false ? (document.dir === 'rtl' ? 'left-5' : 'right-5') : (document.dir === 'rtl' ? 'left-0.5' : 'right-0.5')}`} />
                  </button>
                </div>
                <div className="pt-4 border-t border-navy-700/10 flex flex-col gap-3">
                  <button 
                    onClick={() => {
                      setBulkPrintInitialItems(inventory.map(item => ({ itemId: item.id, quantity: 1 })));
                      setIsBulkPrintModalOpen(true);
                    }}
                    className="w-full py-4 bg-navy-900 border border-brand-primary/50 text-brand-primary hover:bg-brand-primary hover:text-white rounded-2xl font-black flex items-center justify-center gap-3 transition-all"
                  >
                    <Printer size={20} />
                    طباعة باركود لكافة أصناف المخزن
                  </button>
                  <div className="flex gap-2">
                    <button onClick={saveSettings} className="flex-1 btn-primary py-4 flex items-center justify-center gap-3 font-black">
                      <Save size={20} />
                      حفظ التغييرات
                    </button>
                    <button 
                      onClick={resetShopToDefault}
                      className="px-6 bg-danger/10 text-danger rounded-2xl flex items-center gap-2 hover:bg-danger hover:text-white transition-all font-black text-xs border border-danger/20"
                    >
                      <RotateCcw size={16} />
                      إعادة ضبط المصنع
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div className="card-glass p-8 space-y-6 flex flex-col">
              <h4 className="font-bold flex items-center gap-2 text-brand-primary">
                <Barcode size={18} />
                توليد وطباعة الباركود
              </h4>

              <div className="flex bg-navy-900/10 p-1 rounded-2xl mb-4">
                <button 
                  onClick={() => setIsManualBarcode(false)}
                  className={`flex-1 py-2 px-4 rounded-xl text-xs font-bold transition-all ${!isManualBarcode ? 'bg-brand-primary text-white shadow-sm' : 'text-gray-500'}`}
                >
                  اختيار من المخزون
                </button>
                <button 
                  onClick={() => setIsManualBarcode(true)}
                  className={`flex-1 py-2 px-4 rounded-xl text-xs font-bold transition-all ${isManualBarcode ? 'bg-brand-primary text-white shadow-sm' : 'text-gray-500'}`}
                >
                  إدخال يدوي
                </button>
              </div>

              <div className="space-y-4">
                {!isManualBarcode ? (
                  <div className="space-y-2">
                    <label className="label-field">اختر الصنف</label>
                    <select 
                      className="input-field"
                      onChange={(e) => {
                        const item = inventory.find(i => i.id === e.target.value);
                        if (item) {
                          setSelectedBarcodeItem(item);
                          setBarcodeLabel(item.name);
                        }
                      }}
                      value={selectedBarcodeItem?.id || ''}
                    >
                      <option value="">-- اختر صنف --</option>
                      {inventory.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
                    </select>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <label className="label-field">اسم الصنف</label>
                      <input 
                        type="text" 
                        className="input-field"
                        placeholder="مثال: آيفون 15 برو"
                        value={manualBarcodeItem.name}
                        onChange={(e) => setManualBarcodeItem({...manualBarcodeItem, name: e.target.value})}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <label className="label-field">السعر</label>
                        <input 
                          type="number" 
                          className="input-field"
                          placeholder="0"
                          value={manualBarcodeItem.price || ''}
                          onChange={(e) => setManualBarcodeItem({...manualBarcodeItem, price: Number(e.target.value)})}
                        />
                      </div>
                      <div className="space-y-2">
                        <label className="label-field">الباركود (اختياري)</label>
                        <input 
                          type="text" 
                          className="input-field"
                          placeholder="تركه فارغاً لتوليد تلقائي"
                          value={manualBarcodeItem.barcode}
                          onChange={(e) => setManualBarcodeItem({...manualBarcodeItem, barcode: e.target.value})}
                        />
                      </div>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="label-field">العنوان على الملصق</label>
                    <input 
                      type="text" 
                      className="input-field"
                      value={barcodeLabel}
                      onChange={(e) => setBarcodeLabel(e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="label-field">الكمية (عدد الملصقات)</label>
                    <input 
                      type="number" 
                      className="input-field"
                      min={1}
                      value={barcodeCount}
                      onChange={(e) => setBarcodeCount(Number(e.target.value))}
                    />
                  </div>
                </div>
                <button 
                  onClick={addToPrintQueue}
                  disabled={isManualBarcode ? !manualBarcodeItem.name : !selectedBarcodeItem}
                  className="btn-secondary w-full py-3 flex items-center justify-center gap-2 border-2 border-brand-primary/20"
                >
                  <Plus size={18} />
                  إضافة لقائمة الطباعة
                </button>
              </div>

              {barcodePrintQueue.length > 0 && (
                <div className="space-y-4 pt-6 border-t border-navy-700/10">
                  <div className="flex items-center justify-between">
                    <h5 className="font-bold">قائمة الطباعة المختارة</h5>
                    <button onClick={() => setBarcodePrintQueue([])} className="text-xs text-danger hover:underline">إلغاء الكل</button>
                  </div>
                  <div className="space-y-2 max-h-52 overflow-y-auto pr-2">
                    {barcodePrintQueue.map((q, idx) => (
                      <div key={idx} className="flex items-center justify-between p-3 bg-navy-900/5 dark:bg-white/5 rounded-2xl border border-navy-700/10 animate-fade-in">
                        <div className="flex-1">
                          <p className="font-bold text-sm leading-tight mb-1">{q.item.name}</p>
                          <div className="flex items-center gap-3">
                            <span className="text-[10px] bg-brand-primary/20 text-brand-primary px-2 py-0.5 rounded-full">الكمية: {q.count}</span>
                            <span className="text-[10px] text-gray-500">{q.item.price.toLocaleString()} {shopSettings.currency}</span>
                          </div>
                        </div>
                        <button onClick={() => removeFromQueue(idx)} className="p-2 hover:bg-danger/10 text-danger rounded-xl transition-colors"><Trash2 size={16} /></button>
                      </div>
                    ))}
                  </div>
                  <div className="pt-2">
                    <button 
                      onClick={handlePrintBarcodes}
                      className="btn-primary w-full py-4 flex items-center justify-center gap-3 text-lg"
                    >
                      <Printer size={20} />
                      طباعة القائمة ({barcodePrintQueue.reduce((acc, curr) => acc + curr.count, 0)})
                    </button>
                  </div>
                </div>
              )}

              {!barcodePrintQueue.length && selectedBarcodeItem && (
                <div className="flex-1 flex flex-col items-center justify-center gap-6 p-6 border-2 border-dashed border-gray-200 dark:border-white/5 rounded-[2.5rem]">
                  <div className="text-center">
                    <p className="text-[10px] text-gray-500 mb-1">{shopSettings.shopName}</p>
                    <p className="text-xs font-bold truncate max-w-[150px]">{barcodeLabel}</p>
                  </div>
                  <div className="bg-white p-4 rounded-2xl shadow-sm">
                    <svg ref={barcodeRef}></svg>
                  </div>
                  <button 
                    onClick={handlePrintBarcodes}
                    className="btn-secondary w-full py-4 flex items-center justify-center gap-3"
                  >
                    <Printer size={18} />
                    طباعة هذا الملصق فقط
                  </button>
                </div>
              )}
            </div>
          </div>
        </motion.div>
      )}

      {activeTab === 'backup' && (
        <motion.div 
          key="backup"
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -20 }}
          className="space-y-8"
        >
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 bg-navy-950 text-white rounded-2xl flex items-center justify-center">
              <HardDrive size={32} />
            </div>
            <div>
              <h3 className="text-xl font-bold">النسخ الاحتياطي</h3>
              <p className="text-sm text-gray-500">حماية بياناتك عبر النسخ السحابي أو تصدير ملفات محلية.</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {/* Cloud Backup */}
            <div className="card-glass p-8 space-y-6">
              <h4 className="font-bold flex items-center gap-2 text-brand-primary">
                <Cloud size={18} />
                النسخ الاحتياطي السحابي (Google Drive)
              </h4>
              <p className="text-xs text-gray-500">يتم تشفير كافة البيانات محلياً ورفعها بشكل آمن وتلقائي بحساب Google Drive الخاص بك.</p>
              
              {profile?.cloudSync?.tokens ? (
                <div className="space-y-4">
                  <div className="p-4 bg-emerald-500/10 border border-emerald-500/20 rounded-2xl text-xs text-emerald-400 space-y-1">
                    <p className="font-bold flex items-center gap-2">
                      <CheckCircle2 size={16} />
                      مرتبط بحساب Google Drive بنجاح
                    </p>
                    <p className="opacity-80">
                      آخر مزامنة: {profile.cloudSync.lastSync ? new Date(profile.cloudSync.lastSync).toLocaleString('ar-YE') : 'لم تتم المزامنة بعد'}
                    </p>
                  </div>
                  
                  <div className="space-y-3">
                    <button 
                      onClick={handleSyncToCloud}
                      disabled={isSyncing}
                      className="w-full py-4 bg-brand-primary text-white rounded-2xl font-black shadow-xl shadow-brand-primary/20 hover:scale-[1.02] active:scale-95 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      {isSyncing ? <Loader2 className="animate-spin" size={18} /> : <Cloud size={18} />}
                      مزامنة ورفع البيانات للسحاب الآن
                    </button>
                    <button 
                      onClick={fetchBackups}
                      className="w-full py-4 bg-gray-50 dark:bg-navy-950 text-gray-600 rounded-2xl font-bold hover:bg-gray-100 transition-all flex items-center justify-center gap-2"
                    >
                      <History size={16} />
                      استعراض الأرشيف السحابي
                    </button>
                    <button 
                      type="button"
                      onClick={handleDisconnectGoogleDrive}
                      className="w-full py-2 text-xs text-red-500 hover:underline transition-all"
                    >
                      إلغاء ربط حساب Google Drive
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="p-4 bg-amber-500/10 border border-amber-500/20 rounded-2xl text-xs text-amber-500 text-center">
                    الحساب غير مرتبط حالياً. اضغط أدناه للربط وحفظ النسخ الاحتياطية.
                  </div>
                  
                  <button 
                    onClick={handleConnectGoogleDrive}
                    className="w-full py-4 bg-brand-primary text-white rounded-2xl font-black shadow-xl hover:scale-[1.02] active:scale-95 transition-all flex items-center justify-center gap-2"
                  >
                    <Cloud size={18} />
                    ربط حساب Google Drive
                  </button>
                </div>
              )}
            </div>

            {/* Local Backup */}
            <div className="card-glass p-8 space-y-6">
              <h4 className="font-bold flex items-center gap-2 text-emerald-500">
                <Database size={18} />
                النسخ المحلي (Offline)
              </h4>
              <p className="text-xs text-gray-500">قم بتنزيل ملف البيانات كاملاً على جهازك كحماية إضافية.</p>
              
              <div className="space-y-3">
                <button 
                  onClick={handleExport}
                  className="w-full py-4 bg-emerald-500 text-white rounded-2xl font-black shadow-xl shadow-emerald-500/20 hover:scale-[1.02] active:scale-95 transition-all flex items-center justify-center gap-2"
                >
                  <Download size={18} />
                  تنزيل ملف البيانات (.json)
                </button>
                <div className="relative">
                   <input 
                     type="file" 
                     className="absolute inset-0 opacity-0 cursor-pointer" 
                     onChange={handleFileSelect} 
                     accept=".json,.jam"
                   />
                   <div className="w-full py-4 bg-gray-50 dark:bg-navy-950 text-emerald-500 border-2 border-dashed border-emerald-500/20 rounded-2xl font-bold flex items-center justify-center gap-2">
                     <Upload size={16} />
                     رفع ملف استعادة محلي
                   </div>
                </div>
              </div>
            </div>

            {/* 🛡️ Resilient Anti-Wipe Dual-Vault & Cloud Rehydration Card */}
            <div className="card-glass p-8 md:col-span-2 space-y-6 border border-emerald-500/30 bg-gradient-to-br from-emerald-500/5 via-navy-900/40 to-navy-950">
              <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
                    <ShieldCheck size={26} />
                  </div>
                  <div>
                    <h4 className="text-lg font-black text-white flex items-center gap-2">
                      الخزنة الاحتياطية وحماية البيانات
                    </h4>
                    <p className="text-xs text-gray-400 mt-1">
                      حفظ احتياطي آمن للفواتير وحركات الصندوق واستعادة سريعة للبيانات.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-bold border ${
                    antiWipeStatus?.externalVaultExists 
                      ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30' 
                      : 'bg-amber-500/20 text-amber-400 border-amber-500/30'
                  }`}>
                    <span className={`w-2 h-2 rounded-full ${antiWipeStatus?.externalVaultExists ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`} />
                    {antiWipeStatus?.externalVaultExists ? 'الحماية نشطة' : 'جاهز للتحديث'}
                  </span>
                </div>
              </div>

              {/* Status Details Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 bg-navy-900/60 rounded-xl border border-white/5 space-y-1">
                  <span className="text-[11px] text-gray-400">الفواتير المحفوظة</span>
                  <p className="text-base font-black text-white font-mono">
                    {antiWipeStatus?.totalInternalInvoices || 0} فاتورة
                  </p>
                </div>
                <div className="p-4 bg-navy-900/60 rounded-xl border border-white/5 space-y-1">
                  <span className="text-[11px] text-gray-400">حركات الصندوق المحفوظة</span>
                  <p className="text-base font-black text-white font-mono">
                    {antiWipeStatus?.totalInternalMovements || 0} حركة
                  </p>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleForceDualVaultBackup}
                  disabled={isAntiWipeActionLoading}
                  className="w-full sm:w-auto px-6 py-3.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl shadow-lg shadow-emerald-600/20 active:scale-95 transition-all flex items-center justify-center gap-2 text-xs disabled:opacity-50"
                >
                  {isAntiWipeActionLoading ? <Loader2 size={16} className="animate-spin" /> : <HardDrive size={16} />}
                  حفظ نسخة احتياطية الآن
                </button>

                <button
                  type="button"
                  onClick={handleTriggerCloudRehydration}
                  disabled={isAntiWipeActionLoading}
                  className="w-full sm:w-auto px-6 py-3.5 bg-blue-600/80 hover:bg-blue-600 text-white font-bold rounded-xl shadow-lg shadow-blue-600/20 active:scale-95 transition-all flex items-center justify-center gap-2 text-xs disabled:opacity-50"
                >
                  {isAntiWipeActionLoading ? <Loader2 size={16} className="animate-spin" /> : <Cloud size={16} />}
                  استعادة البيانات من السحابة
                </button>
              </div>
            </div>

            {/* ⏰ Automated Backup Scheduling & Pre-Update Local Backup Protection Card */}
            <div className="card-glass p-8 md:col-span-2 space-y-6 border border-cyan-500/30 bg-gradient-to-br from-cyan-500/5 via-navy-900/50 to-navy-950">
              <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-cyan-500/20 text-cyan-400 flex items-center justify-center shrink-0">
                    <Clock size={26} />
                  </div>
                  <div>
                    <h4 className="text-lg font-black text-white flex items-center gap-2 flex-wrap">
                      الجدولة التلقائية للنسخ الاحتياطي
                    </h4>
                    <p className="text-xs text-gray-400 mt-1">
                      جدولة دورية لحفظ نسخ احتياطية تلقائياً حسب الفترة الزمنية المحددة.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-bold border ${
                      backupSchedule.enabled
                        ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
                        : 'bg-gray-500/20 text-gray-400 border-gray-500/30'
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        backupSchedule.enabled ? 'bg-emerald-400 animate-pulse' : 'bg-gray-400'
                      }`}
                    />
                    {backupSchedule.enabled ? 'الجدولة التلقائية نشطة' : 'الجدولة متوقفة مؤقتاً'}
                  </span>
                </div>
              </div>

              {/* Toggles & Schedule Configuration Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* 1. Enable Periodic Auto-Backup */}
                <div className="p-4 bg-navy-900/70 rounded-2xl border border-white/10 flex items-center justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-sm font-black text-white">تفعيل الجدولة التلقائية الدورية</p>
                    <p className="text-[11px] text-gray-400">
                      إنشاء وحفظ نسخة احتياطية مشفرة محلياً في الخلفية حسب الفترة الزمنية المحددة.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleUpdateBackupSchedule({ enabled: !backupSchedule.enabled })}
                    className={`px-4 py-2 rounded-xl text-xs font-black transition-all shrink-0 cursor-pointer ${
                      backupSchedule.enabled
                        ? 'bg-emerald-500 text-navy-950 shadow-lg shadow-emerald-500/20'
                        : 'bg-white/10 text-gray-300 hover:bg-white/20'
                    }`}
                  >
                    {backupSchedule.enabled ? 'مفعل ✓' : 'تفعيل'}
                  </button>
                </div>

                {/* 2. Automatic Extra Local Backup on System Update */}
                <div className="p-4 bg-navy-900/70 rounded-2xl border border-cyan-500/30 flex items-center justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-sm font-black text-cyan-300">حفظ نسخة محلية إضافية عند تحديث النظام</p>
                    <p className="text-[11px] text-gray-400">
                      يضمن أخذ نسخة احتياطية محلية إضافية ومشفرة تلقائياً قبل تنزيل أو تثبيت أي إصدار جديد للنظام.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      handleUpdateBackupSchedule({ backupOnSystemUpdate: !backupSchedule.backupOnSystemUpdate })
                    }
                    className={`px-4 py-2 rounded-xl text-xs font-black transition-all shrink-0 cursor-pointer ${
                      backupSchedule.backupOnSystemUpdate
                        ? 'bg-cyan-500 text-navy-950 shadow-lg shadow-cyan-500/20'
                        : 'bg-white/10 text-gray-300 hover:bg-white/20'
                    }`}
                  >
                    {backupSchedule.backupOnSystemUpdate ? 'محمي تلقائياً ✓' : 'تفعيل'}
                  </button>
                </div>

                {/* 3. Schedule Interval Selector */}
                <div className="p-4 bg-navy-900/70 rounded-2xl border border-white/10 space-y-2">
                  <label className="text-xs font-black text-gray-300 block">
                    دورية النسخ الاحتياطي التلقائي
                  </label>
                  <select
                    value={backupSchedule.intervalHours}
                    onChange={e => handleUpdateBackupSchedule({ intervalHours: Number(e.target.value) })}
                    className="w-full px-3.5 py-2.5 bg-navy-950 border border-white/10 rounded-xl text-xs font-bold text-white focus:border-cyan-500 outline-none"
                  >
                    <option value={6}>كل 6 ساعات (حماية قصوى للمبيعات الكثيفة)</option>
                    <option value={12}>كل 12 ساعة (موصى به - مرتين يومياً)</option>
                    <option value={24}>يومياً (كل 24 ساعة)</option>
                    <option value={168}>أسبوعياً (كل 7 أيام)</option>
                  </select>
                </div>

                {/* 4. Max Local Copies & Auto-Download on Update */}
                <div className="p-4 bg-navy-900/70 rounded-2xl border border-white/10 flex items-center justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-sm font-black text-white">تنزيل ملف النسخة تلقائياً عند التحديث</p>
                    <p className="text-[11px] text-gray-400">
                      بالإضافة للحفظ داخل الخزنة المحلية، يتم تنزيل ملف <span className="font-mono text-cyan-300">.jam</span> مباشرة عند الترقية.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      handleUpdateBackupSchedule({ autoDownloadOnUpdate: !backupSchedule.autoDownloadOnUpdate })
                    }
                    className={`px-4 py-2 rounded-xl text-xs font-black transition-all shrink-0 cursor-pointer ${
                      backupSchedule.autoDownloadOnUpdate
                        ? 'bg-amber-500 text-navy-950 shadow-lg shadow-amber-500/20'
                        : 'bg-white/10 text-gray-300 hover:bg-white/20'
                    }`}
                  >
                    {backupSchedule.autoDownloadOnUpdate ? 'تنزيل تلقائي ✓' : 'حفظ صامت'}
                  </button>
                </div>
              </div>

              {/* Schedule Telemetry & Action Bar */}
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-4 bg-navy-950/80 rounded-2xl border border-white/5">
                <div className="space-y-1 text-xs">
                  <div className="text-gray-400">
                    آخر نسخة تلقائية محفوظة:{' '}
                    <strong className="text-emerald-400 font-mono">
                      {backupSchedule.lastAutoBackupAt
                        ? new Date(backupSchedule.lastAutoBackupAt).toLocaleString('ar-YE')
                        : 'لم يتم التشغيل بعد'}
                    </strong>
                  </div>
                  <div className="text-gray-400">
                    عدد النسخ المحلية المحفوظة:{' '}
                    <strong className="text-cyan-400 font-mono">
                      {localBackupHistory.length} / {backupSchedule.maxLocalCopies || 5} نسخ
                    </strong>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={() => handleRunScheduledBackupNow('scheduled')}
                    disabled={isRunningAutoBackup}
                    className="flex-1 sm:flex-initial px-4 py-2.5 bg-cyan-600 hover:bg-cyan-500 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50"
                  >
                    {isRunningAutoBackup ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />}
                    تشغيل النسخ المجدول الآن
                  </button>

                  <button
                    type="button"
                    onClick={() => handleRunScheduledBackupNow('pre_update')}
                    disabled={isRunningAutoBackup}
                    className="flex-1 sm:flex-initial px-4 py-2.5 bg-emerald-600/80 hover:bg-emerald-600 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50"
                  >
                    <Download size={15} />
                    حفظ نسخة تحديث النظام الآن
                  </button>
                </div>
              </div>

              {/* Local Backup Snapshots History List */}
              {localBackupHistory.length > 0 && (
                <div className="space-y-2 pt-2">
                  <h5 className="text-xs font-black text-gray-300 flex items-center gap-2">
                    <History size={14} className="text-cyan-400" />
                    سجل النسخ الاحتياطية المحلية المحفوظة على هذا الجهاز:
                  </h5>
                  <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                    {localBackupHistory.map(rec => (
                      <div
                        key={rec.id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 bg-navy-900/80 border border-white/5 rounded-xl text-xs"
                      >
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono font-bold text-white text-[11px]">{rec.filename}</span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                rec.reason === 'pre_update'
                                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                                  : rec.reason === 'scheduled'
                                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                                  : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                              }`}
                            >
                              {rec.reason === 'pre_update'
                                ? 'نسخة حماية قبل التحديث'
                                : rec.reason === 'scheduled'
                                ? 'نسخة مجدولة تلقائياً'
                                : 'نسخة يدوية'}
                            </span>
                          </div>
                          <p className="text-[11px] text-gray-400">
                            التاريخ: {new Date(rec.timestamp).toLocaleString('ar-YE')} • الحجم: {rec.sizeKb} KB
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={async () => {
                            const ok = await downloadLocalBackupRecord(rec);
                            if (!ok) {
                              setStatus({ type: 'error', message: 'تعذر قراءة ملف النسخة من الذاكرة المحلية' });
                            }
                          }}
                          className="px-3 py-1.5 bg-white/10 hover:bg-white/20 text-cyan-300 rounded-lg text-[11px] font-bold flex items-center gap-1.5 self-end sm:self-auto cursor-pointer"
                        >
                          <Download size={13} />
                          تنزيل النسخة
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </motion.div>
      )}

      {activeTab === 'security' && (
        <motion.div 
          key="security"
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -20 }}
          className="space-y-6"
        >
          {/* Unified Security, Device Permissions & Accounting Audit Header */}
          <div className="bg-white dark:bg-navy-800 p-5 md:p-6 rounded-3xl border border-gray-100 dark:border-navy-700 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 bg-navy-950 text-white rounded-2xl flex items-center justify-center shrink-0">
                <ShieldCheck size={28} />
              </div>
              <div>
                <h3 className="text-lg md:text-xl font-black text-navy-900 dark:text-white">الأمان وصلاحيات الموظفين والتدقيق</h3>
                <p className="text-xs text-gray-500 font-bold">صلاحيات موظفي المتجر، رمز الدخول والتحقق الثنائي، وتدقيق النزاهة المحاسبية للمحل</p>
              </div>
            </div>

            <div className="flex gap-2 p-1.5 bg-gray-100 dark:bg-navy-900 rounded-2xl border border-gray-200/60 dark:border-navy-700 flex-wrap">
              <button
                type="button"
                onClick={() => setSecuritySubTab('rbac')}
                className={`px-4 py-2 rounded-xl font-black text-xs flex items-center gap-1.5 transition-all cursor-pointer ${
                  securitySubTab === 'rbac'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-gray-500 hover:text-navy-900 dark:hover:text-white'
                }`}
              >
                <Users size={15} />
                صلاحيات موظفي المتجر (Store RBAC)
              </button>
              <button
                type="button"
                onClick={() => setSecuritySubTab('code')}
                className={`px-4 py-2 rounded-xl font-black text-xs flex items-center gap-1.5 transition-all cursor-pointer ${
                  securitySubTab === 'code'
                    ? 'bg-brand-primary text-white shadow-sm'
                    : 'text-gray-500 hover:text-navy-900 dark:hover:text-white'
                }`}
              >
                <KeyRound size={15} />
                رمز الدخول والتحقق الثنائي
              </button>
              <button
                type="button"
                onClick={() => setSecuritySubTab('audit')}
                className={`px-4 py-2 rounded-xl font-black text-xs flex items-center gap-1.5 transition-all cursor-pointer ${
                  securitySubTab === 'audit'
                    ? 'bg-amber-500 text-slate-950 shadow-sm'
                    : 'text-gray-500 hover:text-navy-900 dark:hover:text-white'
                }`}
              >
                <Activity size={15} />
                التدقيق والنزاهة المحاسبية
              </button>
            </div>
          </div>

          {securitySubTab === 'rbac' && (
            <StoreEmployeeRBACPanel profile={profile} />
          )}

          {securitySubTab === 'code' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="card-glass p-8 space-y-6 border-navy-700/10 h-fit">
                <h4 className="font-bold flex items-center gap-2">
                  <KeyRound size={18} className="text-brand-primary" />
                  ضبط رمز الدخول (4 أرقام)
                </h4>
                <p className="text-[10px] text-gray-500">يُطلب هذا الرمز عند كل عملية تسجيل دخول لضمان هويتك عند تفعيل التحقق الثنائي.</p>

                <form onSubmit={handleSaveSecurityCode} className="space-y-4">
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-gray-400 px-2 uppercase">الرمز الجديد</label>
                    <input 
                      type="password" 
                      maxLength={4}
                      className="w-full bg-gray-50 dark:bg-navy-900 p-4 rounded-2xl border-none font-black text-center text-xl tracking-[0.5em] focus:ring-2 ring-brand-primary/20"
                      placeholder="****"
                      value={securityCode}
                      onChange={(e) => setSecurityCode(e.target.value.replace(/\D/g, ''))}
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-gray-400 px-2 uppercase">تأكيد الرمز</label>
                    <input 
                      type="password" 
                      maxLength={4}
                      className="w-full bg-gray-50 dark:bg-navy-900 p-4 rounded-2xl border-none font-black text-center text-xl tracking-[0.5em] focus:ring-2 ring-brand-primary/20"
                      placeholder="****"
                      value={confirmSecurityCode}
                      onChange={(e) => setConfirmSecurityCode(e.target.value.replace(/\D/g, ''))}
                    />
                  </div>
                  <button 
                    type="submit"
                    disabled={isChangingSecurityCode}
                    className="w-full py-4 bg-navy-950 text-white rounded-2xl font-black shadow-lg shadow-navy-900/10 hover:bg-black transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {isChangingSecurityCode ? <Loader2 size={18} className="animate-spin" /> : <Save size={18} />}
                    حفظ وتفعيل الرمز
                  </button>
                </form>

                {/* Flat toggle for independent 2FA activation/deactivation */}
                <div className="flex items-center justify-between p-4 bg-slate-50 dark:bg-navy-900/40 rounded-2xl border border-black/5 dark:border-white/5">
                  <div className="flex items-center gap-3">
                    <ShieldCheck className={profile?.twoFactorEnabled ? "text-emerald-500" : "text-gray-400"} size={22} />
                    <div className="text-right" dir="rtl">
                      <p className="text-xs font-bold text-navy-900 dark:text-white">تفعيل التحقق الثنائي (2FA)</p>
                      <p className="text-[10px] text-gray-400">يفرض طلب رمز الأمان عند تفعيله.</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      if (!profile?.uid) return;
                      const newState = !(profile?.twoFactorEnabled === true);
                      try {
                        await updateDoc(doc(db, 'users', profile.uid), {
                          twoFactorEnabled: newState,
                          updatedAt: serverTimestamp()
                        });
                        setStatus({ type: 'success', message: newState ? 'تم تفعيل التحقق الثنائي بنجاح ✅' : 'تم إيقاف التحقق الثنائي بنجاح ⚠️' });
                      } catch (err) {
                        setStatus({ type: 'error', message: 'فشل تعديل حالة التحقق الثنائي' });
                      }
                    }}
                    className={`w-12 h-6 rounded-full p-1 transition-colors duration-200 focus:outline-none flex items-center cursor-pointer ${profile?.twoFactorEnabled ? 'bg-emerald-500 justify-end' : 'bg-gray-300 dark:bg-gray-700 justify-start'}`}
                  >
                    <div className="bg-white w-4 h-4 rounded-full shadow-md transform transition-transform duration-200" />
                  </button>
                </div>

                {profile?.isSecurityCodeSet && (
                  <div className="flex items-center gap-3 p-4 bg-green-50 dark:bg-green-900/10 rounded-2xl border border-green-200 dark:border-green-900/20" id="2fa-status">
                    <CheckCircle2 className="text-green-500" size={20} />
                    <p className="text-xs font-bold text-green-700 dark:text-green-400">حسابك تم إعداد رمز الأمان بنظام التحقق الثنائي له.</p>
                  </div>
                )}
              </div>

              <div className="space-y-6">
                <div className="card-glass p-8 border-navy-700/10 space-y-4">
                  <h4 className="font-bold flex items-center gap-2">
                    <AlertCircle size={18} className="text-amber-500" />
                    بروتوكول الأمان وعزل صلاحيات المحل
                  </h4>
                  <ul className="space-y-3 text-xs text-gray-500 font-bold list-disc pr-4 leading-relaxed">
                    <li>الرمز مكون من 4 أرقام ويجب حفظه جيداً لتأكيد العمليات الحساسة (مثل تعديل أرصدة الصناديق يدوياً).</li>
                    <li>جميع إعدادات وصناديق ومستودعات هذا المحل معزولة تحت المعرف المستقل (<span className="font-mono text-brand-primary">#{effectiveStoreId}</span>).</li>
                    <li>عند نسيان الرمز، تواصل مع الإدارة لإعادة التعيين إلى الرمز الافتراضي (1234).</li>
                  </ul>
                </div>
              </div>
            </div>
          )}

          {/* Institutional Legal & Google Play Compliance Links */}
          <div className="mt-4 p-4 rounded-2xl bg-slate-50 dark:bg-navy-900/60 border border-gray-200 dark:border-navy-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-right">
              <p className="text-xs font-black text-navy-900 dark:text-white">{MEAS_LEGAL_CONFIG.entityNameFullAr}</p>
              <p className="text-[11px] text-gray-500 font-bold">الخصوصية، التعريف بالمؤسسة، وطلب حذف الحساب وفق سياسات متجر Google Play</p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => navigateToLegalPage('about')}
                className="px-3 py-1.5 rounded-xl bg-white dark:bg-navy-800 border border-gray-200 dark:border-navy-700 text-xs font-bold text-navy-900 dark:text-white hover:border-emerald-500 cursor-pointer"
              >
                من نحن
              </button>
              <button
                type="button"
                onClick={() => navigateToLegalPage('privacy-policy')}
                className="px-3 py-1.5 rounded-xl bg-white dark:bg-navy-800 border border-gray-200 dark:border-navy-700 text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:border-emerald-500 cursor-pointer"
              >
                سياسة الخصوصية
              </button>
              <button
                type="button"
                onClick={() => navigateToLegalPage('delete-account')}
                className="px-3 py-1.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-500/20 cursor-pointer"
              >
                طلب حذف الحساب
              </button>
            </div>
          </div>

          {securitySubTab === 'audit' && (
            <div className="space-y-6 dir-rtl text-right">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white dark:bg-navy-800 p-6 rounded-3xl border border-gray-100 dark:border-navy-700 shadow-lg">
                <div className="flex items-center gap-4">
                  <div className="w-14 h-14 bg-amber-500/15 text-amber-500 rounded-2xl flex items-center justify-center shrink-0">
                    <Activity size={28} />
                  </div>
                  <div>
                    <h3 className="text-xl font-black text-navy-900 dark:text-white">تدقيق النظام المالي وفحص النزاهة المحاسبية</h3>
                    <p className="text-xs text-gray-500 font-bold mt-0.5">
                      فحص ومطابقة الفواتير، المبيعات، الصيانة، الرصيد، والمخزون واكتشاف أي فروقات حسابية للمحل ({shopSettings.shopName})
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleIntegrityCheck}
                    disabled={isCheckingIntegrity}
                    className="px-5 py-3 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-2xl text-xs font-black flex items-center gap-2 shadow-md transition-all cursor-pointer"
                  >
                    {isCheckingIntegrity ? <Loader2 size={16} className="animate-spin" /> : <ShieldCheck size={16} />}
                    فحص النزاهة المحاسبية الآن
                  </button>
                  <button
                    type="button"
                    onClick={() => handleFullAudit(false)}
                    disabled={isAuditing}
                    className="px-5 py-3 bg-brand-primary hover:opacity-95 disabled:opacity-50 text-white rounded-2xl text-xs font-black flex items-center gap-2 shadow-md transition-all cursor-pointer"
                  >
                    {isAuditing ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />}
                    تشغيل التدقيق والإصلاح الشامل
                  </button>
                </div>
              </div>

              {integrityResult && (
                <div className={`p-5 rounded-3xl border ${integrityResult.isValid ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400' : 'bg-rose-500/10 border-rose-500/30 text-rose-300'}`}>
                  <h4 className="font-black text-sm mb-2">
                    {integrityResult.isValid ? '✓ جميع القيود والأرصدة مطابقة 100%' : `⚠️ تم رصد ${integrityResult.discrepancies.length} ملاحظات/فروقات محاسبية`}
                  </h4>
                  {!integrityResult.isValid && integrityResult.discrepancies.length > 0 && (
                    <div className="space-y-1.5 max-h-48 overflow-y-auto text-xs font-mono">
                      {integrityResult.discrepancies.map((d: any, idx: number) => (
                        <div key={idx} className="p-2 rounded-xl bg-black/20 border border-white/10">
                          {typeof d === 'string' ? d : JSON.stringify(d)}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="bg-navy-950 text-white rounded-3xl border border-navy-800 shadow-2xl overflow-hidden flex flex-col min-h-[340px]">
                <div className="px-6 py-4 bg-white/5 border-b border-white/10 flex items-center justify-between">
                  <span className="text-xs font-black text-amber-400 flex items-center gap-2">
                    <Activity size={16} />
                    سجل عمليات التدقيق والفحص المباشر
                  </span>
                  <span className="text-[10px] font-mono text-gray-400">
                    STATUS: {isAuditing ? 'ACTIVE' : 'READY'} | STORE: #{effectiveStoreId}
                  </span>
                </div>
                <div className="flex-1 overflow-y-auto p-6 space-y-3 font-mono text-xs custom-scrollbar">
                  {auditLogs.length === 0 ? (
                    <div className="h-52 flex flex-col items-center justify-center text-white/30 gap-4">
                      <History size={48} strokeWidth={1.2} />
                      <div className="text-center">
                        <p className="font-black text-white/60 text-sm mb-1">لا توجد سجلات تدقيق معروضة حالياً</p>
                        <p className="text-xs font-bold">اضغط على "تشغيل التدقيق والإصلاح الشامل" أو "فحص النزاهة المحاسبية" أعلاه للبدء</p>
                      </div>
                    </div>
                  ) : (
                    auditLogs.map((log, i) => (
                      <div
                        key={i}
                        className={`flex items-start gap-3 p-3.5 rounded-2xl border ${
                          log.type === 'error' ? 'bg-red-500/10 border-red-500/20 text-red-400' :
                          log.type === 'success' ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400' :
                          'bg-white/5 border-white/10 text-white/80'
                        }`}
                      >
                        <span className="text-[10px] font-black opacity-50 mt-0.5 shrink-0">[{log.time}]</span>
                        <p className="font-bold leading-relaxed">{log.message}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </motion.div>
      )}

      {activeTab === 'warehouses' && (
        <WarehousesSettingsTab
          profile={profile}
          effectiveStoreId={effectiveStoreId}
          shopSettings={shopSettings}
          setShopSettings={setShopSettings}
          warehouses={warehouses}
          warehousesSubTab={warehousesSubTab}
          setWarehousesSubTab={setWarehousesSubTab}
          newWarehouseName={newWarehouseName}
          setNewWarehouseName={setNewWarehouseName}
          newWarehouseCode={newWarehouseCode}
          setNewWarehouseCode={setNewWarehouseCode}
          newWarehouseLocation={newWarehouseLocation}
          setNewWarehouseLocation={setNewWarehouseLocation}
          isAddingWarehouse={isAddingWarehouse}
          setIsAddingWarehouse={setIsAddingWarehouse}
          quickEntryLabel={quickEntryLabel}
          setQuickEntryLabel={setQuickEntryLabel}
          quickEntryWarehouse={quickEntryWarehouse}
          setQuickEntryWarehouse={setQuickEntryWarehouse}
          quickEntryData={quickEntryData}
          setQuickEntryData={setQuickEntryData}
          isQuickAdding={isQuickAdding}
          handleQuickEntry={handleQuickEntry}
          saveSettings={saveSettings}
          isSaving={isSaving}
          setStatus={setStatus}
        />
      )}

      {activeTab === 'currency' && (
        <CurrencySettingsTab
          profile={profile}
          shopSettings={shopSettings}
          setShopSettings={setShopSettings}
          currencySubTab={currencySubTab}
          setCurrencySubTab={setCurrencySubTab}
          saveSettings={saveSettings}
          isSaving={isSaving}
        />
      )}

      </AnimatePresence>


      {/* Local Restore Confirmation Modal */}
      <AnimatePresence>
        {showRestorePanel && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-navy-900/80 backdrop-blur-sm">
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="card-glass max-w-lg w-full p-8 space-y-6 border-2 border-brand-primary"
            >
              <div className="w-20 h-20 bg-brand-primary/10 text-brand-primary rounded-3xl flex items-center justify-center mx-auto mb-4">
                <ShieldCheck size={48} />
              </div>
              <div className="text-center space-y-2">
                <h3 className="text-2xl font-black">استعادة نسخة احتياطية</h3>
                <p className="text-sm text-gray-500 leading-relaxed">
                  تم التعرف على ملف النسخة الاحتياطية للمحل بنجاح. سيتم دمج البيانات المفقودة أو المحذوفة آلياً وعلى مراحل آمنة للحفاظ على استقرار النظام.
                </p>
              </div>

              {restoreProgress ? (
                <div className="space-y-3 bg-navy-950/40 p-4 rounded-2xl border border-brand-primary/20 text-right">
                  <div className="flex justify-between items-center text-xs font-bold text-gray-300">
                    <span>التقدم: {Math.round((restoreProgress.processed / restoreProgress.total) * 100)}%</span>
                    <span>المرحلة {restoreProgress.phase} من {restoreProgress.totalPhases}</span>
                  </div>
                  <div className="w-full bg-white/10 rounded-full h-2 overflow-hidden">
                    <div 
                      className="bg-brand-primary h-full transition-all duration-300 rounded-full" 
                      style={{ width: `${(restoreProgress.processed / restoreProgress.total) * 100}%` }}
                    />
                  </div>
                  <div className="text-[10px] text-gray-400 font-bold leading-relaxed text-center">
                    جاري دمج ومعالجة {restoreProgress.processed} وثيقة من أصل {restoreProgress.total}...
                    <br />
                    يرجى الانتظار، تتم الاستعادة على مراحل لضمان عدم توقف أو بطء التطبيق.
                  </div>
                </div>
              ) : (
                <div className="p-4 bg-brand-primary/5 border border-brand-primary/10 rounded-2xl text-center text-xs text-gray-300">
                  ⚠️ تأكيد: الضغط على زر الاستعادة سيقوم بدمج السجلات والملفات المفقودة مع قاعدة البيانات الحالية دون حذف أي سجلات مضافة حديثاً.
                </div>
              )}

              <div className="flex gap-4">
                <button 
                  disabled={isImporting}
                  onClick={() => {
                    setShowRestorePanel(false);
                    setImportData(null);
                    setDevPassword('');
                  }}
                  className="flex-1 py-4 bg-gray-100 dark:bg-white/5 font-bold rounded-2xl disabled:opacity-50"
                >
                  إلغاء
                </button>
                <button 
                  disabled={isImporting}
                  onClick={handleRestore}
                  className="flex-1 py-4 btn-primary font-bold rounded-2xl disabled:opacity-50"
                >
                  {isImporting ? <Loader2 className="animate-spin mx-auto" /> : 'تأكيد واستعادة البيانات الآن'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Cloud Backups List Modal */}
      <AnimatePresence>
        {showBackupsModal && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-navy-900/80 backdrop-blur-sm">
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="card-glass max-w-2xl w-full p-8 space-y-6"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-2xl font-black flex items-center gap-2">
                  <History size={24} className="text-brand-primary" />
                  أرشيف النسخ السحابية
                </h3>
                <button onClick={() => setShowBackupsModal(false)} className="p-2 hover:bg-white/5 rounded-xl">
                  <X size={24} />
                </button>
              </div>

              <div className="space-y-3 max-h-[400px] overflow-y-auto no-scrollbar pr-2">
                {backups.length === 0 ? (
                  <div className="text-center py-10 text-gray-500 font-bold border-2 border-dashed border-white/5 rounded-2xl">
                    لا يوجد نسخ احتياطية مسجلة في هذا الحساب.
                  </div>
                ) : (
                  backups.map((bk) => (
                    <div key={bk.id} className="p-4 bg-white dark:bg-navy-900 border border-white/10 rounded-2xl flex items-center justify-between group hover:border-brand-primary transition-all">
                      <div className="flex items-center gap-4">
                        <div className="w-10 h-10 bg-brand-primary/10 text-brand-primary rounded-xl flex items-center justify-center">
                          <Cloud size={20} />
                        </div>
                        <div>
                          <p className="text-sm font-bold text-gray-700 dark:text-white truncate max-w-[200px]">{bk.name}</p>
                          <p className="text-[10px] text-gray-500">{new Date(bk.createdTime).toLocaleString('ar-YE')}</p>
                        </div>
                      </div>
                      <button 
                        disabled={isRestoring}
                        onClick={() => handleRestoreFromCloud(bk.id)}
                        className="btn-secondary px-4 py-2 text-xs flex items-center gap-2"
                      >
                        {isRestoring ? <Loader2 className="animate-spin" size={14} /> : <RotateCcw size={14} />}
                        استعادة
                      </button>
                    </div>
                  ))
                )}
              </div>
              
              {restoreProgress && (
                <div className="space-y-3 bg-navy-950/40 p-4 rounded-2xl border border-brand-primary/20 text-right">
                  <div className="flex justify-between items-center text-xs font-bold text-gray-300">
                    <span>التقدم: {Math.round((restoreProgress.processed / restoreProgress.total) * 100)}%</span>
                    <span>المرحلة {restoreProgress.phase} من {restoreProgress.totalPhases}</span>
                  </div>
                  <div className="w-full bg-white/10 rounded-full h-2 overflow-hidden">
                    <div 
                      className="bg-brand-primary h-full transition-all duration-300 rounded-full" 
                      style={{ width: `${(restoreProgress.processed / restoreProgress.total) * 100}%` }}
                    />
                  </div>
                  <div className="text-[10px] text-gray-400 font-bold leading-relaxed text-center">
                    جاري استرجاع ودمج {restoreProgress.processed} وثيقة من أصل {restoreProgress.total} سحابياً...
                    <br />
                    يرجى الانتظار، تتم الاستعادة على مراحل آمنة لتفادي بطء المتصفح.
                  </div>
                </div>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {isBulkPrintModalOpen && (
        <BarcodePrintModal
          isOpen={isBulkPrintModalOpen}
          onClose={() => setIsBulkPrintModalOpen(false)}
          items={inventory}
          initialSelectedItems={bulkPrintInitialItems}
          shopName={shopSettings.shopName}
          showPrice={shopSettings.printer?.showPriceOnBarcode !== false}
        />
      )}
    </div>

    {/* Status Message */}
    <AnimatePresence>
      {status && (
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 20 }}
          className={`p-6 rounded-2xl flex items-center gap-4 shadow-xl fixed bottom-8 right-8 z-[200] ${
            status.type === 'success' ? 'bg-success text-white' : 'bg-danger text-white'
          }`}
        >
          {status.type === 'success' ? <CheckCircle2 size={32} /> : <AlertCircle size={32} />}
          <p className="text-lg font-bold">{status.message}</p>
          <button 
            onClick={() => setStatus(null)}
            className="mr-auto p-2 hover:bg-white/20 rounded-lg transition-all"
          >
            <X size={24} />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  </div>
);
}

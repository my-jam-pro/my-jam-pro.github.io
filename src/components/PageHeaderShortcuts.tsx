import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  ShoppingCart,
  Package,
  Users,
  Truck,
  Wrench,
  Smartphone,
  CreditCard,
  FileText,
  BarChart3,
  Settings,
  Store,
  AlertTriangle,
  Send,
  UserCheck,
  Wallet,
  Plus,
  X,
  Check,
  Sparkles,
  RotateCcw,
  Landmark,
  Coins,
  FileSpreadsheet,
  MessageSquare,
  Music,
  StickyNote,
  ShoppingBasket,
  Megaphone,
  Gift,
  Bot,
  Keyboard,
  Search,
  SlidersHorizontal,
  ArrowDownLeft,
  ArrowUpRight,
  ClipboardList,
  ShieldCheck,
  Calendar,
  Layers
} from 'lucide-react';
import { isMasterProjectOwner } from '../services/accountPrefixService';
import LiveExchangeRateMiniWidget from './LiveExchangeRateMiniWidget';

export type ShortcutActionType =
  | 'route'
  | 'global_modal'
  | 'dashboard_modal'
  | 'custom_event';

export type GlobalModalAction =
  | 'receive'
  | 'send'
  | 'custody'
  | 'voucher'
  | 'payment'
  | 'expense'
  | 'cheque'
  | 'daily_shift';

export type DashboardInstantModalAction =
  | 'sale'
  | 'purchase'
  | 'expense'
  | 'debts'
  | 'balance'
  | 'maintenance'
  | 'sims'
  | 'commissions'
  | 'customer_statement'
  | 'supplier_statement'
  | 'shift_reconciliation'
  | 'used_inspection'
  | 'tech_custody';

export interface ShortcutOption {
  id: string;
  title: string;
  subtitle: string;
  category: 'vouchers' | 'tools' | 'pages';
  actionType: ShortcutActionType;
  path?: string;
  modalAction?: GlobalModalAction;
  dashboardModal?: DashboardInstantModalAction;
  customEventName?: string;
  keyboardHint?: string;
  iconName: string;
  color: string;
  bgGlow: string;
  borderGlow: string;
  badgeColor: string;
}

export const ALL_SHORTCUT_OPTIONS: ShortcutOption[] = [
  // ==================== 1. السندات والفواتير الفورية ====================
  {
    id: 'quick_sale',
    title: 'سند بيع فوري',
    subtitle: 'فاتورة مبيع سريعة',
    category: 'vouchers',
    actionType: 'dashboard_modal',
    dashboardModal: 'sale',
    keyboardHint: 'Alt+S',
    iconName: 'ShoppingCart',
    color: 'text-emerald-400',
    bgGlow: 'from-emerald-500/15 to-emerald-600/5 hover:from-emerald-500/25 hover:to-emerald-600/15',
    borderGlow: 'border-emerald-500/35 hover:border-emerald-400',
    badgeColor: 'bg-emerald-500 text-slate-950'
  },
  {
    id: 'quick_purchase',
    title: 'سند شراء فوري',
    subtitle: 'فاتورة توريد بضاعة',
    category: 'vouchers',
    actionType: 'dashboard_modal',
    dashboardModal: 'purchase',
    keyboardHint: 'Alt+Q',
    iconName: 'Truck',
    color: 'text-rose-400',
    bgGlow: 'from-rose-500/15 to-rose-600/5 hover:from-rose-500/25 hover:to-rose-600/15',
    borderGlow: 'border-rose-500/35 hover:border-rose-400',
    badgeColor: 'bg-rose-500 text-white'
  },
  {
    id: 'modal_expense',
    title: 'سند خرج / مصروف',
    subtitle: 'قيد مصروف فوري',
    category: 'vouchers',
    actionType: 'global_modal',
    modalAction: 'expense',
    keyboardHint: 'Alt+E',
    iconName: 'Wallet',
    color: 'text-amber-400',
    bgGlow: 'from-amber-500/15 to-amber-600/5 hover:from-amber-500/25 hover:to-amber-600/15',
    borderGlow: 'border-amber-500/35 hover:border-amber-400',
    badgeColor: 'bg-amber-500 text-slate-950'
  },
  {
    id: 'modal_voucher',
    title: 'سند قبض مالي',
    subtitle: 'تحصيل نقدي فوري',
    category: 'vouchers',
    actionType: 'global_modal',
    modalAction: 'voucher',
    keyboardHint: 'Alt+V',
    iconName: 'ArrowDownLeft',
    color: 'text-emerald-400',
    bgGlow: 'from-emerald-500/15 to-teal-600/5 hover:from-emerald-500/25 hover:to-teal-600/15',
    borderGlow: 'border-emerald-500/35 hover:border-emerald-400',
    badgeColor: 'bg-emerald-500 text-slate-950'
  },
  {
    id: 'modal_payment',
    title: 'سند صرف مالي',
    subtitle: 'صرف نقدي لمستفيد',
    category: 'vouchers',
    actionType: 'global_modal',
    modalAction: 'payment',
    iconName: 'ArrowUpRight',
    color: 'text-orange-400',
    bgGlow: 'from-orange-500/15 to-orange-600/5 hover:from-orange-500/25 hover:to-orange-600/15',
    borderGlow: 'border-orange-500/35 hover:border-orange-400',
    badgeColor: 'bg-orange-500 text-slate-950'
  },
  {
    id: 'quick_debts',
    title: 'الديون والذمم',
    subtitle: 'سند الذمم والحسابات',
    category: 'vouchers',
    actionType: 'dashboard_modal',
    dashboardModal: 'debts',
    iconName: 'CreditCard',
    color: 'text-rose-400',
    bgGlow: 'from-rose-500/15 to-pink-600/5 hover:from-rose-500/25 hover:to-pink-600/15',
    borderGlow: 'border-rose-500/35 hover:border-rose-400',
    badgeColor: 'bg-rose-500 text-white'
  },
  {
    id: 'quick_cust_stmt',
    title: 'كشف حساب',
    subtitle: 'مطابقة وطباعة كشف',
    category: 'vouchers',
    actionType: 'dashboard_modal',
    dashboardModal: 'customer_statement',
    keyboardHint: 'Alt+A',
    iconName: 'FileText',
    color: 'text-teal-400',
    bgGlow: 'from-teal-500/15 to-teal-600/5 hover:from-teal-500/25 hover:to-teal-600/15',
    borderGlow: 'border-teal-500/35 hover:border-teal-400',
    badgeColor: 'bg-teal-500 text-slate-950'
  },
  {
    id: 'quick_supp_stmt',
    title: 'كشف حساب مورد',
    subtitle: 'مطابقة فواتير الموردين',
    category: 'vouchers',
    actionType: 'dashboard_modal',
    dashboardModal: 'supplier_statement',
    iconName: 'ClipboardList',
    color: 'text-cyan-400',
    bgGlow: 'from-cyan-500/15 to-cyan-600/5 hover:from-cyan-500/25 hover:to-cyan-600/15',
    borderGlow: 'border-cyan-500/35 hover:border-cyan-400',
    badgeColor: 'bg-cyan-500 text-slate-950'
  },
  {
    id: 'daily_shift',
    title: 'الفايدة والعجز',
    subtitle: 'سند تسوية اليومية',
    category: 'vouchers',
    actionType: 'global_modal',
    modalAction: 'daily_shift',
    keyboardHint: 'Alt+W',
    iconName: 'Coins',
    color: 'text-lime-400',
    bgGlow: 'from-lime-500/15 to-emerald-600/5 hover:from-lime-500/25 hover:to-emerald-600/15',
    borderGlow: 'border-lime-500/35 hover:border-lime-400',
    badgeColor: 'bg-lime-500 text-slate-950'
  },
  {
    id: 'quick_balance',
    title: 'سند رصيد فوري',
    subtitle: 'شحن وتحويل مباشر',
    category: 'vouchers',
    actionType: 'dashboard_modal',
    dashboardModal: 'balance',
    keyboardHint: 'Alt+L',
    iconName: 'Smartphone',
    color: 'text-amber-400',
    bgGlow: 'from-amber-500/15 to-yellow-600/5 hover:from-amber-500/25 hover:to-yellow-600/15',
    borderGlow: 'border-amber-500/35 hover:border-amber-400',
    badgeColor: 'bg-amber-500 text-slate-950'
  },
  {
    id: 'quick_maintenance',
    title: 'سند استلام صيانة',
    subtitle: 'بطاقة فحص وإصلاح',
    category: 'vouchers',
    actionType: 'dashboard_modal',
    dashboardModal: 'maintenance',
    iconName: 'Wrench',
    color: 'text-blue-400',
    bgGlow: 'from-blue-500/15 to-blue-600/5 hover:from-blue-500/25 hover:to-blue-600/15',
    borderGlow: 'border-blue-500/35 hover:border-blue-400',
    badgeColor: 'bg-blue-500 text-white'
  },
  {
    id: 'quick_sims',
    title: 'سند بيع شريحة',
    subtitle: 'تفعيل خط SIM فوري',
    category: 'vouchers',
    actionType: 'dashboard_modal',
    dashboardModal: 'sims',
    iconName: 'CreditCard',
    color: 'text-purple-400',
    bgGlow: 'from-purple-500/15 to-purple-600/5 hover:from-purple-500/25 hover:to-purple-600/15',
    borderGlow: 'border-purple-500/35 hover:border-purple-400',
    badgeColor: 'bg-purple-500 text-white'
  },
  {
    id: 'quick_commissions',
    title: 'سند عمولات فوري',
    subtitle: 'قيد وصرف عمولة',
    category: 'vouchers',
    actionType: 'dashboard_modal',
    dashboardModal: 'commissions',
    iconName: 'Gift',
    color: 'text-pink-400',
    bgGlow: 'from-pink-500/15 to-pink-600/5 hover:from-pink-500/25 hover:to-pink-600/15',
    borderGlow: 'border-pink-500/35 hover:border-pink-400',
    badgeColor: 'bg-pink-500 text-white'
  },
  {
    id: 'modal_receive',
    title: 'سند استلام حوالة',
    subtitle: 'تقييد حوالة واردة',
    category: 'vouchers',
    actionType: 'global_modal',
    modalAction: 'receive',
    iconName: 'Send',
    color: 'text-teal-400',
    bgGlow: 'from-teal-500/15 to-teal-600/5 hover:from-teal-500/25 hover:to-teal-600/15',
    borderGlow: 'border-teal-500/35 hover:border-teal-400',
    badgeColor: 'bg-teal-500 text-slate-950'
  },
  {
    id: 'modal_send',
    title: 'سند إرسال حوالة',
    subtitle: 'تحويل مالي صادر',
    category: 'vouchers',
    actionType: 'global_modal',
    modalAction: 'send',
    iconName: 'Send',
    color: 'text-sky-400',
    bgGlow: 'from-sky-500/15 to-sky-600/5 hover:from-sky-500/25 hover:to-sky-600/15',
    borderGlow: 'border-sky-500/35 hover:border-sky-400',
    badgeColor: 'bg-sky-500 text-slate-950'
  },
  {
    id: 'modal_custody',
    title: 'سند تسليم عهدة',
    subtitle: 'عهدة موظف أو مهندس',
    category: 'vouchers',
    actionType: 'global_modal',
    modalAction: 'custody',
    iconName: 'UserCheck',
    color: 'text-indigo-400',
    bgGlow: 'from-indigo-500/15 to-indigo-600/5 hover:from-indigo-500/25 hover:to-indigo-600/15',
    borderGlow: 'border-indigo-500/35 hover:border-indigo-400',
    badgeColor: 'bg-indigo-500 text-white'
  },
  {
    id: 'modal_cheque',
    title: 'دفتر الشيكات',
    subtitle: 'أوراق القبض والصرف',
    category: 'vouchers',
    actionType: 'global_modal',
    modalAction: 'cheque',
    iconName: 'Landmark',
    color: 'text-amber-400',
    bgGlow: 'from-amber-500/15 to-amber-600/5 hover:from-amber-500/25 hover:to-amber-600/15',
    borderGlow: 'border-amber-500/35 hover:border-amber-400',
    badgeColor: 'bg-amber-500 text-slate-950'
  },

  // ==================== 2. الأدوات والنوافذ التفاعلية السريعة ====================
  {
    id: 'tool_scratchpad',
    title: 'المذكرة السريعة',
    subtitle: 'تدوين ملاحظات فورية',
    category: 'tools',
    actionType: 'custom_event',
    customEventName: 'toggle-jam-scratchpad',
    keyboardHint: 'Alt+K',
    iconName: 'StickyNote',
    color: 'text-yellow-400',
    bgGlow: 'from-yellow-500/15 to-amber-600/5 hover:from-yellow-500/25 hover:to-amber-600/15',
    borderGlow: 'border-yellow-500/35 hover:border-yellow-400',
    badgeColor: 'bg-yellow-500 text-slate-950'
  },
  {
    id: 'tool_media_player',
    title: 'مشغل الميديا',
    subtitle: 'صوتيات وفيديو عائم',
    category: 'tools',
    actionType: 'custom_event',
    customEventName: 'toggle-jam-media-player',
    keyboardHint: 'Alt+Y',
    iconName: 'Music',
    color: 'text-fuchsia-400',
    bgGlow: 'from-fuchsia-500/15 to-purple-600/5 hover:from-fuchsia-500/25 hover:to-purple-600/15',
    borderGlow: 'border-fuchsia-500/35 hover:border-fuchsia-400',
    badgeColor: 'bg-fuchsia-500 text-white'
  },
  {
    id: 'tool_cart_drawer',
    title: 'سلة الطلبات',
    subtitle: 'درج السلة والمشتريات',
    category: 'tools',
    actionType: 'custom_event',
    customEventName: 'jam:toggle-orders-drawer',
    keyboardHint: 'Alt+B',
    iconName: 'ShoppingBasket',
    color: 'text-orange-400',
    bgGlow: 'from-orange-500/15 to-amber-600/5 hover:from-orange-500/25 hover:to-amber-600/15',
    borderGlow: 'border-orange-500/35 hover:border-orange-400',
    badgeColor: 'bg-orange-500 text-slate-950'
  },
  {
    id: 'tool_smart_ai',
    title: 'المحاسب الذكي',
    subtitle: 'مستشار محاسبي وثقافي',
    category: 'tools',
    actionType: 'custom_event',
    customEventName: 'jam:toggle-smart-ai',
    keyboardHint: 'Alt+G',
    iconName: 'Bot',
    color: 'text-cyan-400',
    bgGlow: 'from-cyan-500/15 to-blue-600/5 hover:from-cyan-500/25 hover:to-blue-600/15',
    borderGlow: 'border-cyan-500/35 hover:border-cyan-400',
    badgeColor: 'bg-cyan-500 text-slate-950'
  },
  {
    id: 'tool_promo_publish',
    title: 'نشر ترويج وعروض',
    subtitle: 'نشر فيديو وعروض للسوق',
    category: 'tools',
    actionType: 'route',
    path: '/reels-manager',
    keyboardHint: 'Alt+P',
    iconName: 'Megaphone',
    color: 'text-rose-400',
    bgGlow: 'from-rose-500/15 to-orange-600/5 hover:from-rose-500/25 hover:to-orange-600/15',
    borderGlow: 'border-rose-500/35 hover:border-rose-400',
    badgeColor: 'bg-rose-500 text-white'
  },

  // ==================== 3. كافة صفحات وأقسام النظام ====================
  {
    id: 'sales_pos',
    title: 'كاشير المبيعات POS',
    subtitle: 'نقطة البيع والفواتير',
    category: 'pages',
    actionType: 'route',
    path: '/sales',
    keyboardHint: 'Alt+S',
    iconName: 'ShoppingCart',
    color: 'text-emerald-400',
    bgGlow: 'from-emerald-500/15 to-emerald-600/5 hover:from-emerald-500/25 hover:to-emerald-600/15',
    borderGlow: 'border-emerald-500/35 hover:border-emerald-400',
    badgeColor: 'bg-emerald-500 text-slate-950'
  },
  {
    id: 'inventory',
    title: 'المخزن والأصناف',
    subtitle: 'إدارة الجرد والباركود',
    category: 'pages',
    actionType: 'route',
    path: '/inventory',
    keyboardHint: 'Alt+I',
    iconName: 'Package',
    color: 'text-blue-400',
    bgGlow: 'from-blue-500/15 to-blue-600/5 hover:from-blue-500/25 hover:to-blue-600/15',
    borderGlow: 'border-blue-500/35 hover:border-blue-400',
    badgeColor: 'bg-blue-500 text-white'
  },
  {
    id: 'market',
    title: 'السوق B2B',
    subtitle: 'إدارة الشبكة والموردين',
    category: 'pages',
    actionType: 'route',
    path: '/market',
    keyboardHint: 'Alt+M',
    iconName: 'Store',
    color: 'text-indigo-400',
    bgGlow: 'from-indigo-500/15 to-indigo-600/5 hover:from-indigo-500/25 hover:to-indigo-600/15',
    borderGlow: 'border-indigo-500/35 hover:border-indigo-400',
    badgeColor: 'bg-indigo-500 text-white'
  },
  {
    id: 'chat',
    title: 'الدردشة والتواصل',
    subtitle: 'مراسلة التجار والفريق',
    category: 'pages',
    actionType: 'route',
    path: '/chat',
    keyboardHint: 'Alt+C',
    iconName: 'MessageSquare',
    color: 'text-sky-400',
    bgGlow: 'from-sky-500/15 to-blue-600/5 hover:from-sky-500/25 hover:to-blue-600/15',
    borderGlow: 'border-sky-500/35 hover:border-sky-400',
    badgeColor: 'bg-sky-500 text-slate-950'
  },
  {
    id: 'damaged',
    title: 'التالف والفاقد',
    subtitle: 'حصر التوالف والخسائر',
    category: 'pages',
    actionType: 'route',
    path: '/damaged',
    keyboardHint: 'Alt+D',
    iconName: 'AlertTriangle',
    color: 'text-red-400',
    bgGlow: 'from-red-500/15 to-red-600/5 hover:from-red-500/25 hover:to-red-600/15',
    borderGlow: 'border-red-500/35 hover:border-red-400',
    badgeColor: 'bg-red-500 text-white'
  },
  {
    id: 'returns',
    title: 'المرتجعات والضمان',
    subtitle: 'فحص مرتجع RMA',
    category: 'pages',
    actionType: 'route',
    path: '/returns',
    keyboardHint: 'Alt+R',
    iconName: 'RotateCcw',
    color: 'text-orange-400',
    bgGlow: 'from-orange-500/15 to-orange-600/5 hover:from-orange-500/25 hover:to-orange-600/15',
    borderGlow: 'border-orange-500/35 hover:border-orange-400',
    badgeColor: 'bg-orange-500 text-slate-950'
  },
  {
    id: 'mobile_balance',
    title: 'الرصيد والباقات',
    subtitle: 'شحن فوري وتحويلات',
    category: 'pages',
    actionType: 'route',
    path: '/mobile-balance',
    keyboardHint: 'Alt+L',
    iconName: 'Smartphone',
    color: 'text-cyan-400',
    bgGlow: 'from-cyan-500/15 to-cyan-600/5 hover:from-cyan-500/25 hover:to-cyan-600/15',
    borderGlow: 'border-cyan-500/35 hover:border-cyan-400',
    badgeColor: 'bg-cyan-500 text-slate-950'
  },
  {
    id: 'accounting',
    title: 'المحاسبة والشيتات',
    subtitle: 'الدفاتر، القيود، والربط',
    category: 'pages',
    actionType: 'route',
    path: '/accounting',
    iconName: 'FileSpreadsheet',
    color: 'text-emerald-400',
    bgGlow: 'from-emerald-500/15 to-teal-600/5 hover:from-emerald-500/25 hover:to-teal-600/15',
    borderGlow: 'border-emerald-500/35 hover:border-emerald-400',
    badgeColor: 'bg-emerald-500 text-slate-950'
  },
  {
    id: 'customers',
    title: 'العملاء والديون',
    subtitle: 'كشوفات حسابات العملاء',
    category: 'pages',
    actionType: 'route',
    path: '/customers',
    iconName: 'Users',
    color: 'text-amber-400',
    bgGlow: 'from-amber-500/15 to-amber-600/5 hover:from-amber-500/25 hover:to-amber-600/15',
    borderGlow: 'border-amber-500/35 hover:border-amber-400',
    badgeColor: 'bg-amber-500 text-slate-950'
  },
  {
    id: 'suppliers',
    title: 'الموردين والذمم',
    subtitle: 'مستحقات وحسابات الموردين',
    category: 'pages',
    actionType: 'route',
    path: '/suppliers',
    iconName: 'Truck',
    color: 'text-purple-400',
    bgGlow: 'from-purple-500/15 to-purple-600/5 hover:from-purple-500/25 hover:to-purple-600/15',
    borderGlow: 'border-purple-500/35 hover:border-purple-400',
    badgeColor: 'bg-purple-500 text-white'
  },
  {
    id: 'purchases',
    title: 'فواتير المشتريات',
    subtitle: 'سجل التوريد والشراء',
    category: 'pages',
    actionType: 'route',
    path: '/purchases',
    iconName: 'Package',
    color: 'text-rose-400',
    bgGlow: 'from-rose-500/15 to-rose-600/5 hover:from-rose-500/25 hover:to-rose-600/15',
    borderGlow: 'border-rose-500/35 hover:border-rose-400',
    badgeColor: 'bg-rose-500 text-white'
  },
  {
    id: 'expenses',
    title: 'سجل المصروفات',
    subtitle: 'المصاريف التشغيلية والخرج',
    category: 'pages',
    actionType: 'route',
    path: '/expenses',
    iconName: 'FileText',
    color: 'text-pink-400',
    bgGlow: 'from-pink-500/15 to-pink-600/5 hover:from-pink-500/25 hover:to-pink-600/15',
    borderGlow: 'border-pink-500/35 hover:border-pink-400',
    badgeColor: 'bg-pink-500 text-white'
  },
  {
    id: 'maintenance',
    title: 'قسم الصيانة',
    subtitle: 'إدارة الأجهزة والفنيين',
    category: 'pages',
    actionType: 'route',
    path: '/maintenance',
    iconName: 'Wrench',
    color: 'text-orange-400',
    bgGlow: 'from-orange-500/15 to-orange-600/5 hover:from-orange-500/25 hover:to-orange-600/15',
    borderGlow: 'border-orange-500/35 hover:border-orange-400',
    badgeColor: 'bg-orange-500 text-slate-950'
  },
  {
    id: 'sim_cards',
    title: 'الشرائح والخطوط',
    subtitle: 'تفعيل وبيع الشرائح',
    category: 'pages',
    actionType: 'route',
    path: '/sim-cards',
    iconName: 'CreditCard',
    color: 'text-indigo-400',
    bgGlow: 'from-indigo-500/15 to-indigo-600/5 hover:from-indigo-500/25 hover:to-indigo-600/15',
    borderGlow: 'border-indigo-500/35 hover:border-indigo-400',
    badgeColor: 'bg-indigo-500 text-white'
  },
  {
    id: 'open_demand',
    title: 'سوق قطع الغيار',
    subtitle: 'الطلبات والنواقص 🔧',
    category: 'pages',
    actionType: 'route',
    path: '/open-demand',
    keyboardHint: 'Alt+O',
    iconName: 'Wrench',
    color: 'text-cyan-400',
    bgGlow: 'from-cyan-500/15 to-cyan-600/5 hover:from-cyan-500/25 hover:to-cyan-600/15',
    borderGlow: 'border-cyan-500/35 hover:border-cyan-400',
    badgeColor: 'bg-cyan-500 text-slate-950'
  },
  {
    id: 'orders',
    title: 'الطلبيات والنواقص',
    subtitle: 'متابعة طلبيات المحل',
    category: 'pages',
    actionType: 'route',
    path: '/orders',
    iconName: 'ClipboardList',
    color: 'text-amber-400',
    bgGlow: 'from-amber-500/15 to-amber-600/5 hover:from-amber-500/25 hover:to-amber-600/15',
    borderGlow: 'border-amber-500/35 hover:border-amber-400',
    badgeColor: 'bg-amber-500 text-slate-950'
  },
  {
    id: 'warehouse',
    title: 'المستودعات والورش',
    subtitle: 'تجهيز وجرد المخازن',
    category: 'pages',
    actionType: 'route',
    path: '/warehouse',
    iconName: 'Layers',
    color: 'text-teal-400',
    bgGlow: 'from-teal-500/15 to-teal-600/5 hover:from-teal-500/25 hover:to-teal-600/15',
    borderGlow: 'border-teal-500/35 hover:border-teal-400',
    badgeColor: 'bg-teal-500 text-slate-950'
  },
  {
    id: 'bank_transfers',
    title: 'الحوالات المصرفية',
    subtitle: 'الشبكات والبنوك والمحافظ',
    category: 'pages',
    actionType: 'route',
    path: '/bank-transfers',
    keyboardHint: 'Alt+T',
    iconName: 'Landmark',
    color: 'text-emerald-400',
    bgGlow: 'from-emerald-500/15 to-emerald-600/5 hover:from-emerald-500/25 hover:to-emerald-600/15',
    borderGlow: 'border-emerald-500/35 hover:border-emerald-400',
    badgeColor: 'bg-emerald-500 text-slate-950'
  },
  {
    id: 'commissions_page',
    title: 'منظومة العمولات',
    subtitle: 'سجل وحساب العمولات',
    category: 'pages',
    actionType: 'route',
    path: '/commissions',
    iconName: 'Gift',
    color: 'text-pink-400',
    bgGlow: 'from-pink-500/15 to-pink-600/5 hover:from-pink-500/25 hover:to-pink-600/15',
    borderGlow: 'border-pink-500/35 hover:border-pink-400',
    badgeColor: 'bg-pink-500 text-white'
  },
  {
    id: 'users_staff',
    title: 'الموظفين والصلاحيات',
    subtitle: 'إدارة الفريق والرواتب',
    category: 'pages',
    actionType: 'route',
    path: '/users',
    iconName: 'Users',
    color: 'text-indigo-400',
    bgGlow: 'from-indigo-500/15 to-indigo-600/5 hover:from-indigo-500/25 hover:to-indigo-600/15',
    borderGlow: 'border-indigo-500/35 hover:border-indigo-400',
    badgeColor: 'bg-indigo-500 text-white'
  },
  {
    id: 'attendance',
    title: 'الدوام والحضور',
    subtitle: 'بصمة وسجل الدوام',
    category: 'pages',
    actionType: 'route',
    path: '/attendance',
    iconName: 'Calendar',
    color: 'text-emerald-400',
    bgGlow: 'from-emerald-500/15 to-emerald-600/5 hover:from-emerald-500/25 hover:to-emerald-600/15',
    borderGlow: 'border-emerald-500/35 hover:border-emerald-400',
    badgeColor: 'bg-emerald-500 text-slate-950'
  },
  {
    id: 'owner_control',
    title: 'الرقابة والنشاطات',
    subtitle: 'سجل الرقابة للمالك',
    category: 'pages',
    actionType: 'route',
    path: '/owner-control',
    iconName: 'ShieldCheck',
    color: 'text-amber-400',
    bgGlow: 'from-amber-500/15 to-amber-600/5 hover:from-amber-500/25 hover:to-amber-600/15',
    borderGlow: 'border-amber-500/35 hover:border-amber-400',
    badgeColor: 'bg-amber-500 text-slate-950'
  },
  {
    id: 'settings',
    title: 'الإعدادات',
    subtitle: 'العملة والصناديق والربط',
    category: 'pages',
    actionType: 'route',
    path: '/settings',
    iconName: 'Settings',
    color: 'text-violet-400',
    bgGlow: 'from-violet-500/15 to-violet-600/5 hover:from-violet-500/25 hover:to-violet-600/15',
    borderGlow: 'border-violet-500/35 hover:border-violet-400',
    badgeColor: 'bg-violet-500 text-white'
  }
];

export const DEFAULT_SIX_SHORTCUT_IDS = [
  'quick_debts',
  'quick_cust_stmt',
  'daily_shift',
  'market',
  'open_demand',
  'settings'
];

export interface KeyboardShortcutGuideItem {
  keys: string;
  label: string;
  description: string;
  category: 'tools' | 'vouchers' | 'sections';
  optionId: string;
}

export const KEYBOARD_SHORTCUTS_CATALOG: KeyboardShortcutGuideItem[] = [
  { keys: 'Alt + K', label: 'المذكرة السريعة', description: 'فتح/إغلاق المذكرة الفورية وتدوين الملاحظات من أي مكان', category: 'tools', optionId: 'tool_scratchpad' },
  { keys: 'Alt + C', label: 'الدردشة الفورية', description: 'الانتقال المباشر إلى غرفة الدردشة ومراسلة التجار', category: 'tools', optionId: 'chat' },
  { keys: 'Alt + M', label: 'السوق الموحد B2B', description: 'فتح السوق الإلكتروني وشبكة الموردين والتجار', category: 'sections', optionId: 'market' },
  { keys: 'Alt + Y', label: 'مشغل الميديا', description: 'فتح/إغلاق مشغل الصوتيات والفيديو العائم', category: 'tools', optionId: 'tool_media_player' },
  { keys: 'Alt + V', label: 'سند قبض / صرف فوري', description: 'فتح نافذة تحرير سند مالي فوري (قبض أو صرف)', category: 'vouchers', optionId: 'modal_voucher' },
  { keys: 'Alt + S', label: 'سند بيع فوري / كاشير', description: 'إصدار فاتورة بيع سريعة أو الانتقال للكاشير', category: 'vouchers', optionId: 'quick_sale' },
  { keys: 'Alt + E', label: 'سند خرج / مصروف', description: 'تسجيل سند مصروف أو خرج تشغيلي فوري', category: 'vouchers', optionId: 'modal_expense' },
  { keys: 'Alt + A', label: 'كشف حساب فوري', description: 'فتح نافذة مطابقة واستخراج كشف حساب عميل أو مورد', category: 'vouchers', optionId: 'quick_cust_stmt' },
  { keys: 'Alt + B', label: 'سلة الطلبات', description: 'فتح/إغلاق درج سلة المشتريات والطلبيات', category: 'tools', optionId: 'tool_cart_drawer' },
  { keys: 'Alt + L', label: 'رصيد وباقات', description: 'فتح نافذة شحن وتحويل الرصيد الفوري', category: 'vouchers', optionId: 'quick_balance' },
  { keys: 'Alt + D', label: 'تالف وفاقد', description: 'الانتقال المباشر إلى صفحة التالف والفاقد المخزني', category: 'sections', optionId: 'damaged' },
  { keys: 'Alt + R', label: 'مرتجع وضمان RMA', description: 'الانتقال المباشر إلى صفحة المرتجعات وفحص الضمان', category: 'sections', optionId: 'returns' },
  { keys: 'Alt + I', label: 'مخزن وأصناف', description: 'الانتقال المباشر إلى إدارة المخزن والجرد', category: 'sections', optionId: 'inventory' },
  { keys: 'Alt + P', label: 'نشر ترويج وعروض', description: 'فتح منصة نشر الترويج والعروض المرئية للزبائن والسوق', category: 'tools', optionId: 'tool_promo_publish' },
  { keys: 'Alt + W', label: 'سند الفايدة والعجز', description: 'فتح سند تسوية الدرج وإغلاق اليومية', category: 'vouchers', optionId: 'daily_shift' },
  { keys: 'Alt + G', label: 'المحاسب الذكي AI', description: 'فتح المحاسب الذكي الشامل المتصل بالبحث والمحاسبة', category: 'tools', optionId: 'tool_smart_ai' }
];

/**
 * 🔒 التحقق الصارم: لا يعرف كم عدد العمليات حق الزر إلا في لوحة التحكم، وفقط لمالك المشروع أو ملاك المحلات
 */
export function canUserSeeButtonOperationCounts(profile: any, pathname: string): boolean {
  if (!profile) return false;
  const cleanPath = (pathname || '').toLowerCase().replace(/\/+$/, '') || '/';
  const isDashboardView = cleanPath === '/' || cleanPath === '/dashboard';
  if (!isDashboardView) return false;

  const roleLower = String(profile?.role || '').toLowerCase().trim();
  return (
    isMasterProjectOwner(profile) ||
    roleLower === 'owner' ||
    roleLower === 'superadmin' ||
    roleLower === 'developer' ||
    profile?.isOwner === true
  );
}

export function getStoreButtonOpsStorageKey(profile: any): string {
  const storeId = profile?.ownerId || profile?.storeId || profile?.shopId || profile?.id || 'default';
  return `jam_btn_ops_counts_v2_${storeId}`;
}

export function getButtonOperationCountsMap(profile: any): Record<string, number> {
  try {
    const raw = localStorage.getItem(getStoreButtonOpsStorageKey(profile));
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch (_) {}
  return {};
}

export function incrementButtonOperationCount(profile: any, optionId: string): void {
  if (!optionId) return;
  try {
    const key = getStoreButtonOpsStorageKey(profile);
    const current = getButtonOperationCountsMap(profile);
    current[optionId] = (Number(current[optionId]) || 0) + 1;
    localStorage.setItem(key, JSON.stringify(current));
    window.dispatchEvent(new CustomEvent('jam:button-ops-updated'));
  } catch (_) {}
}

export function renderShortcutIcon(iconName: string, size = 18) {
  switch (iconName) {
    case 'ShoppingCart': return <ShoppingCart size={size} />;
    case 'Package': return <Package size={size} />;
    case 'Users': return <Users size={size} />;
    case 'Truck': return <Truck size={size} />;
    case 'Wrench': return <Wrench size={size} />;
    case 'Smartphone': return <Smartphone size={size} />;
    case 'CreditCard': return <CreditCard size={size} />;
    case 'FileText': return <FileText size={size} />;
    case 'BarChart3': return <BarChart3 size={size} />;
    case 'Settings': return <Settings size={size} />;
    case 'Store': return <Store size={size} />;
    case 'AlertTriangle': return <AlertTriangle size={size} />;
    case 'Send': return <Send size={size} />;
    case 'UserCheck': return <UserCheck size={size} />;
    case 'Wallet': return <Wallet size={size} />;
    case 'RotateCcw': return <RotateCcw size={size} />;
    case 'Landmark': return <Landmark size={size} />;
    case 'Coins': return <Coins size={size} />;
    case 'FileSpreadsheet': return <FileSpreadsheet size={size} />;
    case 'MessageSquare': return <MessageSquare size={size} />;
    case 'Music': return <Music size={size} />;
    case 'StickyNote': return <StickyNote size={size} />;
    case 'ShoppingBasket': return <ShoppingBasket size={size} />;
    case 'Megaphone': return <Megaphone size={size} />;
    case 'Gift': return <Gift size={size} />;
    case 'Bot': return <Bot size={size} />;
    case 'ArrowDownLeft': return <ArrowDownLeft size={size} />;
    case 'ArrowUpRight': return <ArrowUpRight size={size} />;
    case 'ClipboardList': return <ClipboardList size={size} />;
    case 'ShieldCheck': return <ShieldCheck size={size} />;
    case 'Calendar': return <Calendar size={size} />;
    case 'Layers': return <Layers size={size} />;
    default: return <Sparkles size={size} />;
  }
}

interface PageHeaderShortcutsProps {
  profile: any;
  onTriggerModalAction: (action: GlobalModalAction) => void;
  onTriggerDashboardInstantModal?: (action: DashboardInstantModalAction) => void;
  liveCountsMap?: Record<string, number>;
  variant?: 'header' | 'dashboard';
}

export const PageHeaderShortcuts: React.FC<PageHeaderShortcutsProps> = ({
  profile,
  onTriggerModalAction,
  onTriggerDashboardInstantModal,
  liveCountsMap = {},
  variant = 'header'
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const storageKey = `jam_user_6_shortcuts_v3_${profile?.uid || profile?.id || 'default'}`;

  const [selectedIds, setSelectedIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length === 6) {
          return parsed;
        }
      }
    } catch (_) {}
    return DEFAULT_SIX_SHORTCUT_IDS;
  });

  const [isCustomizeOpen, setIsCustomizeOpen] = useState(false);
  const [isKeyboardGuideOpen, setIsKeyboardGuideOpen] = useState(false);
  const [editingSlotIndex, setEditingSlotIndex] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'vouchers' | 'tools' | 'pages'>('all');
  const [buttonOpsMap, setButtonOpsMap] = useState<Record<string, number>>(() =>
    getButtonOperationCountsMap(profile)
  );

  // Sync shortcuts & operation counts across components (Header & Dashboard)
  useEffect(() => {
    const syncShortcuts = () => {
      try {
        const saved = localStorage.getItem(storageKey);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length === 6) {
            setSelectedIds(parsed);
          }
        }
      } catch (_) {}
    };

    const syncOps = () => {
      setButtonOpsMap(getButtonOperationCountsMap(profile));
    };

    const handleOpenKeyboardGuide = () => setIsKeyboardGuideOpen(true);

    window.addEventListener('jam:shortcuts-updated', syncShortcuts);
    window.addEventListener('jam:button-ops-updated', syncOps);
    window.addEventListener('jam:open-keyboard-guide', handleOpenKeyboardGuide);
    return () => {
      window.removeEventListener('jam:shortcuts-updated', syncShortcuts);
      window.removeEventListener('jam:button-ops-updated', syncOps);
      window.removeEventListener('jam:open-keyboard-guide', handleOpenKeyboardGuide);
    };
  }, [storageKey, profile]);

  const saveShortcuts = (newIds: string[]) => {
    setSelectedIds(newIds);
    try {
      localStorage.setItem(storageKey, JSON.stringify(newIds));
      window.dispatchEvent(new CustomEvent('jam:shortcuts-updated'));
    } catch (_) {}
  };

  // 🔒 Only Project Owner or Store Owners can see operation counts, and ONLY inside Dashboard
  const showOperationCounts = canUserSeeButtonOperationCounts(profile, location.pathname);

  const getEffectiveOperationCount = (optionId: string): number => {
    const recordedClicks = Number(buttonOpsMap[optionId]) || 0;
    const liveDataCount = Number(liveCountsMap[optionId]) || 0;
    return liveDataCount > 0 ? liveDataCount + recordedClicks : recordedClicks;
  };

  const executeShortcutOption = (item: ShortcutOption) => {
    incrementButtonOperationCount(profile, item.id);

    if (item.actionType === 'custom_event' && item.customEventName) {
      window.dispatchEvent(new CustomEvent(item.customEventName));
      return;
    }

    if (item.actionType === 'global_modal' && item.modalAction) {
      onTriggerModalAction(item.modalAction);
      return;
    }

    if (item.actionType === 'dashboard_modal' && item.dashboardModal) {
      if (onTriggerDashboardInstantModal) {
        onTriggerDashboardInstantModal(item.dashboardModal);
      } else {
        // Store pending modal in sessionStorage and dispatch event or navigate to Dashboard
        const cleanPath = (location.pathname || '').toLowerCase().replace(/\/+$/, '') || '/';
        if (cleanPath === '/' || cleanPath === '/dashboard') {
          window.dispatchEvent(
            new CustomEvent('jam:open-dashboard-instant-modal', {
              detail: { modal: item.dashboardModal }
            })
          );
        } else {
          try {
            sessionStorage.setItem('jam_pending_dashboard_modal', item.dashboardModal);
          } catch (_) {}
          navigate('/dashboard');
        }
      }
      return;
    }

    if (item.actionType === 'route' && item.path) {
      navigate(item.path);
    }
  };

  const handleSelectOptionForSlot = (optionId: string) => {
    if (editingSlotIndex === null) return;
    const updated = [...selectedIds];
    updated[editingSlotIndex] = optionId;
    saveShortcuts(updated);
    setEditingSlotIndex(null);
  };

  const filteredOptions = useMemo(() => {
    return ALL_SHORTCUT_OPTIONS.filter((opt) => {
      if (categoryFilter !== 'all' && opt.category !== categoryFilter) return false;
      if (!searchQuery.trim()) return true;
      const q = searchQuery.trim().toLowerCase();
      return (
        opt.title.toLowerCase().includes(q) ||
        opt.subtitle.toLowerCase().includes(q) ||
        (opt.keyboardHint || '').toLowerCase().includes(q)
      );
    });
  }, [categoryFilter, searchQuery]);

  const activeShortcuts: ShortcutOption[] = selectedIds.map(
    (id) => ALL_SHORTCUT_OPTIONS.find((opt) => opt.id === id) || ALL_SHORTCUT_OPTIONS[0]
  );

  const effectiveShopId = profile?.ownerId || profile?.storeId || profile?.shopId || profile?.uid || 'default';

  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof document !== 'undefined') {
      return document.documentElement.classList.contains('dark');
    }
    return profile?.visualTheme !== 'light';
  });

  useEffect(() => {
    const syncTheme = () => {
      if (typeof document !== 'undefined') {
        setIsDark(document.documentElement.classList.contains('dark'));
      }
    };
    syncTheme();
    window.addEventListener('jam:user-theme-changed', syncTheme);
    return () => window.removeEventListener('jam:user-theme-changed', syncTheme);
  }, [profile?.visualTheme]);

  // Do not display the 6 top shortcuts inside the Dashboard (/ or /dashboard), as Dashboard has its own quick action buttons.
  const cleanPathname = (location.pathname || '').toLowerCase().replace(/\/+$/, '') || '/';
  if (cleanPathname === '/' || cleanPathname === '/dashboard') {
    return null;
  }

  return (
    <div className="w-full" dir="rtl">
      <div
        className={`rounded-xl border px-2 py-1.5 sm:px-2.5 sm:py-2 transition-all ${
          isDark
            ? 'bg-slate-900/90 border-amber-500/25 shadow-sm shadow-black/25'
            : 'bg-white border-slate-200 shadow-xs'
        }`}
      >
        {/* شريط علوي متوازن ونظيف للاختصارات وأسعار الصرف والتخصيص */}
        <div className="flex items-center justify-between gap-2 mb-1.5 px-0.5">
          <span className={`text-[11px] font-bold whitespace-nowrap shrink-0 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
            اختصارات سريعة
          </span>

          <div className="flex items-center gap-1.5 shrink-0">
            <LiveExchangeRateMiniWidget ownerId={effectiveShopId} isDark={isDark} />

            <button
              type="button"
              onClick={() => setIsKeyboardGuideOpen(true)}
              className={`h-7 px-2 rounded-lg border text-[10px] font-bold flex items-center gap-1 transition-colors cursor-pointer active:scale-95 whitespace-nowrap shrink-0 ${
                isDark
                  ? 'bg-slate-800/80 hover:bg-slate-800 border-slate-700 text-slate-300 hover:text-white'
                  : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
              }`}
              title="دليل اختصارات لوحة المفاتيح"
            >
              <Keyboard size={12} className="text-cyan-400 shrink-0" />
              <span className="hidden sm:inline">الكيبورد</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setEditingSlotIndex(0);
                setIsCustomizeOpen(true);
              }}
              className={`h-7 px-2 rounded-lg border text-[10px] font-bold flex items-center gap-1 transition-colors cursor-pointer active:scale-95 whitespace-nowrap shrink-0 ${
                isDark
                  ? 'bg-amber-500/12 hover:bg-amber-500/20 border-amber-500/35 text-amber-300'
                  : 'bg-amber-50 hover:bg-amber-100 border-amber-300 text-amber-800'
              }`}
              title="تخصيص الاختصارات الـ 6"
            >
              <SlidersHorizontal size={11} className="text-amber-400 shrink-0" />
              <span>تخصيص</span>
            </button>
          </div>
        </div>

        {/* شبكة مصغرة ومرتبة للاختصارات الـ 6 */}
        <div className="grid grid-cols-3 lg:grid-cols-6 gap-1">
          {activeShortcuts.map((item, idx) => {
            const isActiveRoute =
              item.actionType === 'route' && item.path && location.pathname === item.path;
            const opCount = getEffectiveOperationCount(item.id);

            return (
              <div key={`${item.id}-${idx}`} className="relative group min-w-0">
                <button
                  type="button"
                  onClick={() => executeShortcutOption(item)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setEditingSlotIndex(idx);
                    setIsCustomizeOpen(true);
                  }}
                  title={`${item.title} — ${item.subtitle}`}
                  className={`w-full h-7 sm:h-8 flex items-center gap-1 px-1.5 rounded-lg border bg-gradient-to-br transition-all duration-150 cursor-pointer active:scale-[0.98] text-right ${
                    item.bgGlow
                  } ${item.borderGlow} ${
                    isActiveRoute
                      ? 'ring-1 ring-amber-400/80'
                      : isDark
                      ? 'bg-slate-950/60'
                      : 'bg-slate-50/90'
                  }`}
                >
                  <span className={`shrink-0 flex items-center justify-center ${item.color}`}>
                    {renderShortcutIcon(item.iconName, 11)}
                  </span>

                  <span
                    className={`flex-1 min-w-0 text-[9px] sm:text-[10px] font-bold truncate leading-none ${
                      isDark ? 'text-slate-100' : 'text-slate-900'
                    }`}
                  >
                    {item.title}
                  </span>

                  {showOperationCounts && (
                    <span
                      className="text-[8.5px] font-mono font-bold text-amber-300 tabular-nums shrink-0"
                      title="عدد العمليات المنفذة"
                    >
                      {opCount}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setEditingSlotIndex(idx);
                    setIsCustomizeOpen(true);
                  }}
                  title={`تغيير الاختصار رقم ${idx + 1}`}
                  className="opacity-0 group-hover:opacity-100 focus:opacity-100 absolute -top-1 -left-1 w-4 h-4 rounded bg-slate-900 text-amber-400 border border-amber-500/40 flex items-center justify-center shadow-sm transition-opacity cursor-pointer z-10 hover:bg-amber-500 hover:text-slate-950"
                >
                  <SlidersHorizontal size={9} />
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* ⚙️ نافذة التخصيص الشاملة للـ 6 اختصارات (تسمح باختيار أي صفحة أو قسم أو سند فوري أو أداة في المشروع) */}
      {isCustomizeOpen && (
        <div
          className="fixed inset-0 z-[99999] flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-sm animate-fade-in"
          dir="rtl"
          onClick={() => {
            setIsCustomizeOpen(false);
            setEditingSlotIndex(null);
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-4xl rounded-3xl border-2 p-4 sm:p-6 shadow-2xl max-h-[90vh] flex flex-col ${
              isDark
                ? 'bg-slate-950 border-amber-500/40 text-white'
                : 'bg-white border-slate-300 text-slate-900'
            }`}
          >
            {/* Header */}
            <div className="flex items-center justify-between pb-3.5 border-b border-slate-800/80">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400">
                  <Sparkles size={20} />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-black">
                    تخصيص الاختصارات الـ 6 الشاملة في لوحة التحكم
                  </h3>
                  <p className="text-[11px] text-slate-400 font-bold">
                    اختر أي خانة من الخانات الـ 6 بالأسفل، ثم حدد لها أي سند فوري (بيع، خرج، قبض...) أو أداة أو صفحة في النظام
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsCustomizeOpen(false);
                  setEditingSlotIndex(null);
                }}
                className="w-9 h-9 rounded-xl bg-slate-800/80 hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 flex items-center justify-center transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* الخانات الـ 6 الحالية */}
            <div className="my-3.5">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-black text-amber-400">
                  1. اضغط على الخانة المراد تغييرها (الخانة المحددة حالياً: {editingSlotIndex !== null ? `#${editingSlotIndex + 1}` : 'اختر خانة'}):
                </span>
                <button
                  type="button"
                  onClick={() => saveShortcuts(DEFAULT_SIX_SHORTCUT_IDS)}
                  className="text-[11px] font-bold text-slate-400 hover:text-amber-400 underline cursor-pointer"
                >
                  استعادة الافتراضي
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                {activeShortcuts.map((slotItem, idx) => {
                  const isEditingThis = editingSlotIndex === idx;
                  return (
                    <button
                      key={`slot-${idx}`}
                      type="button"
                      onClick={() => setEditingSlotIndex(idx)}
                      className={`flex items-center gap-2 p-2.5 rounded-xl border-2 text-right transition-all cursor-pointer ${
                        isEditingThis
                          ? 'border-amber-400 bg-amber-500/15 ring-2 ring-amber-400/30'
                          : isDark
                          ? 'border-slate-800 bg-slate-900/80 hover:border-slate-700'
                          : 'border-slate-200 bg-slate-50 hover:border-slate-300'
                      }`}
                    >
                      <span className="w-5 h-5 rounded-md bg-amber-500 text-slate-950 font-black text-[10px] flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <div className={`shrink-0 ${slotItem.color}`}>
                        {renderShortcutIcon(slotItem.iconName, 16)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <span className="text-[11px] font-black truncate block">
                          {slotItem.title}
                        </span>
                        <span className="text-[9px] text-slate-400 truncate block">
                          {slotItem.subtitle}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* شريط البحث وتصنيف المهام */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 pb-3 border-b border-slate-800/60">
              <div className="flex items-center gap-1.5 flex-wrap">
                {[
                  { id: 'all', label: `الكل (${ALL_SHORTCUT_OPTIONS.length})` },
                  { id: 'vouchers', label: '⚡ سندات وفواتير فورية' },
                  { id: 'tools', label: '🛠️ أدوات ونوافذ سريعة' },
                  { id: 'pages', label: '📂 صفحات وأقسام النظام' }
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setCategoryFilter(tab.id as any)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                      categoryFilter === tab.id
                        ? 'bg-amber-500 text-slate-950 shadow-md'
                        : isDark
                        ? 'bg-slate-900 text-slate-300 hover:bg-slate-800 border border-slate-800'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="relative flex-1 max-w-xs">
                <Search size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="ابحث عن أي سند، صفحة، ميزة..."
                  className={`w-full pr-9 pl-3 py-1.5 rounded-xl text-xs font-bold border outline-none ${
                    isDark
                      ? 'bg-slate-900 border-slate-700 text-white focus:border-amber-500'
                      : 'bg-slate-50 border-slate-300 text-slate-900 focus:border-amber-500'
                  }`}
                />
              </div>
            </div>

            {/* شبكة جميع الخيارات المتاحة في المشروع */}
            <div className="flex-1 overflow-y-auto py-3 pr-1 custom-scrollbar">
              {editingSlotIndex === null && (
                <div className="mb-3 p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs font-bold text-center">
                  👆 اختر أولاً رقم الخانة (من 1 إلى 6) في الأعلى لتعيين المهمة الجديدة لها
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                {filteredOptions.map((opt) => {
                  const isUsedInCurrentSlot =
                    editingSlotIndex !== null && selectedIds[editingSlotIndex] === opt.id;
                  const usedSlotNumber = selectedIds.findIndex((id) => id === opt.id);

                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        if (editingSlotIndex === null) {
                          setEditingSlotIndex(0);
                          const updated = [...selectedIds];
                          updated[0] = opt.id;
                          saveShortcuts(updated);
                        } else {
                          handleSelectOptionForSlot(opt.id);
                        }
                      }}
                      className={`flex items-center justify-between p-3 rounded-2xl border text-right transition-all cursor-pointer ${
                        isUsedInCurrentSlot
                          ? 'bg-amber-500/20 border-amber-400 ring-1 ring-amber-400'
                          : isDark
                          ? 'bg-slate-900/70 border-slate-800 hover:border-slate-600 hover:bg-slate-900'
                          : 'bg-slate-50 border-slate-200 hover:border-slate-400'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-10 h-10 rounded-xl bg-slate-950/80 border border-white/10 flex items-center justify-center shrink-0 ${opt.color}`}
                        >
                          {renderShortcutIcon(opt.iconName, 18)}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-black truncate">{opt.title}</span>
                            {opt.keyboardHint && (
                              <span className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-slate-800 text-cyan-300 border border-slate-700">
                                {opt.keyboardHint}
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] text-slate-400 font-bold block truncate">
                            {opt.subtitle}
                          </span>
                        </div>
                      </div>

                      <div className="shrink-0 mr-2">
                        {isUsedInCurrentSlot ? (
                          <span className="w-6 h-6 rounded-full bg-amber-500 text-slate-950 flex items-center justify-center">
                            <Check size={14} />
                          </span>
                        ) : usedSlotNumber !== -1 ? (
                          <span className="px-2 py-0.5 rounded-md bg-slate-800 text-amber-400 text-[10px] font-black border border-amber-500/30">
                            خانة #{usedSlotNumber + 1}
                          </span>
                        ) : (
                          <span className="w-6 h-6 rounded-full bg-slate-800/80 text-slate-400 flex items-center justify-center">
                            <Plus size={13} />
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Footer */}
            <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between">
              <span className="text-[11px] text-slate-400 font-bold">
                💡 نصيحة: يمكنك أيضاً النقر بزر الماوس الأيمن على أي من الاختصارات الـ 6 لتغييره فوراً.
              </span>
              <button
                type="button"
                onClick={() => {
                  setIsCustomizeOpen(false);
                  setEditingSlotIndex(null);
                }}
                className="px-6 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs transition-all cursor-pointer shadow-lg"
              >
                حفظ وإغلاق ✓
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ⌨️ نافذة دليل اختصارات لوحة المفاتيح الشامل لكل مهام البرنامج */}
      {isKeyboardGuideOpen && (
        <div
          className="fixed inset-0 z-[99999] flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-sm animate-fade-in"
          dir="rtl"
          onClick={() => setIsKeyboardGuideOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-3xl rounded-3xl border-2 p-5 sm:p-6 shadow-2xl max-h-[88vh] flex flex-col ${
              isDark
                ? 'bg-slate-950 border-cyan-500/40 text-white'
                : 'bg-white border-slate-300 text-slate-900'
            }`}
          >
            <div className="flex items-center justify-between pb-3.5 border-b border-slate-800">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
                  <Keyboard size={20} />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-black">
                    دليل اختصارات الكيبورد الشامل (تعمل باللغتين العربية والإنجليزية)
                  </h3>
                  <p className="text-[11px] text-slate-400 font-bold">
                    نفّذ أي عملية في البرنامج فوراً عبر الكيبورد (المذكرة، الدردشة، السوق، الميديا، السندات، الكشوفات، المخزن...)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsKeyboardGuideOpen(false)}
                className="w-9 h-9 rounded-xl bg-slate-800 hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 flex items-center justify-center cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto py-4 pr-1 custom-scrollbar">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {KEYBOARD_SHORTCUTS_CATALOG.map((sc) => {
                  const targetOpt = ALL_SHORTCUT_OPTIONS.find((o) => o.id === sc.optionId);
                  return (
                    <button
                      key={sc.keys}
                      type="button"
                      onClick={() => {
                        setIsKeyboardGuideOpen(false);
                        if (targetOpt) executeShortcutOption(targetOpt);
                      }}
                      className={`flex items-center justify-between p-3 rounded-2xl border text-right transition-all cursor-pointer group ${
                        isDark
                          ? 'bg-slate-900/80 border-slate-800 hover:border-cyan-500/50 hover:bg-slate-900'
                          : 'bg-slate-50 border-slate-200 hover:border-cyan-500'
                      }`}
                    >
                      <div className="min-w-0 flex-1 pl-2">
                        <div className="text-xs font-black group-hover:text-cyan-400 transition-colors">
                          {sc.label}
                        </div>
                        <div className="text-[10px] text-slate-400 font-bold truncate mt-0.5">
                          {sc.description}
                        </div>
                      </div>
                      <kbd
                        dir="ltr"
                        className="px-2.5 py-1.5 rounded-xl bg-slate-950 border border-cyan-500/40 text-cyan-300 font-mono text-xs font-black shrink-0 shadow-inner"
                      >
                        {sc.keys}
                      </kbd>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-800 flex items-center justify-between">
              <span className="text-[11px] text-slate-400 font-bold">
                ⚡ اضغط على أي اختصار أعلاه لتنفيذه مباشرة أو استخدم مفاتيح Alt + الحرف من الكيبورد في أي وقت.
              </span>
              <button
                type="button"
                onClick={() => setIsKeyboardGuideOpen(false)}
                className="px-5 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black text-xs cursor-pointer"
              >
                تم
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PageHeaderShortcuts;

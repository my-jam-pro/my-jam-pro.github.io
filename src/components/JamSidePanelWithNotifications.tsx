/**
 * 🔔 JamSidePanelWithNotifications.tsx
 * =========================================================================
 * JAM System Pro - Re-architected Fast Notification & Action Control Center
 * =========================================================================
 * - 5 Clear Mandated Sub-Tabs:
 *   1) [الطلبات]: طلبات البيع B2B والتجزئة والمستودع.
 *   2) [الحوالات]: إشعارات السداد البنكي والحوالات المالية المعلقة للتدقيق والاعتماد.
 *   3) [الارتباط]: طلبات الارتباط التجاري وعروض وتخفيضات الموردين.
 *   4) [الرسائل]: المحادثات والمراسلات السريعة مع الرد الفوري.
 *   5) [النواقص والأمان]: تنبيهات نقص المخزون، قرب نفاد الكميات وتنبيهات الأمان والورديات.
 * - One-click Direct Action Buttons inside cards.
 * - Unified single bell modal prevents visual clutter across the application.
 */

import React, { useState, useMemo } from 'react';
import { 
  Bell, 
  ShoppingBag, 
  Link2, 
  MessageSquare, 
  AlertTriangle, 
  Check, 
  X, 
  Send, 
  Eye, 
  ShieldAlert, 
  RefreshCw, 
  CheckCircle2, 
  Zap, 
  Package, 
  FileText, 
  ArrowRightLeft,
  DollarSign,
  CreditCard,
  Building2,
  Clock,
  ShieldCheck
} from 'lucide-react';
import { doc, updateDoc, addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase';
import { notificationAudioEngine } from '../services/notificationAudioEngine';

export interface ExtendedJamNotification {
  id: string;
  title: string;
  message: string;
  category: string;
  subCategory?: 'orders' | 'remittances' | 'linkage' | 'messages' | 'stock_security';
  isRead: boolean;
  createdAt?: any;
  orderId?: string;
  keyId?: string;
  senderId?: string;
  senderName?: string;
  chatId?: string;
  linkRequestId?: string;
  remittanceId?: string;
  type?: string;
  actionUrl?: string;
  amount?: number;
}

interface JamSidePanelWithNotificationsProps {
  isOpen: boolean;
  onClose: () => void;
  notifications: ExtendedJamNotification[];
  counters: {
    ordersSales?: number;
    remittances?: number;
    merchantLinks?: number;
    chatsMessages?: number;
    systemStock?: number;
    financial?: number;
    logistics?: number;
    network?: number;
    total: number;
  };
  transientToast?: { show: boolean; message: string } | null;
  onMarkAsRead: (id: string) => void;
  profile?: any;
}

export type NotificationSubTab = 'ALL' | 'ORDERS' | 'REMITTANCES' | 'LINKAGE' | 'MESSAGES' | 'STOCK_SECURITY';

export const JamSidePanelWithNotifications: React.FC<JamSidePanelWithNotificationsProps> = ({
  isOpen,
  onClose,
  notifications,
  counters,
  transientToast,
  onMarkAsRead,
  profile
}) => {
  const [activeTab, setActiveTab] = useState<NotificationSubTab>('ALL');
  const [replyingId, setReplyingId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [isSendingReply, setIsSendingReply] = useState(false);
  const [actionSuccess, setActionSuccess] = useState<{ id: string; message: string } | null>(null);
  // All hooks must run unconditionally before any return statement
  // (Resolved Rules of Hooks order violation)
  // Determine subCategory accurately based on content & tags
  const resolveSubCategory = (notif: ExtendedJamNotification): 'orders' | 'remittances' | 'linkage' | 'messages' | 'stock_security' => {
    if (notif.subCategory) return notif.subCategory;
    const msg = (notif.message || '').toLowerCase();
    const title = (notif.title || '').toLowerCase();
    const type = (notif.type || '').toLowerCase();

    // 1) Remittances & Payments
    if (
      msg.includes('حوالة') || title.includes('حوالة') || 
      msg.includes('سداد') || title.includes('سداد') || 
      msg.includes('إيداع') || title.includes('إيداع') || 
      msg.includes('دفعة') || type.includes('remittance') || 
      type.includes('payment') || type.includes('transfer') ||
      msg.includes('تحويل بنكي') || msg.includes('سند قبض')
    ) {
      return 'remittances';
    }

    // 2) B2B Orders & Wholesale Sales
    if (
      msg.includes('طلب') || title.includes('طلب') || 
      type.includes('order') || msg.includes('شراء') || 
      msg.includes('تجهيز') || msg.includes('سلة') ||
      type.includes('sale')
    ) {
      return 'orders';
    }

    // 3) Linkage & Network Deals
    if (
      msg.includes('ارتباط') || title.includes('ارتباط') || 
      type.includes('link') || msg.includes('مفتاح') || 
      msg.includes('ربط') || msg.includes('b2b') ||
      msg.includes('خصم') || msg.includes('تخفيض') ||
      type.includes('network')
    ) {
      return 'linkage';
    }

    // 4) Messages & Chats
    if (
      msg.includes('رسال') || title.includes('رسال') || 
      type.includes('chat') || msg.includes('دردشة') || 
      msg.includes('محادثة') || msg.includes('رد') ||
      type.includes('message')
    ) {
      return 'messages';
    }

    // 5) Stock Deficits & Security
    return 'stock_security';
  };

  // Dynamic counts for the 5 tabs
  const tabCounts = useMemo(() => {
    const res = {
      orders: 0,
      remittances: 0,
      linkage: 0,
      messages: 0,
      stock_security: 0
    };
    notifications.forEach(n => {
      if (!n.isRead) {
        const cat = resolveSubCategory(n);
        res[cat] = (res[cat] || 0) + 1;
      }
    });
    return res;
  }, [notifications]);

  // Filter based on active sub-tab
  const filteredNotifications = notifications.filter(notif => {
    if (activeTab === 'ALL') return true;
    const subCat = resolveSubCategory(notif);
    if (activeTab === 'ORDERS') return subCat === 'orders';
    if (activeTab === 'REMITTANCES') return subCat === 'remittances';
    if (activeTab === 'LINKAGE') return subCat === 'linkage';
    if (activeTab === 'MESSAGES') return subCat === 'messages';
    if (activeTab === 'STOCK_SECURITY') return subCat === 'stock_security';
    return true;
  });

  const getVisualsForSubCategory = (subCat: string) => {
    switch (subCat) {
      case 'orders':
        return {
          icon: <ShoppingBag size={16} className="text-amber-400" />,
          color: '#f59e0b',
          bg: 'rgba(245, 158, 11, 0.08)',
          border: 'rgba(245, 158, 11, 0.3)',
          label: 'طلب / مبيعات'
        };
      case 'remittances':
        return {
          icon: <CreditCard size={16} className="text-emerald-400" />,
          color: '#10b981',
          bg: 'rgba(16, 185, 129, 0.08)',
          border: 'rgba(16, 185, 129, 0.3)',
          label: 'حوالة / سداد مالي'
        };
      case 'linkage':
        return {
          icon: <Link2 size={16} className="text-cyan-400" />,
          color: '#06b6d4',
          bg: 'rgba(6, 182, 212, 0.08)',
          border: 'rgba(6, 182, 212, 0.3)',
          label: 'ارتباط تجاري / شبكة'
        };
      case 'messages':
        return {
          icon: <MessageSquare size={16} className="text-pink-400" />,
          color: '#ec4899',
          bg: 'rgba(236, 72, 153, 0.08)',
          border: 'rgba(236, 72, 153, 0.3)',
          label: 'محادثة مباشرة'
        };
      case 'stock_security':
      default:
        return {
          icon: <AlertTriangle size={16} className="text-rose-400" />,
          color: '#f43f5e',
          bg: 'rgba(244, 63, 94, 0.08)',
          border: 'rgba(244, 63, 94, 0.3)',
          label: 'نواقص وأمان'
        };
    }
  };

  // 1. One-click Quick Action: Approve Merchant / Client Linkage
  const handleApproveLinkage = async (notif: ExtendedJamNotification, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      if (notif.keyId) {
        await updateDoc(doc(db, 'b2bConnectionKeys', notif.keyId), {
          status: 'approved',
          approvedAt: serverTimestamp(),
          approvedBy: profile?.uid || 'owner'
        });
      }
      if (notif.linkRequestId) {
        await updateDoc(doc(db, 'b2b_link_requests', notif.linkRequestId), {
          status: 'approved',
          updatedAt: serverTimestamp()
        });
      }
      onMarkAsRead(notif.id);
      notificationAudioEngine.playForCategory('system');
      setActionSuccess({ id: notif.id, message: 'تمت الموافقة على طلب الارتباط بنجاح! 🤝' });
      setTimeout(() => setActionSuccess(null), 3000);
    } catch (err: any) {
      console.warn('Approve linkage error:', err);
      onMarkAsRead(notif.id);
    }
  };

  // 2. One-click Quick Action: Reject Merchant Linkage
  const handleRejectLinkage = async (notif: ExtendedJamNotification, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      if (notif.keyId) {
        await updateDoc(doc(db, 'b2bConnectionKeys', notif.keyId), {
          status: 'rejected',
          rejectedAt: serverTimestamp()
        });
      }
      if (notif.linkRequestId) {
        await updateDoc(doc(db, 'b2b_link_requests', notif.linkRequestId), {
          status: 'rejected',
          updatedAt: serverTimestamp()
        });
      }
      onMarkAsRead(notif.id);
      setActionSuccess({ id: notif.id, message: 'تم رفض طلب الارتباط.' });
      setTimeout(() => setActionSuccess(null), 3000);
    } catch (err: any) {
      console.warn('Reject linkage error:', err);
      onMarkAsRead(notif.id);
    }
  };

  // 3. One-click Quick Action: Accept Order and Start Preparation
  const handleAcceptOrder = async (notif: ExtendedJamNotification, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      if (notif.orderId) {
        try {
          await updateDoc(doc(db, 'networkOrders', notif.orderId), {
            status: 'preparing',
            prepStatus: 'in_progress',
            acceptedAt: serverTimestamp(),
            acceptedBy: profile?.name || 'الكاشير'
          });
        } catch {}

        try {
          await updateDoc(doc(db, 'orders', notif.orderId), {
            status: 'preparing',
            updatedAt: serverTimestamp()
          });
        } catch {}
      }

      onMarkAsRead(notif.id);
      notificationAudioEngine.playForCategory('orders');
      setActionSuccess({ id: notif.id, message: 'تم قبول الطلبية والبدء بالتجهيز فوراً ⚡' });
      setTimeout(() => setActionSuccess(null), 3000);
    } catch (err: any) {
      console.warn('Accept order error:', err);
      onMarkAsRead(notif.id);
    }
  };

  // 4. One-click Quick Action: Confirm Remittance / Bank Transfer
  const handleConfirmRemittance = async (notif: ExtendedJamNotification, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      if (notif.remittanceId) {
        try {
          await updateDoc(doc(db, 'remittances', notif.remittanceId), {
            status: 'approved',
            verifiedAt: serverTimestamp(),
            verifiedBy: profile?.name || 'الإدارة المالية'
          });
        } catch {}
      }
      onMarkAsRead(notif.id);
      notificationAudioEngine.playForCategory('system');
      setActionSuccess({ id: notif.id, message: 'تم تأكيد واعتماد الحوالة المالية بنجاح 💵' });
      setTimeout(() => setActionSuccess(null), 3000);
    } catch (err) {
      console.warn('Confirm remittance error:', err);
      onMarkAsRead(notif.id);
    }
  };

  // 5. One-click Quick Action: Send Fast Chat Reply
  const handleSendQuickReply = async (notif: ExtendedJamNotification, e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!replyText.trim()) return;

    setIsSendingReply(true);
    try {
      const targetReceiverId = notif.senderId || 'customer';
      await addDoc(collection(db, 'messages'), {
        senderId: profile?.uid || 'store_owner',
        senderName: profile?.name || profile?.shopName || 'إدارة المحل',
        receiverId: targetReceiverId,
        content: replyText.trim(),
        text: replyText.trim(),
        message: replyText.trim(),
        createdAt: serverTimestamp(),
        status: 'sent',
        shopId: profile?.ownerId || profile?.shopId || 'master'
      });

      onMarkAsRead(notif.id);
      notificationAudioEngine.playForCategory('chats');
      setReplyText('');
      setReplyingId(null);
      setActionSuccess({ id: notif.id, message: 'تم إرسال الرد السريع مباشرة دون مغادرة الصفحة ✓' });
      setTimeout(() => setActionSuccess(null), 3000);
    } catch (err: any) {
      console.warn('Quick reply send error:', err);
    } finally {
      setIsSendingReply(false);
    }
  };

  // 6. Contextual Action for Stock / Security
  const handleContextualAction = (notif: ExtendedJamNotification, e: React.MouseEvent) => {
    e.stopPropagation();
    onMarkAsRead(notif.id);
    notificationAudioEngine.playRingtone('chime');
    setActionSuccess({ id: notif.id, message: 'تمت مراجعة تنبيه النواقص والأمان بنجاح ✓' });
    setTimeout(() => setActionSuccess(null), 2500);
  };

  const handleMarkAllRead = () => {
    notifications.forEach(n => {
      if (!n.isRead) {
        onMarkAsRead(n.id);
      }
    });
  };

  const totalUnreadCount = notifications.filter(n => !n.isRead).length;

  if (!isOpen) return null;

  return (
    <>
      <div 
        onClick={onClose} 
        className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm z-[9990] transition-opacity duration-300"
      />

      <aside 
        id="jam-side-panel-notifications"
        dir="rtl"
        className="fixed top-0 left-0 bottom-0 w-full sm:w-[460px] max-w-full bg-slate-950 text-slate-100 z-[9995] shadow-2xl border-r border-amber-500/20 flex flex-col transform transition-transform duration-300 ease-out animate-slide-in-left"
      >
        {/* Top Header */}
        <div className="p-4 bg-gradient-to-l from-amber-500/15 via-slate-900 to-slate-950 border-b border-amber-500/30 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/20 border border-amber-500/40 text-amber-400 flex items-center justify-center shadow-lg">
              <Bell size={20} className="stroke-[2.5]" />
            </div>
            <div>
              <h2 className="text-base font-black text-white flex items-center gap-2">
                <span>مركز الإشعارات الموحد</span>
                {totalUnreadCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-500 text-white shadow-md">
                    {totalUnreadCount} جديد
                  </span>
                )}
              </h2>
              <p className="text-[11px] text-slate-400">
                إدارة الطلبات، الحوالات، الارتباط، والمخزن في نافذة ذكية واحدة
              </p>
            </div>
          </div>

          <button 
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white hover:bg-white/10 rounded-xl transition cursor-pointer"
            title="إغلاق"
          >
            <X size={20} />
          </button>
        </div>

        {/* 5 Mandated Sub-Tabs Selector Bar */}
        <div className="p-3 bg-slate-900/90 border-b border-slate-800">
          <div className="flex items-center justify-between mb-2 px-1">
            <span className="text-[10px] font-black text-slate-400">
              تبويبات التنبيهات:
            </span>
            {totalUnreadCount > 0 && (
              <button 
                type="button"
                onClick={handleMarkAllRead}
                className="text-[10px] font-bold text-amber-400 hover:text-amber-300 hover:underline cursor-pointer"
              >
                تحديد الكل كمقروء ✓
              </button>
            )}
          </div>

          <div className="grid grid-cols-6 gap-1 bg-slate-950 p-1 rounded-2xl border border-slate-800 text-center">
            {/* All */}
            <button
              type="button"
              onClick={() => setActiveTab('ALL')}
              className={`py-1.5 px-0.5 rounded-xl text-[10px] font-black transition-all flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                activeTab === 'ALL'
                  ? 'bg-amber-500 text-slate-950 shadow-md font-black'
                  : 'text-slate-400 hover:text-white hover:bg-white/5'
              }`}
            >
              <span>الكل</span>
              {totalUnreadCount > 0 && (
                <span className={`text-[8px] font-bold px-1 rounded-full ${activeTab === 'ALL' ? 'bg-slate-950 text-amber-400' : 'bg-slate-800 text-slate-300'}`}>
                  {totalUnreadCount}
                </span>
              )}
            </button>

            {/* 1. Orders */}
            <button
              type="button"
              onClick={() => setActiveTab('ORDERS')}
              className={`py-1.5 px-0.5 rounded-xl text-[10px] font-black transition-all flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                activeTab === 'ORDERS'
                  ? 'bg-amber-500 text-slate-950 shadow-md font-black'
                  : 'text-slate-400 hover:text-white hover:bg-white/5'
              }`}
              title="الطلبات والمبيعات"
            >
              <span>الطلبات</span>
              {tabCounts.orders > 0 && (
                <span className={`text-[8px] font-bold px-1 rounded-full ${activeTab === 'ORDERS' ? 'bg-slate-950 text-amber-400' : 'bg-amber-500/20 text-amber-300'}`}>
                  {tabCounts.orders}
                </span>
              )}
            </button>

            {/* 2. Remittances */}
            <button
              type="button"
              onClick={() => setActiveTab('REMITTANCES')}
              className={`py-1.5 px-0.5 rounded-xl text-[10px] font-black transition-all flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                activeTab === 'REMITTANCES'
                  ? 'bg-emerald-500 text-slate-950 shadow-md font-black'
                  : 'text-slate-400 hover:text-white hover:bg-white/5'
              }`}
              title="الحوالات والسداد"
            >
              <span>الحوالات</span>
              {tabCounts.remittances > 0 && (
                <span className={`text-[8px] font-bold px-1 rounded-full ${activeTab === 'REMITTANCES' ? 'bg-slate-950 text-emerald-400' : 'bg-emerald-500/20 text-emerald-300'}`}>
                  {tabCounts.remittances}
                </span>
              )}
            </button>

            {/* 3. Linkage */}
            <button
              type="button"
              onClick={() => setActiveTab('LINKAGE')}
              className={`py-1.5 px-0.5 rounded-xl text-[10px] font-black transition-all flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                activeTab === 'LINKAGE'
                  ? 'bg-cyan-500 text-slate-950 shadow-md font-black'
                  : 'text-slate-400 hover:text-white hover:bg-white/5'
              }`}
              title="الارتباط التجاري وشبكة التجار"
            >
              <span>الارتباط</span>
              {tabCounts.linkage > 0 && (
                <span className={`text-[8px] font-bold px-1 rounded-full ${activeTab === 'LINKAGE' ? 'bg-slate-950 text-cyan-400' : 'bg-cyan-500/20 text-cyan-300'}`}>
                  {tabCounts.linkage}
                </span>
              )}
            </button>

            {/* 4. Messages */}
            <button
              type="button"
              onClick={() => setActiveTab('MESSAGES')}
              className={`py-1.5 px-0.5 rounded-xl text-[10px] font-black transition-all flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                activeTab === 'MESSAGES'
                  ? 'bg-pink-500 text-white shadow-md font-black'
                  : 'text-slate-400 hover:text-white hover:bg-white/5'
              }`}
              title="الرسائل والمراسلات"
            >
              <span>الرسائل</span>
              {tabCounts.messages > 0 && (
                <span className={`text-[8px] font-bold px-1 rounded-full ${activeTab === 'MESSAGES' ? 'bg-slate-950 text-pink-300' : 'bg-pink-500/20 text-pink-300'}`}>
                  {tabCounts.messages}
                </span>
              )}
            </button>

            {/* 5. Stock & Security */}
            <button
              type="button"
              onClick={() => setActiveTab('STOCK_SECURITY')}
              className={`py-1.5 px-0.5 rounded-xl text-[10px] font-black transition-all flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                activeTab === 'STOCK_SECURITY'
                  ? 'bg-rose-500 text-white shadow-md font-black'
                  : 'text-slate-400 hover:text-white hover:bg-white/5'
              }`}
              title="النواقص والأمان"
            >
              <span className="truncate">النواقص</span>
              {tabCounts.stock_security > 0 && (
                <span className={`text-[8px] font-bold px-1 rounded-full ${activeTab === 'STOCK_SECURITY' ? 'bg-slate-950 text-rose-300' : 'bg-rose-500/20 text-rose-300'}`}>
                  {tabCounts.stock_security}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Transient Feedback Banner */}
        {actionSuccess && (
          <div className="p-3 bg-emerald-500/20 border-b border-emerald-500/40 text-emerald-300 text-xs font-bold flex items-center gap-2 animate-fade-in shrink-0">
            <CheckCircle2 size={16} className="text-emerald-400 shrink-0" />
            <span>{actionSuccess.message}</span>
          </div>
        )}

        {/* Notifications List */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-2.5">
          {filteredNotifications.length === 0 ? (
            <div className="text-center py-16 space-y-3">
              <div className="w-14 h-14 rounded-full bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-600 mx-auto">
                <CheckCircle2 size={28} />
              </div>
              <p className="text-sm font-bold text-slate-400">لا توجد تنبيهات جديدة في هذا القسم</p>
              <p className="text-[11px] text-slate-600">كافة العمليات والمعاملات محدثة ومنتظمة بنجاح</p>
            </div>
          ) : (
            filteredNotifications.map((notif) => {
              const subCat = resolveSubCategory(notif);
              const visuals = getVisualsForSubCategory(subCat);

              return (
                <div 
                  key={notif.id}
                  onClick={() => onMarkAsRead(notif.id)}
                  style={{
                    backgroundColor: notif.isRead ? 'rgba(15, 23, 42, 0.4)' : visuals.bg,
                    borderColor: notif.isRead ? 'rgba(51, 65, 85, 0.4)' : visuals.border
                  }}
                  className={`p-3.5 rounded-2xl border transition-all duration-200 space-y-2.5 relative group cursor-pointer ${
                    !notif.isRead ? 'shadow-md shadow-black/40 ring-1 ring-white/5' : 'opacity-80'
                  }`}
                >
                  {/* Card Header */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="p-1.5 rounded-lg bg-slate-900/80 border border-white/5 shrink-0">
                        {visuals.icon}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h4 className="text-xs font-black text-white truncate">{notif.title}</h4>
                          <span 
                            style={{ color: visuals.color, borderColor: visuals.border }}
                            className="text-[9px] font-black px-1.5 py-0.2 rounded-md border shrink-0 bg-slate-900/60"
                          >
                            {visuals.label}
                          </span>
                        </div>
                      </div>
                    </div>

                    {!notif.isRead && (
                      <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0 animate-ping" />
                    )}
                  </div>

                  {/* Message Body */}
                  <p className="text-xs text-slate-300 leading-relaxed font-medium">
                    {notif.message}
                  </p>

                  {/* Direct Action Area */}
                  <div className="pt-2 border-t border-white/5 flex flex-wrap items-center justify-between gap-2">
                    {/* 1) B2B Linkage Requests: Approve / Reject */}
                    {subCat === 'linkage' && (notif.keyId || notif.linkRequestId) && (
                      <div className="flex items-center gap-1.5 w-full">
                        <button
                          type="button"
                          onClick={(e) => handleApproveLinkage(notif, e)}
                          className="flex-1 py-1.5 px-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-[11px] font-black flex items-center justify-center gap-1 shadow-md transition-all active:scale-95 cursor-pointer"
                        >
                          <Check size={13} />
                          <span>موافقة فورية 🤝</span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleRejectLinkage(notif, e)}
                          className="py-1.5 px-3 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-400 border border-rose-500/30 text-[11px] font-bold transition-all cursor-pointer"
                        >
                          <X size={13} />
                          <span>رفض</span>
                        </button>
                      </div>
                    )}

                    {/* 2) Remittances & Payments: Confirm Payment Slip */}
                    {subCat === 'remittances' && (
                      <div className="flex items-center gap-1.5 w-full">
                        <button
                          type="button"
                          onClick={(e) => handleConfirmRemittance(notif, e)}
                          className="flex-1 py-1.5 px-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-[11px] font-black flex items-center justify-center gap-1 shadow-md transition-all active:scale-95 cursor-pointer"
                        >
                          <CheckCircle2 size={13} />
                          <span>اعتماد وقبض الحوالة 💵</span>
                        </button>
                      </div>
                    )}

                    {/* 3) Orders: Accept and Start Preparation */}
                    {subCat === 'orders' && (
                      <div className="flex items-center gap-1.5 w-full">
                        <button
                          type="button"
                          onClick={(e) => handleAcceptOrder(notif, e)}
                          className="flex-1 py-1.5 px-3 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-slate-950 text-[11px] font-black flex items-center justify-center gap-1 shadow-md transition-all active:scale-95 cursor-pointer"
                        >
                          <ShoppingBag size={13} />
                          <span>قبول الطلب والبدء بالتجهيز 📦</span>
                        </button>
                      </div>
                    )}

                    {/* 4) Chats & Messages: Quick Inline Reply Form */}
                    {subCat === 'messages' && (
                      <div className="w-full space-y-2">
                        {replyingId === notif.id ? (
                          <form onSubmit={(e) => handleSendQuickReply(notif, e)} className="space-y-1.5">
                            <div className="flex items-center gap-1.5">
                              <input 
                                type="text"
                                autoFocus
                                value={replyText}
                                onChange={(e) => setReplyText(e.target.value)}
                                placeholder="اكتب ردك السريع هنا..."
                                className="flex-1 bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-1.5 text-xs text-white outline-none focus:border-amber-400"
                              />
                              <button
                                type="submit"
                                disabled={isSendingReply || !replyText.trim()}
                                className="px-3 py-1.5 rounded-xl bg-pink-600 hover:bg-pink-500 text-white text-xs font-black flex items-center gap-1 transition-all cursor-pointer disabled:opacity-40"
                              >
                                <Send size={12} />
                                <span>إرسال</span>
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setReplyingId(null);
                                }}
                                className="p-1.5 rounded-xl text-slate-400 hover:text-white"
                              >
                                <X size={14} />
                              </button>
                            </div>
                          </form>
                        ) : (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setReplyingId(notif.id);
                            }}
                            className="py-1 px-3 rounded-xl bg-pink-500/15 text-pink-300 hover:bg-pink-500/25 border border-pink-500/30 text-[11px] font-bold flex items-center gap-1.5 transition-all cursor-pointer"
                          >
                            <Send size={12} />
                            <span>رد سريع على الرسالة</span>
                          </button>
                        )}
                      </div>
                    )}

                    {/* 5) Stock Deficits & Security Contextual Acknowledge */}
                    {subCat === 'stock_security' && (
                      <div className="w-full flex items-center justify-between">
                        <span className="text-[10px] text-slate-400 font-mono">
                          {notif.createdAt ? new Date(notif.createdAt?.toDate ? notif.createdAt.toDate() : notif.createdAt).toLocaleTimeString('ar-YE', { hour: '2-digit', minute: '2-digit' }) : ''}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => handleContextualAction(notif, e)}
                          className="py-1 px-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] font-bold flex items-center gap-1 transition cursor-pointer"
                        >
                          <Check size={11} />
                          <span>اطّلاع واعتماد</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </aside>
    </>
  );
};

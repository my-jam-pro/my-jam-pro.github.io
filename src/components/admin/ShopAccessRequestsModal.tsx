import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  collection, 
  query, 
  where, 
  onSnapshot, 
  updateDoc, 
  doc, 
  serverTimestamp, 
  limit
} from 'firebase/firestore';
import { db } from '../../firebase';
import { UserProfile } from '../../types';
import { 
  UserCheck, 
  X, 
  Clock, 
  CheckCircle2, 
  AlertTriangle, 
  ShoppingBag, 
  Phone, 
  Store, 
  MapPin, 
  Tag, 
  Check, 
  Volume2, 
  VolumeX, 
  Truck, 
  Coins, 
  Sparkles,
  Zap,
  Radio
} from 'lucide-react';
import { audioAlertService, useScreenWakeLock } from '../../services/audioAlertService';

export interface AccessRequestItem {
  id: string;
  shopId: string;
  customerName: string;
  customerPhone: string;
  customerType: 'citizen' | 'merchant';
  merchantShopName?: string;
  merchantArea?: string;
  status: 'pending' | 'approved' | 'rejected';
  approvedCategory?: string;
  requestedAt?: number;
  createdAt?: any;
}

export interface SelfOrderItem {
  id: string;
  orderNumber?: string;
  shopId: string;
  customerName: string;
  customerPhone: string;
  customerType: string;
  merchantShopName?: string;
  merchantArea?: string;
  source?: string;
  items: {
    id: string;
    n: string;
    p: number;
    q: number;
  }[];
  subtotal: number;
  totalAmount: number;
  paymentMethod: 'cash' | 'transfer' | 'debt';
  notes?: string;
  status: 'pending' | 'accepted' | 'completed' | 'rejected';
  createdAt?: any;
  fulfillmentType?: 'pickup' | 'delivery';
  workshopName?: string;
  deliveryAddress?: string;
  deliveryPhone?: string;
  driverNotes?: string;
  currencySnapshot?: {
    orderCurrency: string;
    shopBaseCurrency: string;
    exchangeRateUsed: number;
  };
}

interface ShopAccessRequestsModalProps {
  isOpen: boolean;
  onClose: () => void;
  profile: UserProfile | null;
}

export const ShopAccessRequestsModal: React.FC<ShopAccessRequestsModalProps> = ({
  isOpen,
  onClose,
  profile
}) => {
  const shopId = profile?.shopId || profile?.ownerId || profile?.uid || '';
  const [activeTab, setActiveTab] = useState<'requests' | 'orders'>('requests');
  const [orderFilter, setOrderFilter] = useState<'all' | 'pickup' | 'delivery'>('all');

  // ⚡ Keep Cashier Screen Awake while processing requests
  useScreenWakeLock(isOpen);

  // 🔔 Audio Alerts & Mute State
  const [isAudioMuted, setIsAudioMuted] = useState<boolean>(!audioAlertService.isAudioEnabled());
  const handleToggleAudio = () => {
    const next = audioAlertService.toggleAudio();
    setIsAudioMuted(!next);
  };
  
  const [requests, setRequests] = useState<AccessRequestItem[]>([]);
  const [orders, setOrders] = useState<SelfOrderItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentTime, setCurrentTime] = useState<number>(Date.now());
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Tracking refs to prevent alert on initial load
  const isReqInit = useRef<boolean>(false);
  const seenReqIds = useRef<Set<string>>(new Set());
  const isOrderInit = useRef<boolean>(false);
  const seenOrderIds = useRef<Set<string>>(new Set());

  // Update current time every second for countdowns
  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  // 1. Listen for Pending Access Requests
  useEffect(() => {
    if (!shopId) return;

    const q = query(
      collection(db, 'shop_access_requests'),
      where('shopId', '==', shopId),
      limit(50)
    );

    const unsub = onSnapshot(q, (snapshot) => {
      const list: AccessRequestItem[] = [];
      let hasNewPending = false;

      snapshot.docChanges().forEach(change => {
        if (change.type === 'added') {
          const data = change.doc.data();
          if (data.status === 'pending' && isReqInit.current && !seenReqIds.current.has(change.doc.id)) {
            hasNewPending = true;
          }
        }
      });

      snapshot.forEach(d => {
        list.push({ id: d.id, ...d.data() } as AccessRequestItem);
        seenReqIds.current.add(d.id);
      });

      if (hasNewPending) {
        audioAlertService.playAccessRequestAlert();
      }

      isReqInit.current = true;
      // Sort newest first
      list.sort((a, b) => (b.requestedAt || 0) - (a.requestedAt || 0));
      setRequests(list);
      setLoading(false);
    }, (err) => {
      console.warn('Access requests subscription notice:', err);
      setLoading(false);
    });

    return () => unsub();
  }, [shopId]);

  // 2. Listen for Incoming Self Orders
  useEffect(() => {
    if (!shopId) return;

    const q = query(
      collection(db, 'orders'),
      where('shopId', '==', shopId),
      limit(50)
    );

    const unsub = onSnapshot(q, (snapshot) => {
      const list: SelfOrderItem[] = [];
      let hasNewOrder = false;

      snapshot.docChanges().forEach(change => {
        if (change.type === 'added') {
          const data = change.doc.data();
          if (data.status === 'pending' && isOrderInit.current && !seenOrderIds.current.has(change.doc.id)) {
            hasNewOrder = true;
          }
        }
      });

      snapshot.forEach(d => {
        list.push({ id: d.id, ...d.data() } as SelfOrderItem);
        seenOrderIds.current.add(d.id);
      });

      if (hasNewOrder) {
        audioAlertService.playOrderReceivedAlert();
      }

      isOrderInit.current = true;
      setOrders(list);
    }, (err) => {
      console.warn('Orders subscription notice:', err);
    });

    return () => unsub();
  }, [shopId]);

  // Approve Customer Tier
  const handleApproveTier = async (requestId: string, category: string) => {
    try {
      await updateDoc(doc(db, 'shop_access_requests', requestId), {
        status: 'approved',
        approvedCategory: category,
        approvedAt: serverTimestamp(),
        approvedBy: profile?.name || 'موظف المحل'
      });
      setStatusMessage('تم اعتماد فئة التسعيرة بنجاح');
      setTimeout(() => setStatusMessage(null), 2500);
    } catch (err) {
      console.error('Approval failed:', err);
    }
  };

  // Reject Request
  const handleRejectRequest = async (requestId: string) => {
    try {
      await updateDoc(doc(db, 'shop_access_requests', requestId), {
        status: 'rejected',
        rejectedAt: serverTimestamp()
      });
    } catch (err) {
      console.error('Rejection failed:', err);
    }
  };

  // Order Actions (Accept, Convert, Reject)
  const handleUpdateOrderStatus = async (orderId: string, newStatus: 'accepted' | 'completed' | 'rejected', updatePayment?: 'cash' | 'debt') => {
    try {
      const payload: any = {
        status: newStatus,
        updatedAt: serverTimestamp()
      };
      if (updatePayment) payload.paymentMethod = updatePayment;

      await updateDoc(doc(db, 'orders', orderId), payload);
      setStatusMessage(newStatus === 'accepted' ? 'تم قبول الطلب وجاري تجهيز الفاتورة' : 'تم تحديث حالة الطلب');
      setTimeout(() => setStatusMessage(null), 2500);
    } catch (err) {
      console.error('Order status update failed:', err);
    }
  };

  const pendingRequests = useMemo(() => requests.filter(r => r.status === 'pending'), [requests]);
  const pendingOrders = useMemo(() => {
    const list = orders.filter(o => o.status === 'pending');
    if (orderFilter === 'pickup') return list.filter(o => o.fulfillmentType !== 'delivery');
    if (orderFilter === 'delivery') return list.filter(o => o.fulfillmentType === 'delivery');
    return list;
  }, [orders, orderFilter]);

  if (!isOpen) return null;

  return (
    <div 
      className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-6 bg-slate-950/85 backdrop-blur-md overflow-y-auto"
      dir="rtl"
    >
      <div className="relative w-full max-w-4xl bg-gradient-to-b from-slate-900 via-slate-900 to-slate-950 border border-amber-500/30 rounded-3xl shadow-2xl p-5 sm:p-7 text-slate-100 flex flex-col max-h-[90vh] animate-in fade-in zoom-in-95 duration-200">
        
        {/* Modal Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-400 flex items-center justify-center shrink-0">
              <UserCheck size={26} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-black text-white">مركز اعتماد طلبات الزوار والطلبات الذاتية</h3>
                {pendingRequests.length > 0 && (
                  <span className="w-6 h-6 rounded-full bg-rose-600 text-white text-xs font-black flex items-center justify-center animate-pulse">
                    {pendingRequests.length}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                إشعار حي بالصوت ومنع إطفاء الشاشة للطلبات الواردة من كود QR
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Audio Toggle Button */}
            <button
              onClick={handleToggleAudio}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-all ${
                isAudioMuted
                  ? 'bg-slate-800 text-slate-400 border-slate-700 hover:text-white'
                  : 'bg-amber-500/10 text-amber-400 border-amber-500/30 hover:bg-amber-500/20'
              }`}
              title={isAudioMuted ? 'تفعيل صوت النغمة' : 'كتم النغمة'}
            >
              {isAudioMuted ? <VolumeX size={15} /> : <Volume2 size={15} className="animate-pulse" />}
              <span>{isAudioMuted ? 'صوت مكتوم' : 'الصوت مفعل'}</span>
            </button>

            {/* Wake Lock Active Indicator */}
            <div 
              className="hidden sm:flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-[11px] text-emerald-400 font-bold"
              title="الشاشة لن تنطفئ تلقائياً أثناء وجودك في هذا القسم"
            >
              <Zap size={13} />
              <span>الشاشة نشطة</span>
            </div>

            <button
              onClick={onClose}
              className="w-10 h-10 rounded-2xl bg-slate-800/80 hover:bg-slate-700 text-slate-400 hover:text-white flex items-center justify-center transition-all"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Status Toast */}
        {statusMessage && (
          <div className="my-3 p-3 bg-emerald-500/20 border border-emerald-500/40 rounded-xl text-xs font-black text-emerald-300 text-center animate-in fade-in">
            {statusMessage}
          </div>
        )}

        {/* Tabs Bar */}
        <div className="flex items-center gap-2 mt-4 pb-3 border-b border-slate-800">
          <button
            onClick={() => setActiveTab('requests')}
            className={`px-4 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-2 ${
              activeTab === 'requests'
                ? 'bg-amber-500 text-slate-950 shadow-lg shadow-amber-500/20'
                : 'bg-slate-800/60 text-slate-400 hover:text-slate-200'
            }`}
          >
            <UserCheck size={16} />
            <span>طلبات الدخول والأسعار</span>
            {pendingRequests.length > 0 && (
              <span className={`px-2 py-0.5 rounded-full text-[10px] ${
                activeTab === 'requests' ? 'bg-slate-950 text-amber-400' : 'bg-rose-500 text-white'
              }`}>
                {pendingRequests.length}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('orders')}
            className={`px-4 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-2 ${
              activeTab === 'orders'
                ? 'bg-amber-500 text-slate-950 shadow-lg shadow-amber-500/20'
                : 'bg-slate-800/60 text-slate-400 hover:text-slate-200'
            }`}
          >
            <ShoppingBag size={16} />
            <span>طلبات الشراء الذاتي</span>
            {orders.filter(o => o.status === 'pending').length > 0 && (
              <span className={`px-2 py-0.5 rounded-full text-[10px] ${
                activeTab === 'orders' ? 'bg-slate-950 text-amber-400' : 'bg-amber-500 text-slate-950'
              }`}>
                {orders.filter(o => o.status === 'pending').length}
              </span>
            )}
          </button>

          {/* Fulfillment Filter for Orders Tab */}
          {activeTab === 'orders' && (
            <div className="mr-auto flex items-center gap-1 bg-slate-800/80 p-1 rounded-xl border border-slate-700/80">
              <button
                type="button"
                onClick={() => setOrderFilter('all')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all ${
                  orderFilter === 'all' ? 'bg-amber-500 text-slate-950 font-black' : 'text-slate-400 hover:text-white'
                }`}
              >
                الكل
              </button>
              <button
                type="button"
                onClick={() => setOrderFilter('pickup')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all flex items-center gap-1 ${
                  orderFilter === 'pickup' ? 'bg-amber-500 text-slate-950 font-black' : 'text-slate-400 hover:text-white'
                }`}
              >
                <Store size={12} />
                <span>استلام صالة</span>
              </button>
              <button
                type="button"
                onClick={() => setOrderFilter('delivery')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all flex items-center gap-1 ${
                  orderFilter === 'delivery' ? 'bg-blue-500 text-white font-black' : 'text-slate-400 hover:text-white'
                }`}
              >
                <Truck size={12} />
                <span>شحن وتوصيل</span>
              </button>
            </div>
          )}
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto py-4 space-y-3">
          
          {/* TAB 1: Access Requests */}
          {activeTab === 'requests' && (
            <div className="space-y-3">
              {pendingRequests.length === 0 ? (
                <div className="py-16 text-center space-y-2 bg-slate-950/40 rounded-2xl border border-slate-800/80 p-8">
                  <UserCheck size={36} className="text-slate-600 mx-auto" />
                  <h4 className="text-sm font-bold text-slate-300">لا توجد طلبات دخول معلقة حالياً</h4>
                  <p className="text-xs text-slate-500">
                    عندما يقوم أي زائر بمسح باركود المحل وطلب الدخول، سيظهر طلبه هنا فوراً مع عداد الـ 60 ثانية
                  </p>
                </div>
              ) : (
                pendingRequests.map(req => {
                  const reqTime = req.requestedAt || (req.createdAt?.toMillis ? req.createdAt.toMillis() : Date.now());
                  const elapsedSeconds = Math.floor((currentTime - reqTime) / 1000);
                  const remainingSeconds = Math.max(0, 60 - elapsedSeconds);
                  const isExpiringSoon = remainingSeconds <= 15;

                  return (
                    <div 
                      key={req.id}
                      className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 transition-all hover:border-amber-500/40 shadow-lg"
                    >
                      {/* Left: Customer Profile */}
                      <div className="space-y-1.5 flex-1">
                        <div className="flex items-center gap-2">
                          <h4 className="text-sm font-black text-white">{req.customerName}</h4>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            req.customerType === 'merchant'
                              ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30'
                              : 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                          }`}>
                            {req.customerType === 'merchant' ? 'تاجر / محل' : 'مواطن / قطاعي'}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400">
                          <span className="flex items-center gap-1 font-mono text-amber-400 font-bold" dir="ltr">
                            <Phone size={13} />
                            {req.customerPhone}
                          </span>

                          {req.merchantShopName && (
                            <span className="flex items-center gap-1 text-slate-300">
                              <Store size={13} className="text-purple-400" />
                              {req.merchantShopName}
                            </span>
                          )}

                          {req.merchantArea && (
                            <span className="flex items-center gap-1 text-slate-400">
                              <MapPin size={13} />
                              {req.merchantArea}
                            </span>
                          )}
                        </div>

                        {/* 60s Live Fallback Progress */}
                        <div className="flex items-center gap-2 pt-1 text-[11px]">
                          <Clock size={13} className={isExpiringSoon ? 'text-rose-400 animate-spin' : 'text-amber-400'} />
                          <span className={isExpiringSoon ? 'text-rose-400 font-black' : 'text-slate-400'}>
                            {remainingSeconds > 0 
                              ? `متبقي ${remainingSeconds} ثانية قبل التحويل التلقائي للتجزئة` 
                              : 'تم انتهاء المهلة (الزبون يتصفح حالياً بتسعيرة التجزئة)'}
                          </span>
                        </div>
                      </div>

                      {/* Right: Tier Approval Buttons */}
                      <div className="flex items-center flex-wrap gap-1.5 w-full sm:w-auto">
                        <button
                          onClick={() => handleApproveTier(req.id, 'retail')}
                          className="px-2.5 py-2 bg-slate-700 hover:bg-slate-600 text-slate-200 rounded-xl text-[11px] font-bold transition-all"
                        >
                          تجزئة
                        </button>
                        <button
                          onClick={() => handleApproveTier(req.id, 'wholesale')}
                          className="px-2.5 py-2 bg-purple-600/20 hover:bg-purple-600 border border-purple-500/40 text-purple-300 hover:text-white rounded-xl text-[11px] font-bold transition-all"
                        >
                          جملة
                        </button>
                        <button
                          onClick={() => handleApproveTier(req.id, 'super_wholesale')}
                          className="px-2.5 py-2 bg-amber-600/20 hover:bg-amber-600 border border-amber-500/40 text-amber-300 hover:text-white rounded-xl text-[11px] font-bold transition-all"
                        >
                          جملة الجملة
                        </button>
                        <button
                          onClick={() => handleApproveTier(req.id, 'importer')}
                          className="px-2.5 py-2 bg-rose-600/20 hover:bg-rose-600 border border-rose-500/40 text-rose-300 hover:text-white rounded-xl text-[11px] font-bold transition-all"
                        >
                          مستورد
                        </button>
                        <button
                          onClick={() => handleRejectRequest(req.id)}
                          className="p-2 bg-slate-700/60 hover:bg-rose-600/40 text-slate-400 hover:text-rose-300 rounded-xl transition-all"
                          title="رفض"
                        >
                          <X size={16} />
                        </button>
                      </div>

                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* TAB 2: Incoming Self Orders */}
          {activeTab === 'orders' && (
            <div className="space-y-3">
              {pendingOrders.length === 0 ? (
                <div className="py-16 text-center space-y-2 bg-slate-950/40 rounded-2xl border border-slate-800/80 p-8">
                  <ShoppingBag size={36} className="text-slate-600 mx-auto" />
                  <h4 className="text-sm font-bold text-slate-300">لا توجد طلبات شراء معلقة</h4>
                  <p className="text-xs text-slate-500">
                    عندما يؤكد أي زبون سلته، ستظهر هنا تفاصيل الأصناف وطريقة الدفع ونمط الاستلام
                  </p>
                </div>
              ) : (
                pendingOrders.map(order => (
                  <div
                    key={order.id}
                    className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-4 sm:p-5 space-y-3 shadow-md"
                  >
                    {/* Header */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-2 border-b border-slate-700/80 gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-black text-amber-400 text-sm">{order.orderNumber || 'طلب جديد'}</span>
                          <span className="text-xs font-bold text-white">{order.customerName}</span>
                          <span className="text-[10px] text-slate-400 font-mono dir-ltr">({order.customerPhone})</span>
                        </div>
                        {order.merchantShopName && (
                          <p className="text-[11px] text-purple-300 mt-0.5">
                            المحل: {order.merchantShopName} {order.merchantArea ? `• ${order.merchantArea}` : ''}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        {/* 📶 Zero-Internet LAN Mesh Indicator */}
                        {(order.source === 'lan_mesh_order' || order.orderNumber?.includes('LAN')) && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 flex items-center gap-1">
                            <Radio size={11} className="animate-pulse" />
                            <span>شبكة محلية (LAN)</span>
                          </span>
                        )}

                        {/* Fulfillment Scope Badge */}
                        {order.fulfillmentType === 'delivery' ? (
                          <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-blue-500/20 text-blue-300 border border-blue-500/40 flex items-center gap-1">
                            <Truck size={13} />
                            <span>شحن وتوصيل</span>
                          </span>
                        ) : (
                          <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40 flex items-center gap-1">
                            <Store size={13} />
                            <span>استلام صالة</span>
                          </span>
                        )}

                        <span className={`px-2.5 py-1 rounded-full text-xs font-bold border ${
                          order.paymentMethod === 'cash'
                            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                            : order.paymentMethod === 'transfer'
                            ? 'bg-blue-500/20 text-blue-300 border-blue-500/40'
                            : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                        }`}>
                          {order.paymentMethod === 'cash' ? 'نقداً بالمحل' : order.paymentMethod === 'transfer' ? 'حوالة بنكية' : 'دين آجل معلق'}
                        </span>
                      </div>
                    </div>

                    {/* Delivery Logistics Details if Delivery */}
                    {order.fulfillmentType === 'delivery' && (order.deliveryAddress || order.workshopName) && (
                      <div className="bg-blue-950/40 border border-blue-500/30 rounded-xl p-3 text-xs space-y-1 text-blue-200">
                        <div className="flex items-center gap-2 font-bold text-blue-300">
                          <Truck size={14} />
                          <span>بيانات التوصيل والشحن:</span>
                        </div>
                        {order.workshopName && (
                          <div className="text-[11px]"><span className="text-slate-400">الورشة / المحل:</span> {order.workshopName}</div>
                        )}
                        {order.deliveryAddress && (
                          <div className="text-[11px]"><span className="text-slate-400">العنوان:</span> {order.deliveryAddress}</div>
                        )}
                        {order.deliveryPhone && (
                          <div className="text-[11px] font-mono"><span className="text-slate-400">هاتف المستلم:</span> {order.deliveryPhone}</div>
                        )}
                        {order.driverNotes && (
                          <div className="text-[11px] italic text-slate-300"><span className="text-slate-400">السائق:</span> {order.driverNotes}</div>
                        )}
                      </div>
                    )}

                    {/* Items preview table */}
                    <div className="bg-slate-900/60 rounded-xl p-3 text-xs space-y-1.5 border border-slate-800">
                      {order.items?.map((it, idx) => (
                        <div key={idx} className="flex items-center justify-between">
                          <span className="text-slate-200">{it.n} × {it.q}</span>
                          <span className="font-mono text-amber-400 font-bold">{(it.p * it.q).toLocaleString()} ريال</span>
                        </div>
                      ))}
                      <div className="pt-2 border-t border-slate-800 flex items-center justify-between font-bold text-sm">
                        <span className="text-slate-300">الإجمالي الكلي:</span>
                        <div className="text-left">
                          <span className="text-emerald-400 font-mono text-base font-black">
                            {order.totalAmount?.toLocaleString()} ريال
                          </span>
                          {order.currencySnapshot && order.currencySnapshot.orderCurrency !== 'YER' && (
                            <div className="text-[11px] text-slate-400 font-mono">
                              عملة الزبون: {order.currencySnapshot.orderCurrency} (سعر الصرف: {order.currencySnapshot.exchangeRateUsed})
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Notes if present */}
                    {order.notes && (
                      <p className="text-xs text-slate-400 italic">
                        <strong>ملاحظة العميل:</strong> {order.notes}
                      </p>
                    )}

                    {/* Action Controls */}
                    <div className="flex items-center gap-2 pt-2 border-t border-slate-700/80">
                      <button
                        onClick={() => handleUpdateOrderStatus(order.id, 'accepted')}
                        className="flex-1 py-2.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black rounded-xl text-xs flex items-center justify-center gap-1.5 shadow-lg shadow-emerald-600/20 transition-all active:scale-95"
                      >
                        <Check size={16} />
                        <span>قبول وتثبيت في الكاشير</span>
                      </button>

                      {order.paymentMethod === 'debt' && (
                        <button
                          onClick={() => handleUpdateOrderStatus(order.id, 'accepted', 'cash')}
                          className="px-3 py-2.5 bg-amber-600/20 hover:bg-amber-600 text-amber-300 hover:text-white font-bold rounded-xl text-xs border border-amber-500/40 transition-all"
                          title="تحويل الدفع إلى نقدي بالمحل"
                        >
                          تحويل لنقدي
                        </button>
                      )}

                      <button
                        onClick={() => handleUpdateOrderStatus(order.id, 'rejected')}
                        className="px-3 py-2.5 bg-slate-700 hover:bg-rose-600 text-slate-300 hover:text-white font-bold rounded-xl text-xs transition-all"
                      >
                        رفض الطلب
                      </button>
                    </div>

                  </div>
                ))
              )}
            </div>
          )}

        </div>

        {/* Footer */}
        <div className="pt-3 border-t border-slate-800 flex items-center justify-between text-xs text-slate-500">
          <span>نظام المزامنة والاعتماد اللحظي • JAM System Pro</span>
          <button onClick={onClose} className="hover:text-white underline">إغلاق النافذة</button>
        </div>

      </div>
    </div>
  );
};

export default ShopAccessRequestsModal;

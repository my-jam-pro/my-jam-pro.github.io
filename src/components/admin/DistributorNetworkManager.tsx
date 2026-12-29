import React, { useState, useEffect, useMemo } from 'react';
import { 
  Users, 
  Store, 
  Trophy, 
  Gift, 
  Clock, 
  AlertTriangle, 
  Bell, 
  Edit2, 
  Search, 
  RefreshCw, 
  CheckCircle2, 
  X, 
  Loader2, 
  ShieldCheck, 
  Send, 
  Sparkles, 
  Calendar,
  Filter,
  DollarSign,
  ChevronDown,
  Building2,
  ExternalLink,
  Link2,
  Zap
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { collection, onSnapshot, query, where, doc, updateDoc, getDocs, addDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../../firebase';
import { UserProfile } from '../../types';

interface DistributorNetworkManagerProps {
  currentUserProfile?: UserProfile | null;
  onShowToast?: (message: string, type: 'success' | 'error') => void;
}

interface MerchantDistributorStat {
  distributorId: string;
  distributorName: string;
  distributorPhone?: string;
  merchantsCreatedCount: number;
  activeMerchantsCount: number;
  createdMerchants: any[];
}

export const DistributorNetworkManager: React.FC<DistributorNetworkManagerProps> = ({
  currentUserProfile,
  onShowToast
}) => {
  const [merchants, setMerchants] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedSubTab, setSelectedSubTab] = useState<'leaderboard' | 'merchants_list' | 'expiry_alerts'>('leaderboard');
  
  // Edit Merchant Modal State
  const [editingMerchant, setEditingMerchant] = useState<any | null>(null);
  const [editFormData, setEditFormData] = useState({
    shopName: '',
    name: '',
    phone: '',
    businessLevel: 'retailer',
    creditLimit: '500000',
    allowedOrderTypes: 'all',
    status: 'active',
    subscriptionDaysToAdd: '0'
  });
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  // Reward Modal State
  const [rewardDistributor, setRewardDistributor] = useState<any | null>(null);
  const [rewardDays, setRewardDays] = useState<number>(30);
  const [isGrantingReward, setIsGrantingReward] = useState(false);

  // Custom In-App Notification Modal State
  const [notifyingMerchant, setNotifyingMerchant] = useState<any | null>(null);
  const [notificationMsg, setNotificationMsg] = useState(
    'عزيزي التاجر، يرجى تجديد اشتراكك في منصة JAM System Pro للاستمرار في مزامنة المبيعات والاستفادة من عروض سوق الموردين B2B.'
  );
  const [isSendingNotification, setIsSendingNotification] = useState(false);

  // Admin Force Link Modal State
  const [isForceLinkModalOpen, setIsForceLinkModalOpen] = useState(false);
  const [forceLinkSupplierId, setForceLinkSupplierId] = useState('');
  const [forceLinkBuyerId, setForceLinkBuyerId] = useState('');
  const [forceLinkTier, setForceLinkTier] = useState<string>('retailer');
  const [forceLinkAllowedOrderType, setForceLinkAllowedOrderType] = useState<string>('all');
  const [forceLinkCreditLimit, setForceLinkCreditLimit] = useState<string>('500000');
  const [isExecutingForceLink, setIsExecutingForceLink] = useState(false);

  // Subscribe to all merchant accounts in real-time
  useEffect(() => {
    setLoading(true);
    const qUsers = collection(db, 'users');
    const unsub = onSnapshot(qUsers, (snap) => {
      const list: any[] = [];
      snap.docs.forEach((docSnap) => {
        const data = docSnap.data();
        const role = (data.role || '').toLowerCase();
        const isCustomer = role === 'customer' || role === 'client' || data.accountType === 'citizen';
        const isMerchant = data.isProgramUser === true || 
                           role === 'owner' || 
                           role === 'merchant' || 
                           role === 'store' || 
                           Boolean(data.businessLevel) || 
                           Boolean(data.accountPrefix) ||
                           Boolean(data.createdByMerchantId);

        // Strict Filter: Only merchants, completely exclude plain citizen customer accounts
        if (isMerchant && !isCustomer) {
          list.push({ id: docSnap.id, ...data });
        }
      });

      setMerchants(list);
      setLoading(false);
    }, (err) => {
      console.error('Error fetching merchants for distributor network:', err);
      setLoading(false);
    });

    return () => unsub();
  }, []);

  // Compute Distributor Leaderboard Stats
  const distributorStats: MerchantDistributorStat[] = useMemo(() => {
    const map = new Map<string, MerchantDistributorStat>();

    merchants.forEach(m => {
      const creatorId = m.createdByMerchantId;
      if (creatorId) {
        const creatorName = m.createdByName || `تاجر (${creatorId.slice(-6)})`;
        if (!map.has(creatorId)) {
          map.set(creatorId, {
            distributorId: creatorId,
            distributorName: creatorName,
            distributorPhone: m.creatorPhone || '',
            merchantsCreatedCount: 0,
            activeMerchantsCount: 0,
            createdMerchants: []
          });
        }
        const stat = map.get(creatorId)!;
        stat.merchantsCreatedCount += 1;
        if (m.status === 'active') {
          stat.activeMerchantsCount += 1;
        }
        stat.createdMerchants.push(m);
      }
    });

    // Sort by merchantsCreatedCount descending
    return Array.from(map.values()).sort((a, b) => b.merchantsCreatedCount - a.merchantsCreatedCount);
  }, [merchants]);

  // Compute Merchants with Expired or Soon-Expiring Subscriptions
  const expiringMerchants = useMemo(() => {
    const now = Date.now();
    return merchants.filter(m => {
      if (m.isLifetime || m.subscriptionType === 'lifetime') return false;
      const endTs = m.trialEndDate || m.subscriptionEndDate;
      if (!endTs) return true; // Missing date considered requiring review
      const endMs = new Date(endTs).getTime();
      const diffDays = (endMs - now) / (1000 * 60 * 60 * 24);
      return diffDays <= 7; // Expired or expiring within 7 days
    });
  }, [merchants]);

  // Filtered Merchants List for Search
  const filteredMerchants = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    if (!term) return merchants;
    return merchants.filter(m => {
      const sName = (m.shopName || '').toLowerCase();
      const oName = (m.name || '').toLowerCase();
      const phone = (m.phone || '').toLowerCase();
      const user = (m.username || '').toLowerCase();
      const creator = (m.createdByName || '').toLowerCase();
      return sName.includes(term) || oName.includes(term) || phone.includes(term) || user.includes(term) || creator.includes(term);
    });
  }, [merchants, searchTerm]);

  // Open Edit Modal
  const handleOpenEdit = (merchant: any) => {
    setEditingMerchant(merchant);
    setEditFormData({
      shopName: merchant.shopName || '',
      name: merchant.name || '',
      phone: merchant.phone || '',
      businessLevel: merchant.businessLevel || merchant.businessTier || 'retailer',
      creditLimit: String(merchant.creditLimit || '500000'),
      allowedOrderTypes: merchant.allowedOrderTypes || 'all',
      status: merchant.status || 'active',
      subscriptionDaysToAdd: '0'
    });
  };

  // Save Merchant Edits
  const handleSaveEdit = async () => {
    if (!editingMerchant) return;
    setIsSavingEdit(true);
    try {
      const docRef = doc(db, 'users', editingMerchant.id);
      const updates: any = {
        shopName: editFormData.shopName.trim(),
        name: editFormData.name.trim(),
        phone: editFormData.phone.trim(),
        businessLevel: editFormData.businessLevel,
        businessTier: editFormData.businessLevel,
        creditLimit: Number(editFormData.creditLimit) || 0,
        allowedOrderTypes: editFormData.allowedOrderTypes,
        status: editFormData.status,
        updatedAt: new Date().toISOString()
      };

      const daysToAdd = Number(editFormData.subscriptionDaysToAdd) || 0;
      if (daysToAdd > 0) {
        const currentEnd = editingMerchant.trialEndDate || editingMerchant.subscriptionEndDate || new Date().toISOString();
        const baseMs = Math.max(Date.now(), new Date(currentEnd).getTime());
        const newEnd = new Date(baseMs + daysToAdd * 24 * 60 * 60 * 1000).toISOString();
        updates.trialEndDate = newEnd;
        updates.subscriptionEndDate = newEnd;
        updates.status = 'active';
      }

      await updateDoc(docRef, updates);
      
      if (onShowToast) onShowToast('تم تحديث بيانات التاجر وفترة اشتراكه بنجاح', 'success');
      setEditingMerchant(null);
    } catch (err: any) {
      console.error('Failed to save merchant edits:', err);
      if (onShowToast) onShowToast(`تعذر حفظ التعديلات: ${err.message}`, 'error');
    } finally {
      setIsSavingEdit(false);
    }
  };

  // Grant Reward to Distributor
  const handleGrantReward = async () => {
    if (!rewardDistributor) return;
    setIsGrantingReward(true);
    try {
      const distributorRef = doc(db, 'users', rewardDistributor.distributorId);
      const distSnap = await getDocs(query(collection(db, 'users'), where('uid', '==', rewardDistributor.distributorId)));
      
      const targetDoc = distSnap.docs[0];
      const targetData = targetDoc?.data() || {};
      const currentEnd = targetData.subscriptionEndDate || targetData.trialEndDate || new Date().toISOString();
      const baseMs = Math.max(Date.now(), new Date(currentEnd).getTime());
      const newEnd = new Date(baseMs + rewardDays * 24 * 60 * 60 * 1000).toISOString();

      if (targetDoc) {
        await updateDoc(targetDoc.ref, {
          subscriptionEndDate: newEnd,
          trialEndDate: newEnd,
          status: 'active',
          rewardedDaysTotal: (targetData.rewardedDaysTotal || 0) + rewardDays,
          lastRewardGrantedAt: serverTimestamp()
        });
      }

      // Also create an in-app reward notification
      await addDoc(collection(db, 'notifications'), {
        userId: rewardDistributor.distributorId,
        storeId: rewardDistributor.distributorId,
        title: 'تهانينا! تم منحك فترة مجانية إضافية 🎁',
        body: `تقديراً لنشاطك المتميز في تسجيل التجار وربطهم بمنظومة جـام برو، منحك المالك مكافأة تمديد اشتراك مجاني لمدة ${rewardDays} يوماً!`,
        type: 'reward',
        read: false,
        createdAt: serverTimestamp()
      });

      if (onShowToast) onShowToast(`تم منح التاجر (${rewardDistributor.distributorName}) مكافأة ${rewardDays} يوماً مجاناً بنجاح!`, 'success');
      setRewardDistributor(null);
    } catch (err: any) {
      console.error('Failed to grant reward:', err);
      if (onShowToast) onShowToast(`خطأ في منح المكافأة: ${err.message}`, 'error');
    } finally {
      setIsGrantingReward(false);
    }
  };

  // Send In-App Renewal Notification
  const handleSendNotification = async () => {
    if (!notifyingMerchant) return;
    setIsSendingNotification(true);
    try {
      await addDoc(collection(db, 'notifications'), {
        userId: notifyingMerchant.uid || notifyingMerchant.id,
        storeId: notifyingMerchant.shopId || notifyingMerchant.id,
        title: 'تنبيه اشتراك المنظومة ⚠️',
        body: notificationMsg.trim(),
        type: 'subscription_alert',
        read: false,
        createdAt: serverTimestamp()
      });

      if (onShowToast) onShowToast(`تم إرسال إشعار التنبيه داخل التطبيق لـ (${notifyingMerchant.shopName || notifyingMerchant.name})`, 'success');
      setNotifyingMerchant(null);
    } catch (err: any) {
      console.error('Failed to send notification:', err);
      if (onShowToast) onShowToast(`تعذر إرسال الإشعار: ${err.message}`, 'error');
    } finally {
      setIsSendingNotification(false);
    }
  };

  // Open Force Link Modal for a specific buyer merchant
  const handleOpenForceLinkForBuyer = (buyer: any) => {
    setForceLinkBuyerId(buyer.uid || buyer.shopId || buyer.id);
    setForceLinkTier(buyer.businessLevel || buyer.businessTier || 'retailer');
    setForceLinkAllowedOrderType(buyer.allowedOrderTypes || 'all');
    setForceLinkCreditLimit(String(buyer.creditLimit || '500000'));
    setIsForceLinkModalOpen(true);
  };

  // Execute Admin Force Link (لوحة التدخل السريع للربط اليدوي للمالك)
  const handleExecuteForceLink = async () => {
    if (!forceLinkSupplierId || !forceLinkBuyerId) {
      if (onShowToast) onShowToast('يرجى اختيار المورد والتاجر المشتري معاً.', 'error');
      return;
    }
    if (forceLinkSupplierId === forceLinkBuyerId) {
      if (onShowToast) onShowToast('لا يمكن ربط التاجر بنفسه كمورد ومشتري.', 'error');
      return;
    }

    setIsExecutingForceLink(true);
    try {
      const supplier = merchants.find(m => (m.uid || m.shopId || m.id) === forceLinkSupplierId) || {
        shopName: 'المورد المعتمد',
        name: 'المورد المعتمد'
      };
      const buyer = merchants.find(m => (m.uid || m.shopId || m.id) === forceLinkBuyerId) || {
        shopName: 'التاجر المشتري',
        name: 'التاجر المشتري'
      };

      const linkDocId = `${forceLinkSupplierId}_${forceLinkBuyerId}`;

      // 1. Write active store_links document
      await setDoc(doc(db, 'store_links', linkDocId), {
        id: linkDocId,
        supplierId: forceLinkSupplierId,
        supplierName: supplier.shopName || supplier.name || 'المورد المعتمد',
        buyerId: forceLinkBuyerId,
        buyerName: buyer.shopName || buyer.name || 'التاجر المشتري',
        buyerPhone: buyer.phone || '',
        buyerUsername: buyer.username || buyer.prefixedUsername || buyer.phone || '',
        status: 'active',
        approvedTier: forceLinkTier,
        allowedOrderTypes: forceLinkAllowedOrderType,
        creditLimit: Number(forceLinkCreditLimit) || 0,
        adminForced: true,
        adminForcedBy: currentUserProfile?.uid || 'SuperAdmin',
        updatedAt: serverTimestamp(),
        createdAt: serverTimestamp()
      }, { merge: true });

      // 2. Also register in clients collection of the supplier
      const clientDocId = `${forceLinkSupplierId}_${forceLinkBuyerId}`;
      await setDoc(doc(db, 'clients', clientDocId), {
        id: clientDocId,
        storeId: forceLinkSupplierId,
        name: buyer.shopName || buyer.name,
        clientName: buyer.shopName || buyer.name,
        phone: buyer.phone || '',
        username: buyer.username || buyer.prefixedUsername || '',
        role: 'merchant_client',
        tier: forceLinkTier,
        creditLimit: Number(forceLinkCreditLimit) || 0,
        allowedOrderTypes: forceLinkAllowedOrderType,
        status: 'active',
        isB2BLinked: true,
        updatedAt: serverTimestamp()
      }, { merge: true });

      // 3. Send in-app notification to buyer
      await addDoc(collection(db, 'notifications'), {
        userId: forceLinkBuyerId,
        storeId: forceLinkBuyerId,
        title: 'تم تفعيل ربطك بسوق الموردين ⚡',
        body: `تم ربط حسابك إدارياً بالمورد (${supplier.shopName || supplier.name}) بفئة تسعيرة [${forceLinkTier}]، يمكنك الآن تصفح منتجاته وطلب البضائع فوراً.`,
        type: 'b2b_link_activated',
        read: false,
        createdAt: serverTimestamp()
      });

      if (onShowToast) onShowToast(`تم تنفيذ الربط الإداري الفوري بين (${supplier.shopName || supplier.name}) و (${buyer.shopName || buyer.name}) بنجاح!`, 'success');
      setIsForceLinkModalOpen(false);
      setForceLinkSupplierId('');
      setForceLinkBuyerId('');
    } catch (err: any) {
      console.error('Failed to execute force link:', err);
      if (onShowToast) onShowToast(`تعذر تنفيذ الربط الإداري: ${err.message}`, 'error');
    } finally {
      setIsExecutingForceLink(false);
    }
  };

  const getTierBadge = (tier: string) => {
    switch (tier) {
      case 'importer':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-purple-500/20 text-purple-400 border border-purple-500/30">مستورد (m_)</span>;
      case 'mega_wholesale':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-blue-500/20 text-blue-400 border border-blue-500/30">جملة الجملة (j_)</span>;
      case 'wholesale':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-500/20 text-amber-400 border border-amber-500/30">جملة (g_)</span>;
      case 'retailer':
      default:
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">تجزئة (t_)</span>;
    }
  };

  return (
    <div className="space-y-6 text-right animate-fadeIn" dir="rtl">
      {/* 👑 Top Banner */}
      <div className="p-6 md:p-8 rounded-3xl bg-gradient-to-r from-amber-500/15 via-[#001122] to-amber-500/10 border border-royal-gold/30 shadow-xl flex flex-col md:flex-row items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-royal-gold/20 text-royal-gold flex items-center justify-center border border-royal-gold/40 shadow-inner">
            <Trophy size={32} />
          </div>
          <div>
            <h3 className="text-xl md:text-2xl font-black text-white flex items-center gap-2">
              <span>شبكة الموزعين والتجار المعتمدين</span>
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-royal-gold text-deep-navy font-bold">لوحة المالك</span>
            </h3>
            <p className="text-xs md:text-sm text-gray-400 mt-1">
              مراقبة الحسابات التي أنشأها التجار، تتبع الموزعين الأكثر نشاطاً، منح المكافآت المجانية، وإرسال تنبيهات التجديد
            </p>
          </div>
        </div>

        {/* Quick KPI stats */}
        <div className="flex items-center gap-3">
          <div className="p-3 bg-black/40 rounded-2xl border border-white/5 text-center min-w-[100px]">
            <span className="text-[10px] text-gray-400 font-bold block">إجمالي التجار</span>
            <span className="text-lg font-black text-royal-gold font-mono">{merchants.length}</span>
          </div>
          <div className="p-3 bg-black/40 rounded-2xl border border-white/5 text-center min-w-[100px]">
            <span className="text-[10px] text-gray-400 font-bold block">الموزعون النشطون</span>
            <span className="text-lg font-black text-emerald-400 font-mono">{distributorStats.length}</span>
          </div>
          <div className="p-3 bg-black/40 rounded-2xl border border-white/5 text-center min-w-[100px]">
            <span className="text-[10px] text-gray-400 font-bold block">تنبيهات الانتهاء</span>
            <span className="text-lg font-black text-rose-400 font-mono">{expiringMerchants.length}</span>
          </div>
        </div>
      </div>

      {/* 🧭 Subtabs Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-2 border-b border-white/5">
        <div className="flex bg-navy-950/60 p-1.5 rounded-2xl border border-white/5 gap-2">
          <button
            onClick={() => setSelectedSubTab('leaderboard')}
            className={`py-2.5 px-4 rounded-xl font-black text-xs sm:text-sm transition-all flex items-center gap-2 cursor-pointer ${
              selectedSubTab === 'leaderboard'
                ? 'bg-royal-gold text-deep-navy shadow-md'
                : 'text-gray-400 hover:text-white'
            }`}
          >
            <Trophy size={16} />
            <span>لوحة المتصدرين والمكافآت ({distributorStats.length})</span>
          </button>

          <button
            onClick={() => setSelectedSubTab('merchants_list')}
            className={`py-2.5 px-4 rounded-xl font-black text-xs sm:text-sm transition-all flex items-center gap-2 cursor-pointer ${
              selectedSubTab === 'merchants_list'
                ? 'bg-royal-gold text-deep-navy shadow-md'
                : 'text-gray-400 hover:text-white'
            }`}
          >
            <Store size={16} />
            <span>قائمة التجار المُنشأة ({merchants.length})</span>
          </button>

          <button
            onClick={() => setSelectedSubTab('expiry_alerts')}
            className={`py-2.5 px-4 rounded-xl font-black text-xs sm:text-sm transition-all flex items-center gap-2 cursor-pointer ${
              selectedSubTab === 'expiry_alerts'
                ? 'bg-rose-600 text-white shadow-md'
                : 'text-gray-400 hover:text-white'
            }`}
          >
            <Bell size={16} />
            <span>تنبيهات انتهاء الاشتراكات ({expiringMerchants.length})</span>
          </button>
        </div>

        {/* Right Action: Admin Force Link & Search */}
        <div className="flex items-center gap-3 flex-wrap">
          <button
            type="button"
            onClick={() => {
              setForceLinkSupplierId('');
              setForceLinkBuyerId('');
              setForceLinkTier('retailer');
              setForceLinkAllowedOrderType('all');
              setForceLinkCreditLimit('500000');
              setIsForceLinkModalOpen(true);
            }}
            className="py-2.5 px-3.5 bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 hover:from-blue-500 hover:to-indigo-500 text-white font-black text-xs rounded-xl shadow-lg shadow-blue-500/20 flex items-center gap-1.5 transition-all cursor-pointer active:scale-95 border border-blue-400/30"
            title="لوحة التدخل السريع للربط اليدوي بين أي تاجر ومورد"
          >
            <Zap size={15} className="text-yellow-300 animate-pulse" />
            <span>⚡ التدخل السريع للربط اليدوي (Admin Force Link)</span>
          </button>

          {/* Search Input */}
          <div className="relative min-w-[240px]">
            <input
              type="text"
              placeholder="بحث بالاسم، المحل، أو الهاتف..."
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className="w-full py-2.5 pr-10 pl-4 rounded-xl bg-black/40 border border-white/10 text-white text-xs outline-none focus:border-royal-gold placeholder-gray-500 font-bold"
            />
            <Search size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500" />
          </div>
        </div>
      </div>

      {loading ? (
        <div className="py-20 text-center text-gray-400 space-y-3">
          <Loader2 className="w-10 h-10 animate-spin mx-auto text-royal-gold" />
          <p className="text-sm font-bold">جاري تحميل شبكة الموزعين والتجار...</p>
        </div>
      ) : (
        <>
          {/* =========================================================================
              1. لوحة المتصدرين لنظام التتبع الإحصائي للموزعين (Leaderboard)
             ========================================================================= */}
          {selectedSubTab === 'leaderboard' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {distributorStats.map((dist, idx) => {
                  const isTopOne = idx === 0;
                  return (
                    <motion.div
                      layout
                      key={dist.distributorId}
                      initial={{ opacity: 0, y: 15 }}
                      animate={{ opacity: 1, y: 0 }}
                      className={`p-6 rounded-3xl border transition-all relative overflow-hidden space-y-4 ${
                        isTopOne
                          ? 'bg-gradient-to-b from-royal-gold/15 to-black/60 border-royal-gold shadow-[0_10px_30px_rgba(212,175,55,0.2)]'
                          : 'bg-black/40 border-white/10 hover:border-white/20'
                      }`}
                    >
                      {isTopOne && (
                        <div className="absolute top-3 left-3 flex items-center gap-1 px-2.5 py-1 rounded-full bg-royal-gold text-deep-navy font-black text-[10px] shadow-sm">
                          <Trophy size={12} />
                          <span>الموزع الأكثر نشاطاً 👑</span>
                        </div>
                      )}

                      <div className="flex items-center gap-3">
                        <div className={`w-12 h-12 rounded-2xl flex items-center justify-center font-black text-lg ${
                          isTopOne ? 'bg-royal-gold text-deep-navy' : 'bg-white/10 text-royal-gold'
                        }`}>
                          #{idx + 1}
                        </div>
                        <div>
                          <h4 className="font-black text-white text-base">{dist.distributorName}</h4>
                          <span className="text-[10px] font-mono text-gray-400">معرف المحل: {dist.distributorId.slice(-8)}</span>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2 p-3 bg-white/5 rounded-2xl text-center">
                        <div>
                          <span className="text-[10px] text-gray-400 block font-bold">الحسابات المُنشأة</span>
                          <span className="text-xl font-black text-royal-gold font-mono">{dist.merchantsCreatedCount}</span>
                        </div>
                        <div>
                          <span className="text-[10px] text-gray-400 block font-bold">التجار النشطون</span>
                          <span className="text-xl font-black text-emerald-400 font-mono">{dist.activeMerchantsCount}</span>
                        </div>
                      </div>

                      <div className="pt-2">
                        <button
                          onClick={() => {
                            setRewardDistributor(dist);
                            setRewardDays(30);
                          }}
                          className="w-full py-3 bg-gradient-to-r from-royal-gold via-gold-glow to-royal-gold text-deep-navy rounded-xl font-black text-xs shadow-md hover:brightness-110 active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <Gift size={16} />
                          <span>منح مكافأة (فترة مجانية إضافية)</span>
                        </button>
                      </div>
                    </motion.div>
                  );
                })}

                {distributorStats.length === 0 && (
                  <div className="col-span-full py-16 text-center text-gray-500 space-y-2">
                    <Users size={40} className="mx-auto text-gray-600 mb-2" />
                    <p className="font-bold text-sm">لم يقم أي تاجر بتسجيل تجار آخرين بعد.</p>
                    <p className="text-xs text-gray-600">
                      عندما يقوم أي تاجر بإنشاء حسابات لعملائه التجاريين من داخل تطبيق الزبائن، ستظهر إحصائياته هنا تلقائياً.
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* =========================================================================
              2. قائمة حسابات التجار المُنشأة (Merchants List)
             ========================================================================= */}
          {selectedSubTab === 'merchants_list' && (
            <div className="overflow-x-auto">
              <table className="w-full text-right">
                <thead>
                  <tr className="border-b border-white/10 text-xs font-black text-gray-400">
                    <th className="py-3 px-4">اسم المحل والتاجر</th>
                    <th className="py-3 px-4">معرف الدخول بالـ ERP</th>
                    <th className="py-3 px-4">الفئة (البادئة)</th>
                    <th className="py-3 px-4">الموزع المنشئ</th>
                    <th className="py-3 px-4">نوع الطلبات وسقف الدين</th>
                    <th className="py-3 px-4">حالة الاشتراك والمهلة</th>
                    <th className="py-3 px-4 text-left">إجراءات المالك</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5 text-xs">
                  {filteredMerchants.map((m, idx) => {
                    const daysRemaining = (() => {
                      const endTs = m.trialEndDate || m.subscriptionEndDate;
                      if (!endTs) return 0;
                      return Math.ceil((new Date(endTs).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
                    })();

                    return (
                      <tr key={`${m.id}-${idx}`} className="hover:bg-white/[0.02] transition-colors">
                        <td className="py-4 px-4 font-bold text-white">
                          <div className="flex items-center gap-2">
                            <Store size={16} className="text-royal-gold shrink-0" />
                            <div>
                              <span className="block font-black text-sm">{m.shopName || m.name}</span>
                              <span className="text-[10px] text-gray-400 font-mono">{m.phone}</span>
                            </div>
                          </div>
                        </td>

                        <td className="py-4 px-4 font-mono font-black text-royal-gold">
                          {m.username || m.prefixedUsername || m.phone}
                        </td>

                        <td className="py-4 px-4">
                          {getTierBadge(m.businessLevel || m.businessTier || 'retailer')}
                        </td>

                        <td className="py-4 px-4">
                          <span className="font-bold text-gray-300 block">{m.createdByName || 'تسجيل مباشر'}</span>
                          {m.createdByMerchantId && (
                            <span className="text-[9px] text-gray-500 font-mono">ID: {m.createdByMerchantId.slice(-6)}</span>
                          )}
                        </td>

                        <td className="py-4 px-4">
                          <span className="font-bold text-gray-300 block">
                            {m.allowedOrderTypes === 'all' ? 'الجميع (دين، نقد، إيداع)' :
                             m.allowedOrderTypes === 'credit' ? 'دين فقط' :
                             m.allowedOrderTypes === 'cash' ? 'نقد فقط' : 'إيداع فقط'}
                          </span>
                          <span className="text-[10px] text-amber-400 font-mono font-bold">
                            سقف: {Number(m.creditLimit || 0).toLocaleString()} ر.ي
                          </span>
                        </td>

                        <td className="py-4 px-4">
                          {m.isLifetime ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-purple-500/20 text-purple-400">
                              اشتراك ملكي دائم ∞
                            </span>
                          ) : daysRemaining > 0 ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/20 text-emerald-400">
                              نشط ({daysRemaining} يوم متبقي)
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-500/20 text-rose-400">
                              منتهي الصلاحية ⚠️
                            </span>
                          )}
                        </td>

                        <td className="py-4 px-4 text-left">
                          <div className="flex items-center gap-1.5 justify-end">
                            <button
                              type="button"
                              onClick={() => handleOpenForceLinkForBuyer(m)}
                              className="px-2.5 py-1.5 bg-blue-500/15 hover:bg-blue-500/25 text-blue-400 border border-blue-500/30 rounded-xl text-xs font-black transition-all flex items-center gap-1 cursor-pointer"
                              title="ربط هذا التاجر بمورد يدوياً (Admin Force Link)"
                            >
                              <Link2 size={13} />
                              <span>ربط بمورد</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(m)}
                              className="px-2.5 py-1.5 bg-royal-gold/15 hover:bg-royal-gold/25 text-royal-gold border border-royal-gold/30 rounded-xl text-xs font-black transition-all flex items-center gap-1 cursor-pointer"
                              title="تعديل بيانات التاجر وفترة اشتراكه"
                            >
                              <Edit2 size={13} />
                              <span>تعديل</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}

                  {filteredMerchants.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-gray-500 font-bold">
                        لا توجد نتائج مطابقة لبحثك.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* =========================================================================
              3. نظام تنبيهات انتهاء الاشتراكات (Expiry Alerts & Notifications)
             ========================================================================= */}
          {selectedSubTab === 'expiry_alerts' && (
            <div className="space-y-4">
              <div className="p-4 bg-rose-500/10 border border-rose-500/30 rounded-2xl text-xs text-rose-300 font-bold flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <AlertTriangle size={18} />
                  <span>تصفية التجار منتهي الاشتراك أو الذين تنتهي فترتهم خلال أسبوع واحد ({expiringMerchants.length} تاجر)</span>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {expiringMerchants.map((m, idx) => {
                  const daysRemaining = (() => {
                    const endTs = m.trialEndDate || m.subscriptionEndDate;
                    if (!endTs) return 0;
                    return Math.ceil((new Date(endTs).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
                  })();

                  return (
                    <div
                      key={`${m.id}-${idx}`}
                      className="p-5 rounded-3xl bg-black/40 border border-rose-500/30 space-y-4 relative overflow-hidden"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Store size={18} className="text-rose-400" />
                          <h4 className="font-black text-white text-sm">{m.shopName || m.name}</h4>
                        </div>
                        {daysRemaining <= 0 ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-600 text-white">منتهي</span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-500 text-slate-950 font-bold">
                            متبقي {daysRemaining} يوم
                          </span>
                        )}
                      </div>

                      <div className="text-xs space-y-1 text-gray-400">
                        <p>رقم الهاتف: <span className="font-mono text-white">{m.phone}</span></p>
                        <p>اسم الدخول: <span className="font-mono text-royal-gold font-bold">{m.username || m.prefixedUsername}</span></p>
                        <p>الموزع المنشئ: <span className="text-gray-300">{m.createdByName || 'تسجيل مباشر'}</span></p>
                      </div>

                      <div className="pt-2 flex gap-2">
                        <button
                          onClick={() => {
                            setNotifyingMerchant(m);
                            setNotificationMsg(`عزيزي تاجر (${m.shopName || m.name})، يرجى المبادرة بتجديد اشتراكك في منظومة جـام برو للاستمرار في إصدار الفواتير ومزامنة العمليات وسوق الموردين.`);
                          }}
                          className="flex-1 py-2.5 bg-rose-600 hover:bg-rose-500 text-white rounded-xl font-black text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-md"
                        >
                          <Bell size={14} />
                          <span>إرسال إشعار داخل التطبيق</span>
                        </button>
                        <button
                          onClick={() => handleOpenEdit(m)}
                          className="px-3 py-2.5 bg-white/10 hover:bg-white/20 text-white rounded-xl font-bold text-xs transition-all cursor-pointer"
                          title="تعديل أو تمديد الاشتراك"
                        >
                          <Edit2 size={14} />
                        </button>
                      </div>
                    </div>
                  );
                })}

                {expiringMerchants.length === 0 && (
                  <div className="col-span-full py-16 text-center text-emerald-400 space-y-2">
                    <CheckCircle2 size={40} className="mx-auto mb-2" />
                    <p className="font-black text-sm">ممتاز! كافة اشتراكات التجار سارية ونشطة ولا توجد اشتراكات منتهية حالياً.</p>
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      )}

      {/* =========================================================================
          MODAL: تعديل بيانات التاجر وفترة اشتراكه (Edit Merchant Modal)
         ========================================================================= */}
      <AnimatePresence>
        {editingMerchant && (
          <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-navy-950/80 backdrop-blur-md overflow-y-auto">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-[#0e131d] border border-royal-gold/40 rounded-3xl p-6 sm:p-8 max-w-lg w-full space-y-5 text-right shadow-2xl relative"
            >
              <div className="flex items-center justify-between pb-3 border-b border-white/10">
                <h4 className="text-lg font-black text-white flex items-center gap-2">
                  <Edit2 size={18} className="text-royal-gold" />
                  <span>تعديل بيانات التاجر وفترة الاشتراك</span>
                </h4>
                <button onClick={() => setEditingMerchant(null)} className="text-gray-400 hover:text-white">
                  <X size={20} />
                </button>
              </div>

              <div className="space-y-4 text-xs">
                <div>
                  <label className="text-gray-400 font-bold block mb-1">اسم المحل التجاري:</label>
                  <input
                    type="text"
                    value={editFormData.shopName}
                    onChange={e => setEditFormData(prev => ({ ...prev, shopName: e.target.value }))}
                    className="w-full py-2.5 px-3 bg-black/40 border border-white/10 rounded-xl text-white font-bold outline-none focus:border-royal-gold"
                  />
                </div>

                <div>
                  <label className="text-gray-400 font-bold block mb-1">اسم المالك:</label>
                  <input
                    type="text"
                    value={editFormData.name}
                    onChange={e => setEditFormData(prev => ({ ...prev, name: e.target.value }))}
                    className="w-full py-2.5 px-3 bg-black/40 border border-white/10 rounded-xl text-white font-bold outline-none focus:border-royal-gold"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-gray-400 font-bold block mb-1">الفئة السعرية:</label>
                    <select
                      value={editFormData.businessLevel}
                      onChange={e => setEditFormData(prev => ({ ...prev, businessLevel: e.target.value }))}
                      className="w-full py-2.5 px-3 bg-[#131926] border border-white/10 rounded-xl text-white font-bold outline-none focus:border-royal-gold"
                    >
                      <option value="importer">مستورد (m_)</option>
                      <option value="mega_wholesale">جملة الجملة (j_)</option>
                      <option value="wholesale">جملة (g_)</option>
                      <option value="retailer">تجزئة (t_)</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-gray-400 font-bold block mb-1">نوع الطلبات:</label>
                    <select
                      value={editFormData.allowedOrderTypes}
                      onChange={e => setEditFormData(prev => ({ ...prev, allowedOrderTypes: e.target.value }))}
                      className="w-full py-2.5 px-3 bg-[#131926] border border-white/10 rounded-xl text-white font-bold outline-none focus:border-royal-gold"
                    >
                      <option value="all">الجميع (دين، نقد، إيداع)</option>
                      <option value="credit">دين فقط</option>
                      <option value="cash">نقد فقط</option>
                      <option value="deposit">إيداع فقط</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-gray-400 font-bold block mb-1">سقف الدين (ر.ي):</label>
                    <input
                      type="number"
                      value={editFormData.creditLimit}
                      onChange={e => setEditFormData(prev => ({ ...prev, creditLimit: e.target.value }))}
                      className="w-full py-2.5 px-3 bg-black/40 border border-white/10 rounded-xl text-white font-mono font-bold outline-none focus:border-royal-gold"
                    />
                  </div>

                  <div>
                    <label className="text-gray-400 font-bold block mb-1">حالة الحساب:</label>
                    <select
                      value={editFormData.status}
                      onChange={e => setEditFormData(prev => ({ ...prev, status: e.target.value }))}
                      className="w-full py-2.5 px-3 bg-[#131926] border border-white/10 rounded-xl text-white font-bold outline-none focus:border-royal-gold"
                    >
                      <option value="active">نشط (Active)</option>
                      <option value="disabled">معطل / موقف</option>
                    </select>
                  </div>
                </div>

                <div className="p-3 bg-royal-gold/10 border border-royal-gold/20 rounded-xl space-y-1">
                  <label className="text-royal-gold font-black block">تمديد فترة الاشتراك التجريبي:</label>
                  <select
                    value={editFormData.subscriptionDaysToAdd}
                    onChange={e => setEditFormData(prev => ({ ...prev, subscriptionDaysToAdd: e.target.value }))}
                    className="w-full py-2 px-3 bg-[#131926] border border-royal-gold/30 rounded-lg text-white font-bold text-xs"
                  >
                    <option value="0">بدون تمديد (الحفاظ على التاريخ الحالي)</option>
                    <option value="30">+30 يوماً إضافية</option>
                    <option value="60">+60 يوماً (شهران إضافيان)</option>
                    <option value="90">+90 يوماً (3 أشهر إضافية)</option>
                    <option value="365">+سنة كاملة (365 يوماً)</option>
                  </select>
                </div>
              </div>

              <div className="pt-2 flex gap-3">
                <button
                  onClick={handleSaveEdit}
                  disabled={isSavingEdit}
                  className="flex-1 py-3 bg-royal-gold text-deep-navy font-black rounded-xl hover:brightness-110 active:scale-95 transition-all cursor-pointer flex items-center justify-center gap-2"
                >
                  {isSavingEdit ? <Loader2 className="animate-spin" size={16} /> : <span>حفظ التعديلات</span>}
                </button>
                <button
                  onClick={() => setEditingMerchant(null)}
                  className="px-5 py-3 bg-white/5 hover:bg-white/10 text-gray-300 font-bold rounded-xl cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* =========================================================================
          MODAL: منح مكافأة فترة مجانية للموزع (Grant Reward Modal)
         ========================================================================= */}
      <AnimatePresence>
        {rewardDistributor && (
          <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-navy-950/80 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-[#0e131d] border border-royal-gold/40 rounded-3xl p-6 sm:p-8 max-w-md w-full space-y-5 text-right shadow-2xl relative"
            >
              <div className="flex items-center justify-between pb-3 border-b border-white/10">
                <h4 className="text-lg font-black text-white flex items-center gap-2">
                  <Gift size={20} className="text-royal-gold" />
                  <span>منح مكافأة للموزع المعتمد</span>
                </h4>
                <button onClick={() => setRewardDistributor(null)} className="text-gray-400 hover:text-white">
                  <X size={20} />
                </button>
              </div>

              <div className="space-y-3 text-xs">
                <p className="text-gray-300 leading-relaxed font-bold">
                  أنت على وشك مكافأة التاجر الموزع: <span className="text-royal-gold font-black">{rewardDistributor.distributorName}</span>
                </p>
                <p className="text-gray-400">
                  سجل هذا الموزع حتى الآن: <strong className="text-white font-mono">{rewardDistributor.merchantsCreatedCount}</strong> حساب تاجر.
                </p>

                <div className="space-y-1.5 pt-2">
                  <label className="text-gray-300 font-bold block">اختر مدة الفترة المجانية الإضافية:</label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { days: 30, label: '30 يوماً' },
                      { days: 60, label: '60 يوماً' },
                      { days: 90, label: '90 يوماً' }
                    ].map(opt => (
                      <button
                        key={opt.days}
                        type="button"
                        onClick={() => setRewardDays(opt.days)}
                        className={`p-3 rounded-xl font-black text-xs border cursor-pointer transition-all ${
                          rewardDays === opt.days
                            ? 'bg-royal-gold text-deep-navy border-royal-gold shadow-md'
                            : 'bg-black/40 border-white/10 text-gray-300'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <p className="text-[10px] text-emerald-400 font-bold">
                  ✓ سيتم تمديد اشتراك التاجر الموزع فوراً وإرسال إشعار تهنئة ومكافأة داخل تطبيقه.
                </p>
              </div>

              <div className="pt-2 flex gap-3">
                <button
                  onClick={handleGrantReward}
                  disabled={isGrantingReward}
                  className="flex-1 py-3.5 bg-gradient-to-r from-royal-gold via-gold-glow to-royal-gold text-deep-navy font-black rounded-xl hover:brightness-110 active:scale-95 transition-all cursor-pointer flex items-center justify-center gap-2"
                >
                  {isGrantingReward ? <Loader2 className="animate-spin" size={16} /> : <span>تأكيد منح المكافأة فوراً</span>}
                </button>
                <button
                  onClick={() => setRewardDistributor(null)}
                  className="px-5 py-3.5 bg-white/5 hover:bg-white/10 text-gray-300 font-bold rounded-xl cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* =========================================================================
          MODAL: إرسال إشعار تجديد داخل التطبيق (In-App Notification Modal)
         ========================================================================= */}
      <AnimatePresence>
        {notifyingMerchant && (
          <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-navy-950/80 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-[#0e131d] border border-rose-500/40 rounded-3xl p-6 sm:p-8 max-w-md w-full space-y-5 text-right shadow-2xl relative"
            >
              <div className="flex items-center justify-between pb-3 border-b border-white/10">
                <h4 className="text-lg font-black text-white flex items-center gap-2">
                  <Bell size={20} className="text-rose-400" />
                  <span>إرسال إشعار تنبيه داخل التطبيق</span>
                </h4>
                <button onClick={() => setNotifyingMerchant(null)} className="text-gray-400 hover:text-white">
                  <X size={20} />
                </button>
              </div>

              <div className="space-y-3 text-xs">
                <p className="text-gray-300 font-bold">
                  المستلم: <span className="text-white font-black">{notifyingMerchant.shopName || notifyingMerchant.name}</span>
                </p>

                <div className="space-y-1">
                  <label className="text-gray-400 font-bold block">نص رسالة التنبيه:</label>
                  <textarea
                    rows={4}
                    value={notificationMsg}
                    onChange={e => setNotificationMsg(e.target.value)}
                    className="w-full p-3 bg-black/40 border border-white/10 rounded-xl text-white font-bold text-xs outline-none focus:border-rose-500 leading-relaxed"
                  />
                </div>

                <p className="text-[10px] text-gray-500">
                  • سيصل هذا الإشعار كرسالة منبثقة وإشعار فوري داخل تطبيق التاجر فور اتصاله بالإنترنت.
                </p>
              </div>

              <div className="pt-2 flex gap-3">
                <button
                  onClick={handleSendNotification}
                  disabled={isSendingNotification}
                  className="flex-1 py-3.5 bg-rose-600 hover:bg-rose-500 text-white font-black rounded-xl active:scale-95 transition-all cursor-pointer flex items-center justify-center gap-2 shadow-lg"
                >
                  {isSendingNotification ? <Loader2 className="animate-spin" size={16} /> : <span>إرسال الإشعار الآن</span>}
                </button>
                <button
                  onClick={() => setNotifyingMerchant(null)}
                  className="px-5 py-3.5 bg-white/5 hover:bg-white/10 text-gray-300 font-bold rounded-xl cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </motion.div>
          </div>
        )}
        {/* =========================================================================
            MODAL: لوحة التدخل السريع للربط اليدوي للمالك (Admin Force Link Modal)
           ========================================================================= */}
        {isForceLinkModalOpen && (
          <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-navy-950/85 backdrop-blur-md overflow-y-auto" dir="rtl">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-[#0e131d] border-2 border-blue-500/40 rounded-3xl p-6 sm:p-8 max-w-lg w-full space-y-5 text-right shadow-2xl relative"
            >
              <div className="flex items-center justify-between pb-3 border-b border-white/10">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-blue-500/20 text-blue-400 flex items-center justify-center border border-blue-500/30 font-black">
                    <Zap size={20} className="text-yellow-300" />
                  </div>
                  <div>
                    <h4 className="text-base sm:text-lg font-black text-white">
                      لوحة التدخل السريع للربط اليدوي (Admin Force Link)
                    </h4>
                    <p className="text-[11px] text-gray-400 font-medium">
                      ربط إداري مباشر وفوري بين المورد والتاجر وتفعيل الصلاحيات بدون انتظار
                    </p>
                  </div>
                </div>
                <button 
                  onClick={() => setIsForceLinkModalOpen(false)} 
                  className="text-gray-400 hover:text-white p-1 rounded-lg cursor-pointer"
                >
                  <X size={20} />
                </button>
              </div>

              <div className="space-y-4 text-xs">
                {/* 1. Supplier Selector */}
                <div>
                  <label className="text-gray-300 font-bold block mb-1">
                    1. اختر المورد الأساسي (Supplier):
                  </label>
                  <select
                    value={forceLinkSupplierId}
                    onChange={e => setForceLinkSupplierId(e.target.value)}
                    className="w-full py-2.5 px-3 bg-[#131926] border border-blue-500/30 rounded-xl text-white font-bold outline-none focus:border-blue-400 cursor-pointer"
                  >
                    <option value="">-- اضغط لاختيار المورد --</option>
                    {merchants.map(m => {
                      const id = m.uid || m.shopId || m.id;
                      const prefix = m.businessLevel === 'importer' ? '[مستورد m_]' :
                                     m.businessLevel === 'mega_wholesale' ? '[جملة الجملة j_]' :
                                     m.businessLevel === 'wholesale' ? '[جملة g_]' : '[تاجر]';
                      return (
                        <option key={`sup-${id}`} value={id}>
                          {prefix} {m.shopName || m.name} ({m.phone})
                        </option>
                      );
                    })}
                  </select>
                </div>

                {/* 2. Buyer Merchant Selector */}
                <div>
                  <label className="text-gray-300 font-bold block mb-1">
                    2. اختر التاجر المشتري (Buyer Merchant):
                  </label>
                  <select
                    value={forceLinkBuyerId}
                    onChange={e => setForceLinkBuyerId(e.target.value)}
                    className="w-full py-2.5 px-3 bg-[#131926] border border-blue-500/30 rounded-xl text-white font-bold outline-none focus:border-blue-400 cursor-pointer"
                  >
                    <option value="">-- اضغط لاختيار التاجر المشتري --</option>
                    {merchants.map(m => {
                      const id = m.uid || m.shopId || m.id;
                      return (
                        <option key={`buy-${id}`} value={id}>
                          {m.shopName || m.name} ({m.username || m.phone})
                        </option>
                      );
                    })}
                  </select>
                </div>

                {/* 3. Approved Pricing Tier & Order Types */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-gray-300 font-bold block mb-1">الفئة السعرية المعتمدة:</label>
                    <select
                      value={forceLinkTier}
                      onChange={e => setForceLinkTier(e.target.value)}
                      className="w-full py-2.5 px-3 bg-[#131926] border border-white/10 rounded-xl text-white font-bold outline-none focus:border-royal-gold cursor-pointer"
                    >
                      <option value="importer">مستورد (m_)</option>
                      <option value="mega_wholesale">جملة الجملة (j_)</option>
                      <option value="wholesale">جملة (g_)</option>
                      <option value="retailer">تجزئة (t_)</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-gray-300 font-bold block mb-1">نوع الطلبات المسموحة:</label>
                    <select
                      value={forceLinkAllowedOrderType}
                      onChange={e => setForceLinkAllowedOrderType(e.target.value)}
                      className="w-full py-2.5 px-3 bg-[#131926] border border-white/10 rounded-xl text-white font-bold outline-none focus:border-royal-gold cursor-pointer"
                    >
                      <option value="all">الجميع (دين، نقد، إيداع)</option>
                      <option value="credit">دين فقط</option>
                      <option value="cash">نقد فقط</option>
                      <option value="deposit">إيداع فقط</option>
                    </select>
                  </div>
                </div>

                {/* 4. Credit Limit */}
                <div>
                  <label className="text-gray-300 font-bold block mb-1">سقف الدين الأقصى للتاجر لدى هذا المورد (ر.ي):</label>
                  <input
                    type="number"
                    value={forceLinkCreditLimit}
                    onChange={e => setForceLinkCreditLimit(e.target.value)}
                    className="w-full py-2.5 px-3 bg-black/40 border border-white/10 rounded-xl text-white font-mono font-bold outline-none focus:border-royal-gold"
                  />
                </div>

                <div className="p-3 bg-blue-500/10 border border-blue-500/20 rounded-xl text-[11px] text-blue-300 leading-relaxed font-semibold">
                  ⚡ سيقوم هذا الإجراء الإداري بإنشاء وثيقة ربط نشطة فوراً في <code className="text-yellow-300 font-mono">store_links</code> مع فتح كشف حساب وسجل عميل في <code className="text-yellow-300 font-mono">clients</code> وإرسال إشعار فوري للتاجر.
                </div>
              </div>

              <div className="pt-2 flex gap-3">
                <button
                  type="button"
                  onClick={handleExecuteForceLink}
                  disabled={isExecutingForceLink || !forceLinkSupplierId || !forceLinkBuyerId}
                  className="flex-1 py-3.5 bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 hover:from-blue-500 hover:to-indigo-500 text-white font-black text-xs rounded-xl shadow-lg shadow-blue-500/25 active:scale-95 transition-all cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {isExecutingForceLink ? (
                    <Loader2 className="animate-spin" size={16} />
                  ) : (
                    <>
                      <Zap size={15} className="text-yellow-300" />
                      <span>تنفيذ الربط الإداري الفوري الآن</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setIsForceLinkModalOpen(false)}
                  className="px-5 py-3.5 bg-white/5 hover:bg-white/10 text-gray-300 font-bold text-xs rounded-xl cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default DistributorNetworkManager;

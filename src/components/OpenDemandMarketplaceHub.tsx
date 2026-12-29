import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  collection,
  query,
  orderBy,
  limit,
  onSnapshot,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  increment,
  getDocs,
  where
} from '../firebase-wrapper';
import { db } from '../firebase';
import { playCustomAlertTone } from './settings/SystemGeneralSetupPanel';

// Unified store scope resolver
const getEffectiveStoreId = (profile: any): string =>
  profile?.ownerId || profile?.shopId || profile?.primaryStoreId || profile?.uid || 'default-store';
import {
  Globe,
  Search,
  MessageSquare,
  Plus,
  Trash2,
  ArrowUpRight,
  ThumbsUp,
  ThumbsDown,
  Clock,
  Filter,
  Sparkles,
  BellRing,
  CheckCircle2,
  XCircle,
  TrendingUp,
  Layers,
  Send,
  Calendar,
  Keyboard,
  ShieldCheck,
  RefreshCw,
  Eye,
  PackagePlus,
  Image as ImageIcon,
  Upload,
  X,
  Crown,
  HelpCircle
} from 'lucide-react';

const compressImageFileToDataUrl = (file: File, maxDim = 720, quality = 0.72): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(ev.target?.result || ''));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = reject;
      img.src = String(ev.target?.result || '');
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

const toast = Object.assign(
  (msg: string) => console.info('[JAM Notice]:', msg),
  {
    success: (msg: string) => console.info('[JAM Success]:', msg),
    error: (msg: string) => console.warn('[JAM Alert]:', msg)
  }
);

export interface DemandComment {
  id: string;
  authorId: string;
  authorName: string;
  authorShop: string;
  text: string;
  offeredPrice?: number;
  imageUrl?: string;
  createdAt: string;
}

export interface OpenMarketDemand {
  id: string;
  title: string;
  category: 'spare_parts' | 'screens' | 'batteries' | 'boards_ics' | 'accessories' | 'devices';
  partNumber?: string;
  requestedQty: number;
  targetPrice?: number;
  urgency: 'normal' | 'urgent' | 'critical';
  notes?: string;
  imageUrl?: string;
  createdBy: string;
  creatorName: string;
  creatorShopName: string;
  createdAt: string;
  expiresAt: string;
  ttlDays: number;
  comments: DemandComment[];
  stats: {
    viewsCount: number;
    commentsCount: number;
    addedQtyCount: number;
    movedToImportCount: number;
  };
}

export interface ProductSuggestionItem {
  id: string;
  productName: string;
  category: string;
  estimatedWholesaleCost: number;
  estimatedRetailPrice: number;
  rationale: string;
  upvotes: number;
  downvotes: number;
  voters: string[];
  createdBy: string;
  creatorShop: string;
  createdAt: string;
}

export interface HierarchicalPriceAlert {
  id: string;
  supplierId: string;
  supplierName: string;
  productName: string;
  barcode?: string;
  oldWholesalePrice: number;
  newWholesalePrice: number;
  suggestedRetailPrice: number;
  reason?: string;
  status: 'pending' | 'applied' | 'ignored';
  handledByStoreIds?: string[];
  createdAt: string;
}

const DEMAND_CATEGORIES: { id: 'all' | OpenMarketDemand['category']; label: string }[] = [
  { id: 'all', label: 'جميع الأقسام' },
  { id: 'spare_parts', label: 'قطع غيار دقيقة' },
  { id: 'screens', label: 'شاشات وتاتش' },
  { id: 'batteries', label: 'بطاريات وخلايا' },
  { id: 'boards_ics', label: 'بوردات وآيسيهات (ICs)' },
  { id: 'accessories', label: 'إكسسوارات ومستلزمات' },
  { id: 'devices', label: 'أجهزة كاملة' }
];

type TimeFilterOption = 'all' | 'today' | 'week' | 'month' | 'exact_date';

export default function OpenDemandMarketplaceHub({ profile }: { profile: any }) {
  const navigate = useNavigate();
  const effectiveStoreId = getEffectiveStoreId(profile) || profile?.uid || 'default-store';
  const shopName = profile?.shopName || profile?.displayName || 'متجر معتمد';

  // Welcome Guide Banner state (shows upon entry unless dismissed by user)
  const [showWelcomeGuide, setShowWelcomeGuide] = useState<boolean>(() => {
    return sessionStorage.getItem('jam_open_demand_welcome_dismissed') !== 'true';
  });
  const [previewImageModalUrl, setPreviewImageModalUrl] = useState<string | null>(null);

  // Sub-tabs inside the Hub
  const [activeSection, setActiveSection] = useState<'demands' | 'suggestions' | 'price_alerts'>('demands');

  // Data states
  const [demands, setDemands] = useState<OpenMarketDemand[]>([]);
  const [suggestions, setSuggestions] = useState<ProductSuggestionItem[]>([]);
  const [priceAlerts, setPriceAlerts] = useState<HierarchicalPriceAlert[]>([]);

  // Filtering & Search states
  const [selectedCategory, setSelectedCategory] = useState<'all' | OpenMarketDemand['category']>('all');
  const [demandSearch, setDemandSearch] = useState('');
  const [commentSearch, setCommentSearch] = useState('');
  const [showCommentSearchInput, setShowCommentSearchInput] = useState(false);

  // Time Filter Engine & Auto-TTL states
  const [timeFilter, setTimeFilter] = useState<TimeFilterOption>('all');
  const [exactDateFilter, setExactDateFilter] = useState<string>(new Date().toISOString().slice(0, 10));
  const [defaultTtlDays, setDefaultTtlDays] = useState<number>(() => {
    const saved = localStorage.getItem('jam_open_demand_ttl_days');
    return saved ? Math.max(1, Number(saved)) : 30;
  });
  const [purgedExpiredCount, setPurgedExpiredCount] = useState(0);

  // Modals & Creation Forms
  const [showNewDemandModal, setShowNewDemandModal] = useState(false);
  const [newDemand, setNewDemand] = useState({
    title: '',
    category: 'spare_parts' as OpenMarketDemand['category'],
    partNumber: '',
    requestedQty: 5,
    targetPrice: 0,
    urgency: 'urgent' as OpenMarketDemand['urgency'],
    notes: '',
    imageUrl: ''
  });

  const [showNewSuggestionModal, setShowNewSuggestionModal] = useState(false);
  const [newSuggestion, setNewSuggestion] = useState({
    productName: '',
    category: 'قطع غيار حديثة',
    estimatedWholesaleCost: 0,
    estimatedRetailPrice: 0,
    rationale: ''
  });

  const [showBroadcastPriceModal, setShowBroadcastPriceModal] = useState(false);
  const [newPriceAlert, setNewPriceAlert] = useState({
    productName: '',
    barcode: '',
    oldWholesalePrice: 0,
    newWholesalePrice: 0,
    suggestedRetailPrice: 0,
    reason: 'تحديث تسعيرة الشحنة الجديدة'
  });

  // Active Demand Comment Input
  const [activeCommentDemandId, setActiveCommentDemandId] = useState<string | null>(null);
  const [commentDraftText, setCommentDraftText] = useState('');
  const [commentDraftPrice, setCommentDraftPrice] = useState<string>('');
  const [commentDraftImage, setCommentDraftImage] = useState<string>('');

  // Keyboard navigation index for EXE / iPad
  const [focusedIndex, setFocusedIndex] = useState<number>(0);
  const commentSearchInputRef = useRef<HTMLInputElement>(null);

  // 1. Live Subscriptions + Auto-TTL Cleanup Engine
  useEffect(() => {
    const currentOwnerId = profile?.ownerId || effectiveStoreId;
    const qDemands = query(collection(db, 'open_market_demands'), orderBy('createdAt', 'desc'), limit(150));
    const unsubDemands = onSnapshot(qDemands, (snap) => {
      const nowIso = new Date().toISOString();
      const validList: OpenMarketDemand[] = [];
      let expiredPurgeCounter = 0;

      snap.docs.forEach((d) => {
        const raw = d.data() as any;
        const expiresAt = raw.expiresAt || '';
        // Auto-TTL check: purge expired items automatically from the database only if owned by the current store
        if (expiresAt && expiresAt < nowIso) {
          if (raw.ownerId === currentOwnerId) {
            expiredPurgeCounter++;
            deleteDoc(doc(db, 'open_market_demands', d.id)).catch(() => {});
          }
          return;
        }
        validList.push({
          id: d.id,
          title: raw.title || '',
          category: raw.category || 'spare_parts',
          partNumber: raw.partNumber || '',
          requestedQty: Number(raw.requestedQty || 1),
          targetPrice: Number(raw.targetPrice || 0),
          urgency: raw.urgency || 'normal',
          notes: raw.notes || '',
          imageUrl: raw.imageUrl || '',
          createdBy: raw.createdBy || '',
          creatorName: raw.creatorName || 'تاجر',
          creatorShopName: raw.creatorShopName || 'مركز صيانة',
          createdAt: raw.createdAt || nowIso,
          expiresAt: raw.expiresAt || '',
          ttlDays: Number(raw.ttlDays || 30),
          comments: Array.isArray(raw.comments) ? raw.comments : [],
          stats: {
            viewsCount: Number(raw.stats?.viewsCount || 1),
            commentsCount: Array.isArray(raw.comments) ? raw.comments.length : Number(raw.stats?.commentsCount || 0),
            addedQtyCount: Number(raw.stats?.addedQtyCount || 0),
            movedToImportCount: Number(raw.stats?.movedToImportCount || 0)
          }
        });
      });

      if (expiredPurgeCounter > 0) {
        setPurgedExpiredCount((prev) => prev + expiredPurgeCounter);
      }
      setDemands(validList);
    });

    const qSuggestions = query(collection(db, 'product_suggestions'), orderBy('createdAt', 'desc'), limit(100));
    const unsubSuggestions = onSnapshot(qSuggestions, (snap) => {
      setSuggestions(
        snap.docs.map((d) => {
          const raw = d.data() as any;
          return {
            id: d.id,
            productName: raw.productName || '',
            category: raw.category || 'عام',
            estimatedWholesaleCost: Number(raw.estimatedWholesaleCost || 0),
            estimatedRetailPrice: Number(raw.estimatedRetailPrice || 0),
            rationale: raw.rationale || '',
            upvotes: Number(raw.upvotes || 0),
            downvotes: Number(raw.downvotes || 0),
            voters: Array.isArray(raw.voters) ? raw.voters : [],
            createdBy: raw.createdBy || '',
            creatorShop: raw.creatorShop || 'متجر شريك',
            createdAt: raw.createdAt || new Date().toISOString()
          };
        })
      );
    });

    const qAlerts = query(collection(db, 'hierarchical_price_alerts'), orderBy('createdAt', 'desc'), limit(60));
    const unsubAlerts = onSnapshot(qAlerts, (snap) => {
      const list = snap.docs.map((d) => {
        const raw = d.data() as any;
        return {
          id: d.id,
          supplierId: raw.supplierId || '',
          supplierName: raw.supplierName || 'مورد جملة معتمد',
          productName: raw.productName || '',
          barcode: raw.barcode || '',
          oldWholesalePrice: Number(raw.oldWholesalePrice || 0),
          newWholesalePrice: Number(raw.newWholesalePrice || 0),
          suggestedRetailPrice: Number(raw.suggestedRetailPrice || 0),
          reason: raw.reason || '',
          status: raw.status || 'pending',
          handledByStoreIds: Array.isArray(raw.handledByStoreIds) ? raw.handledByStoreIds : [],
          createdAt: raw.createdAt || new Date().toISOString()
        } as HierarchicalPriceAlert;
      });
      setPriceAlerts(list);
    });

    return () => {
      unsubDemands();
      unsubSuggestions();
      unsubAlerts();
    };
  }, []);

  // Filtered Demands (Category + Time Filter Engine + Main Search + Comment Quick Search)
  const filteredDemands = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const sevenDaysAgo = now.getTime() - 7 * 86400000;
    const thirtyDaysAgo = now.getTime() - 30 * 86400000;

    return demands.filter((item) => {
      // Category filter
      if (selectedCategory !== 'all' && item.category !== selectedCategory) return false;

      // Time Filter Engine
      if (timeFilter !== 'all') {
        const createdTime = new Date(item.createdAt).getTime();
        if (timeFilter === 'today' && createdTime < startOfToday) return false;
        if (timeFilter === 'week' && createdTime < sevenDaysAgo) return false;
        if (timeFilter === 'month' && createdTime < thirtyDaysAgo) return false;
        if (timeFilter === 'exact_date') {
          const itemDateStr = item.createdAt.slice(0, 10);
          if (itemDateStr !== exactDateFilter) return false;
        }
      }

      // Main Demand Search
      if (demandSearch.trim()) {
        const q = demandSearch.trim().toLowerCase();
        const matchTitle = item.title.toLowerCase().includes(q);
        const matchPart = (item.partNumber || '').toLowerCase().includes(q);
        const matchShop = item.creatorShopName.toLowerCase().includes(q);
        const matchNotes = (item.notes || '').toLowerCase().includes(q);
        if (!matchTitle && !matchPart && !matchShop && !matchNotes) return false;
      }

      // Quick Comment Search
      if (commentSearch.trim()) {
        const cq = commentSearch.trim().toLowerCase();
        const hasMatchingComment = item.comments.some(
          (c) =>
            c.text.toLowerCase().includes(cq) ||
            c.authorName.toLowerCase().includes(cq) ||
            c.authorShop.toLowerCase().includes(cq)
        );
        if (!hasMatchingComment) return false;
      }

      return true;
    });
  }, [demands, selectedCategory, timeFilter, exactDateFilter, demandSearch, commentSearch]);

  // Pending price alerts for this store
  const pendingPriceAlerts = useMemo(
    () =>
      priceAlerts.filter(
        (a) => a.status === 'pending' && !(a.handledByStoreIds || []).includes(effectiveStoreId)
      ),
    [priceAlerts, effectiveStoreId]
  );

  // Full Keyboard Navigation Support (Enter, Escape, Tab, Arrows, Backspace) for EXE & iPad
  const handleGlobalKeyDown = useCallback(
    (e: KeyboardEvent) => {
      const activeTag = document.activeElement?.tagName.toLowerCase();
      const isTyping = activeTag === 'input' || activeTag === 'textarea' || activeTag === 'select';

      if (e.key === 'Escape') {
        if (showNewDemandModal) setShowNewDemandModal(false);
        if (showNewSuggestionModal) setShowNewSuggestionModal(false);
        if (showBroadcastPriceModal) setShowBroadcastPriceModal(false);
        if (activeCommentDemandId) setActiveCommentDemandId(null);
        if (showCommentSearchInput && !commentSearch) setShowCommentSearchInput(false);
        return;
      }

      if (isTyping) return;

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setFocusedIndex((prev) => Math.min(prev + 1, Math.max(0, filteredDemands.length - 1)));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setFocusedIndex((prev) => Math.max(0, prev - 1));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setActiveSection((prev) =>
          prev === 'demands' ? 'suggestions' : prev === 'suggestions' ? 'price_alerts' : 'demands'
        );
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setActiveSection((prev) =>
          prev === 'price_alerts' ? 'suggestions' : prev === 'suggestions' ? 'demands' : 'price_alerts'
        );
      } else if (e.key === 'Enter' && activeSection === 'demands' && filteredDemands[focusedIndex]) {
        e.preventDefault();
        const target = filteredDemands[focusedIndex];
        setActiveCommentDemandId((prev) => (prev === target.id ? null : target.id));
      }
    },
    [
      showNewDemandModal,
      showNewSuggestionModal,
      showBroadcastPriceModal,
      activeCommentDemandId,
      showCommentSearchInput,
      commentSearch,
      filteredDemands,
      focusedIndex,
      activeSection
    ]
  );

  useEffect(() => {
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [handleGlobalKeyDown]);

  // Actions on Open Market Demands
  const handleCreateDemand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDemand.title.trim()) {
      toast.error('يرجى كتابة اسم القطعة أو الطلب');
      return;
    }

    const now = new Date();
    const expires = new Date(now.getTime() + defaultTtlDays * 86400000);
    const currentOwnerId = profile?.ownerId || effectiveStoreId;

    try {
      const demandRef = await addDoc(collection(db, 'open_market_demands'), {
        title: newDemand.title.trim(),
        category: newDemand.category,
        partNumber: newDemand.partNumber.trim(),
        requestedQty: Math.max(1, Number(newDemand.requestedQty) || 1),
        targetPrice: Math.max(0, Number(newDemand.targetPrice) || 0),
        urgency: newDemand.urgency,
        notes: newDemand.notes.trim(),
        imageUrl: newDemand.imageUrl.trim() || '',
        ownerId: currentOwnerId,
        storeId: effectiveStoreId,
        createdBy: effectiveStoreId,
        creatorName: profile?.displayName || profile?.name || 'تاجر معتمد',
        creatorShopName: shopName,
        createdAt: now.toISOString(),
        expiresAt: expires.toISOString(),
        ttlDays: defaultTtlDays,
        comments: [],
        stats: {
          viewsCount: 1,
          commentsCount: 0,
          addedQtyCount: 0,
          movedToImportCount: 0
        }
      });

      // Record in isolated store activityLogs without exposing internal store data externally
      await addDoc(collection(db, 'activityLogs'), {
        ownerId: currentOwnerId,
        storeId: effectiveStoreId,
        userId: profile?.uid || effectiveStoreId,
        userName: profile?.name || profile?.displayName || 'تاجر',
        action: 'نشر طلب قطع غيار في السوق العام',
        details: `تم نشر طلب (${newDemand.title.trim()}) بكمية (${Math.max(1, Number(newDemand.requestedQty) || 1)}) - رقم الطلب #${demandRef.id.slice(-6)}`,
        timestamp: now.toISOString()
      }).catch(() => {});

      toast.success('تم نشر الطلب في سوق الطلبات العامة وقطع الغيار بنجاح');
      setNewDemand({
        title: '',
        category: 'spare_parts',
        partNumber: '',
        requestedQty: 5,
        targetPrice: 0,
        urgency: 'urgent',
        notes: '',
        imageUrl: ''
      });
      setShowNewDemandModal(false);
    } catch (err) {
      console.error(err);
      toast.error('تعذر نشر الطلب');
    }
  };

  const handleDeleteDemand = async (demand: OpenMarketDemand) => {
    try {
      await deleteDoc(doc(db, 'open_market_demands', demand.id));
      toast.success('تم حذف الطلب من السوق العام');
    } catch (err) {
      console.error(err);
      toast.error('تعذر حذف الطلب');
    }
  };

  const handleAddQuantityToDemand = async (demand: OpenMarketDemand, addQty: number = 1) => {
    try {
      await updateDoc(doc(db, 'open_market_demands', demand.id), {
        requestedQty: increment(addQty),
        'stats.addedQtyCount': increment(1),
        'stats.viewsCount': increment(1)
      });
      toast.success(`تمت إضافة +${addQty} للكمية المطلوبة وتحديث عداد التفاعل`);
    } catch (err) {
      console.error(err);
      toast.error('تعذر تحديث الكمية');
    }
  };

  const handleMoveToMyImportOrders = async (demand: OpenMarketDemand) => {
    try {
      const currentOwnerId = profile?.ownerId || effectiveStoreId;
      // 1. Add directly to `shortages` collection for this store's import & procurement queue
      await addDoc(collection(db, 'shortages'), {
        itemName: demand.title,
        partNumber: demand.partNumber || '',
        category: demand.category,
        requestedQuantity: Number(demand.requestedQty) || 1,
        targetUnitPrice: Number(demand.targetPrice) || 0,
        urgency: demand.urgency === 'critical' ? 'high' : demand.urgency === 'urgent' ? 'medium' : 'low',
        status: 'import_queue',
        source: 'open_demand_marketplace',
        sourceDemandId: demand.id,
        notes: `منقول من سوق الطلبات العامة (${demand.creatorShopName}) - ${demand.notes || ''}`,
        ownerId: currentOwnerId,
        storeId: effectiveStoreId,
        createdAt: new Date().toISOString()
      });

      // 2. Increment interaction stats on the demand document
      await updateDoc(doc(db, 'open_market_demands', demand.id), {
        'stats.movedToImportCount': increment(1),
        'stats.viewsCount': increment(1)
      });

      toast.success('تم نقل الطلب إلى "طلبياتي للاستيراد" وتحديث عداد التفاعل');
    } catch (err) {
      console.error(err);
      toast.error('تعذر النقل إلى طلبيات الاستيراد');
    }
  };

  const handleAddComment = async (demand: OpenMarketDemand) => {
    if (!commentDraftText.trim() && !commentDraftImage.trim()) {
      toast.error('يرجى كتابة نص التعليق أو إرفاق صورة للقطعة');
      return;
    }

    const currentOwnerId = profile?.ownerId || effectiveStoreId;
    const newComment: DemandComment = {
      id: `CMT-${Date.now()}`,
      authorId: effectiveStoreId,
      authorName: profile?.displayName || profile?.name || 'تاجر',
      authorShop: shopName,
      text: commentDraftText.trim() || 'صورة مرفقة للقطعة المتوفرة',
      ...(commentDraftPrice && Number(commentDraftPrice) > 0 ? { offeredPrice: Number(commentDraftPrice) } : {}),
      ...(commentDraftImage.trim() ? { imageUrl: commentDraftImage.trim() } : {}),
      createdAt: new Date().toISOString()
    };

    const updatedComments = [...(demand.comments || []), newComment];

    try {
      await updateDoc(doc(db, 'open_market_demands', demand.id), {
        comments: updatedComments,
        'stats.commentsCount': updatedComments.length,
        'stats.viewsCount': increment(1)
      });

      // Record comment/offer in isolated store activityLogs
      await addDoc(collection(db, 'activityLogs'), {
        ownerId: currentOwnerId,
        storeId: effectiveStoreId,
        userId: profile?.uid || effectiveStoreId,
        userName: profile?.name || profile?.displayName || 'تاجر',
        action: 'إضافة عرض/رد في سوق الطلبات العامة',
        details: `رد على طلب (${demand.title}) التابع لـ (${demand.creatorShopName})${commentDraftPrice ? ` بسعر مقترح ${Number(commentDraftPrice).toLocaleString()} ر.ي` : ''}`,
        timestamp: new Date().toISOString()
      }).catch(() => {});

      setCommentDraftText('');
      setCommentDraftPrice('');
      setCommentDraftImage('');
      toast.success('تمت إضافة التعليق والعرض بنجاح');
    } catch (err) {
      console.error(err);
      toast.error('تعذر إضافة التعليق');
    }
  };

  // Actions on Product Suggestions Box
  const handleCreateSuggestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSuggestion.productName.trim()) {
      toast.error('يرجى إدخال اسم المنتج المقترح');
      return;
    }

    const currentOwnerId = profile?.ownerId || effectiveStoreId;
    try {
      await addDoc(collection(db, 'product_suggestions'), {
        productName: newSuggestion.productName.trim(),
        category: newSuggestion.category.trim() || 'عام',
        estimatedWholesaleCost: Number(newSuggestion.estimatedWholesaleCost) || 0,
        estimatedRetailPrice: Number(newSuggestion.estimatedRetailPrice) || 0,
        rationale: newSuggestion.rationale.trim(),
        upvotes: 1,
        downvotes: 0,
        voters: [effectiveStoreId],
        ownerId: currentOwnerId,
        storeId: effectiveStoreId,
        createdBy: effectiveStoreId,
        creatorShop: shopName,
        createdAt: new Date().toISOString()
      });
      toast.success('تمت إضافة المقترح إلى صندوق اقتراحات المنتجات');
      setNewSuggestion({
        productName: '',
        category: 'قطع غيار حديثة',
        estimatedWholesaleCost: 0,
        estimatedRetailPrice: 0,
        rationale: ''
      });
      setShowNewSuggestionModal(false);
    } catch (err) {
      console.error(err);
      toast.error('تعذر حفظ المقترح');
    }
  };

  const handleVoteSuggestion = async (item: ProductSuggestionItem, isUpvote: boolean) => {
    try {
      await updateDoc(doc(db, 'product_suggestions', item.id), {
        upvotes: isUpvote ? increment(1) : item.upvotes,
        downvotes: !isUpvote ? increment(1) : item.downvotes
      });
      toast.success('تم تسجيل تقييم الجدوى التجارية');
    } catch (err) {
      console.error(err);
      toast.error('تعذر تسجيل التصويت');
    }
  };

  // Actions on Hierarchical Price Update Notifications
  const handleBroadcastPriceAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPriceAlert.productName.trim() || Number(newPriceAlert.newWholesalePrice) <= 0) {
      toast.error('يرجى إدخال اسم الصنف والسعر الجديد بشكل صحيح');
      return;
    }

    const currentOwnerId = profile?.ownerId || effectiveStoreId;
    try {
      await addDoc(collection(db, 'hierarchical_price_alerts'), {
        ownerId: currentOwnerId,
        storeId: effectiveStoreId,
        supplierId: effectiveStoreId,
        supplierName: shopName,
        productName: newPriceAlert.productName.trim(),
        barcode: newPriceAlert.barcode.trim(),
        oldWholesalePrice: Number(newPriceAlert.oldWholesalePrice) || 0,
        newWholesalePrice: Number(newPriceAlert.newWholesalePrice),
        suggestedRetailPrice:
          Number(newPriceAlert.suggestedRetailPrice) ||
          Math.round(Number(newPriceAlert.newWholesalePrice) * 1.25),
        reason: newPriceAlert.reason.trim(),
        status: 'pending',
        handledByStoreIds: [],
        createdAt: new Date().toISOString()
      });

      const savedTone = (localStorage.getItem('jam_custom_alert_tone') as any) || 'emerald_chime';
      playCustomAlertTone(savedTone);
      toast.success('تم إرسال إشعار تحديث السعر الهرمي لكافة المتاجر والعملاء المرتبطين');
      setShowBroadcastPriceModal(false);
      setNewPriceAlert({
        productName: '',
        barcode: '',
        oldWholesalePrice: 0,
        newWholesalePrice: 0,
        suggestedRetailPrice: 0,
        reason: 'تحديث تسعيرة الشحنة الجديدة'
      });
    } catch (err) {
      console.error(err);
      toast.error('تعذر إرسال إشعار السعر');
    }
  };

  const handleApplyHierarchicalPriceUpdate = async (alertItem: HierarchicalPriceAlert) => {
    try {
      // Find matching product in store's inventory by barcode or name
      const invRef = collection(db, 'inventory');
      const qInv = query(invRef, where('ownerId', '==', effectiveStoreId), limit(300));
      const snap = await getDocs(qInv);

      let matchedCount = 0;
      for (const docSnap of snap.docs) {
        const data = docSnap.data() as any;
        const nameMatch =
          (data.name || '').trim().toLowerCase() === alertItem.productName.trim().toLowerCase();
        const barcodeMatch =
          alertItem.barcode &&
          (data.barcode || '').trim().toLowerCase() === alertItem.barcode.trim().toLowerCase();

        if (nameMatch || barcodeMatch) {
          const oldCost = Number(data.costPrice || data.purchasePrice || alertItem.oldWholesalePrice || 1);
          const oldSale = Number(data.salePrice || data.price || oldCost * 1.25);
          const marginRatio = oldCost > 0 && oldSale > oldCost ? oldSale / oldCost : 1.25;
          const computedRetail =
            alertItem.suggestedRetailPrice > 0
              ? alertItem.suggestedRetailPrice
              : Math.round(alertItem.newWholesalePrice * marginRatio * 100) / 100;

          await updateDoc(doc(db, 'inventory', docSnap.id), {
            costPrice: alertItem.newWholesalePrice,
            purchasePrice: alertItem.newWholesalePrice,
            weightedAverageCost: alertItem.newWholesalePrice,
            salePrice: computedRetail,
            price: computedRetail,
            lastSupplierPriceSyncAt: new Date().toISOString()
          });
          matchedCount++;
        }
      }

      const updatedHandled = Array.from(new Set([...(alertItem.handledByStoreIds || []), effectiveStoreId]));
      await updateDoc(doc(db, 'hierarchical_price_alerts', alertItem.id), {
        handledByStoreIds: updatedHandled,
        status: 'applied'
      });

      const savedTone = (localStorage.getItem('jam_custom_alert_tone') as any) || 'emerald_chime';
      playCustomAlertTone(savedTone);

      if (matchedCount > 0) {
        toast.success(
          `تم تعديل سعر الصنف (${alertItem.productName}) في مخزونك تلقائياً مع الحفاظ على هامش الربح`
        );
      } else {
        toast.success(`تم اعتماد التسعيرة الجديدة للصنف (${alertItem.productName})`);
      }
    } catch (err) {
      console.error(err);
      toast.error('حدث خطأ أثناء تحديث السعر');
    }
  };

  const handleIgnoreHierarchicalPriceUpdate = async (alertItem: HierarchicalPriceAlert) => {
    try {
      const updatedHandled = Array.from(new Set([...(alertItem.handledByStoreIds || []), effectiveStoreId]));
      await updateDoc(doc(db, 'hierarchical_price_alerts', alertItem.id), {
        handledByStoreIds: updatedHandled,
        status: 'ignored'
      });
      toast('تم تجاهل إشعار تحديث السعر مع الإبقاء على تسعيرتك الحالية');
    } catch (err) {
      console.error(err);
    }
  };

  const handleSaveTtlDays = (days: number) => {
    const valid = Math.max(1, Math.min(365, days));
    setDefaultTtlDays(valid);
    localStorage.setItem('jam_open_demand_ttl_days', String(valid));
    toast.success(`تم ضبط الحذف التلقائي للطلبات القديمة (Auto-TTL) على ${valid} يوم`);
  };

  return (
    <div className="space-y-6 text-right" dir="rtl">
      {/* Welcome & Instructional Banner/Modal on Entry */}
      {showWelcomeGuide && (
        <div className="bg-gradient-to-r from-slate-900 via-indigo-950/90 to-slate-900 border-2 border-amber-500/40 rounded-2xl p-5 shadow-2xl relative overflow-hidden">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 shrink-0 mt-0.5">
                <Crown className="w-6 h-6" />
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[11px] font-black">
                    دليل الاستخدام السريع
                  </span>
                  <h3 className="text-sm sm:text-base font-black text-white">
                    مرحباً بك في سوق الطلبات العامة وقطع الغيار والاقتراحات
                  </h3>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed max-w-4xl">
                  يمكنك من خلال هذه المنصة البحث الفوري عن قطع الغيار النادرة أو نشر طلب جديد مع{' '}
                  <strong className="text-amber-300">إرفاق صورة القطعة التالفة أو المطلوبة</strong> ليتمكن التجار والموردون من رؤيتها بدقة وتقديم عروض الأسعار في التعليقات. كما يمكنك الانتقال مباشرة إلى{' '}
                  <strong className="text-emerald-300">سوق الموردين الموحد</strong> للارتباط المباشر بتجار الجملة والمستوردين واستعراض مخازنهم الحية.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => navigate('/market')}
                className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 hover:from-amber-400 hover:to-yellow-300 text-slate-950 font-black text-xs flex items-center gap-2 shadow-lg shadow-amber-500/20 transition cursor-pointer"
              >
                <Crown className="w-4 h-4" />
                <span>الذهاب إلى سوق الموردين والارتباط</span>
                <ArrowUpRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowWelcomeGuide(false);
                  sessionStorage.setItem('jam_open_demand_welcome_dismissed', 'true');
                }}
                className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 hover:text-white font-bold text-xs flex items-center gap-1.5 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
                <span>إغلاق</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Hierarchical Price Alerts Banner (Appears immediately when pending alerts exist) */}
      {pendingPriceAlerts.length > 0 && (
        <div className="bg-amber-950/30 border border-amber-500/40 rounded-2xl p-4 shadow-lg">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400">
                <BellRing className="w-5 h-5 animate-bounce" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-amber-200">
                  إشعارات تحديث الأسعار الهرمية من الموردين ({pendingPriceAlerts.length})
                </h3>
                <p className="text-xs text-amber-300/80">
                  قام المورد بتحديث تكلفة الجملة للأصناف التالية؛ يمكنك اعتماد التعديل التلقائي في مخزونك أو التجاهل:
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {pendingPriceAlerts.slice(0, 4).map((alertItem) => (
              <div
                key={alertItem.id}
                className="bg-slate-950/90 border border-amber-500/30 rounded-xl p-3.5 flex flex-col justify-between gap-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[11px] text-amber-400 font-semibold block">
                      المورد: {alertItem.supplierName}
                    </span>
                    <h4 className="text-sm font-bold text-white mt-0.5">{alertItem.productName}</h4>
                    {alertItem.reason && (
                      <p className="text-xs text-slate-400 mt-0.5">{alertItem.reason}</p>
                    )}
                  </div>
                  <div className="text-left font-mono tabular-nums">
                    <div className="text-xs text-slate-400 line-through">
                      سابقاً: {alertItem.oldWholesalePrice.toLocaleString()}
                    </div>
                    <div className="text-sm font-bold text-emerald-400">
                      الجديد: {alertItem.newWholesalePrice.toLocaleString()}
                    </div>
                    <div className="text-[11px] text-amber-300">
                      بيع مقترح: {alertItem.suggestedRetailPrice.toLocaleString()}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800/80">
                  <button
                    type="button"
                    onClick={() => handleApplyHierarchicalPriceUpdate(alertItem)}
                    className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-slate-950 font-bold text-xs flex items-center gap-1.5 transition"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    تعديل السعر
                  </button>
                  <button
                    type="button"
                    onClick={() => handleIgnoreHierarchicalPriceUpdate(alertItem)}
                    className="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-xs flex items-center gap-1.5 transition"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    تجاهل
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Header & Top Navigation Switcher */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 shadow-xl">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400">
              <Globe className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                سوق الطلبات العامة وقطع الغيار وصندوق الاقتراحات
              </h2>
              <p className="text-xs text-slate-400">
                منصة تشاركية مفتوحة لجميع التجار لطلب قطع الغيار الدقيقة مع الصور، تسعير العروض، وتحديث الأسعار الهرمي
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!showWelcomeGuide && (
              <button
                type="button"
                onClick={() => setShowWelcomeGuide(true)}
                className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-500/30 font-bold text-xs flex items-center gap-1.5 transition cursor-pointer"
                title="إظهار إرشادات السوق والربط مع الموردين"
              >
                <HelpCircle className="w-4 h-4" />
                إرشادات السوق والربط
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowNewDemandModal(true)}
              className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 shadow-lg shadow-amber-500/10 transition"
            >
              <Plus className="w-4 h-4" />
              نشر طلب قطعة غيار / بضاعة
            </button>

            <button
              type="button"
              onClick={() => setShowNewSuggestionModal(true)}
              className="px-3.5 py-2 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/30 font-semibold text-xs flex items-center gap-1.5 transition"
            >
              <Sparkles className="w-4 h-4" />
              اقتراح منتج جديد
            </button>

            <button
              type="button"
              onClick={() => setShowBroadcastPriceModal(true)}
              className="px-3.5 py-2 rounded-xl bg-sky-600/20 hover:bg-sky-600/30 text-sky-300 border border-sky-500/30 font-semibold text-xs flex items-center gap-1.5 transition"
            >
              <BellRing className="w-4 h-4" />
              بث إشعار سعر للمتاجر
            </button>
          </div>
        </div>

        {/* Sub-navigation Tabs + Keyboard Hint */}
        <div className="flex flex-wrap items-center justify-between gap-4 pt-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveSection('demands')}
              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition ${
                activeSection === 'demands'
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-slate-950 text-slate-300 hover:bg-slate-800 border border-slate-800'
              }`}
            >
              <Layers className="w-4 h-4" />
              سوق الطلبات وقطع الغيار ({filteredDemands.length})
            </button>

            <button
              type="button"
              onClick={() => setActiveSection('suggestions')}
              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition ${
                activeSection === 'suggestions'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-slate-950 text-slate-300 hover:bg-slate-800 border border-slate-800'
              }`}
            >
              <TrendingUp className="w-4 h-4" />
              صندوق اقتراحات المنتجات والجدوى ({suggestions.length})
            </button>

            <button
              type="button"
              onClick={() => setActiveSection('price_alerts')}
              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition ${
                activeSection === 'price_alerts'
                  ? 'bg-sky-500 text-slate-950'
                  : 'bg-slate-950 text-slate-300 hover:bg-slate-800 border border-slate-800'
              }`}
            >
              <BellRing className="w-4 h-4" />
              سجل تحديثات الأسعار الهرمية ({priceAlerts.length})
            </button>
          </div>

          <div className="flex items-center gap-3 text-[11px] text-slate-400">
            <span className="flex items-center gap-1 bg-slate-950 border border-slate-800 px-2.5 py-1 rounded-lg">
              <Keyboard className="w-3.5 h-3.5 text-amber-400" />
              اختصارات الكيبورد (EXE / iPad): الأسهم للتنقل • Enter للتعليق • Esc للإغلاق
            </span>
          </div>
        </div>
      </div>

      {/* SECTION 1: OPEN DEMANDS & SPARE PARTS MARKETPLACE */}
      {activeSection === 'demands' && (
        <div className="space-y-4">
          {/* Categories + Time Filter Engine + Comment Quick Search Bar */}
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 space-y-4">
            {/* Granular Categories Bar */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {DEMAND_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition ${
                    selectedCategory === cat.id
                      ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                      : 'bg-slate-950 text-slate-400 hover:text-slate-200 border border-slate-800'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            {/* Search + Quick Comment Search Button + Time Filter Engine + Auto-TTL Config */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
              {/* Main Demand Search */}
              <div className="md:col-span-4 relative">
                <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={demandSearch}
                  onChange={(e) => setDemandSearch(e.target.value)}
                  placeholder="ابحث باسم القطعة، رقم البورد (Part No)، أو المتجر..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl pr-9 pl-3 py-2 text-xs text-white focus:border-amber-500 focus:outline-none"
                />
              </div>

              {/* Quick Comment Search Toggle & Input */}
              <div className="md:col-span-3 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowCommentSearchInput((prev) => !prev);
                    setTimeout(() => commentSearchInputRef.current?.focus(), 60);
                  }}
                  className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 border whitespace-nowrap transition ${
                    showCommentSearchInput || commentSearch
                      ? 'bg-amber-500/20 border-amber-500/40 text-amber-300'
                      : 'bg-slate-950 border-slate-800 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  بحث في التعليقات
                </button>
                {(showCommentSearchInput || commentSearch) && (
                  <input
                    ref={commentSearchInputRef}
                    type="text"
                    value={commentSearch}
                    onChange={(e) => setCommentSearch(e.target.value)}
                    placeholder="كلمة داخل التعليقات..."
                    className="w-full bg-slate-950 border border-amber-500/40 rounded-xl px-3 py-2 text-xs text-white focus:outline-none"
                  />
                )}
              </div>

              {/* Comprehensive Time Filter Engine */}
              <div className="md:col-span-3 flex items-center gap-1.5 bg-slate-950 border border-slate-800 rounded-xl p-1">
                <Filter className="w-3.5 h-3.5 text-slate-400 mr-1.5" />
                {(
                  [
                    { id: 'all', label: 'الكل' },
                    { id: 'today', label: 'اليوم' },
                    { id: 'week', label: 'الأسبوع' },
                    { id: 'month', label: 'الشهر' },
                    { id: 'exact_date', label: 'يوم محدد' }
                  ] as { id: TimeFilterOption; label: string }[]
                ).map((tf) => (
                  <button
                    key={tf.id}
                    type="button"
                    onClick={() => setTimeFilter(tf.id)}
                    className={`px-2 py-1 rounded-lg text-[11px] font-semibold transition ${
                      timeFilter === tf.id
                        ? 'bg-amber-500 text-slate-950'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {tf.label}
                  </button>
                ))}
              </div>

              {/* Auto-TTL Settings Pill */}
              <div className="md:col-span-2 flex items-center justify-end gap-1.5">
                {timeFilter === 'exact_date' ? (
                  <div className="flex items-center gap-1 bg-slate-950 border border-amber-500/40 rounded-xl px-2 py-1 w-full">
                    <Calendar className="w-3.5 h-3.5 text-amber-400" />
                    <input
                      type="date"
                      value={exactDateFilter}
                      onChange={(e) => setExactDateFilter(e.target.value)}
                      className="bg-transparent text-xs text-white font-mono focus:outline-none w-full"
                    />
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1.5 text-[11px] text-slate-400 w-full justify-between">
                    <span className="flex items-center gap-1 truncate" title="حذف تلقائي للطلبات القديمة لحماية حجم قاعدة البيانات">
                      <Clock className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      Auto-TTL:
                    </span>
                    <select
                      value={defaultTtlDays}
                      onChange={(e) => handleSaveTtlDays(Number(e.target.value))}
                      className="bg-slate-900 text-white font-mono text-[11px] rounded px-1 py-0.5 border border-slate-700 focus:outline-none"
                    >
                      <option value={7}>7 أيام</option>
                      <option value={14}>14 يوم</option>
                      <option value={30}>30 يوم</option>
                      <option value={60}>60 يوم</option>
                      <option value={90}>90 يوم</option>
                    </select>
                  </div>
                )}
              </div>
            </div>

            {purgedExpiredCount > 0 && (
              <div className="text-[11px] text-emerald-400 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5" />
                تم تنظيف وأرشفة {purgedExpiredCount} طلب منتهي الصلاحية تلقائياً لحماية سرعة وحجم قاعدة البيانات.
              </div>
            )}
          </div>

          {/* Demands List */}
          {filteredDemands.length === 0 ? (
            <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-10 text-center space-y-3">
              <Globe className="w-10 h-10 text-slate-500 mx-auto" />
              <h3 className="text-sm font-bold text-slate-300">
                لا توجد طلبات مطابقة للفلتر الحالي في سوق الطلبات العامة وقطع الغيار
              </h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                يمكنك نشر طلب قطعة غيار نادرة أو شاشة أو آيسي ليظهر فوراً لجميع التجار والموردين مع إمكانية التعليق والتسعير المباشر.
              </p>
              <button
                type="button"
                onClick={() => setShowNewDemandModal(true)}
                className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                إضافة أول طلب في هذا القسم
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4">
              {filteredDemands.map((demand, idx) => {
                const isFocused = idx === focusedIndex;
                const isCommentOpen = activeCommentDemandId === demand.id || Boolean(commentSearch.trim());
                const categoryObj = DEMAND_CATEGORIES.find((c) => c.id === demand.category);

                return (
                  <div
                    key={demand.id}
                    onClick={() => setFocusedIndex(idx)}
                    className={`bg-slate-900/90 border rounded-2xl p-4 transition ${
                      isFocused
                        ? 'border-amber-500/60 ring-1 ring-amber-500/20'
                        : 'border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      {/* Left/Right Main Info + Attached Image Thumbnail */}
                      <div className="flex items-start gap-3.5">
                        {demand.imageUrl && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setPreviewImageModalUrl(demand.imageUrl || null);
                            }}
                            className="relative w-16 h-16 sm:w-20 sm:h-20 rounded-xl overflow-hidden border-2 border-amber-500/40 bg-slate-950 shrink-0 group cursor-pointer shadow-md"
                            title="اضغط لتكبير ومعاينة صورة القطعة المطلوبة"
                          >
                            <img
                              src={demand.imageUrl}
                              alt={demand.title}
                              className="w-full h-full object-cover group-hover:scale-110 transition-transform"
                            />
                            <span className="absolute bottom-0 inset-x-0 bg-black/70 text-[9px] text-amber-300 font-bold py-0.5 text-center">
                              معاينة
                            </span>
                          </button>
                        )}

                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="px-2.5 py-0.5 rounded-md bg-slate-800 text-amber-300 text-[11px] font-semibold">
                              {categoryObj?.label || 'قطع غيار'}
                            </span>
                            {demand.partNumber && (
                              <span className="px-2 py-0.5 rounded-md bg-slate-950 border border-slate-800 text-slate-300 font-mono text-[11px]">
                                PN: {demand.partNumber}
                              </span>
                            )}
                            <span
                              className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                                demand.urgency === 'critical'
                                  ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                                  : demand.urgency === 'urgent'
                                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                                  : 'bg-slate-800 text-slate-400'
                              }`}
                            >
                              {demand.urgency === 'critical'
                                ? 'حرج / عاجل جداً'
                                : demand.urgency === 'urgent'
                                ? 'مطلوب قريباً'
                                : 'اعتيادي'}
                            </span>
                            <span className="text-[11px] text-slate-400">
                              بواسطة: <strong className="text-slate-200">{demand.creatorShopName}</strong>
                            </span>
                            <span className="text-[11px] text-slate-500 font-mono">
                              {new Date(demand.createdAt).toLocaleDateString('ar-EG')}
                            </span>
                          </div>

                          <h3 className="text-base font-bold text-white">{demand.title}</h3>
                          {demand.notes && <p className="text-xs text-slate-400">{demand.notes}</p>}
                        </div>
                      </div>

                      {/* Live Interaction Statistics Counter + Key Metrics */}
                      <div className="flex flex-wrap items-center gap-3">
                        <div className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-center min-w-[90px]">
                          <span className="text-[10px] text-slate-400 block">الكمية المطلوبة</span>
                          <span className="text-sm font-bold text-amber-400 font-mono tabular-nums">
                            {demand.requestedQty}
                          </span>
                        </div>

                        {demand.targetPrice ? (
                          <div className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-center min-w-[90px]">
                            <span className="text-[10px] text-slate-400 block">السعر المستهدف</span>
                            <span className="text-sm font-bold text-emerald-400 font-mono tabular-nums">
                              {demand.targetPrice.toLocaleString()}
                            </span>
                          </div>
                        ) : null}

                        {/* Interaction Counter Strip */}
                        <div
                          className="bg-slate-950/90 border border-slate-800 rounded-xl px-3 py-2 flex items-center gap-3 text-xs font-mono tabular-nums"
                          title="عداد إحصائيات التفاعل الحي على الطلب"
                        >
                          <span className="flex items-center gap-1 text-slate-400" title="المشاهدات والتفاعلات">
                            <Eye className="w-3.5 h-3.5 text-sky-400" />
                            {demand.stats.viewsCount}
                          </span>
                          <span className="flex items-center gap-1 text-slate-300" title="عدد التعليقات والعروض">
                            <MessageSquare className="w-3.5 h-3.5 text-amber-400" />
                            {demand.comments.length}
                          </span>
                          <span className="flex items-center gap-1 text-slate-300" title="مرات دعم وإضافة الكمية">
                            <PackagePlus className="w-3.5 h-3.5 text-emerald-400" />
                            {demand.stats.addedQtyCount}
                          </span>
                          <span className="flex items-center gap-1 text-slate-300" title="مرات النقل إلى طلبيات الاستيراد">
                            <ArrowUpRight className="w-3.5 h-3.5 text-purple-400" />
                            {demand.stats.movedToImportCount}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Interactive Action Bar: Delete, Comment, Add Quantity, Move to My Import Orders */}
                    <div className="flex flex-wrap items-center justify-between gap-2 mt-4 pt-3 border-t border-slate-800/80">
                      <div className="flex flex-wrap items-center gap-2">
                        {/* 1. Comment Button */}
                        <button
                          type="button"
                          onClick={() =>
                            setActiveCommentDemandId((prev) => (prev === demand.id ? null : demand.id))
                          }
                          className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition"
                        >
                          <MessageSquare className="w-3.5 h-3.5 text-amber-400" />
                          تعليق ({demand.comments.length})
                        </button>

                        {/* 2. Add Quantity Button */}
                        <button
                          type="button"
                          onClick={() => handleAddQuantityToDemand(demand, 1)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/30 text-emerald-300 text-xs font-semibold flex items-center gap-1.5 transition"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          إضافة كمية (+1)
                        </button>

                        {/* 3. Move to My Import Orders Button */}
                        <button
                          type="button"
                          onClick={() => handleMoveToMyImportOrders(demand)}
                          className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 text-xs font-bold flex items-center gap-1.5 transition"
                        >
                          <ArrowUpRight className="w-3.5 h-3.5" />
                          نقل إلى "طلبياتي للاستيراد"
                        </button>
                      </div>

                      {/* 4. Delete Button */}
                      <button
                        type="button"
                        onClick={() => handleDeleteDemand(demand)}
                        className="px-3 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 text-xs font-semibold flex items-center gap-1.5 transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        حذف
                      </button>
                    </div>

                    {/* Comments Thread & Quick Comment Input */}
                    {isCommentOpen && (
                      <div className="mt-3 pt-3 border-t border-slate-800/80 bg-slate-950/70 rounded-xl p-3 space-y-3">
                        {demand.comments.length === 0 ? (
                          <p className="text-xs text-slate-500">
                            لا توجد تعليقات أو عروض أسعار حتى الآن. كن أول من يضيف عرضاً أو تعليقاً!
                          </p>
                        ) : (
                          <div className="space-y-2 max-h-48 overflow-y-auto pl-1">
                            {demand.comments.map((cmt) => {
                              const isHighlighted =
                                commentSearch.trim() &&
                                (cmt.text.toLowerCase().includes(commentSearch.trim().toLowerCase()) ||
                                  cmt.authorShop.toLowerCase().includes(commentSearch.trim().toLowerCase()));
                              return (
                                <div
                                  key={cmt.id}
                                  className={`p-2.5 rounded-lg border text-xs flex items-start justify-between gap-2 ${
                                    isHighlighted
                                      ? 'bg-amber-500/15 border-amber-500/50'
                                      : 'bg-slate-900 border-slate-800'
                                  }`}
                                >
                                  <div className="flex items-start gap-2.5">
                                    {cmt.imageUrl && (
                                      <button
                                        type="button"
                                        onClick={() => setPreviewImageModalUrl(cmt.imageUrl || null)}
                                        className="w-11 h-11 rounded-lg overflow-hidden border border-amber-500/40 bg-slate-950 shrink-0 cursor-pointer"
                                        title="معاينة الصورة المرفقة في التعليق"
                                      >
                                        <img
                                          src={cmt.imageUrl}
                                          alt="مرفق تعليق"
                                          className="w-full h-full object-cover"
                                        />
                                      </button>
                                    )}
                                    <div>
                                      <span className="font-bold text-amber-300">{cmt.authorShop}</span>
                                      <span className="text-slate-500 mx-1.5">•</span>
                                      <span className="text-slate-200">{cmt.text}</span>
                                    </div>
                                  </div>
                                  {cmt.offeredPrice ? (
                                    <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-mono font-bold whitespace-nowrap">
                                      عرض سعر: {cmt.offeredPrice.toLocaleString()}
                                    </span>
                                  ) : null}
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {commentDraftImage && (
                          <div className="flex items-center gap-2 bg-slate-900/90 border border-amber-500/30 rounded-lg p-2">
                            <img
                              src={commentDraftImage}
                              alt="معاينة المرفق"
                              className="w-10 h-10 rounded-md object-cover border border-slate-700"
                            />
                            <span className="text-[11px] text-amber-300 flex-1">تم إرفاق صورة للعرض / القطعة</span>
                            <button
                              type="button"
                              onClick={() => setCommentDraftImage('')}
                              className="p-1 text-rose-400 hover:text-rose-300 text-xs"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}

                        <div className="flex flex-col sm:flex-row items-center gap-2">
                          <input
                            type="text"
                            value={commentDraftText}
                            onChange={(e) => setCommentDraftText(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleAddComment(demand);
                              }
                            }}
                            placeholder="اكتب تعليقاً، حالة التوفر، أو تفاصيل القطعة..."
                            className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white focus:border-amber-500 focus:outline-none"
                          />
                          <input
                            type="number"
                            value={commentDraftPrice}
                            onChange={(e) => setCommentDraftPrice(e.target.value)}
                            placeholder="سعر مقترح (اختياري)"
                            className="w-full sm:w-36 bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white font-mono focus:border-amber-500 focus:outline-none"
                          />
                          <label
                            className="w-full sm:w-auto px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-amber-300 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer shrink-0 transition"
                            title="إرفاق صورة للقطعة المتوفرة"
                          >
                            <ImageIcon className="w-3.5 h-3.5" />
                            <span>إرفاق صورة</span>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={async (e) => {
                                const file = e.target.files?.[0];
                                if (!file) return;
                                try {
                                  const dataUrl = await compressImageFileToDataUrl(file);
                                  setCommentDraftImage(dataUrl);
                                } catch (err) {
                                  console.error(err);
                                }
                              }}
                            />
                          </label>
                          <button
                            type="button"
                            onClick={() => handleAddComment(demand)}
                            className="w-full sm:w-auto px-4 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-1 shrink-0"
                          >
                            <Send className="w-3.5 h-3.5" />
                            إرسال
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SECTION 2: PRODUCT SUGGESTIONS BOX & COMMERCIAL FEASIBILITY SCORE (%) */}
      {activeSection === 'suggestions' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {suggestions.length === 0 ? (
            <div className="md:col-span-2 bg-slate-900/60 border border-slate-800 rounded-2xl p-10 text-center space-y-3">
              <Sparkles className="w-10 h-10 text-emerald-400 mx-auto" />
              <h3 className="text-sm font-bold text-white">صندوق اقتراحات المنتجات وتقييم الجدوى</h3>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                اقترح منتجات جديدة أو قطع غيار للاستيراد المشترك، وصوّت على مقترحات التجار لحساب نسبة الجدوى والاهتمام التجاري (%) تلقائياً.
              </p>
              <button
                type="button"
                onClick={() => setShowNewSuggestionModal(true)}
                className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                إضافة مقترح منتج جديد
              </button>
            </div>
          ) : (
            suggestions.map((item) => {
              const totalVotes = Math.max(1, item.upvotes + item.downvotes);
              const feasibilityPercent = Math.round((item.upvotes / totalVotes) * 100);
              const profitMarginPercent =
                item.estimatedWholesaleCost > 0
                  ? Math.round(
                      ((item.estimatedRetailPrice - item.estimatedWholesaleCost) /
                        item.estimatedWholesaleCost) *
                        100
                    )
                  : 25;

              return (
                <div
                  key={item.id}
                  className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2.5 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 text-[11px] font-semibold">
                        {item.category}
                      </span>
                      <span className="text-[11px] text-slate-400">مقترح من: {item.creatorShop}</span>
                    </div>

                    <h3 className="text-base font-bold text-white">{item.productName}</h3>
                    {item.rationale && <p className="text-xs text-slate-400">{item.rationale}</p>}

                    {/* Commercial Feasibility & Interest Progress Bar */}
                    <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-300 font-semibold">نسبة الجدوى والاهتمام التجاري:</span>
                        <span
                          className={`font-mono font-bold tabular-nums text-sm ${
                            feasibilityPercent >= 70
                              ? 'text-emerald-400'
                              : feasibilityPercent >= 40
                              ? 'text-amber-400'
                              : 'text-rose-400'
                          }`}
                        >
                          {feasibilityPercent}%
                        </span>
                      </div>
                      <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                        <div
                          className={`h-full transition-all ${
                            feasibilityPercent >= 70
                              ? 'bg-emerald-500'
                              : feasibilityPercent >= 40
                              ? 'bg-amber-500'
                              : 'bg-rose-500'
                          }`}
                          style={{ width: `${feasibilityPercent}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono tabular-nums pt-1">
                        <span>تكلفة متوقعة: {item.estimatedWholesaleCost.toLocaleString()}</span>
                        <span>بيع متوقع: {item.estimatedRetailPrice.toLocaleString()}</span>
                        <span className="text-emerald-400">هامش ربح: +{profitMarginPercent}%</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-800">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleVoteSuggestion(item, true)}
                        className="px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 text-xs font-bold flex items-center gap-1.5 transition"
                      >
                        <ThumbsUp className="w-3.5 h-3.5" />
                        مجدٍ تجارياً ({item.upvotes})
                      </button>
                      <button
                        type="button"
                        onClick={() => handleVoteSuggestion(item, false)}
                        className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold flex items-center gap-1.5 transition"
                      >
                        <ThumbsDown className="w-3.5 h-3.5" />
                        ضعيف الطلب ({item.downvotes})
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* SECTION 3: HIERARCHICAL PRICE ALERTS LOG */}
      {activeSection === 'price_alerts' && (
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white">
              سجل إشعارات تحديث الأسعار الهرمية بين الموردين والعملاء
            </h3>
            <button
              type="button"
              onClick={() => setShowBroadcastPriceModal(true)}
              className="px-3 py-1.5 rounded-lg bg-sky-500 text-slate-950 font-bold text-xs flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              إرسال تحديث سعر جديد
            </button>
          </div>

          {priceAlerts.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">
              لا توجد إشعارات تحديث أسعار مسجلة حالياً.
            </p>
          ) : (
            <div className="space-y-2.5">
              {priceAlerts.map((alertItem) => {
                const isHandled = (alertItem.handledByStoreIds || []).includes(effectiveStoreId);
                return (
                  <div
                    key={alertItem.id}
                    className="bg-slate-950 border border-slate-800 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-white">{alertItem.productName}</span>
                        <span className="text-[11px] text-sky-400">({alertItem.supplierName})</span>
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5">
                        السعر السابق:{' '}
                        <span className="font-mono">{alertItem.oldWholesalePrice.toLocaleString()}</span> ← السعر
                        الجديد:{' '}
                        <span className="font-mono font-bold text-emerald-400">
                          {alertItem.newWholesalePrice.toLocaleString()}
                        </span>{' '}
                        (بيع مقترح:{' '}
                        <span className="font-mono text-amber-300">
                          {alertItem.suggestedRetailPrice.toLocaleString()}
                        </span>
                        )
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      {isHandled ? (
                        <span className="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-400 text-xs">
                          تمت المعالجة
                        </span>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => handleApplyHierarchicalPriceUpdate(alertItem)}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-slate-950 font-bold text-xs flex items-center gap-1"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            تعديل السعر
                          </button>
                          <button
                            type="button"
                            onClick={() => handleIgnoreHierarchicalPriceUpdate(alertItem)}
                            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold"
                          >
                            تجاهل
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* MODAL 1: NEW DEMAND / SPARE PART REQUEST */}
      {showNewDemandModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-base font-bold text-white">نشر طلب جديد في سوق الطلبات وقطع الغيار</h3>
              <button
                type="button"
                onClick={() => setShowNewDemandModal(false)}
                className="text-slate-400 hover:text-white text-xs"
              >
                إغلاق (Esc)
              </button>
            </div>

            <form onSubmit={handleCreateDemand} className="space-y-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1">اسم القطعة أو البضاعة المطلوبة *</label>
                <input
                  type="text"
                  required
                  value={newDemand.title}
                  onChange={(e) => setNewDemand({ ...newDemand, title: e.target.value })}
                  placeholder="مثال: آيسي شحن iPhone 14 Pro Max أو شاشة وكالة..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">القسم الدقيق</label>
                  <select
                    value={newDemand.category}
                    onChange={(e) =>
                      setNewDemand({ ...newDemand, category: e.target.value as OpenMarketDemand['category'] })
                    }
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                  >
                    {DEMAND_CATEGORIES.filter((c) => c.id !== 'all').map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">رقم القطعة (Part Number)</label>
                  <input
                    type="text"
                    value={newDemand.partNumber}
                    onChange={(e) => setNewDemand({ ...newDemand, partNumber: e.target.value })}
                    placeholder="اختياري: SN2611A0..."
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">الكمية المطلوبة</label>
                  <input
                    type="number"
                    min={1}
                    value={newDemand.requestedQty}
                    onChange={(e) => setNewDemand({ ...newDemand, requestedQty: Number(e.target.value) })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">السعر المستهدف</label>
                  <input
                    type="number"
                    min={0}
                    value={newDemand.targetPrice}
                    onChange={(e) => setNewDemand({ ...newDemand, targetPrice: Number(e.target.value) })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">الأولوية</label>
                  <select
                    value={newDemand.urgency}
                    onChange={(e) =>
                      setNewDemand({ ...newDemand, urgency: e.target.value as OpenMarketDemand['urgency'] })
                    }
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                  >
                    <option value="normal">اعتيادي</option>
                    <option value="urgent">مطلوب قريباً</option>
                    <option value="critical">عاجل جداً</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1">ملاحظات المواصفات والجودة</label>
                <textarea
                  rows={2}
                  value={newDemand.notes}
                  onChange={(e) => setNewDemand({ ...newDemand, notes: e.target.value })}
                  placeholder="تفاصيل إضافية حول حالة القطعة المطلوبة (أصلي، خلع، جديد)..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>

              {/* Image Upload / URL with Thumbnail Preview */}
              <div className="space-y-2 bg-slate-950/90 border border-slate-800 rounded-xl p-3">
                <label className="block text-xs font-bold text-amber-300">
                  إرفاق صورة للطلب أو القطعة التالفة (اختياري - يساعد التجار على مطابقة القطعة)
                </label>
                <div className="flex flex-col sm:flex-row items-center gap-2">
                  <label className="w-full sm:w-auto px-3.5 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer shrink-0 transition">
                    <Upload className="w-3.5 h-3.5" />
                    <span>رفع صورة من الجهاز / الكاميرا</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        try {
                          const dataUrl = await compressImageFileToDataUrl(file);
                          setNewDemand((prev) => ({ ...prev, imageUrl: dataUrl }));
                        } catch (err) {
                          console.error(err);
                        }
                      }}
                    />
                  </label>
                  <input
                    type="text"
                    value={newDemand.imageUrl.startsWith('data:') ? '' : newDemand.imageUrl}
                    onChange={(e) => setNewDemand({ ...newDemand, imageUrl: e.target.value })}
                    placeholder="أو الصق رابط صورة مباشر (URL)..."
                    className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                  />
                </div>
                {newDemand.imageUrl && (
                  <div className="flex items-center justify-between bg-slate-900 border border-amber-500/30 rounded-xl p-2 mt-2">
                    <div className="flex items-center gap-2.5">
                      <img
                        src={newDemand.imageUrl}
                        alt="معاينة صورة القطعة"
                        className="w-12 h-12 rounded-lg object-cover border border-amber-500/40"
                      />
                      <span className="text-xs text-emerald-400 font-semibold">
                        تم تجهيز معاينة الصورة للطلب ✓
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setNewDemand({ ...newDemand, imageUrl: '' })}
                      className="px-2.5 py-1 rounded-lg bg-rose-500/15 text-rose-300 text-xs font-bold hover:bg-rose-500/25"
                    >
                      إزالة
                    </button>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewDemandModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-semibold"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold"
                >
                  نشر في السوق العام
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Lightbox Image Preview Modal */}
      {previewImageModalUrl && (
        <div
          onClick={() => setPreviewImageModalUrl(null)}
          className="fixed inset-0 z-[70] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-slate-900 border border-slate-700 rounded-2xl max-w-2xl w-full p-4 space-y-3"
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <h4 className="text-sm font-bold text-amber-300">معاينة صورة القطعة / المنتج</h4>
              <button
                type="button"
                onClick={() => setPreviewImageModalUrl(null)}
                className="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold"
              >
                إغلاق
              </button>
            </div>
            <div className="flex items-center justify-center bg-slate-950 rounded-xl p-2 max-h-[75vh] overflow-hidden">
              <img
                src={previewImageModalUrl}
                alt="معاينة مكبرة"
                className="max-h-[70vh] w-auto object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: NEW PRODUCT SUGGESTION */}
      {showNewSuggestionModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-base font-bold text-white">إضافة مقترح إلى صندوق اقتراحات المنتجات</h3>
              <button
                type="button"
                onClick={() => setShowNewSuggestionModal(false)}
                className="text-slate-400 hover:text-white text-xs"
              >
                إغلاق (Esc)
              </button>
            </div>

            <form onSubmit={handleCreateSuggestion} className="space-y-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1">اسم المنتج المقترح *</label>
                <input
                  type="text"
                  required
                  value={newSuggestion.productName}
                  onChange={(e) => setNewSuggestion({ ...newSuggestion, productName: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">التكلفة المتوقعة للجملة</label>
                  <input
                    type="number"
                    value={newSuggestion.estimatedWholesaleCost}
                    onChange={(e) =>
                      setNewSuggestion({ ...newSuggestion, estimatedWholesaleCost: Number(e.target.value) })
                    }
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">سعر البيع المتوقع للمستهلك</label>
                  <input
                    type="number"
                    value={newSuggestion.estimatedRetailPrice}
                    onChange={(e) =>
                      setNewSuggestion({ ...newSuggestion, estimatedRetailPrice: Number(e.target.value) })
                    }
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">مبررات الجدوى التجارية والطلب في السوق</label>
                <textarea
                  rows={2}
                  value={newSuggestion.rationale}
                  onChange={(e) => setNewSuggestion({ ...newSuggestion, rationale: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewSuggestionModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-semibold"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold"
                >
                  طرح للتصويت وتقييم الجدوى
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: BROADCAST HIERARCHICAL PRICE UPDATE */}
      {showBroadcastPriceModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-base font-bold text-white">
                بث إشعار تحديث سعر هرمي للمتاجر والعملاء المرتبطين
              </h3>
              <button
                type="button"
                onClick={() => setShowBroadcastPriceModal(false)}
                className="text-slate-400 hover:text-white text-xs"
              >
                إغلاق (Esc)
              </button>
            </div>

            <form onSubmit={handleBroadcastPriceAlert} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">اسم الصنف *</label>
                  <input
                    type="text"
                    required
                    value={newPriceAlert.productName}
                    onChange={(e) => setNewPriceAlert({ ...newPriceAlert, productName: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">الباركود (اختياري)</label>
                  <input
                    type="text"
                    value={newPriceAlert.barcode}
                    onChange={(e) => setNewPriceAlert({ ...newPriceAlert, barcode: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">سعر الجملة السابق</label>
                  <input
                    type="number"
                    value={newPriceAlert.oldWholesalePrice}
                    onChange={(e) =>
                      setNewPriceAlert({ ...newPriceAlert, oldWholesalePrice: Number(e.target.value) })
                    }
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">سعر الجملة الجديد *</label>
                  <input
                    type="number"
                    required
                    value={newPriceAlert.newWholesalePrice}
                    onChange={(e) =>
                      setNewPriceAlert({ ...newPriceAlert, newWholesalePrice: Number(e.target.value) })
                    }
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">سعر البيع المقترح</label>
                  <input
                    type="number"
                    value={newPriceAlert.suggestedRetailPrice}
                    onChange={(e) =>
                      setNewPriceAlert({ ...newPriceAlert, suggestedRetailPrice: Number(e.target.value) })
                    }
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1">سبب التحديث</label>
                <input
                  type="text"
                  value={newPriceAlert.reason}
                  onChange={(e) => setNewPriceAlert({ ...newPriceAlert, reason: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowBroadcastPriceModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-semibold"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold"
                >
                  إرسال الإشعار الهرمي للعملاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

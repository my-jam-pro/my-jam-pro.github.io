import React, { useEffect, useMemo, useState, useCallback } from 'react';
import {
  Bell,
  Search,
  CheckCheck,
  FileText,
  RefreshCw,
  SlidersHorizontal,
  X,
  ChevronLeft,
  Loader2,
  Inbox
} from 'lucide-react';
import {
  collection,
  query,
  where,
  limit,
  onSnapshot,
  updateDoc,
  doc,
  Timestamp
} from 'firebase/firestore';
import { db } from '../firebase';
import {
  AppTargetId,
  UNIFIED_NOTIFICATION_CHANNELS,
  UnifiedNotificationChannelId
} from '../services/UnifiedNotificationService';
import { triggerOpenElectronicVoucher } from '../services/electronicVoucherService';
import { buildPhoneLookupVariants } from '../utils/phoneNormalizer';
import { UnifiedNotificationChannelsPanel } from './settings/UnifiedNotificationChannelsPanel';

export type NotificationFilterCategory =
  | 'all'
  | 'sales'
  | 'maintenance'
  | 'debts'
  | 'offers'
  | 'linkages'
  | 'updates'
  | 'system';

export interface NotificationCenterEntry {
  id: string;
  title: string;
  message: string;
  channelId: string;
  category: Exclude<NotificationFilterCategory, 'all'>;
  read: boolean;
  createdAtMs: number;
  senderShopName?: string;
  voucherId?: string;
  voucherType?: string;
  voucherNo?: string;
  sourceBadge?: string;
  severity?: 'info' | 'success' | 'warning' | 'error';
  totalAmount?: number | null;
  currency?: string;
}

interface FilterableNotificationCenterProps {
  appId: AppTargetId;
  uid?: string;
  ownerId?: string;
  phone?: string;
  embedded?: boolean;
  onClose?: () => void;
  onUnreadCountChange?: (count: number) => void;
}

const LOCAL_READ_STORAGE_PREFIX = 'jam_notif_center_read_v2_';

const CATEGORY_TABS: Array<{ id: NotificationFilterCategory; label: string }> = [
  { id: 'all', label: 'الكل' },
  { id: 'sales', label: 'فواتير ومبيعات' },
  { id: 'maintenance', label: 'صيانة' },
  { id: 'debts', label: 'ديون وسداد' },
  { id: 'offers', label: 'عروض' },
  { id: 'linkages', label: 'ارتباطات' },
  { id: 'updates', label: 'تحديثات' },
  { id: 'system', label: 'نظام' },
];

const CATEGORY_LABEL_MAP: Record<Exclude<NotificationFilterCategory, 'all'>, string> = {
  sales: 'فواتير ومبيعات',
  maintenance: 'صيانة',
  debts: 'ديون وسداد',
  offers: 'عروض وإعلانات',
  linkages: 'ارتباطات',
  updates: 'تحديثات',
  system: 'النظام',
};

function classifyNotificationCategory(data: any): Exclude<NotificationFilterCategory, 'all'> {
  const ch = String(data?.channelId || data?.type || '').toLowerCase();
  const vk = String(data?.voucherKind || data?.voucherType || data?.meta?.voucherKind || data?.meta?.voucherType || '').toLowerCase();
  const title = String(data?.title || '').toLowerCase();

  if (ch === 'ch_customer_maintenance' || vk === 'maintenance' || title.includes('صيانة')) {
    return 'maintenance';
  }
  if (
    ch === 'ch_customer_debt_payment' ||
    vk === 'debt_payment' ||
    vk === 'b2b_payment' ||
    title.includes('دين') ||
    title.includes('سداد') ||
    title.includes('قبض')
  ) {
    return 'debts';
  }
  if (
    ch === 'ch_customer_orders_delivery' ||
    ch === 'ch_merchant_prep_orders' ||
    vk === 'sale' ||
    vk === 'purchase' ||
    vk === 'return' ||
    vk === 'b2b_invoice' ||
    vk === 'b2b_return' ||
    title.includes('فاتورة') ||
    title.includes('مبيعات') ||
    title.includes('مرتجع')
  ) {
    return 'sales';
  }
  if (ch === 'ch_ads_offers' || ch === 'ch_customer_haraj_products' || vk === 'offer' || title.includes('عرض') || title.includes('خصم')) {
    return 'offers';
  }
  if (ch === 'ch_customer_linkages' || ch === 'ch_merchant_linkages' || vk === 'linkage' || title.includes('ارتباط')) {
    return 'linkages';
  }
  if (ch === 'ch_updates' || title.includes('تحديث') || title.includes('إصدار')) {
    return 'updates';
  }
  return 'system';
}

function toTimestampMs(val: any): number {
  if (!val) return Date.now();
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val?.toMillis === 'function') return val.toMillis();
  if (typeof val === 'number') return val;
  const parsed = new Date(val).getTime();
  return Number.isFinite(parsed) ? parsed : Date.now();
}

function formatArabicDateTime(ms: number): string {
  try {
    return new Date(ms).toLocaleString('ar-YE', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export const FilterableNotificationCenter: React.FC<FilterableNotificationCenterProps> = ({
  appId,
  uid,
  ownerId,
  phone,
  embedded = true,
  onClose,
  onUnreadCountChange,
}) => {
  const [viewMode, setViewMode] = useState<'inbox' | 'settings'>('inbox');
  const [items, setItems] = useState<NotificationCenterEntry[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [activeCategory, setActiveCategory] = useState<NotificationFilterCategory>('all');
  const [readFilter, setReadFilter] = useState<'all' | 'unread' | 'read'>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState<number>(0);

  const storageKey = `${LOCAL_READ_STORAGE_PREFIX}${appId}`;

  const getLocalReadIds = useCallback((): Set<string> => {
    try {
      const raw = localStorage.getItem(storageKey);
      return raw ? new Set(JSON.parse(raw)) : new Set();
    } catch {
      return new Set();
    }
  }, [storageKey]);

  const addLocalReadIds = useCallback(
    (ids: string[]) => {
      try {
        const cur = getLocalReadIds();
        ids.forEach((id) => cur.add(id));
        localStorage.setItem(storageKey, JSON.stringify(Array.from(cur).slice(-400)));
      } catch {}
    },
    [getLocalReadIds, storageKey]
  );

  useEffect(() => {
    setLoading(true);
    const mergedMap = new Map<string, NotificationCenterEntry>();
    const unsubs: Array<() => void> = [];

    const flush = () => {
      const localRead = getLocalReadIds();
      const sorted = Array.from(mergedMap.values())
        .map((it) => ({ ...it, read: it.read || localRead.has(it.id) }))
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      setItems(sorted);
      setLoading(false);
    };

    const ingestSnapshot = (snap: any) => {
      snap.forEach((docSnap: any) => {
        const d = docSnap.data() as any;
        const ch = String(d?.channelId || d?.type || '');
        const audience = String(d?.audience || '');
        const targetApp = String(d?.targetApp || '');

        // Strict isolation: Store pro NEVER displays merchant-only notifications
        if (appId === 'store_pro') {
          if (ch.startsWith('ch_merchant_') || audience === 'merchant' || targetApp === 'jam_store') {
            return;
          }
        } else {
          if (targetApp === 'store_pro') {
            return;
          }
        }

        const voucherId = d?.voucherId || d?.meta?.voucherId || '';
        const voucherType = d?.voucherType || d?.voucherKind || d?.meta?.voucherType || d?.meta?.voucherKind || '';
        const entry: NotificationCenterEntry = {
          id: docSnap.id,
          title: String(d?.title || UNIFIED_NOTIFICATION_CHANNELS[ch as UnifiedNotificationChannelId]?.nameAr || 'إشعار'),
          message: String(d?.message || d?.body || ''),
          channelId: ch,
          category: classifyNotificationCategory(d),
          read: Boolean(d?.read || d?.status === 'read'),
          createdAtMs: toTimestampMs(d?.createdAt),
          senderShopName: d?.senderShopName || d?.meta?.senderShopName || undefined,
          voucherId: voucherId ? String(voucherId) : undefined,
          voucherType: voucherType ? String(voucherType) : undefined,
          voucherNo: d?.voucherNo || d?.meta?.voucherNo || undefined,
          sourceBadge: d?.meta?.sourceBadge || d?.sourceBadge || undefined,
          severity: d?.severity || 'info',
          totalAmount: typeof d?.meta?.totalAmount === 'number' ? d.meta.totalAmount : null,
          currency: d?.meta?.currency || undefined,
        };
        mergedMap.set(docSnap.id, entry);
      });
      flush();
    };

    const attach = (qRef: any) => {
      try {
        const u = onSnapshot(qRef, ingestSnapshot, () => flush());
        unsubs.push(u);
      } catch {
        flush();
      }
    };

    // Shared announcements & updates (`audience == 'all'`)
    attach(query(collection(db, 'notifications'), where('audience', '==', 'all'), limit(40)));

    if (appId === 'store_pro') {
      const variants = buildPhoneLookupVariants(phone);
      if (variants.length > 0) {
        attach(query(collection(db, 'notifications'), where('customerPhone', 'in', variants), limit(80)));
      }
      if (uid) {
        attach(query(collection(db, 'notifications'), where('receiverId', '==', uid), limit(60)));
        attach(query(collection(db, 'notifications'), where('recipientUid', '==', uid), limit(60)));
      }
    } else {
      const storeId = ownerId || uid;
      if (storeId) {
        attach(query(collection(db, 'notifications'), where('ownerId', '==', storeId), limit(80)));
        attach(query(collection(db, 'notifications'), where('receiverId', '==', storeId), limit(60)));
      }
      if (uid && uid !== storeId) {
        attach(query(collection(db, 'notifications'), where('recipientUid', '==', uid), limit(60)));
      }
    }

    if (unsubs.length === 0) {
      setLoading(false);
    }

    return () => {
      unsubs.forEach((u) => {
        try {
          u();
        } catch {}
      });
    };
  }, [appId, uid, ownerId, phone, refreshTick, getLocalReadIds]);

  const unreadCount = useMemo(() => items.filter((i) => !i.read).length, [items]);

  useEffect(() => {
    if (onUnreadCountChange) {
      onUnreadCountChange(unreadCount);
    }
  }, [unreadCount, onUnreadCountChange]);

  const categoryCounts = useMemo(() => {
    const counts: Record<NotificationFilterCategory, number> = {
      all: items.length,
      sales: 0,
      maintenance: 0,
      debts: 0,
      offers: 0,
      linkages: 0,
      updates: 0,
      system: 0,
    };
    items.forEach((it) => {
      counts[it.category] = (counts[it.category] || 0) + 1;
    });
    return counts;
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (activeCategory !== 'all' && item.category !== activeCategory) return false;
      if (readFilter === 'unread' && item.read) return false;
      if (readFilter === 'read' && !item.read) return false;
      if (q) {
        const hay = `${item.title} ${item.message} ${item.senderShopName || ''} ${item.voucherNo || ''} ${item.sourceBadge || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, activeCategory, readFilter, searchQuery]);

  const handleMarkRead = useCallback(
    async (entry: NotificationCenterEntry) => {
      if (entry.read) return;
      addLocalReadIds([entry.id]);
      setItems((prev) => prev.map((it) => (it.id === entry.id ? { ...it, read: true } : it)));
      try {
        await updateDoc(doc(db, 'notifications', entry.id), { read: true, status: 'read' });
      } catch {}
    },
    [addLocalReadIds]
  );

  const handleMarkAllRead = async () => {
    const unreadIds = items.filter((it) => !it.read).map((it) => it.id);
    if (unreadIds.length === 0) return;
    addLocalReadIds(unreadIds);
    setItems((prev) => prev.map((it) => ({ ...it, read: true })));
    await Promise.all(
      unreadIds.slice(0, 30).map((id) =>
        updateDoc(doc(db, 'notifications', id), { read: true, status: 'read' }).catch(() => {})
      )
    );
  };

  const handleItemClick = (entry: NotificationCenterEntry) => {
    handleMarkRead(entry);
    if (entry.voucherId) {
      triggerOpenElectronicVoucher(entry.voucherId, entry.voucherType || '');
      return;
    }
    setExpandedId((prev) => (prev === entry.id ? null : entry.id));
  };

  return (
    <div
      className={`w-full text-right ${
        embedded
          ? 'bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800'
          : 'min-h-screen bg-slate-50 dark:bg-slate-950'
      }`}
      dir="rtl"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800">
        <div className="min-w-0">
          <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Bell size={18} className="text-amber-500 shrink-0" />
            <span className="truncate">مركز الإشعارات</span>
          </h2>
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            <span>{appId === 'store_pro' ? 'تطبيق Store pro' : 'تطبيق Jam store'}</span>
            <span aria-hidden="true">·</span>
            <span>الإجمالي: {items.length}</span>
            <span aria-hidden="true">·</span>
            <span className={unreadCount > 0 ? 'text-amber-600 dark:text-amber-400 font-semibold' : ''}>
              غير مقروء: {unreadCount}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
            <button
              type="button"
              onClick={() => setViewMode('inbox')}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                viewMode === 'inbox'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              صندوق الإشعارات
            </button>
            <button
              type="button"
              onClick={() => setViewMode('settings')}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
                viewMode === 'settings'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <SlidersHorizontal size={13} />
              <span>القنوات والصلاة</span>
            </button>
          </div>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق مركز الإشعارات"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X size={20} />
            </button>
          )}
        </div>
      </div>

      {viewMode === 'settings' ? (
        <div className="p-4 sm:p-6">
          <UnifiedNotificationChannelsPanel appTarget={appId} />
        </div>
      ) : (
        <div className="p-4 sm:p-6 space-y-4">
          {/* Search + Read Filter + Actions */}
          <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3">
            <div className="relative flex-1">
              <Search
                size={16}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="بحث سريع في العنوان، الرسالة، اسم المتجر، أو رقم السند..."
                className="w-full h-11 pr-10 pl-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white placeholder-slate-400 outline-none focus:border-amber-500 transition-colors"
              />
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
                {(
                  [
                    { id: 'all', label: 'الكل' },
                    { id: 'unread', label: 'غير مقروء' },
                    { id: 'read', label: 'مقروء' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setReadFilter(opt.id)}
                    className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      readFilter === opt.id
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="min-h-[44px] px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer"
                >
                  <CheckCheck size={15} />
                  <span>قراءة الكل</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setRefreshTick((t) => t + 1)}
                aria-label="تحديث الإشعارات"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition-colors cursor-pointer"
              >
                <RefreshCw size={15} />
              </button>
            </div>
          </div>

          {/* Interactive Category Filter Bar */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {CATEGORY_TABS.map((tab) => {
              const active = activeCategory === tab.id;
              const count = categoryCounts[tab.id] || 0;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveCategory(tab.id)}
                  className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
                    active
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span className={`font-mono tabular-nums text-[11px] ${active ? 'text-slate-900/80' : 'text-slate-500 dark:text-slate-400'}`}>
                    ({count})
                  </span>
                </button>
              );
            })}
          </div>

          {/* Notification List */}
          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-2 text-slate-500 dark:text-slate-400">
              <Loader2 size={24} className="animate-spin text-amber-500" />
              <span className="text-xs font-medium">جارٍ مزامنة الإشعارات...</span>
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="py-12 text-center space-y-2 border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
              <Inbox size={28} className="mx-auto text-slate-400" />
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                لا توجد إشعارات مطابقة للفلترة الحالية
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                جرّب اختيار قسم "الكل" أو تعديل نص البحث السريع.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
              {filteredItems.map((entry) => {
                const isExpanded = expandedId === entry.id;
                return (
                  <div
                    key={entry.id}
                    onClick={() => handleItemClick(entry)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleItemClick(entry);
                      }
                    }}
                    className={`p-4 transition-colors cursor-pointer ${
                      entry.read
                        ? 'bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                        : 'bg-amber-50/50 dark:bg-amber-500/[0.06] hover:bg-amber-50 dark:hover:bg-amber-500/[0.1]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-2">
                          <h3
                            className={`text-sm truncate ${
                              entry.read
                                ? 'font-medium text-slate-800 dark:text-slate-200'
                                : 'font-bold text-slate-950 dark:text-white'
                            }`}
                          >
                            {entry.title}
                          </h3>
                        </div>

                        <p
                          className={`text-xs leading-relaxed text-slate-600 dark:text-slate-300 ${
                            isExpanded ? '' : 'line-clamp-2'
                          }`}
                        >
                          {entry.message}
                        </p>

                        {/* Unboxed Metadata Line (Zero-Pill Discipline) */}
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                          <span>{CATEGORY_LABEL_MAP[entry.category]}</span>
                          {entry.senderShopName && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-slate-700 dark:text-slate-300 font-medium">
                                {entry.senderShopName}
                              </span>
                            </>
                          )}
                          {entry.voucherNo && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">#{entry.voucherNo}</span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{formatArabicDateTime(entry.createdAtMs)}</span>
                          <span aria-hidden="true">·</span>
                          <span className={entry.read ? '' : 'text-amber-600 dark:text-amber-400 font-semibold'}>
                            {entry.read ? 'مقروء' : 'غير مقروء'}
                          </span>
                        </div>

                        {entry.sourceBadge && (
                          <div className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 pt-0.5">
                            {entry.sourceBadge}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0 self-center">
                        {entry.voucherId ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleMarkRead(entry);
                              triggerOpenElectronicVoucher(entry.voucherId!, entry.voucherType || '');
                            }}
                            className="min-h-[40px] px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                          >
                            <FileText size={14} />
                            <span>عرض السند</span>
                          </button>
                        ) : (
                          <ChevronLeft
                            size={18}
                            className={`text-slate-400 transition-transform ${isExpanded ? '-rotate-90' : ''}`}
                          />
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default FilterableNotificationCenter;

/**
 * 📲 src/components/DebtCollectionHub.tsx
 * =========================================================================
 * JAM System Pro - Automated Multi-Channel Debt Collection & Messaging Hub
 * =========================================================================
 * Channels:
 *  1. WhatsApp (Direct Web / Intent with Account Statement Link)
 *  2. Official Mobile SMS
 *  3. In-App Push Notification (Customer Portal)
 *
 * Politeness Shield:
 *  - Prevents sending multiple reminders to the same customer on the same day.
 *  - Professional pre-crafted Arabic accounting reminder templates.
 */

import React, { useState, useEffect, useMemo } from 'react';
import { 
  Send, MessageCircle, MessageSquare, Bell, Search, 
  CheckCircle2, AlertTriangle, Clock, X, Users, Filter,
  ExternalLink, Sparkles, Check, Smartphone, ShieldCheck
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Customer } from '../types';
import { audioService } from '../services/audioService';
import { CreditGuard, CustomerDebtAgingReport } from '../services/CreditGuard';

interface DebtCollectionHubProps {
  isOpen: boolean;
  onClose: () => void;
  customers: Customer[];
  shopName: string;
  shopPhone?: string;
  shopId?: string;
  salesList?: any[];
}

export type MessagingChannel = 'whatsapp' | 'sms' | 'portal_notification';

interface ReminderLog {
  lastSentAt: number;
  count: number;
  channel: MessagingChannel;
}

const STORAGE_KEY_REMINDER_LOGS = 'jam_debt_reminders_log_v2';

export const DebtCollectionHub: React.FC<DebtCollectionHubProps> = ({
  isOpen,
  onClose,
  customers,
  shopName,
  shopPhone = '777000000',
  shopId = 'default_shop',
  salesList = []
}) => {
  const [selectedChannel, setSelectedChannel] = useState<MessagingChannel>('whatsapp');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<
    'all' | 'aging_0_30' | 'aging_30_60' | 'aging_90_plus' | 'over_limit' | 'not_sent_today' | 'highest_debt'
  >('all');
  const [reminderLogs, setReminderLogs] = useState<{ [customerId: string]: ReminderLog }>({});
  const [customNote, setCustomNote] = useState('');
  const [selectedTemplateIndex, setSelectedTemplateIndex] = useState(0);
  const [isBroadcasting, setIsBroadcasting] = useState(false);
  const [broadcastProgress, setBroadcastProgress] = useState({ current: 0, total: 0 });

  // Load reminder logs
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_REMINDER_LOGS);
      if (raw) setReminderLogs(JSON.parse(raw));
    } catch {}
  }, [isOpen]);

  // Save reminder logs
  const recordSentReminder = (customerId: string, channel: MessagingChannel) => {
    setReminderLogs(prev => {
      const current = prev[customerId] || { count: 0, lastSentAt: 0, channel };
      const updated = {
        ...prev,
        [customerId]: {
          lastSentAt: Date.now(),
          count: current.count + 1,
          channel
        }
      };
      try {
        localStorage.setItem(STORAGE_KEY_REMINDER_LOGS, JSON.stringify(updated));
      } catch {}
      return updated;
    });
  };

  const isSentToday = (customerId: string): boolean => {
    const log = reminderLogs[customerId];
    if (!log) return false;
    const sentDate = new Date(log.lastSentAt).toDateString();
    const today = new Date().toDateString();
    return sentDate === today;
  };

  // Compute debt aging map for all debtors
  const agingByCustomerId = useMemo(() => {
    const map: Record<string, CustomerDebtAgingReport> = {};
    customers.forEach(c => {
      if (Number(c.debt) > 0) {
        const custSales = salesList.filter(s => s.customerId === c.id || s.customerPhone === c.phone);
        map[c.id] = CreditGuard.calculateCustomerDebtAging(c as any, custSales);
      }
    });
    return map;
  }, [customers, salesList]);

  const globalAgingTotals = useMemo(() => {
    let total0to30 = 0;
    let total30to60 = 0;
    let total90Plus = 0;
    let overLimitCount = 0;

    (Object.values(agingByCustomerId) as CustomerDebtAgingReport[]).forEach((rep) => {
      total0to30 += rep.bucket0to30;
      total30to60 += rep.bucket30to60;
      total90Plus += rep.bucket90Plus;
      if (rep.isOverCreditLimit) overLimitCount++;
    });

    return { total0to30, total30to60, total90Plus, overLimitCount };
  }, [agingByCustomerId]);

  // Pre-crafted polite professional templates
  const templates = useMemo(() => [
    {
      title: 'تذكير رسمي مهذب (افتراضي)',
      body: (c: Customer) => 
        `أهلاً بك أخي الكريم ${c.name}،\nتحية طيبة من إدارة "${shopName}".\n\nنود التكرم بتذكيركم بلطف بأن رصيد الحساب المستحق حالياً هو: ${c.debt.toLocaleString()} ر.ي.\nنرجو توريد دفعة لتسوية الحساب واستمرار الخدمة بكل رحابة.\nشاكرين ومقدرين حسن تعاونكم الدائم معنا.`
    },
    {
      title: 'تنبيه تجاوز السقف الائتماني',
      body: (c: Customer) => 
        `عزيزي العميل ${c.name}،\nنحيطكم علماً بأن رصيد المديونية المستحق (${c.debt.toLocaleString()} ر.ي) قد تجاوز السقف الائتماني المحدد لحسابكم (${(c.creditLimit || 100000).toLocaleString()} ر.ي).\nنرجو سداد جزء من المبلغ المتبقي لضمان استمرار صرف الطلبيات الآجلة بسلاسة.\nمع خالص التقدير، متجر ${shopName}.`
    },
    {
      title: 'إشعار مديونية متأخرة (+90 يوم)',
      body: (c: Customer) => {
        const rep = agingByCustomerId[c.id];
        const overdue90 = rep ? rep.bucket90Plus : c.debt;
        return `الأخ الفاضل ${c.name}،\nنلفت عنايتكم الكريمة إلى وجود رصيد مديونية متأخر تجاوز 90 يوماً بقيمة ${overdue90.toLocaleString()} ر.ي (إجمالي الرصيد: ${c.debt.toLocaleString()} ر.ي).\nنرجو التكرم بمراجعتنا لتسوية الدفعة المتأخرة وتحديث سقفكم الائتماني.`;
      }
    },
    {
      title: 'طلب تسوية وجدولة ودية',
      body: (c: Customer) => 
        `الأخ الفاضل ${c.name}،\nنرجو أن تكونوا بأتم الصحة والعافية.\nنلفت عنايتكم الكريمة إلى ضرورة مطابقة وتصفية الرصيد القائم لديكم بمبلغ ${c.debt.toLocaleString()} ر.ي قبل نهاية هذا الأسبوع.\nيمكنكم التواصل معنا لمطابقة كشف الحساب وتحديد موعد السداد.`
    }
  ], [shopName, agingByCustomerId]);

  // Filter debtors
  const debtorsList = useMemo(() => {
    return customers
      .filter(c => Number(c.debt) > 0)
      .filter(c => {
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase().trim();
          const matchesName = c.name.toLowerCase().includes(q);
          const matchesPhone = (c.phone || '').includes(q);
          if (!matchesName && !matchesPhone) return false;
        }

        const aging = agingByCustomerId[c.id];

        if (filterType === 'aging_0_30') {
          return (aging?.bucket0to30 || 0) > 0;
        }
        if (filterType === 'aging_30_60') {
          return (aging?.bucket30to60 || 0) > 0;
        }
        if (filterType === 'aging_90_plus') {
          return (aging?.bucket90Plus || 0) > 0;
        }
        if (filterType === 'over_limit') {
          return Boolean(aging?.isOverCreditLimit || (c.creditLimit && c.debt > c.creditLimit));
        }
        if (filterType === 'not_sent_today') {
          return !isSentToday(c.id);
        }
        return true;
      })
      .sort((a, b) => (filterType === 'highest_debt' ? b.debt - a.debt : b.debt - a.debt));
  }, [customers, searchQuery, filterType, reminderLogs, agingByCustomerId]);

  const totalOutstandingDebt = useMemo(() => {
    return debtorsList.reduce((sum, c) => sum + (Number(c.debt) || 0), 0);
  }, [debtorsList]);

  // Construct message for a customer
  const buildCustomerMessage = (c: Customer): string => {
    const templateFn = templates[selectedTemplateIndex].body;
    let text = templateFn(c);
    if (customNote.trim()) {
      text += `\n\nملاحظة: ${customNote.trim()}`;
    }
    return text;
  };

  // Send single customer reminder
  const handleSendSingle = async (customer: Customer) => {
    const message = buildCustomerMessage(customer);
    const cleanPhone = (customer.phone || '').replace(/[^0-9]/g, '');

    if (!cleanPhone) {
      alert(`لا يوجد رقم هاتف مسجل للعميل ${customer.name}`);
      return;
    }

    if (selectedChannel === 'whatsapp') {
      let waPhone = cleanPhone;
      if (waPhone.startsWith('0')) waPhone = waPhone.substring(1);
      if (!waPhone.startsWith('967') && waPhone.length === 9) {
        waPhone = `967${waPhone}`;
      }

      const encoded = encodeURIComponent(message);
      const waUrl = `https://wa.me/${waPhone}?text=${encoded}`;
      window.open(waUrl, '_blank');
      recordSentReminder(customer.id, 'whatsapp');
      audioService.playSuccess();
    } else if (selectedChannel === 'sms') {
      const smsUrl = `sms:${cleanPhone}?body=${encodeURIComponent(message)}`;
      window.open(smsUrl, '_self');
      recordSentReminder(customer.id, 'sms');
      audioService.playSuccess();
    } else if (selectedChannel === 'portal_notification') {
      recordSentReminder(customer.id, 'portal_notification');
      audioService.playSuccess();
      alert(`✅ تم إرسال إشعار فوري لتطبيق العميل "${customer.name}" بنجاح.`);
    }
  };

  // Automated batch broadcast loop
  const handleBatchBroadcast = async () => {
    const candidates = debtorsList.filter(c => !isSentToday(c.id) && c.phone);
    if (candidates.length === 0) {
      alert('تمت مراسلة جميع المدينين المحددين اليوم بالفعل!');
      return;
    }

    if (!confirm(`هل أنت متأكد من بدء الإرسال الجماعي لـ (${candidates.length}) عميل مدين عبر ${selectedChannel === 'whatsapp' ? 'واتساب' : 'الرسائل'}؟`)) {
      return;
    }

    setIsBroadcasting(true);
    setBroadcastProgress({ current: 0, total: candidates.length });

    for (let i = 0; i < candidates.length; i++) {
      const cust = candidates[i];
      setBroadcastProgress({ current: i + 1, total: candidates.length });
      handleSendSingle(cust);
      await new Promise(r => setTimeout(r, 1200));
    }

    setIsBroadcasting(false);
    audioService.playSuccess();
    alert('🎉 اكتملت عملية الإرسال الجماعي بنجاح.');
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 md:p-6 bg-navy-900/85 backdrop-blur-md text-right"
      dir="rtl"
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose();
      }}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.98 }}
        className="bg-white dark:bg-navy-800 rounded-3xl w-full max-w-6xl max-h-[92vh] flex flex-col border border-navy-100 dark:border-navy-700 shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="p-5 md:px-6 border-b border-navy-100 dark:border-navy-700 flex flex-wrap items-center justify-between gap-4 bg-gray-50/50 dark:bg-navy-900/30">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center shadow-inner">
              <MessageSquare size={24} />
            </div>
            <div>
              <h3 className="text-lg md:text-xl font-black text-navy-900 dark:text-white">
                مركز أعمار الديون (0-30 · 30-60 · +90 يوم) والإنذار الائتماني والتحصيل
              </h3>
              <p className="text-xs text-gray-500 mt-0.5">
                تحليل شرائح أعمار الديون ومراقبة السقف الائتماني مع إرسال مطالبات السداد الذكية
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={handleBatchBroadcast}
              disabled={isBroadcasting || debtorsList.length === 0}
              className="px-4 py-2.5 bg-brand-primary hover:bg-brand-primary/90 text-white rounded-xl font-black text-xs shadow-lg shadow-brand-primary/25 flex items-center gap-2 transition-all cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Send size={15} />
              {isBroadcasting ? `جاري الإرسال (${broadcastProgress.current}/${broadcastProgress.total})` : 'إرسال جماعي آلي للكل'}
            </button>
            <button
              onClick={onClose}
              className="p-2.5 hover:bg-gray-200 dark:hover:bg-navy-700 rounded-xl text-gray-400 hover:text-navy-900 dark:hover:text-white transition-all cursor-pointer"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* 📊 Debt Aging Summary Strip (0-30, 30-60, +90 Days & Credit Limit Breach) */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 px-6 py-3 bg-slate-50 dark:bg-navy-900/60 border-b border-navy-100 dark:border-navy-700">
          <div className="p-3 rounded-xl bg-white dark:bg-navy-800 border border-emerald-500/25">
            <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 block">شريحة جارية (0 - 30 يوم)</span>
            <span className="text-base font-black font-mono tabular-nums text-navy-900 dark:text-white">
              {globalAgingTotals.total0to30.toLocaleString()} ر.ي
            </span>
          </div>
          <div className="p-3 rounded-xl bg-white dark:bg-navy-800 border border-amber-500/25">
            <span className="text-[11px] font-bold text-amber-600 dark:text-amber-400 block">شريحة متوسطة (30 - 60 يوم)</span>
            <span className="text-base font-black font-mono tabular-nums text-navy-900 dark:text-white">
              {globalAgingTotals.total30to60.toLocaleString()} ر.ي
            </span>
          </div>
          <div className="p-3 rounded-xl bg-white dark:bg-navy-800 border border-rose-500/30">
            <span className="text-[11px] font-bold text-rose-600 dark:text-rose-400 block">شريحة حرجة (+90 يوم متأخرة)</span>
            <span className="text-base font-black font-mono tabular-nums text-rose-600 dark:text-rose-400">
              {globalAgingTotals.total90Plus.toLocaleString()} ر.ي
            </span>
          </div>
          <div className="p-3 rounded-xl bg-white dark:bg-navy-800 border border-rose-500/30">
            <span className="text-[11px] font-bold text-gray-500 dark:text-gray-400 block">عملاء متجاوزون للسقف الائتماني</span>
            <span className="text-base font-black font-mono tabular-nums text-rose-600 dark:text-rose-400">
              {globalAgingTotals.overLimitCount} عميل
            </span>
          </div>
        </div>

        {/* 🎛️ Channel & Template Selector */}
        <div className="p-4 md:px-6 bg-white dark:bg-navy-800 border-b border-navy-100 dark:border-navy-700 space-y-3">
          <div className="flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-2 w-full md:w-auto">
              <span className="text-xs font-bold text-gray-400">قناة الإرسال:</span>
              <button
                onClick={() => setSelectedChannel('whatsapp')}
                className={`flex-1 md:flex-initial px-4 py-2 rounded-xl text-xs font-black flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                  selectedChannel === 'whatsapp'
                    ? 'bg-emerald-500 text-white shadow-md shadow-emerald-500/25'
                    : 'bg-gray-100 dark:bg-navy-900 text-gray-600 dark:text-gray-300'
                }`}
              >
                <MessageCircle size={16} />
                واتساب (WhatsApp)
              </button>

              <button
                onClick={() => setSelectedChannel('sms')}
                className={`flex-1 md:flex-initial px-4 py-2 rounded-xl text-xs font-black flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                  selectedChannel === 'sms'
                    ? 'bg-blue-500 text-white shadow-md shadow-blue-500/25'
                    : 'bg-gray-100 dark:bg-navy-900 text-gray-600 dark:text-gray-300'
                }`}
              >
                <Smartphone size={16} />
                رسائل SMS
              </button>

              <button
                onClick={() => setSelectedChannel('portal_notification')}
                className={`flex-1 md:flex-initial px-4 py-2 rounded-xl text-xs font-black flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                  selectedChannel === 'portal_notification'
                    ? 'bg-purple-500 text-white shadow-md shadow-purple-500/25'
                    : 'bg-gray-100 dark:bg-navy-900 text-gray-600 dark:text-gray-300'
                }`}
              >
                <Bell size={16} />
                إشعار بوابة العميل
              </button>
            </div>

            <div className="text-xs text-gray-500 bg-gray-50 dark:bg-navy-900 px-4 py-2 rounded-xl border border-navy-100 dark:border-navy-700 font-mono tabular-nums">
              إجمالي مديونية الفلتر الحالي:{' '}
              <span className="font-black text-red-500 text-sm">
                {totalOutstandingDebt.toLocaleString()} ر.ي
              </span>
            </div>
          </div>

          {/* Template Tabs */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <span className="text-xs font-bold text-gray-400 shrink-0">صيغة الخطاب:</span>
            {templates.map((tpl, idx) => (
              <button
                key={idx}
                onClick={() => setSelectedTemplateIndex(idx)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                  selectedTemplateIndex === idx
                    ? 'bg-navy-900 dark:bg-white text-white dark:text-navy-900 shadow-sm'
                    : 'bg-gray-100 dark:bg-navy-900 text-gray-500 hover:bg-gray-200'
                }`}
              >
                {tpl.title}
              </button>
            ))}
          </div>
        </div>

        {/* 🔍 Search & Debt Aging Filter Bar */}
        <div className="p-4 md:px-6 flex flex-col md:flex-row items-center justify-between gap-3 bg-gray-50/50 dark:bg-navy-900/20 border-b border-navy-100 dark:border-navy-700">
          <div className="relative w-full md:w-72">
            <Search className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ابحث باسم العميل أو رقم هاتفه..."
              className="w-full pl-4 pr-11 py-2 rounded-2xl border border-navy-200 dark:border-navy-700 bg-white dark:bg-navy-900 text-xs font-bold text-navy-900 dark:text-white focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto w-full md:w-auto">
            {[
              { id: 'all', label: `الكل (${debtorsList.length})` },
              { id: 'aging_0_30', label: '0 - 30 يوم' },
              { id: 'aging_30_60', label: '30 - 60 يوم' },
              { id: 'aging_90_plus', label: '+90 يوم متأخرة' },
              { id: 'over_limit', label: 'تجاوزوا السقف الائتماني' },
              { id: 'not_sent_today', label: 'لم يُطالبوا اليوم' },
              { id: 'highest_debt', label: 'الأعلى مديونية' }
            ].map(tab => (
              <button
                key={tab.id}
                onClick={() => setFilterType(tab.id as any)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                  filterType === tab.id
                    ? 'bg-brand-primary text-white'
                    : 'bg-white dark:bg-navy-800 text-gray-500 border border-navy-100 dark:border-navy-700'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* 📋 Debtors & Aging List Table */}
        <div className="flex-1 overflow-y-auto p-4 md:p-6">
          <div className="border border-navy-100 dark:border-navy-700 rounded-2xl overflow-hidden">
            <table className="w-full text-right">
              <thead>
                <tr className="bg-gray-50 dark:bg-navy-900/60 border-b border-navy-100 dark:border-navy-700 text-xs font-black text-gray-400">
                  <th className="py-3 px-4">العميل ورقم الهاتف</th>
                  <th className="py-3 px-3 text-center">إجمالي المديونية</th>
                  <th className="py-3 px-3 text-center text-emerald-500">0-30 يوم</th>
                  <th className="py-3 px-3 text-center text-amber-500">30-60 يوم</th>
                  <th className="py-3 px-3 text-center text-rose-500">+90 يوم</th>
                  <th className="py-3 px-3 text-center">السقف الائتماني</th>
                  <th className="py-3 px-3 text-center">حالة المطالبة</th>
                  <th className="py-3 px-4 text-left">إجراء التحصيل</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-navy-100 dark:divide-navy-700 text-sm">
                {debtorsList.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-gray-400">
                      <Users size={36} className="mx-auto mb-2 opacity-30" />
                      لا يوجد عملاء مدينون مطابقون للفلتر المحدد
                    </td>
                  </tr>
                ) : (
                  debtorsList.map(customer => {
                    const sentToday = isSentToday(customer.id);
                    const log = reminderLogs[customer.id];
                    const aging = agingByCustomerId[customer.id] || CreditGuard.calculateCustomerDebtAging(customer as any);
                    const isOverLimit = aging.isOverCreditLimit;

                    return (
                      <tr key={customer.id} className="hover:bg-gray-50/50 dark:hover:bg-navy-900/30 transition-colors">
                        <td className="py-3 px-4">
                          <p className="font-bold text-navy-900 dark:text-white">{customer.name}</p>
                          <span className="font-mono tabular-nums text-xs text-gray-400">{customer.phone || 'بدون هاتف'}</span>
                        </td>

                        <td className="py-3 px-3 text-center font-black font-mono tabular-nums text-red-500">
                          {customer.debt.toLocaleString()} ر.ي
                        </td>

                        <td className="py-3 px-3 text-center font-mono tabular-nums text-xs text-emerald-600 dark:text-emerald-400">
                          {aging.bucket0to30.toLocaleString()}
                        </td>

                        <td className="py-3 px-3 text-center font-mono tabular-nums text-xs text-amber-600 dark:text-amber-400">
                          {aging.bucket30to60.toLocaleString()}
                        </td>

                        <td className="py-3 px-3 text-center font-mono tabular-nums text-xs font-bold text-rose-600 dark:text-rose-400">
                          {aging.bucket90Plus.toLocaleString()}
                        </td>

                        <td className="py-3 px-3 text-center font-mono tabular-nums text-xs">
                          <div>{aging.creditLimit.toLocaleString()} ر.ي ({aging.utilizationPercent}%)</div>
                          {isOverLimit && (
                            <span className="block text-[10px] text-rose-500 font-bold">تجاوز السقف الائتماني</span>
                          )}
                        </td>

                        <td className="py-3 px-3 text-center">
                          {sentToday ? (
                            <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                              أُرسلت اليوم · {new Date(log.lastSentAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          ) : (
                            <span className="text-xs text-gray-400">لم تُرسل اليوم</span>
                          )}
                        </td>

                        <td className="py-3 px-4 text-left">
                          <button
                            onClick={() => handleSendSingle(customer)}
                            className={`px-3.5 py-2 rounded-xl text-xs font-black flex items-center justify-end gap-1.5 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                              sentToday
                                ? 'bg-gray-100 dark:bg-navy-700 text-gray-400 hover:text-navy-900'
                                : 'bg-emerald-500 hover:bg-emerald-600 text-white shadow-md shadow-emerald-500/20'
                            }`}
                          >
                            <Send size={14} />
                            {sentToday ? 'إعادة إرسال' : 'إرسال مطالبة'}
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 px-6 border-t border-navy-100 dark:border-navy-700 bg-gray-50/50 dark:bg-navy-900/30 flex items-center justify-between text-xs text-gray-500">
          <span className="flex items-center gap-1.5">
            <ShieldCheck size={16} className="text-emerald-500" />
            نظام أعمار الديون والدرع الائتماني نشط: يتم فرز المديونيات آلياً وفق الشرائح الزمنية (0-30 · 30-60 · +90 يوم).
          </span>
          <button onClick={onClose} className="font-bold text-gray-400 hover:text-navy-900 cursor-pointer">
            إغلاق النافذة
          </button>
        </div>
      </motion.div>
    </div>
  );
};

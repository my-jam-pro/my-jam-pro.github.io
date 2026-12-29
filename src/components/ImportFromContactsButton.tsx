import React, { useState, useEffect, useMemo } from 'react';
import { Contact, Search, UserCheck, Plus, X, Phone, Mail, User, Sparkles } from 'lucide-react';
import { collection, getDocs, query, where, limit } from '../firebase-wrapper';
import { db } from '../firebase';
import { MultiTenantService } from '../services/multiTenantService';

export interface ImportedContactData {
  name: string;
  phone: string;
  email?: string;
}

interface ImportFromContactsButtonProps {
  onImport: (contact: ImportedContactData) => void;
  label?: string;
  className?: string;
  compact?: boolean;
  storeId?: string;
}

/**
 * تنظيف وتوحيد صيغة رقم الهاتف المستورد من جهات الاتصال
 * يحول الأرقام العربية إلى إنجليزية، ويزيل المسافات والرموز ومفتاح الدولة الزائد (+967 / 00967 / +966 / 00966)
 */
export function normalizeContactPhone(rawTel?: string | null): string {
  if (!rawTel) return '';
  const arabicDigitsMap: Record<string, string> = {
    '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4',
    '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9',
    '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4',
    '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9'
  };

  const normalizedChars = String(rawTel)
    .split('')
    .map((ch) => arabicDigitsMap[ch] ?? ch)
    .join('');

  // استخراج الأرقام فقط
  let digits = normalizedChars.replace(/\D/g, '');

  // إزالة مفاتيح الدول الشائعة لتوحيد الرقم المحلي
  if (digits.startsWith('00967') && digits.length >= 14) {
    digits = digits.slice(5);
  } else if (digits.startsWith('967') && digits.length >= 12) {
    digits = digits.slice(3);
  } else if (digits.startsWith('00966') && digits.length >= 14) {
    digits = '0' + digits.slice(5);
  } else if (digits.startsWith('966') && digits.length >= 12) {
    digits = '0' + digits.slice(3);
  }

  return digits.trim();
}

export const ImportFromContactsButton: React.FC<ImportFromContactsButtonProps> = ({
  onImport,
  label = '📇 استيراد من جهات الاتصال',
  className = '',
  compact = false,
  storeId
}) => {
  const [isFallbackOpen, setIsFallbackOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [quickName, setQuickName] = useState('');
  const [quickPhone, setQuickPhone] = useState('');
  const [quickEmail, setQuickEmail] = useState('');
  const [smartPasteText, setSmartPasteText] = useState('');
  const [savedContacts, setSavedContacts] = useState<ImportedContactData[]>([]);
  const [loadingDirectory, setLoadingDirectory] = useState(false);

  const effectiveStoreId = useMemo(() => {
    if (storeId) return storeId;
    const profile = typeof window !== 'undefined' ? (window as any).__user_profile : null;
    return MultiTenantService.getEffectiveStoreId(profile) || profile?.uid || 'default_store';
  }, [storeId]);

  const localStorageKey = `jam_contacts_directory_${effectiveStoreId}`;

  const saveContactToLocalHistory = (item: ImportedContactData) => {
    if (!item.name && !item.phone) return;
    try {
      const raw = localStorage.getItem(localStorageKey);
      const list: ImportedContactData[] = raw ? JSON.parse(raw) : [];
      const filtered = list.filter(
        (c) => !(c.phone && item.phone && c.phone === item.phone)
      );
      const updated = [item, ...filtered].slice(0, 80);
      localStorage.setItem(localStorageKey, JSON.stringify(updated));
    } catch {
      // Ignore storage quota notice
    }
  };

  const loadFallbackDirectory = async () => {
    setLoadingDirectory(true);
    const mergedMap = new Map<string, ImportedContactData>();

    const addCandidate = (name?: string, phone?: string, email?: string) => {
      const cleanName = (name || '').trim();
      const cleanPhone = normalizeContactPhone(phone);
      const cleanEmail = (email || '').trim();
      if (!cleanName && !cleanPhone) return;
      const key = cleanPhone || `${cleanName}_${cleanEmail}`;
      if (!mergedMap.has(key)) {
        mergedMap.set(key, {
          name: cleanName || cleanPhone,
          phone: cleanPhone,
          ...(cleanEmail ? { email: cleanEmail } : {})
        });
      }
    };

    // 1. جهات الاتصال المحفوظة محلياً لهذا المتجر
    try {
      const rawSaved = localStorage.getItem(localStorageKey);
      if (rawSaved) {
        const parsed = JSON.parse(rawSaved);
        if (Array.isArray(parsed)) {
          parsed.forEach((c: any) => addCandidate(c?.name, c?.phone, c?.email));
        }
      }
    } catch {}

    // 2. العملاء المحفوظون في الكاش المحلي للمتجر
    try {
      const rawLocalCustomers = localStorage.getItem('jam_local_docs_customers');
      if (rawLocalCustomers) {
        const parsed = JSON.parse(rawLocalCustomers);
        const docs = Array.isArray(parsed) ? parsed : Object.values(parsed || {});
        docs.forEach((d: any) => {
          const docStore = d?.storeId || d?.ownerId || d?.shopId;
          if (!docStore || docStore === effectiveStoreId) {
            addCandidate(d?.name || d?.clientName || d?.ownerName, d?.phone || d?.customerPhone, d?.email);
          }
        });
      }
    } catch {}

    // 3. جلب سريع ومحدود من قاعدة بيانات المتجر الحالي فقط (معزول بـ ownerId)
    try {
      if (db && effectiveStoreId && effectiveStoreId !== 'default_store') {
        const custQuery = query(
          collection(db, 'customers'),
          where('ownerId', '==', effectiveStoreId),
          limit(40)
        );
        const snap = await getDocs(custQuery);
        snap.forEach((docSnap: any) => {
          const d = typeof docSnap.data === 'function' ? docSnap.data() : docSnap;
          addCandidate(d?.name || d?.clientName, d?.phone, d?.email);
        });
      }
    } catch {}

    setSavedContacts(Array.from(mergedMap.values()));
    setLoadingDirectory(false);
  };

  useEffect(() => {
    if (isFallbackOpen) {
      loadFallbackDirectory();
    }
  }, [isFallbackOpen, effectiveStoreId]);

  const handleImportClick = async () => {
    const nav = typeof navigator !== 'undefined' ? (navigator as any) : null;
    const isContactPickerSupported =
      nav && 'contacts' in nav && typeof nav.contacts?.select === 'function';

    if (isContactPickerSupported) {
      try {
        const contacts = await nav.contacts.select(['name', 'tel', 'email'], { multiple: false });
        if (Array.isArray(contacts) && contacts.length > 0) {
          const picked = contacts[0];
          const extractedName = Array.isArray(picked?.name) && picked.name[0] ? String(picked.name[0]).trim() : '';
          const extractedPhone = Array.isArray(picked?.tel) && picked.tel[0] ? normalizeContactPhone(String(picked.tel[0])) : '';
          const extractedEmail = Array.isArray(picked?.email) && picked.email[0] ? String(picked.email[0]).trim() : '';

          if (extractedName || extractedPhone || extractedEmail) {
            const payload: ImportedContactData = {
              name: extractedName,
              phone: extractedPhone,
              ...(extractedEmail ? { email: extractedEmail } : {})
            };
            saveContactToLocalHistory(payload);
            onImport(payload);
          }
        }
        return;
      } catch (err: any) {
        // إذا ألغى المستخدم نافذة جهات الاتصال الأصلية في الهاتف لا نفتح النافذة البديلة، أما إذا فشل الـ API فنفتح البديل السلس
        const msg = String(err?.message || err?.name || '').toLowerCase();
        if (msg.includes('abort') || msg.includes('cancel') || msg.includes('user')) {
          return;
        }
      }
    }

    // البديل الآمن عند عدم دعم المتصفح لـ Contact Picker API
    setIsFallbackOpen(true);
  };

  const handleSmartPasteChange = (text: string) => {
    setSmartPasteText(text);
    if (!text.trim()) return;
    // استخراج رقم الهاتف تلقائياً من النص الملصق
    const phoneMatch = text.match(/(?:\+?967|00967|\+?966|00966)?[\s\-]*[0-9٠-٩۰-۹]{7,12}/);
    const emailMatch = text.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/);
    let remainingName = text;

    if (phoneMatch) {
      const cleanedTel = normalizeContactPhone(phoneMatch[0]);
      if (cleanedTel) setQuickPhone(cleanedTel);
      remainingName = remainingName.replace(phoneMatch[0], ' ');
    }
    if (emailMatch) {
      setQuickEmail(emailMatch[0].trim());
      remainingName = remainingName.replace(emailMatch[0], ' ');
    }

    const cleanedName = remainingName
      .replace(/[:\-–—|،,()/\\]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (cleanedName) {
      setQuickName(cleanedName);
    }
  };

  const handleSelectContact = (c: ImportedContactData) => {
    const payload: ImportedContactData = {
      name: (c.name || '').trim(),
      phone: normalizeContactPhone(c.phone),
      ...(c.email?.trim() ? { email: c.email.trim() } : {})
    };
    saveContactToLocalHistory(payload);
    onImport(payload);
    setIsFallbackOpen(false);
  };

  const handleApplyQuickEntry = () => {
    const cleanN = quickName.trim();
    const cleanP = normalizeContactPhone(quickPhone);
    const cleanE = quickEmail.trim();
    if (!cleanN && !cleanP && !cleanE) return;

    const payload: ImportedContactData = {
      name: cleanN,
      phone: cleanP,
      ...(cleanE ? { email: cleanE } : {})
    };
    saveContactToLocalHistory(payload);
    onImport(payload);
    setQuickName('');
    setQuickPhone('');
    setQuickEmail('');
    setSmartPasteText('');
    setIsFallbackOpen(false);
  };

  const filteredContacts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return savedContacts;
    return savedContacts.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.phone.includes(q) ||
        (c.email && c.email.toLowerCase().includes(q))
    );
  }, [savedContacts, searchQuery]);

  return (
    <>
      <button
        type="button"
        onClick={handleImportClick}
        className={
          className ||
          `inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#d4af37]/20 via-amber-500/15 to-[#d4af37]/20 hover:from-[#d4af37]/30 hover:to-amber-500/25 text-amber-300 border border-[#d4af37]/45 font-black transition-all cursor-pointer active:scale-95 shadow-sm ${
            compact ? 'px-2.5 py-1.5 text-[11px]' : 'px-3.5 py-2 text-xs'
          }`
        }
        title="استيراد الاسم ورقم الهاتف والبريد مباشرة من جهات اتصال الهاتف أو الدليل المحفوظ"
      >
        <Contact size={compact ? 14 : 15} className="text-[#d4af37] shrink-0" />
        <span>{label}</span>
      </button>

      {isFallbackOpen && (
        <div
          className="fixed inset-0 z-[100000] flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm"
          dir="rtl"
          onClick={() => setIsFallbackOpen(false)}
        >
          <div
            className="w-full max-w-md bg-[#0b0f17] border-2 border-[#d4af37] rounded-2xl shadow-[0_20px_60px_rgba(0,0,0,0.85)] overflow-hidden text-right"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="p-3.5 sm:p-4 bg-gradient-to-l from-[#d4af37]/20 via-slate-900 to-slate-950 border-b border-[#d4af37]/30 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#d4af37] text-slate-950 flex items-center justify-center font-black shadow">
                  <Contact size={18} />
                </div>
                <div>
                  <h4 className="text-xs sm:text-sm font-black text-white">
                    استيراد سريع من جهات الاتصال والدليل
                  </h4>
                  <p className="text-[10px] text-amber-300/90 font-bold">
                    اختر جهة اتصال محفوظة أو الصق الاسم والرقم لتعبئة السند تلقائياً
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsFallbackOpen(false)}
                className="w-8 h-8 rounded-lg bg-white/5 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 border border-white/10 flex items-center justify-center transition-colors cursor-pointer"
                title="إلغاء"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-3.5 sm:p-4 space-y-3.5 max-h-[78vh] overflow-y-auto custom-scrollbar">
              {/* قسم اللصق الذكي أو الإدخال السريع */}
              <div className="p-3 rounded-xl bg-slate-900/90 border border-[#d4af37]/30 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black text-amber-300 flex items-center gap-1.5">
                    <Sparkles size={13} className="text-[#d4af37]" />
                    <span>لصق ذكي أو إدخال فوري لجهة الاتصال:</span>
                  </span>
                </div>

                <input
                  type="text"
                  placeholder="الصق هنا (مثال: محمد العزاني 777123456) ليتم الفرز تلقائياً..."
                  value={smartPasteText}
                  onChange={(e) => handleSmartPasteChange(e.target.value)}
                  className="w-full py-2 px-3 rounded-lg bg-black/60 border border-slate-700 text-amber-200 font-bold text-xs outline-none focus:border-[#d4af37]"
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div className="relative">
                    <User size={13} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      placeholder="الاسم الكامل"
                      value={quickName}
                      onChange={(e) => setQuickName(e.target.value)}
                      className="w-full py-2 pr-8 pl-2.5 rounded-lg bg-black/50 border border-slate-700 text-white font-bold text-xs outline-none focus:border-[#d4af37]"
                    />
                  </div>
                  <div className="relative">
                    <Phone size={13} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="tel"
                      placeholder="رقم الهاتف (777000000)"
                      value={quickPhone}
                      onChange={(e) => setQuickPhone(e.target.value)}
                      className="w-full py-2 pr-8 pl-2.5 rounded-lg bg-black/50 border border-slate-700 text-white font-mono font-bold text-xs outline-none focus:border-[#d4af37] text-left"
                      dir="ltr"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Mail size={13} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="email"
                      placeholder="البريد الإلكتروني (اختياري)"
                      value={quickEmail}
                      onChange={(e) => setQuickEmail(e.target.value)}
                      className="w-full py-2 pr-8 pl-2.5 rounded-lg bg-black/50 border border-slate-700 text-white font-mono text-xs outline-none focus:border-[#d4af37] text-left"
                      dir="ltr"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleApplyQuickEntry}
                    disabled={!quickName.trim() && !quickPhone.trim() && !quickEmail.trim()}
                    className="py-2 px-3.5 rounded-lg bg-gradient-to-r from-[#d4af37] to-amber-400 hover:brightness-110 text-slate-950 font-black text-xs flex items-center gap-1 cursor-pointer disabled:opacity-40 shrink-0"
                  >
                    <Plus size={14} />
                    <span>تعبئة الحقول</span>
                  </button>
                </div>
              </div>

              {/* البحث في دليل جهات الاتصال والعملاء المحفوظين */}
              <div className="space-y-2">
                <div className="relative">
                  <Search size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    placeholder="ابحث بالاسم أو رقم الهاتف في الدليل المحفوظ..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full py-2 pr-9 pl-3 rounded-xl bg-slate-900 border border-slate-700 text-white font-bold text-xs outline-none focus:border-[#d4af37]"
                  />
                </div>

                <div className="max-h-52 overflow-y-auto space-y-1.5 pr-0.5 custom-scrollbar">
                  {loadingDirectory ? (
                    <div className="text-center py-6 text-xs text-slate-400 font-bold">
                      جاري تحميل دليل جهات الاتصال...
                    </div>
                  ) : filteredContacts.length === 0 ? (
                    <div className="text-center py-5 px-3 rounded-xl bg-slate-900/50 border border-slate-800 text-[11px] text-slate-400 font-bold">
                      لا توجد جهات اتصال مطابقة في السجل المحلي. يمكنك استخدام اللصق الذكي أو الإدخال الفوري أعلاه.
                    </div>
                  ) : (
                    filteredContacts.map((c, idx) => (
                      <button
                        key={`${c.phone}_${idx}`}
                        type="button"
                        onClick={() => handleSelectContact(c)}
                        className="w-full p-2.5 rounded-xl bg-slate-900/90 hover:bg-[#d4af37]/15 border border-slate-800 hover:border-[#d4af37]/50 flex items-center justify-between gap-2 transition-all cursor-pointer text-right group"
                      >
                        <div className="min-w-0">
                          <div className="font-black text-xs text-white group-hover:text-amber-300 truncate flex items-center gap-1.5">
                            <UserCheck size={13} className="text-[#d4af37] shrink-0" />
                            <span className="truncate">{c.name}</span>
                          </div>
                          {c.email && (
                            <div className="text-[10px] text-slate-400 font-mono truncate mt-0.5" dir="ltr">
                              {c.email}
                            </div>
                          )}
                        </div>
                        {c.phone && (
                          <span
                            dir="ltr"
                            className="text-xs font-mono font-black px-2 py-0.5 rounded-lg bg-[#d4af37]/15 text-[#d4af37] border border-[#d4af37]/30 shrink-0"
                          >
                            {c.phone}
                          </span>
                        )}
                      </button>
                    ))
                  )}
                </div>
              </div>

              {/* Footer Cancel Button */}
              <div className="pt-1 flex justify-end">
                <button
                  type="button"
                  onClick={() => setIsFallbackOpen(false)}
                  className="w-full py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 hover:text-white font-black text-xs transition-colors cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default ImportFromContactsButton;

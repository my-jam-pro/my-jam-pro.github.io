import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  Search,
  User,
  UserPlus,
  Building2,
  Phone,
  X,
  Check,
  ChevronDown,
  Loader2
} from 'lucide-react';
import { collection, doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase';
import { Supplier, UserProfile } from '../types';

interface SupplierSearchSelectorProps {
  suppliers: Supplier[];
  selectedSupplier: Supplier | null;
  onSelectSupplier: (supplier: Supplier | null) => void;
  onSupplierCreated?: (newSupplier: Supplier) => void;
  profile: UserProfile | null;
  placeholder?: string;
  className?: string;
}

export default function SupplierSearchSelector({
  suppliers,
  selectedSupplier,
  onSelectSupplier,
  onSupplierCreated,
  profile,
  placeholder = 'ابحث باسم المورد / رقم الهاتف / الشركة / العنوان...',
  className = ''
}: SupplierSearchSelectorProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [draft, setDraft] = useState({
    name: '',
    phone: '',
    address: '',
    initialDebt: ''
  });
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filteredSuppliers = useMemo(() => {
    if (!searchQuery.trim()) {
      return suppliers;
    }
    const q = searchQuery.toLowerCase().trim();
    return suppliers.filter((s) => {
      const name = (s.name || '').toLowerCase();
      const phone = (s.phone || '').toLowerCase();
      const address = (s.address || '').toLowerCase();
      return name.includes(q) || phone.includes(q) || address.includes(q);
    });
  }, [suppliers, searchQuery]);

  const handleQuickAddSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = draft.name.trim();
    const cleanPhone = draft.phone.trim();
    const cleanAddress = draft.address.trim();
    const openingDebt = Math.max(0, Number(draft.initialDebt) || 0);

    if (!cleanName) {
      setErrorMsg('يرجى إدخال اسم المورد أو الشركة');
      return;
    }
    const ownerId = profile?.ownerId || profile?.uid || 'main_store';
    const storeId = (profile as any)?.shopId || profile?.storeId || ownerId;

    setIsSaving(true);
    setErrorMsg(null);
    try {
      const supRef = doc(collection(db, 'suppliers'));
      const newSupplier: Supplier = {
        id: supRef.id,
        ownerId,
        name: cleanName,
        phone: cleanPhone,
        address: cleanAddress,
        debt: openingDebt
      };
      await setDoc(supRef, {
        ...newSupplier,
        storeId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });

      if (onSupplierCreated) {
        onSupplierCreated(newSupplier);
      }
      onSelectSupplier(newSupplier);
      setDraft({ name: '', phone: '', address: '', initialDebt: '' });
      setIsAddOpen(false);
      setIsOpen(false);
    } catch (err: any) {
      console.error('Error creating supplier:', err);
      setErrorMsg(err?.message || 'حدث خطأ أثناء حفظ المورد');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className={`relative space-y-2 text-right ${className}`} ref={dropdownRef} dir="rtl">
      {selectedSupplier ? (
        <div className="p-3 bg-amber-500/10 rounded-2xl border border-amber-500/30 flex flex-wrap items-center justify-between gap-2 animate-fadeIn">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500/20 text-[#f5d77f] flex items-center justify-center font-black shrink-0">
              <Building2 size={18} />
            </div>
            <div>
              <div className="text-xs sm:text-sm font-black text-slate-900 dark:text-white">
                {selectedSupplier.name}
                {selectedSupplier.address && (
                  <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 mr-1">
                    ({selectedSupplier.address})
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-500 dark:text-slate-300 font-bold mt-0.5">
                {selectedSupplier.phone && <span className="font-mono">📞 {selectedSupplier.phone}</span>}
                <span>
                  رصيد المورد: <strong className="text-amber-500">{Number(selectedSupplier.debt || 0).toLocaleString()} ر.ي</strong>
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                onSelectSupplier(null);
                setIsOpen(true);
                setSearchQuery('');
              }}
              className="px-2.5 py-1 bg-white dark:bg-[#131926] text-slate-700 dark:text-slate-200 hover:text-amber-400 border border-slate-200 dark:border-slate-700 rounded-xl text-[11px] font-bold transition-all cursor-pointer"
            >
              تغيير المورد
            </button>
            <button
              type="button"
              onClick={() => onSelectSupplier(null)}
              className="p-1 text-slate-400 hover:text-rose-500 rounded-lg transition-all cursor-pointer"
              title="مسح المورد المحدد"
            >
              <X size={15} />
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <button
              type="button"
              onClick={() => {
                setIsOpen((prev) => !prev);
                setIsAddOpen(false);
              }}
              className="px-2.5 py-1.5 bg-amber-500/15 hover:bg-amber-500/25 text-amber-600 dark:text-[#f5d77f] border border-amber-500/40 rounded-xl text-[11px] font-black transition-all flex items-center gap-1 cursor-pointer"
            >
              <Search size={13} />
              <span>بحث / إظهار موردي المحل ({suppliers.length})</span>
              <ChevronDown size={13} className={`transition-transform ${isOpen ? 'rotate-180' : ''}`} />
            </button>

            <button
              type="button"
              onClick={() => {
                setIsAddOpen((prev) => !prev);
                setIsOpen(false);
              }}
              className="px-2.5 py-1.5 bg-emerald-500 hover:bg-emerald-600 text-slate-950 rounded-xl text-[11px] font-black transition-all flex items-center gap-1 shadow-sm cursor-pointer"
            >
              <UserPlus size={13} />
              <span>+ إضافة مورد جديد</span>
            </button>
          </div>

          <div className="relative flex items-center">
            <Search className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
            <input
              type="text"
              placeholder={placeholder}
              value={searchQuery}
              onFocus={() => setIsOpen(true)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setIsOpen(true);
              }}
              className="w-full pr-9 pl-8 py-2.5 bg-slate-50 dark:bg-[#161b22] border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold outline-none focus:border-[#d4af37] transition-all"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 cursor-pointer"
              >
                <X size={13} />
              </button>
            )}
          </div>
        </div>
      )}

      {/* نموذج إضافة مورد جديد سريع */}
      {isAddOpen && (
        <form
          onSubmit={handleQuickAddSupplier}
          className="p-3 bg-white dark:bg-[#131926] border-2 border-emerald-500/50 rounded-2xl space-y-2.5 shadow-xl animate-fadeIn z-50"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-emerald-500 dark:text-emerald-400 flex items-center gap-1">
              <UserPlus size={14} />
              <span>إضافة مورد جديد للمحل واعتماده:</span>
            </span>
            <button
              type="button"
              onClick={() => setIsAddOpen(false)}
              className="text-slate-400 hover:text-white text-xs cursor-pointer"
            >
              ✕
            </button>
          </div>

          {errorMsg && (
            <div className="p-2 rounded-lg bg-rose-500/15 border border-rose-500/40 text-rose-400 text-[11px] font-bold">
              {errorMsg}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="text"
              required
              placeholder="اسم المورد أو الشركة *"
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              className="w-full p-2 bg-slate-50 dark:bg-[#0b0f17] text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-bold outline-none focus:border-emerald-400"
            />
            <input
              type="tel"
              placeholder="رقم الهاتف / الجوال (77xxxxxxx)"
              value={draft.phone}
              onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
              className="w-full p-2 bg-slate-50 dark:bg-[#0b0f17] text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-mono font-bold outline-none focus:border-emerald-400"
            />
            <input
              type="text"
              placeholder="العنوان أو اسم المؤسسة (اختياري)"
              value={draft.address}
              onChange={(e) => setDraft({ ...draft, address: e.target.value })}
              className="w-full p-2 bg-slate-50 dark:bg-[#0b0f17] text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-bold outline-none focus:border-emerald-400"
            />
            <input
              type="number"
              placeholder="رصيد افتتاحي للمورد إن وجد (0)"
              value={draft.initialDebt}
              onChange={(e) => setDraft({ ...draft, initialDebt: e.target.value })}
              className="w-full p-2 bg-slate-50 dark:bg-[#0b0f17] text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-mono font-bold outline-none focus:border-emerald-400"
            />
          </div>

          <button
            type="submit"
            disabled={isSaving}
            className="w-full py-2.5 bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-400 hover:to-emerald-500 text-slate-950 font-black rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow"
          >
            {isSaving ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
            <span>حفظ المورد واختياره في الفاتورة</span>
          </button>
        </form>
      )}

      {/* قائمة نتائج بحث واختيار الموردين */}
      {isOpen && !selectedSupplier && (
        <div className="absolute z-50 right-0 left-0 mt-1 bg-white dark:bg-[#0f141e] border-2 border-[#d4af37] rounded-2xl shadow-2xl max-h-64 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 animate-fadeIn">
          <div
            onClick={() => {
              setIsAddOpen(true);
              setIsOpen(false);
            }}
            className="p-2.5 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-300 cursor-pointer flex items-center justify-between transition-colors"
          >
            <div className="flex items-center gap-2">
              <UserPlus size={15} />
              <span className="text-xs font-black">+ إضافة مورد جديد فوري للمحل</span>
            </div>
            <span className="text-[10px] font-black">إضافة الآن</span>
          </div>

          {filteredSuppliers.length > 0 ? (
            filteredSuppliers.map((supplier) => (
              <div
                key={supplier.id}
                onClick={() => {
                  onSelectSupplier(supplier);
                  setIsOpen(false);
                }}
                className="p-2.5 hover:bg-amber-500/10 cursor-pointer flex items-center justify-between transition-colors"
              >
                <div className="min-w-0 flex-1 pl-2">
                  <div className="text-xs font-black text-slate-900 dark:text-white truncate">
                    {supplier.name}
                    {supplier.address && (
                      <span className="text-[10px] text-slate-400 font-bold mr-1">
                        ({supplier.address})
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-[10px] text-slate-400 font-mono mt-0.5">
                    {supplier.phone && <span>📞 {supplier.phone}</span>}
                    {Number(supplier.debt || 0) > 0 && (
                      <span className="text-amber-400 font-bold">
                        رصيد: {Number(supplier.debt).toLocaleString()} ر.ي
                      </span>
                    )}
                  </div>
                </div>
                <span className="text-[10px] text-[#f5d77f] font-black shrink-0">اختيار ✓</span>
              </div>
            ))
          ) : (
            <div className="p-4 text-center text-xs text-slate-400 font-bold space-y-2">
              <p>لا يوجد مورد مطابق للبحث ({searchQuery})</p>
              <button
                type="button"
                onClick={() => {
                  setDraft((prev) => ({ ...prev, name: searchQuery }));
                  setIsAddOpen(true);
                  setIsOpen(false);
                }}
                className="px-3 py-1.5 bg-emerald-500 text-slate-950 rounded-xl text-xs font-black inline-flex items-center gap-1 cursor-pointer"
              >
                <UserPlus size={13} />
                <span>+ إضافة "{searchQuery || 'مورد جديد'}" الآن</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

import React, { useState, useEffect } from 'react';
import { UserProfile } from '../types';
import { CashDrawerReconciliationTab } from '../components/CashDrawerReconciliationTab';
import { db } from '../firebase';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { 
  Coins, 
  ShieldCheck, 
  Sparkles, 
  ArrowRight, 
  HelpCircle,
  FileCheck2,
  DollarSign
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';

interface CashDrawerReconciliationPageProps {
  profile: UserProfile | null;
}

export default function CashDrawerReconciliationPage({ profile }: CashDrawerReconciliationPageProps) {
  const navigate = useNavigate();
  const [boxes, setBoxes] = useState<any[]>([]);

  useEffect(() => {
    if (!profile?.ownerId) return;
    const q = query(
      collection(db, 'stores', profile.ownerId, 'customBoxes')
    );
    const unsub = onSnapshot(q, (snap) => {
      const bList = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      setBoxes(bList);
    }, (err) => console.warn('Boxes listener notice:', err));
    return () => unsub();
  }, [profile?.ownerId]);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-navy-950 p-4 sm:p-6 lg:p-8 space-y-6" dir="rtl">
      {/* Top Breadcrumb & Page Banner */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-5 rounded-3xl bg-gradient-to-r from-emerald-950 via-navy-900 to-slate-900 border border-emerald-500/30 text-white shadow-xl">
        <div className="flex items-center gap-4">
          <div className="p-3.5 rounded-2xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 shadow-inner">
            <Coins className="w-8 h-8 text-emerald-400" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl sm:text-2xl font-black text-white">
                صفحة الفايدة والعجز (تسوية وإغلاق الدرج واليومية)
              </h1>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                المحور الرقابي الأول ✅
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-300 mt-1 max-w-2xl font-medium leading-relaxed">
              توثيق جرد الدرج الفعلي ومطابقته مع رصيد النظام الدفتري، احتساب الفارق فورياً (فائض 🟢 / عجز 🔴 / مطابقة 100%)، ترحيل الفائض للأمانات أو قيد العجز على ذمة الكاشير مع توثيق الكاميرات والملاحظات.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-end sm:self-center">
          <button
            type="button"
            onClick={() => navigate('/sales')}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition-colors cursor-pointer border border-white/10"
          >
            <span>نقطة البيع (الكاشير)</span>
            <ArrowRight size={14} className="rotate-180" />
          </button>
        </div>
      </div>

      {/* Main Tab Component */}
      <CashDrawerReconciliationTab 
        profile={profile} 
        combinedBoxesForSelect={boxes} 
      />
    </div>
  );
}

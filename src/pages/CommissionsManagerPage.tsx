import React, { useState, useEffect } from 'react';
import { UserProfile, InventoryItem, Customer, Supplier } from '../types';
import { CommissionsManagerTab } from '../components/CommissionsManagerTab';
import { db } from '../firebase';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { 
  Percent, 
  Sparkles, 
  ArrowRight, 
  Gift, 
  Coins, 
  Users, 
  CheckCircle2,
  FileSpreadsheet
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';

interface CommissionsManagerPageProps {
  profile: UserProfile | null;
}

export default function CommissionsManagerPage({ profile }: CommissionsManagerPageProps) {
  const navigate = useNavigate();
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);

  useEffect(() => {
    if (!profile?.ownerId) return;

    // Load Inventory for selecting products with commissions
    const qInv = query(
      collection(db, 'inventory'),
      where('ownerId', '==', profile.ownerId)
    );
    const unsubInv = onSnapshot(qInv, (snap) => {
      const items = snap.docs.map(d => ({ id: d.id, ...d.data() } as InventoryItem));
      setInventory(items);
    }, (err) => console.warn('Inventory listener notice:', err));

    // Load Customers for selecting specific beneficiaries
    const qCust = query(
      collection(db, 'customers'),
      where('ownerId', '==', profile.ownerId)
    );
    const unsubCust = onSnapshot(qCust, (snap) => {
      const cList = snap.docs.map(d => ({ id: d.id, ...d.data() } as Customer));
      setCustomers(cList);
    }, (err) => console.warn('Customers listener notice:', err));

    // Load Suppliers for commission cost charging option
    const qSupp = query(
      collection(db, 'suppliers'),
      where('ownerId', '==', profile.ownerId)
    );
    const unsubSupp = onSnapshot(qSupp, (snap) => {
      const sList = snap.docs.map(d => ({ id: d.id, ...d.data() } as Supplier));
      setSuppliers(sList);
    }, (err) => console.warn('Suppliers listener notice:', err));

    return () => {
      unsubInv();
      unsubCust();
      unsubSupp();
    };
  }, [profile?.ownerId]);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-navy-950 p-4 sm:p-6 lg:p-8 space-y-6" dir="rtl">
      {/* Top Breadcrumb & Page Banner */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-5 rounded-3xl bg-gradient-to-r from-indigo-950 via-navy-900 to-purple-950 border border-indigo-500/30 text-white shadow-xl">
        <div className="flex items-center gap-4">
          <div className="p-3.5 rounded-2xl bg-indigo-500/20 text-indigo-400 border border-indigo-500/40 shadow-inner">
            <Gift className="w-8 h-8 text-indigo-400" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl sm:text-2xl font-black text-white">
                منظومة العمولات المتطورة وضبط المنتجات والسلة
              </h1>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                المحور الرقابي الثاني ✅
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-300 mt-1 max-w-2xl font-medium leading-relaxed">
              شاشة ضبط عمولة لأي منتج أو أصناف متعددة (مبلغ ثابت أو نسبة)، تحديد المستحقين (تجار جملة فقط أو عملاء محددين)، شروط الاستحقاق (فوري أو مؤجل لاحق)، وطرق التسليم (كاش، حوالة، بونص، أو خصم دين) مع سجل وتوثيق صرف العمولات.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-end sm:self-center">
          <button
            type="button"
            onClick={() => navigate('/sales')}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition-colors cursor-pointer border border-white/10"
          >
            <span>نقطة البيع (السلة)</span>
            <ArrowRight size={14} className="rotate-180" />
          </button>
        </div>
      </div>

      {/* Main Tab Component */}
      <CommissionsManagerTab 
        profile={profile}
        inventoryItems={inventory}
        customers={customers}
        suppliers={suppliers}
      />
    </div>
  );
}

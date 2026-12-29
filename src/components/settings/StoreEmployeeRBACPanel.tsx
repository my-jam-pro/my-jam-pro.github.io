import React, { useEffect, useState } from 'react';
import { collection, doc, onSnapshot, query, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore';
import { ShieldCheck, Users, Eye, EyeOff, Lock, Unlock, DollarSign, FileSpreadsheet, Tag, CheckCircle2, RotateCcw, Loader2, Wrench, Calculator, Package, ShoppingCart } from 'lucide-react';
import { db } from '../../firebase';
import { EmployeePermissions, UserProfile, UserRole } from '../../types';
import { MultiTenantService } from '../../services/multiTenantService';
import { isProjectMasterOwner } from '../../utils/businessPermissions';

interface StoreEmployeeRBACPanelProps {
  profile: UserProfile | null;
}

export default function StoreEmployeeRBACPanel({ profile }: StoreEmployeeRBACPanelProps) {
  const [employees, setEmployees] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingUid, setSavingUid] = useState<string | null>(null);
  const [roleFilter, setRoleFilter] = useState<'all' | 'cashier' | 'engineer' | 'inventory_manager' | 'accountant'>('all');
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const effectiveOwnerId = MultiTenantService.getEffectiveStoreId(profile);
  const isOwner = MultiTenantService.isStoreOwnerOrSuperAdmin(profile);

  useEffect(() => {
    if (!effectiveOwnerId && !isProjectMasterOwner(profile)) {
      setLoading(false);
      return;
    }

    const q = query(collection(db, 'users'), where('ownerId', '==', effectiveOwnerId));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ uid: d.id, ...d.data() } as UserProfile))
          .filter((u) => {
            const role = String(u.role || '').toLowerCase();
            return (
              role !== 'customer' &&
              role !== 'owner' &&
              role !== 'superadmin' &&
              role !== 'developer' &&
              role !== 'wholesaler' &&
              role !== 'retailer' &&
              u.status !== 'deleted' &&
              u.isDeleted !== true
            );
          });
        setEmployees(list);
        setLoading(false);
      },
      () => {
        setLoading(false);
      }
    );

    return () => unsub();
  }, [effectiveOwnerId, profile]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 2600);
  };

  const getResolvedPermissions = (emp: UserProfile): EmployeePermissions => {
    const defaults = MultiTenantService.getDefaultPermissionsForRole(emp.role);
    const raw = emp.permissions || {};

    const canViewCost =
      emp.hideCostPrice === true || emp.hideNetProfit === true
        ? false
        : typeof raw.canViewCostPrice === 'boolean'
        ? raw.canViewCostPrice
        : typeof raw.canSeeBuyPrice === 'boolean'
        ? raw.canSeeBuyPrice
        : Boolean(defaults.canViewCostPrice);

    const canViewFinancials =
      typeof raw.canViewFinancialReportsAndVaults === 'boolean'
        ? raw.canViewFinancialReportsAndVaults
        : typeof raw.canAccessFinancials === 'boolean'
        ? raw.canAccessFinancials
        : Boolean(defaults.canViewFinancialReportsAndVaults);

    const canEditPrices =
      typeof raw.canEditPricesAndDiscounts === 'boolean'
        ? raw.canEditPricesAndDiscounts
        : typeof raw.canGiveDiscount === 'boolean'
        ? raw.canGiveDiscount
        : Boolean(defaults.canEditPricesAndDiscounts);

    return {
      ...defaults,
      ...raw,
      canViewCostPrice: canViewCost,
      canSeeBuyPrice: canViewCost,
      canViewFinancialReportsAndVaults: canViewFinancials,
      canAccessFinancials: canViewFinancials,
      canEditPricesAndDiscounts: canEditPrices,
      canGiveDiscount: canEditPrices
    };
  };

  const handlePermissionToggle = async (
    emp: UserProfile,
    key: 'canViewCostPrice' | 'canViewFinancialReportsAndVaults' | 'canEditPricesAndDiscounts',
    nextValue: boolean
  ) => {
    if (!isOwner || !emp.uid) return;
    setSavingUid(emp.uid);
    try {
      const currentPerms = getResolvedPermissions(emp);
      const updatedPerms: EmployeePermissions = {
        ...currentPerms,
        [key]: nextValue
      };

      if (key === 'canViewCostPrice') {
        updatedPerms.canSeeBuyPrice = nextValue;
      } else if (key === 'canViewFinancialReportsAndVaults') {
        updatedPerms.canAccessFinancials = nextValue;
      } else if (key === 'canEditPricesAndDiscounts') {
        updatedPerms.canGiveDiscount = nextValue;
        updatedPerms.canSetRepairPrice = nextValue;
      }

      const payload: Record<string, any> = {
        permissions: updatedPerms,
        hideCostPrice: !updatedPerms.canViewCostPrice,
        hideNetProfit: !updatedPerms.canViewCostPrice,
        updatedAt: serverTimestamp()
      };

      await updateDoc(doc(db, 'users', emp.uid), payload);
      if (effectiveOwnerId) {
        await setDoc(
          doc(db, 'stores', effectiveOwnerId, 'employees', emp.uid),
          {
            uid: emp.uid,
            ownerId: effectiveOwnerId,
            storeId: effectiveOwnerId,
            role: emp.role,
            ...payload
          },
          { merge: true }
        );
      }

      showToast(`تم تحديث صلاحيات ${emp.name} بنجاح`);
    } catch (err: any) {
      showToast(`تعذر حفظ الصلاحية: ${err?.message || 'خطأ غير معروف'}`);
    } finally {
      setSavingUid(null);
    }
  };

  const handleRoleChange = async (emp: UserProfile, newRole: UserRole) => {
    if (!isOwner || !emp.uid) return;
    setSavingUid(emp.uid);
    try {
      const roleDefaults = MultiTenantService.getDefaultPermissionsForRole(newRole);
      const payload: Record<string, any> = {
        role: newRole,
        permissions: roleDefaults,
        hideCostPrice: !roleDefaults.canViewCostPrice,
        hideNetProfit: !roleDefaults.canViewCostPrice,
        updatedAt: serverTimestamp()
      };

      await updateDoc(doc(db, 'users', emp.uid), payload);
      if (effectiveOwnerId) {
        await setDoc(
          doc(db, 'stores', effectiveOwnerId, 'employees', emp.uid),
          {
            uid: emp.uid,
            ownerId: effectiveOwnerId,
            storeId: effectiveOwnerId,
            ...payload
          },
          { merge: true }
        );
      }
      showToast(`تم تغيير الدور الوظيفي لـ ${emp.name} وضبط الصلاحيات الافتراضية`);
    } catch (err: any) {
      showToast(`تعذر تغيير الدور: ${err?.message || ''}`);
    } finally {
      setSavingUid(null);
    }
  };

  const getRoleMeta = (role: string) => {
    const r = String(role || '').toLowerCase();
    if (r === 'cashier' || r === 'sales') {
      return { label: 'كاشير / مبيعات', badgeClass: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30', icon: ShoppingCart };
    }
    if (r === 'engineer' || r === 'technician') {
      return { label: 'فني / مهندس صيانة', badgeClass: 'bg-sky-500/15 text-sky-400 border-sky-500/30', icon: Wrench };
    }
    if (r === 'inventory_manager' || r === 'warehouse' || r === 'staff' || r === 'packer') {
      return { label: 'أمين مستودع', badgeClass: 'bg-purple-500/15 text-purple-400 border-purple-500/30', icon: Package };
    }
    if (r === 'accountant') {
      return { label: 'محاسب مالي', badgeClass: 'bg-amber-500/15 text-amber-400 border-amber-500/30', icon: Calculator };
    }
    if (r === 'manager' || r === 'admin') {
      return { label: 'مدير فرع', badgeClass: 'bg-indigo-500/15 text-indigo-400 border-indigo-500/30', icon: ShieldCheck };
    }
    return { label: 'موظف', badgeClass: 'bg-slate-500/15 text-slate-300 border-slate-500/30', icon: Users };
  };

  const filteredEmployees = employees.filter((emp) => {
    if (roleFilter === 'all') return true;
    const r = String(emp.role || '').toLowerCase();
    if (roleFilter === 'cashier') return r === 'cashier' || r === 'sales';
    if (roleFilter === 'engineer') return r === 'engineer' || r === 'technician';
    if (roleFilter === 'inventory_manager') return r === 'inventory_manager' || r === 'warehouse' || r === 'staff' || r === 'packer';
    if (roleFilter === 'accountant') return r === 'accountant';
    return true;
  });

  if (!isOwner) {
    return (
      <div className="p-8 rounded-3xl bg-white dark:bg-navy-800 border border-gray-100 dark:border-navy-700 text-center space-y-3" dir="rtl">
        <Lock className="mx-auto text-amber-500" size={36} />
        <h4 className="text-base font-black text-navy-900 dark:text-white">إدارة الصلاحيات الدقيقة محصورة بصاحب المحل</h4>
        <p className="text-xs text-gray-500">لا يمكن للموظفين تعديل صلاحيات الأسعار أو التقارير المالية أو كشف أسعار التكلفة.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6" dir="rtl">
      {/* Header Banner */}
      <div className="p-6 rounded-3xl bg-gradient-to-l from-navy-950 via-navy-900 to-slate-900 text-white border border-white/10 shadow-xl flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 flex items-center justify-center shrink-0">
            <ShieldCheck size={26} />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-lg font-black text-white">إدارة الصلاحيات الدقيقة داخل المتجر (Store RBAC)</h3>
              <span className="px-2.5 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 text-[10px] font-black border border-emerald-500/30">
                حماية تلقائية للتكلفة والأرباح
              </span>
            </div>
            <p className="text-xs text-slate-300 mt-1 leading-relaxed">
              يتم إخفاء أسعار التكلفة وهوامش الربح والتقارير المالية تلقائياً عن الكاشير وفنيي الصيانة وأمناء المستودع ما لم تمنحهم الصلاحية صراحةً من هذه اللوحة.
            </p>
          </div>
        </div>

        {toastMsg && (
          <div className="px-4 py-2.5 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs font-black flex items-center gap-2 shrink-0">
            <CheckCircle2 size={16} />
            <span>{toastMsg}</span>
          </div>
        )}
      </div>

      {/* Role Filter Bar */}
      <div className="flex flex-wrap items-center gap-2 bg-white dark:bg-navy-800 p-2.5 rounded-2xl border border-gray-100 dark:border-navy-700">
        {[
          { id: 'all', label: 'جميع الموظفين', count: employees.length },
          { id: 'cashier', label: 'الكاشير والمبيعات', count: employees.filter(e => ['cashier', 'sales'].includes(String(e.role || '').toLowerCase())).length },
          { id: 'engineer', label: 'فنيو ومهندسو الصيانة', count: employees.filter(e => ['engineer', 'technician'].includes(String(e.role || '').toLowerCase())).length },
          { id: 'inventory_manager', label: 'أمناء المستودع', count: employees.filter(e => ['inventory_manager', 'warehouse', 'staff', 'packer'].includes(String(e.role || '').toLowerCase())).length },
          { id: 'accountant', label: 'المحاسبون', count: employees.filter(e => String(e.role || '').toLowerCase() === 'accountant').length }
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setRoleFilter(tab.id as any)}
            className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-2 cursor-pointer ${
              roleFilter === tab.id
                ? 'bg-brand-primary text-navy-950 shadow-sm'
                : 'text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-navy-700/60'
            }`}
          >
            <span>{tab.label}</span>
            <span className={`px-1.5 py-0.5 rounded-md text-[10px] ${roleFilter === tab.id ? 'bg-navy-950/20 text-navy-950' : 'bg-gray-200 dark:bg-navy-900 text-gray-500'}`}>
              {tab.count}
            </span>
          </button>
        ))}
      </div>

      {/* Employees Permission Matrix */}
      {loading ? (
        <div className="p-12 text-center text-gray-400 flex flex-col items-center gap-3">
          <Loader2 className="animate-spin text-brand-primary" size={28} />
          <span className="text-xs font-bold">جاري تحميل قائمة موظفي المتجر وصلاحياتهم...</span>
        </div>
      ) : filteredEmployees.length === 0 ? (
        <div className="p-10 rounded-3xl bg-white dark:bg-navy-800 border border-gray-100 dark:border-navy-700 text-center space-y-2">
          <Users className="mx-auto text-gray-400" size={36} />
          <p className="text-sm font-black text-navy-900 dark:text-white">لا يوجد موظفون مسجلون في هذا التصنيف حالياً</p>
          <p className="text-xs text-gray-500">يمكنك إضافة موظفين جدد (كاشير، فني صيانة، أمين مستودع، محاسب) من قسم إدارة المستخدمين.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {filteredEmployees.map((emp) => {
            const perms = getResolvedPermissions(emp);
            const roleMeta = getRoleMeta(emp.role);
            const RoleIcon = roleMeta.icon;
            const isSaving = savingUid === emp.uid;

            return (
              <div
                key={emp.uid}
                className="p-5 rounded-3xl bg-white dark:bg-navy-800 border border-gray-100 dark:border-navy-700 shadow-sm space-y-4 flex flex-col justify-between"
              >
                {/* Employee Info & Role Selector */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-gray-100 dark:border-navy-700">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-navy-900 text-brand-primary font-black text-base flex items-center justify-center shrink-0">
                      {emp.name?.[0] || 'م'}
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="text-sm font-black text-navy-900 dark:text-white">{emp.name}</h4>
                        <span className={`px-2 py-0.5 rounded-lg text-[10px] font-black border flex items-center gap-1 ${roleMeta.badgeClass}`}>
                          <RoleIcon size={11} />
                          {roleMeta.label}
                        </span>
                      </div>
                      <p className="text-[11px] text-gray-400 font-mono mt-0.5">{emp.phone || emp.username || emp.email}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <select
                      value={emp.role}
                      disabled={isSaving}
                      onChange={(e) => handleRoleChange(emp, e.target.value as UserRole)}
                      className="px-3 py-1.5 rounded-xl bg-gray-50 dark:bg-navy-900 border border-gray-200 dark:border-navy-700 text-xs font-bold text-navy-900 dark:text-white focus:outline-none focus:border-brand-primary"
                      title="تغيير الدور الوظيفي للموظف"
                    >
                      <option value="cashier">كاشير (Cashier)</option>
                      <option value="sales">مبيعات وكاشير (Sales)</option>
                      <option value="engineer">فني صيانة (Technician)</option>
                      <option value="inventory_manager">أمين مستودع (Warehouse)</option>
                      <option value="accountant">محاسب مالي (Accountant)</option>
                      <option value="manager">مدير فرع (Manager)</option>
                    </select>

                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => handleRoleChange(emp, emp.role)}
                      title="إعادة ضبط الصلاحيات للوضع الآمن الافتراضي حسب الدور"
                      className="p-2 rounded-xl bg-gray-100 dark:bg-navy-900 hover:bg-amber-500/20 text-gray-500 hover:text-amber-400 transition-colors cursor-pointer"
                    >
                      {isSaving ? <Loader2 size={14} className="animate-spin" /> : <RotateCcw size={14} />}
                    </button>
                  </div>
                </div>

                {/* 3 Granular Store RBAC Toggles */}
                <div className="space-y-2.5">
                  {/* 1. Cost Price & Profit Margin */}
                  <div className={`p-3.5 rounded-2xl border transition-all flex items-center justify-between gap-3 ${
                    perms.canViewCostPrice
                      ? 'bg-amber-500/5 border-amber-500/30'
                      : 'bg-gray-50/70 dark:bg-navy-900/50 border-gray-200/60 dark:border-navy-700/60'
                  }`}>
                    <div className="flex items-start gap-3">
                      <div className={`p-2 rounded-xl mt-0.5 ${perms.canViewCostPrice ? 'bg-amber-500/20 text-amber-400' : 'bg-gray-200 dark:bg-navy-800 text-gray-400'}`}>
                        {perms.canViewCostPrice ? <Eye size={16} /> : <EyeOff size={16} />}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-black text-navy-900 dark:text-white">
                            صلاحية عرض أسعار التكلفة وهامش الربح
                          </span>
                          <span className={`px-2 py-0.5 rounded text-[9px] font-black ${
                            perms.canViewCostPrice ? 'bg-amber-500/20 text-amber-400' : 'bg-emerald-500/15 text-emerald-400'
                          }`}>
                            {perms.canViewCostPrice ? 'مسموح للموظف' : 'مخفي تلقائياً 🔒'}
                          </span>
                        </div>
                        <p className="text-[10px] text-gray-500 dark:text-gray-400 mt-0.5">
                          يتحكم في إظهار أو إخفاء سعر الشراء الفعلي، تكلفة قطع الغيار، وصافي ربح الفاتورة أو بطاقة الصيانة.
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => handlePermissionToggle(emp, 'canViewCostPrice', !perms.canViewCostPrice)}
                      className={`w-12 h-6 rounded-full p-1 transition-colors flex items-center shrink-0 cursor-pointer ${
                        perms.canViewCostPrice ? 'bg-amber-500 justify-end' : 'bg-gray-300 dark:bg-navy-700 justify-start'
                      }`}
                    >
                      <div className="w-4 h-4 rounded-full bg-white shadow" />
                    </button>
                  </div>

                  {/* 2. Comprehensive Financial Reports & Vaults */}
                  <div className={`p-3.5 rounded-2xl border transition-all flex items-center justify-between gap-3 ${
                    perms.canViewFinancialReportsAndVaults
                      ? 'bg-emerald-500/5 border-emerald-500/30'
                      : 'bg-gray-50/70 dark:bg-navy-900/50 border-gray-200/60 dark:border-navy-700/60'
                  }`}>
                    <div className="flex items-start gap-3">
                      <div className={`p-2 rounded-xl mt-0.5 ${perms.canViewFinancialReportsAndVaults ? 'bg-emerald-500/20 text-emerald-400' : 'bg-gray-200 dark:bg-navy-800 text-gray-400'}`}>
                        <FileSpreadsheet size={16} />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-black text-navy-900 dark:text-white">
                            صلاحية عرض التقارير المالية الشاملة والخزائن
                          </span>
                          <span className={`px-2 py-0.5 rounded text-[9px] font-black ${
                            perms.canViewFinancialReportsAndVaults ? 'bg-emerald-500/20 text-emerald-400' : 'bg-slate-500/20 text-slate-400'
                          }`}>
                            {perms.canViewFinancialReportsAndVaults ? 'مسموح للموظف' : 'محجوب 🔒'}
                          </span>
                        </div>
                        <p className="text-[10px] text-gray-500 dark:text-gray-400 mt-0.5">
                          يتحكم في الوصول إلى المركز المالي، أرصدة الخزائن الرئيسية والبنوك، والأرشيف المالي الشامل للمتجر.
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => handlePermissionToggle(emp, 'canViewFinancialReportsAndVaults', !perms.canViewFinancialReportsAndVaults)}
                      className={`w-12 h-6 rounded-full p-1 transition-colors flex items-center shrink-0 cursor-pointer ${
                        perms.canViewFinancialReportsAndVaults ? 'bg-emerald-500 justify-end' : 'bg-gray-300 dark:bg-navy-700 justify-start'
                      }`}
                    >
                      <div className="w-4 h-4 rounded-full bg-white shadow" />
                    </button>
                  </div>

                  {/* 3. Edit Prices or Discounts */}
                  <div className={`p-3.5 rounded-2xl border transition-all flex items-center justify-between gap-3 ${
                    perms.canEditPricesAndDiscounts
                      ? 'bg-sky-500/5 border-sky-500/30'
                      : 'bg-gray-50/70 dark:bg-navy-900/50 border-gray-200/60 dark:border-navy-700/60'
                  }`}>
                    <div className="flex items-start gap-3">
                      <div className={`p-2 rounded-xl mt-0.5 ${perms.canEditPricesAndDiscounts ? 'bg-sky-500/20 text-sky-400' : 'bg-gray-200 dark:bg-navy-800 text-gray-400'}`}>
                        <Tag size={16} />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-black text-navy-900 dark:text-white">
                            صلاحية تعديل الأسعار أو الخصومات
                          </span>
                          <span className={`px-2 py-0.5 rounded text-[9px] font-black ${
                            perms.canEditPricesAndDiscounts ? 'bg-sky-500/20 text-sky-400' : 'bg-slate-500/20 text-slate-400'
                          }`}>
                            {perms.canEditPricesAndDiscounts ? 'مسموح للموظف' : 'أسعار ثابتة فقط 🔒'}
                          </span>
                        </div>
                        <p className="text-[10px] text-gray-500 dark:text-gray-400 mt-0.5">
                          يتحكم في إمكانية تغيير سعر البيع يدوياً في نقطة البيع/الصيانة أو منح خصومات نقدية على الفواتير.
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => handlePermissionToggle(emp, 'canEditPricesAndDiscounts', !perms.canEditPricesAndDiscounts)}
                      className={`w-12 h-6 rounded-full p-1 transition-colors flex items-center shrink-0 cursor-pointer ${
                        perms.canEditPricesAndDiscounts ? 'bg-sky-500 justify-end' : 'bg-gray-300 dark:bg-navy-700 justify-start'
                      }`}
                    >
                      <div className="w-4 h-4 rounded-full bg-white shadow" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

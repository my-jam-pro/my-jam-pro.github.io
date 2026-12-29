import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Coins,
  Crown,
  Layers,
  MessageSquare,
  Package,
  Settings,
  ShoppingBasket,
  ShoppingCart,
  Sparkles,
  Store,
  Truck,
  UserCheck,
  Users,
  Video,
  Wallet,
  Wrench,
  ArrowLeft
} from 'lucide-react';
import { UserProfile } from '../types';
import {
  JamWorkspacePillar,
  WORKSPACE_PILLAR_EVENT,
  getB2BHubTierPolicy,
  getRoleLandingDescriptor,
  getSavedWorkspacePillar,
  isWorkspaceModuleAllowed,
  saveWorkspacePillar
} from '../utils/jamStoreWorkspace';

interface DualHubCardItem {
  id: string;
  label: string;
  subtitle: string;
  path: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  accentClass: string;
  metric?: number;
}

interface JamWorkspaceDualHubProps {
  profile: UserProfile | null;
  counts?: {
    sales?: number;
    inventory?: number;
    maintenance?: number;
    customers?: number;
    employees?: number;
    b2bOrders?: number;
  };
}

export const JamWorkspaceDualHub: React.FC<JamWorkspaceDualHubProps> = ({
  profile,
  counts = {}
}) => {
  const navigate = useNavigate();
  const [activePillar, setActivePillar] = useState<JamWorkspacePillar>(() =>
    getSavedWorkspacePillar(profile?.uid)
  );

  useEffect(() => {
    setActivePillar(getSavedWorkspacePillar(profile?.uid));
  }, [profile?.uid]);

  useEffect(() => {
    const syncPillar = (e: Event) => {
      const next = (e as CustomEvent)?.detail?.pillar as JamWorkspacePillar | undefined;
      if (next === 'all' || next === 'erp' || next === 'b2b') {
        setActivePillar(next);
      } else {
        setActivePillar(getSavedWorkspacePillar(profile?.uid));
      }
    };
    window.addEventListener(WORKSPACE_PILLAR_EVENT, syncPillar);
    return () => window.removeEventListener(WORKSPACE_PILLAR_EVENT, syncPillar);
  }, [profile?.uid]);

  const handleSelectPillar = (pillar: JamWorkspacePillar) => {
    setActivePillar(pillar);
    saveWorkspacePillar(pillar, profile?.uid);
  };

  const tierPolicy = useMemo(() => getB2BHubTierPolicy(profile), [profile]);
  const roleLanding = useMemo(() => getRoleLandingDescriptor(profile), [profile]);

  // أ) القسم المحاسبي الخاص (ERP & POS)
  const erpItems = useMemo<DualHubCardItem[]>(() => {
    const raw: DualHubCardItem[] = [
      {
        id: 'sales',
        label: 'المبيعات (POS)',
        subtitle: 'كاشير التجزئة والفواتير',
        path: '/sales',
        icon: ShoppingCart,
        accentClass: 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50',
        metric: counts.sales
      },
      {
        id: 'wholesale-purchases',
        label: 'المشتريات',
        subtitle: 'فواتير الشراء والتوريد',
        path: '/wholesale-purchases',
        icon: ShoppingBasket,
        accentClass: 'text-sky-600 dark:text-sky-400 bg-sky-50 dark:bg-sky-950/50'
      },
      {
        id: 'inventory',
        label: 'المخزون',
        subtitle: 'الأصناف والأسعار والجرد',
        path: '/inventory',
        icon: Package,
        accentClass: 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/50',
        metric: counts.inventory
      },
      {
        id: 'maintenance',
        label: 'الصيانة',
        subtitle: 'الورشة والأجهزة والضمان',
        path: '/maintenance',
        icon: Wrench,
        accentClass: 'text-orange-600 dark:text-orange-400 bg-orange-50 dark:bg-orange-950/50',
        metric: counts.maintenance
      },
      {
        id: 'cash-drawer',
        label: 'الفائض والعجز',
        subtitle: 'تسوية وإغلاق الدرج',
        path: '/cash-drawer',
        icon: Coins,
        accentClass: 'text-lime-600 dark:text-lime-400 bg-lime-50 dark:bg-lime-950/50'
      },
      {
        id: 'finances',
        label: 'الصناديق والخزائن',
        subtitle: 'النقد والبنوك والسندات',
        path: '/finances',
        icon: Wallet,
        accentClass: 'text-teal-600 dark:text-teal-400 bg-teal-50 dark:bg-teal-950/50'
      },
      {
        id: 'customers',
        label: 'الزبائن',
        subtitle: 'الحسابات والديون والقبض',
        path: '/customers',
        icon: UserCheck,
        accentClass: 'text-cyan-600 dark:text-cyan-400 bg-cyan-50 dark:bg-cyan-950/50',
        metric: counts.customers
      },
      {
        id: 'users',
        label: 'الموظفين',
        subtitle: 'الأدوار الـ 7 والصلاحيات',
        path: '/users',
        icon: Users,
        accentClass: 'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/50',
        metric: counts.employees
      },
      {
        id: 'reports',
        label: 'التقارير',
        subtitle: 'الأرباح والمبيعات والأرشيف',
        path: '/reports',
        icon: BarChart3,
        accentClass: 'text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/50'
      },
      {
        id: 'settings',
        label: 'إعدادات المتجر',
        subtitle: 'الهوية، العملات والنسخ',
        path: '/settings',
        icon: Settings,
        accentClass: 'text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800'
      }
    ];
    return raw.filter((item) => isWorkspaceModuleAllowed(item.id, profile));
  }, [profile, counts.sales, counts.inventory, counts.maintenance, counts.customers, counts.employees]);

  // ب) قسم السوق والربط (B2B Hub) — يلتزم بهرم الطبقات 0..5 (تاجر التجزئة طبقة 4 محصور بالطلب من الأعلى + عروض المواطنين ومشاركة للجميع)
  const b2bItems = useMemo<DualHubCardItem[]>(() => {
    const raw: DualHubCardItem[] = tierPolicy.isRetailerTier4
      ? [
          {
            id: 'market',
            label: 'الطلب من الطبقات الأعلى',
            subtitle: 'الشراء من المستوردين وتجار الجملة (1–3)',
            path: '/market',
            icon: Crown,
            accentClass: 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/50',
            metric: counts.b2bOrders
          },
          {
            id: 'open-demand',
            label: 'سوق الطلبات العامة',
            subtitle: 'طلب قطع غيار وبضائع من الموردين',
            path: '/open-demand',
            icon: Layers,
            accentClass: 'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/50'
          },
          {
            id: 'reels-manager',
            label: 'عروض المواطنين / مشاركة للجميع',
            subtitle: 'نشر عروضك لزبائنك أو لجميع المواطنين',
            path: '/reels-manager',
            icon: Video,
            accentClass: 'text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/50'
          },
          {
            id: 'delivery',
            label: 'مكاتب الأمانات والتوصيل',
            subtitle: 'الطرود، المناديب، ومكاتب الأمانات',
            path: '/delivery',
            icon: Truck,
            accentClass: 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50'
          },
          {
            id: 'chat',
            label: 'الدردشة بين التجار',
            subtitle: 'التواصل المباشر مع الموردين والتجار',
            path: '/chat',
            icon: MessageSquare,
            accentClass: 'text-pink-600 dark:text-pink-400 bg-pink-50 dark:bg-pink-950/50'
          }
        ]
      : [
          {
            id: 'market',
            label: 'سوق الطلبات والشراء',
            subtitle: 'التوريد والربط بين التجار والموردين',
            path: '/market',
            icon: Crown,
            accentClass: 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/50',
            metric: counts.b2bOrders
          },
          {
            id: 'wholesale-pos',
            label: 'مبيعات الجملة (B2B)',
            subtitle: 'البيع لتجار الطبقات الأدنى في الهرم',
            path: '/wholesale-pos',
            icon: Store,
            accentClass: 'text-yellow-600 dark:text-yellow-400 bg-yellow-50 dark:bg-yellow-950/50'
          },
          {
            id: 'reels-manager',
            label: 'الإعلانات الهرمية والعروض',
            subtitle: 'نشر العروض نحو الطبقات الأدنى',
            path: '/reels-manager',
            icon: Video,
            accentClass: 'text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/50'
          },
          {
            id: 'operations-customers',
            label: 'نشر العروض والتجارة الذكية',
            subtitle: 'إدارة العروض وترويج الأصناف',
            path: '/operations-customers',
            icon: Sparkles,
            accentClass: 'text-cyan-600 dark:text-cyan-400 bg-cyan-50 dark:bg-cyan-950/50'
          },
          {
            id: 'delivery',
            label: 'مكاتب الأمانات والتوصيل',
            subtitle: 'الطرود، المناديب، ومكاتب الأمانات',
            path: '/delivery',
            icon: Truck,
            accentClass: 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50'
          },
          {
            id: 'chat',
            label: 'الدردشة بين التجار',
            subtitle: 'المراسلة المباشرة والربط التجاري',
            path: '/chat',
            icon: MessageSquare,
            accentClass: 'text-pink-600 dark:text-pink-400 bg-pink-50 dark:bg-pink-950/50'
          }
        ];

    return raw.filter((item) => isWorkspaceModuleAllowed(item.id, profile));
  }, [profile, tierPolicy.isRetailerTier4, counts.b2bOrders]);

  const hasErp = erpItems.length > 0;
  const hasB2b = b2bItems.length > 0;

  if (!hasErp && !hasB2b) {
    return null;
  }

  const effectivePillar: JamWorkspacePillar =
    hasErp && hasB2b ? activePillar : hasErp ? 'erp' : 'b2b';

  // في قسم «الكل» فقط يتم إخفاء القسمين أ و ب لتبقى صفحة لوحة التحكم مضغوطة، ويظهران فور اختيار تبويب أ أو ب
  const showErpSection = hasErp && effectivePillar === 'erp';
  const showB2bSection = hasB2b && effectivePillar === 'b2b';
  const hasVisibleSection = showErpSection || showB2bSection;

  return (
    <section
      id="jam-dual-workspace-hub"
      className={`bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 sm:p-4 ${hasVisibleSection ? 'space-y-3' : ''}`}
      dir="rtl"
    >
      {/* Top Bar: Dual-Pillar Segmented Switcher + Role & Tier Context */}
      <div className={`flex flex-col md:flex-row md:items-center justify-between gap-2.5 ${hasVisibleSection ? 'pb-3 border-b border-slate-200/80 dark:border-slate-800' : ''}`}>
        <div className="flex items-center gap-2.5 flex-wrap">
          <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white tracking-tight">
            محاور العمل داخل Jam Store
          </h2>
          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {tierPolicy.descriptor.shortLabelAr} (طبقة {tierPolicy.tierLevel})
          </span>
          {roleLanding.canonicalStaffRole && roleLanding.defaultRoute !== '/dashboard' && (
            <button
              type="button"
              onClick={() => navigate(roleLanding.defaultRoute)}
              className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-[11px] font-black flex items-center gap-1 whitespace-nowrap transition-colors cursor-pointer"
            >
              <span>شاشة {roleLanding.roleLabelAr}</span>
              <ArrowLeft size={12} />
            </button>
          )}
        </div>

        {hasErp && hasB2b && (
          <div
            className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 self-start md:self-auto"
            role="tablist"
            aria-label="اختيار محور العمل"
          >
            <button
              type="button"
              role="tab"
              aria-selected={effectivePillar === 'all'}
              onClick={() => handleSelectPillar('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-black whitespace-nowrap transition-colors cursor-pointer ${
                effectivePillar === 'all'
                  ? 'bg-slate-900 text-white dark:bg-amber-500 dark:text-slate-950'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              الكل
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={effectivePillar === 'erp'}
              onClick={() => handleSelectPillar('erp')}
              className={`px-3 py-1.5 rounded-lg text-xs font-black whitespace-nowrap transition-colors cursor-pointer ${
                effectivePillar === 'erp'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              أ) المحاسبي ERP &amp; POS
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={effectivePillar === 'b2b'}
              onClick={() => handleSelectPillar('b2b')}
              className={`px-3 py-1.5 rounded-lg text-xs font-black whitespace-nowrap transition-colors cursor-pointer ${
                effectivePillar === 'b2b'
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              ب) السوق والربط B2B Hub
            </button>
          </div>
        )}
      </div>

      {/* Dual-Pillar Grids — يظهر فقط عند اختيار قسم أ أو قسم ب */}
      {hasVisibleSection && (
      <div className={`grid grid-cols-1 ${showErpSection && showB2bSection ? 'xl:grid-cols-12' : ''} gap-3.5`}>
        {/* أ) القسم المحاسبي الخاص (ERP & POS) */}
        {showErpSection && (
          <div
            className={`${
              showErpSection && showB2bSection ? 'xl:col-span-7' : 'w-full'
            } rounded-xl border border-emerald-200/80 dark:border-emerald-900/60 bg-slate-50/70 dark:bg-slate-950/60 p-3 space-y-2.5`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-7 h-7 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
                  <Store size={15} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white truncate">
                    أ) القسم المحاسبي الخاص (ERP &amp; POS)
                  </h3>
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                    المبيعات، المشتريات، المخزون، الصيانة، الفائض والعجز، الزبائن، الموظفين، التقارير والإعدادات
                  </p>
                </div>
              </div>
              <span className="text-[11px] font-mono font-black tabular-nums text-emerald-700 dark:text-emerald-400 shrink-0">
                {erpItems.length} أقسام
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2">
              {erpItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={`hub-erp-${item.id}`}
                    type="button"
                    onClick={() => navigate(item.path)}
                    className="group flex flex-col items-start text-right p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 hover:border-emerald-500/60 dark:hover:border-emerald-500/50 transition-colors cursor-pointer"
                  >
                    <div className="w-full flex items-center justify-between mb-1.5">
                      <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${item.accentClass}`}>
                        <Icon size={16} />
                      </div>
                      {typeof item.metric === 'number' && (
                        <span className="text-[11px] font-mono font-black tabular-nums text-slate-500 dark:text-slate-400">
                          {item.metric}
                        </span>
                      )}
                    </div>
                    <span className="text-xs font-black text-slate-900 dark:text-white group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors line-clamp-1">
                      {item.label}
                    </span>
                    <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                      {item.subtitle}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* ب) قسم السوق والربط (B2B Hub) */}
        {showB2bSection && (
          <div
            className={`${
              showErpSection && showB2bSection ? 'xl:col-span-5' : 'w-full'
            } rounded-xl border border-sky-200/80 dark:border-sky-900/60 bg-slate-50/70 dark:bg-slate-950/60 p-3 space-y-2.5`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-7 h-7 rounded-lg bg-sky-600 text-white flex items-center justify-center shrink-0">
                  <Crown size={15} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white truncate">
                    ب) قسم السوق والربط (B2B Hub)
                  </h3>
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 line-clamp-1">
                    {tierPolicy.hubSubtitleAr}
                  </p>
                </div>
              </div>
              <span className="text-[11px] font-mono font-black tabular-nums text-sky-700 dark:text-sky-400 shrink-0">
                {b2bItems.length} أقسام
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {b2bItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={`hub-b2b-${item.id}`}
                    type="button"
                    onClick={() => navigate(item.path)}
                    className="group flex flex-col items-start text-right p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 hover:border-sky-500/60 dark:hover:border-sky-500/50 transition-colors cursor-pointer"
                  >
                    <div className="w-full flex items-center justify-between mb-1.5">
                      <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${item.accentClass}`}>
                        <Icon size={16} />
                      </div>
                      {typeof item.metric === 'number' && (
                        <span className="text-[11px] font-mono font-black tabular-nums text-slate-500 dark:text-slate-400">
                          {item.metric}
                        </span>
                      )}
                    </div>
                    <span className="text-xs font-black text-slate-900 dark:text-white group-hover:text-sky-600 dark:group-hover:text-sky-400 transition-colors line-clamp-1">
                      {item.label}
                    </span>
                    <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                      {item.subtitle}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
      )}
    </section>
  );
};

export default JamWorkspaceDualHub;

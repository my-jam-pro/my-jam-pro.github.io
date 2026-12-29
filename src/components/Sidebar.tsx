import { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  LayoutDashboard,
  ShoppingCart,
  Wallet,
  Crown,
  Users,
  ShieldCheck,
  Settings
} from 'lucide-react';
import { useLoading } from '../context/LoadingContext';

export const Sidebar = () => {
  // State: tracking active open sections with fast immediate toggle (Accordion)
  const [openSection, setOpenSection] = useState<string | null>('basics');

  const toggleSection = (section: string) => {
    setOpenSection(openSection === section ? null : section);
  };

  return (
    <div id="sidebar-root" className="w-64 h-full bg-[#0a0f1d] text-white p-4 overflow-y-auto space-y-1.5" dir="rtl">
      <SidebarItem
        id="sidebar-basics-section"
        title="1. لوحة التحكم والأساسيات"
        isOpen={openSection === 'basics'}
        onClick={() => toggleSection('basics')}
        icon={<LayoutDashboard size={18} className="text-amber-400" />}
      >
        <SubMenuItem id="sub-dashboard" title="لوحة التحكم والمتابعة" />
        <SubMenuItem id="sub-sales" title="نقطة البيع السريعة (كاشير التجزئة)" />
        <SubMenuItem id="sub-open-demand" title="سوق الطلبات العامة وقطع الغيار" />
      </SidebarItem>

      <SidebarItem
        id="sidebar-pos-inventory-section"
        title="2. عمليات البيع والمخازن"
        isOpen={openSection === 'pos-inventory'}
        onClick={() => toggleSection('pos-inventory')}
        icon={<ShoppingCart size={18} className="text-emerald-400" />}
      >
        <SubMenuItem id="sub-wholesale-pos" title="مبيعات الجملة" />
        <SubMenuItem id="sub-wholesale-purchases" title="مشتريات الجملة" />
        <SubMenuItem id="sub-inventory" title="إدارة المخزن" />
        <SubMenuItem id="sub-damaged" title="التوالف والفاقد" />
        <SubMenuItem id="sub-returns" title="المرتجعات والضمان (RMA)" />
        <SubMenuItem id="sub-shortages" title="النواقص والعجز" />
      </SidebarItem>

      <SidebarItem
        id="sidebar-finance-section"
        title="3. منظومة الحسابات والمالية"
        isOpen={openSection === 'finance'}
        onClick={() => toggleSection('finance')}
        icon={<Wallet size={18} className="text-cyan-400" />}
      >
        <SubMenuItem id="sub-finances" title="الصناديق والخزائن" />
        <SubMenuItem id="sub-bank-transfers" title="الإيداعات البنكية" />
        <SubMenuItem id="sub-accounts" title="الحسابات والقيود" />
        <SubMenuItem id="sub-smart-accounting" title="التدقيق والمحاسبة" />
        <SubMenuItem id="sub-cashier" title="تسويات الصراف والشيفتات" />
        <SubMenuItem id="sub-reports" title="التقارير الشاملة" />
        <SubMenuItem id="sub-archive" title="أرشيف الفواتير" />
      </SidebarItem>

      <SidebarItem
        id="sidebar-b2b-section"
        title="4. B2B والتواصل والعملاء"
        isOpen={openSection === 'b2b'}
        onClick={() => toggleSection('b2b')}
        icon={<Crown size={18} className="text-amber-300" />}
      >
        <SubMenuItem id="sub-market" title="سوق الموردين" />
        <SubMenuItem id="sub-operations-customers" title="التجارة الذكية" />
        <SubMenuItem id="sub-customers" title="العملاء ومديونياتهم" />
        <SubMenuItem id="sub-suppliers" title="الموردين ومستحقاتهم" />
        <SubMenuItem id="sub-delivery" title="توصيلات السائقين" />
        <SubMenuItem id="sub-chat" title="الدردشة والتواصل" />
        <SubMenuItem id="sub-reels" title="عروض الفيديو" />
      </SidebarItem>

      <SidebarItem
        id="sidebar-hr-section"
        title="5. شؤون الموظفين والدوام"
        isOpen={openSection === 'hr'}
        onClick={() => toggleSection('hr')}
        icon={<Users size={18} className="text-indigo-400" />}
      >
        <SubMenuItem id="sub-users" title="شؤون الموظفين والصلاحيات" />
        <SubMenuItem id="sub-engineer-accounts" title="عقود وحسابات المهندسين" />
        <SubMenuItem id="sub-attendance" title="سجل الدوام والحضور" />
      </SidebarItem>

      <SidebarItem
        id="sidebar-audit-section"
        title="6. الرقابة والأرشيف"
        isOpen={openSection === 'audit'}
        onClick={() => toggleSection('audit')}
        icon={<ShieldCheck size={18} className="text-teal-400" />}
      >
        <SubMenuItem id="sub-inventory-match" title="الجرد والرقابة المخزنية" />
        <SubMenuItem id="sub-activity-logs" title="سجل النشاط والرقابة" />
      </SidebarItem>

      <SidebarItem
        id="sidebar-settings-section"
        title="7. إعدادات النظام وقسم المبرمج"
        isOpen={openSection === 'settings'}
        onClick={() => toggleSection('settings')}
        icon={<Settings size={18} className="text-slate-400" />}
      >
        <SubMenuItem id="sub-settings" title="الإعدادات العامة للمحل" />
        <SubMenuItem id="sub-system-setup" title="تهيئة النظام والعملة والصناديق" />
        <SubMenuItem id="sub-smart-import" title="الاستيراد الذكي" />
        <SubMenuItem id="sub-invoice-scanner" title="ماسح الفواتير" />
        <SubMenuItem id="sub-help" title="المساعدة والتعليمات" />
        <SubMenuItem id="sub-superadmin" title="لوحة تحكم المبرمج (Admin)" />
      </SidebarItem>
    </div>
  );
};

const SidebarItem = ({ id, title, isOpen, onClick, icon, children }: any) => {
  const { showLegacyUIBorders } = useLoading();
  return (
    <div id={id}>
      <button
        id={`${id}-btn`}
        onClick={onClick}
        className={`w-full flex items-center justify-between p-2.5 text-xs font-black transition-all duration-150 ${
          showLegacyUIBorders ? 'rounded-xl hover:bg-white/10' : 'rounded-none hover:bg-transparent border-none outline-none hover:text-amber-400'
        }`}
      >
        <div className="flex items-center gap-2.5">
          {icon}
          <span>{title}</span>
        </div>
        {isOpen ? <ChevronUp size={15} className="text-amber-400" /> : <ChevronDown size={15} className="text-slate-400" />}
      </button>

      {isOpen && <div className="mt-1 space-y-1 pr-5 border-r border-amber-500/20 mr-2">{children}</div>}
    </div>
  );
};

const SubMenuItem = ({ id, title }: { id: string; title: string }) => (
  <button id={id} className="w-full text-right p-1.5 text-xs font-bold text-gray-400 hover:text-amber-400 transition-colors">
    {title}
  </button>
);

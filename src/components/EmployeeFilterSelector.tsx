import React from 'react';
import { Filter } from 'lucide-react';
import { UserProfile } from '../types';

interface EmployeeFilterSelectorProps {
  profile: UserProfile | null;
  employees: any[];
  selectedEmployeeId: string;
  onSelectEmployee: (id: string) => void;
  isOwnerOrManager: boolean;
}

export const EmployeeFilterSelector: React.FC<EmployeeFilterSelectorProps> = ({
  profile,
  employees,
  selectedEmployeeId,
  onSelectEmployee,
  isOwnerOrManager,
}) => {
  // زر تصفية النشاط لا يظهر إلا لملاك المحلات أو المدراء فقط
  if (!isOwnerOrManager) {
    return null;
  }

  // فلترة الموظفين بحيث يظهر لكل محل موظفوه فقط وليس موظفو محلات أخرى
  const effectiveOwnerId = profile?.ownerId || profile?.shopId || profile?.uid;
  const currentShopId = profile?.shopId || profile?.storeId;

  const scopedEmployees = (employees || []).filter(emp => {
    // استبعاد الزبائن والمشرفين المحذوفين
    const role = (emp.role || '').toLowerCase();
    if (role === 'customer' || role === 'client' || role === 'superadmin' || emp.status === 'deleted' || emp.isDeleted === true) {
      return false;
    }

    // مطابقة المالك الخاص بالمحل
    const empOwnerId = emp.ownerId || emp.storeId || emp.shopId;
    if (effectiveOwnerId && empOwnerId && empOwnerId !== effectiveOwnerId) {
      return false;
    }

    // إذا كان المالك لديه عدة فروع محددة بالـ shopId
    if (currentShopId && emp.shopId && emp.shopId !== currentShopId) {
      return false;
    }

    return true;
  });

  return (
    <div 
      id="owner-employee-filter-container"
      className="flex items-center gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl px-3 py-1.5 shadow-sm"
    >
      <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 text-xs font-black shrink-0">
        <Filter size={14} className="text-amber-500" />
        <span className="hidden sm:inline">تصفية النشاط:</span>
      </div>

      <select
        id="owner-employee-select-dropdown"
        value={selectedEmployeeId}
        onChange={(e) => onSelectEmployee(e.target.value)}
        className="bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-black rounded-xl px-2.5 py-1 border border-slate-200 dark:border-slate-700 outline-none cursor-pointer hover:border-amber-500 transition-colors"
      >
        <option value="ALL">🏢 كامل المحل (كافة موظفي هذا المتجر)</option>
        {scopedEmployees.map(emp => (
          <option key={emp.id || emp.uid} value={emp.id || emp.uid}>
            👤 {emp.name || emp.displayName || emp.phone || 'موظف'} ({emp.role === 'engineer' ? 'فني صيانة' : emp.role === 'cashier' ? 'كاشير' : 'موظف'})
          </option>
        ))}
      </select>

      {selectedEmployeeId !== 'ALL' && (
        <button
          onClick={() => onSelectEmployee('ALL')}
          className="text-[10px] font-black text-amber-600 dark:text-amber-400 hover:underline px-1 py-0.5 rounded bg-amber-50 dark:bg-amber-950/40"
          title="إلغاء التصفية والعودة لكامل المحل"
        >
          عرض الكل ✕
        </button>
      )}
    </div>
  );
};

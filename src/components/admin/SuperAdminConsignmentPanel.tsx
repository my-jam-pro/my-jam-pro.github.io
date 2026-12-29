/**
 * 🏢 SuperAdminConsignmentPanel.tsx
 * ----------------------------------------------------
 * لوحة المالك الأعلى لإدارة مراكز ومكاتب الأمانات والتوصيل:
 * - إضافة مركز توصيل رسمي يُنشر فوراً لجميع المحلات
 * - مراجعة طلبات المحلات لمكاتب الأمانات المقترحة والموافقة على نشرها للجميع أو رفضها
 * - إحصائيات حية للطرود المودعة والمسلّمة بكل مكتب
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Plus,
  CheckCircle2,
  XCircle,
  Trash2,
  Clock,
  MapPin,
  Phone,
  AlertTriangle,
  X
} from 'lucide-react';
import {
  ConsignmentOffice,
  ConsignmentParcel,
  subscribeToConsignmentOffices,
  subscribeToConsignmentParcels,
  createConsignmentOffice,
  approveConsignmentOffice,
  rejectConsignmentOffice,
  deleteConsignmentOffice
} from '../../services/consignmentOfficesService';

interface SuperAdminConsignmentPanelProps {
  ownerUid: string;
  ownerName: string;
}

const YEMEN_GOVERNORATES = [
  'صنعاء', 'عدن', 'تعز', 'إب', 'الحديدة', 'حضرموت', 'مأرب', 'ذمار',
  'عمران', 'حجة', 'البيضاء', 'شبوة', 'لحج', 'أبين', 'الضالع', 'صعدة',
  'المحويت', 'المهرة', 'ريمة', 'الجوف', 'سقطرى'
];

export const SuperAdminConsignmentPanel: React.FC<SuperAdminConsignmentPanelProps> = ({
  ownerUid,
  ownerName
}) => {
  const [offices, setOffices] = useState<ConsignmentOffice[]>([]);
  const [parcels, setParcels] = useState<ConsignmentParcel[]>([]);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [name, setName] = useState('');
  const [governorate, setGovernorate] = useState('صنعاء');
  const [area, setArea] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [adding, setAdding] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    const u1 = subscribeToConsignmentOffices(ownerUid || 'master', true, setOffices);
    const u2 = subscribeToConsignmentParcels(ownerUid || 'master', true, setParcels);
    return () => {
      u1();
      u2();
    };
  }, [ownerUid]);

  const pendingOffices = useMemo(() => offices.filter((o) => o.status === 'pending'), [offices]);
  const approvedOffices = useMemo(() => offices.filter((o) => o.status === 'approved'), [offices]);

  const statsMap = useMemo(() => {
    const map = new Map<string, { held: number; delivered: number }>();
    parcels.forEach((p) => {
      const cur = map.get(p.officeId) || { held: 0, delivered: 0 };
      if (p.status === 'at_office') cur.held += 1;
      else cur.delivered += 1;
      map.set(p.officeId, cur);
    });
    return map;
  }, [parcels]);

  const notify = (type: 'success' | 'error', text: string) => {
    setBanner({ type, text });
    setTimeout(() => setBanner((p) => (p?.text === text ? null : p)), 5500);
  };

  const handleAddOfficialOffice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setAdding(true);
    try {
      const res = await createConsignmentOffice({
        name,
        governorate,
        area,
        phone,
        address,
        createdByShopId: ownerUid || 'master-a777503191',
        createdByShopName: ownerName || 'المالك الأعلى',
        isSuperAdmin: true
      });
      if (res.success) {
        notify('success', `تم إضافة ونشر مكتب "${name.trim()}" لجميع المحلات بنجاح.`);
        setName('');
        setArea('');
        setPhone('');
        setAddress('');
      } else {
        notify('error', res.error || 'تعذر إضافة المكتب');
      }
    } finally {
      setAdding(false);
    }
  };

  const handleApprove = async (office: ConsignmentOffice) => {
    setBusyId(office.id);
    try {
      const res = await approveConsignmentOffice(office.id, ownerName || 'المالك الأعلى');
      if (res.success) notify('success', `تمت الموافقة ونشر "${office.name}" لجميع المحلات.`);
      else notify('error', res.error || 'تعذر الاعتماد');
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (office: ConsignmentOffice) => {
    setBusyId(office.id);
    try {
      const res = await rejectConsignmentOffice(office.id, 'لم تتم الموافقة على النشر العام');
      if (res.success) notify('success', `تم رفض نشر "${office.name}".`);
      else notify('error', res.error || 'تعذر الرفض');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (office: ConsignmentOffice) => {
    setBusyId(office.id);
    try {
      const res = await deleteConsignmentOffice(office.id);
      if (res.success) notify('success', `تم حذف مكتب "${office.name}".`);
      else notify('error', res.error || 'تعذر الحذف');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5 p-5 rounded-3xl bg-navy-900/70 border border-cyan-500/25" dir="rtl">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-400 flex items-center justify-center">
            <Building2 size={22} />
          </div>
          <div>
            <h3 className="text-base font-black text-white">
              إدارة مراكز ومكاتب الأمانات والتوصيل (النشر العام والموافقات)
            </h3>
            <p className="text-xs text-gray-400">
              أضف مراكز التوصيل الرسمية لتظهر لكل المحلات، واعتمد المكاتب التي تقترحها المحلات لنشرها للجميع.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs font-bold tabular-nums">
          <span className="px-3 py-1 rounded-xl bg-amber-500/15 text-amber-300 border border-amber-500/25">
            بانتظار الموافقة: {pendingOffices.length}
          </span>
          <span className="px-3 py-1 rounded-xl bg-emerald-500/15 text-emerald-300 border border-emerald-500/25">
            معتمد للجميع: {approvedOffices.length}
          </span>
        </div>
      </div>

      {banner && (
        <div
          className={`p-3 rounded-xl border text-xs font-bold flex items-center justify-between ${
            banner.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
          }`}
        >
          <span className="flex items-center gap-2">
            {banner.type === 'success' ? <CheckCircle2 size={15} /> : <AlertTriangle size={15} />}
            {banner.text}
          </span>
          <button type="button" onClick={() => setBanner(null)}><X size={14} /></button>
        </div>
      )}

      {/* نموذج إضافة مركز أمانات رسمي للجميع */}
      <form onSubmit={handleAddOfficialOffice} className="p-4 rounded-2xl bg-navy-950/70 border border-white/10 space-y-3">
        <div className="text-xs font-black text-cyan-300 flex items-center gap-1.5">
          <Plus size={15} /> إضافة مركز أمانات وتوصيل رسمي (يظهر فوراً لجميع المحلات)
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">
          <input
            type="text"
            required
            placeholder="اسم مكتب الأمانات *"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="p-2.5 rounded-xl bg-navy-900 border border-white/15 text-white font-bold"
          />
          <select
            value={governorate}
            onChange={(e) => setGovernorate(e.target.value)}
            className="p-2.5 rounded-xl bg-navy-900 border border-white/15 text-white font-bold"
          >
            {YEMEN_GOVERNORATES.map((g) => (
              <option key={g} value={g}>{g}</option>
            ))}
          </select>
          <input
            type="text"
            placeholder="المنطقة / الفرزة"
            value={area}
            onChange={(e) => setArea(e.target.value)}
            className="p-2.5 rounded-xl bg-navy-900 border border-white/15 text-white"
          />
          <input
            type="tel"
            placeholder="رقم هاتف المكتب"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="p-2.5 rounded-xl bg-navy-900 border border-white/15 text-white font-mono"
          />
          <button
            type="submit"
            disabled={adding}
            className="px-4 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Plus size={15} />
            <span>{adding ? 'جاري النشر...' : 'نشر للجميع'}</span>
          </button>
        </div>
      </form>

      {/* طابور طلبات المحلات بانتظار موافقة المالك الأعلى */}
      {pendingOffices.length > 0 && (
        <div className="space-y-2.5">
          <h4 className="text-xs font-black text-amber-300 flex items-center gap-1.5">
            <Clock size={15} /> مكاتب أضافتها المحلات بانتظار موافقتك لنشرها للجميع ({pendingOffices.length})
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {pendingOffices.map((o) => (
              <div
                key={o.id}
                className="p-4 rounded-2xl bg-amber-500/5 border border-amber-500/30 flex flex-col justify-between gap-3"
              >
                <div className="space-y-1 text-xs">
                  <div className="font-black text-white">{o.name}</div>
                  <div className="text-gray-300 flex flex-wrap gap-3 text-[11px]">
                    <span className="flex items-center gap-1"><MapPin size={11} /> {o.governorate}{o.area ? ` — ${o.area}` : ''}</span>
                    {o.phone && <span className="flex items-center gap-1 font-mono"><Phone size={11} /> {o.phone}</span>}
                  </div>
                  <div className="text-[11px] text-amber-300 font-bold">
                    مقترح من محل: {o.createdByShopName}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busyId === o.id}
                    onClick={() => handleApprove(o)}
                    className="flex-1 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <CheckCircle2 size={14} /> موافقة ونشر للجميع
                  </button>
                  <button
                    type="button"
                    disabled={busyId === o.id}
                    onClick={() => handleReject(o)}
                    className="px-3 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 font-bold text-xs flex items-center gap-1 cursor-pointer"
                  >
                    <XCircle size={14} /> رفض
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* قائمة المكاتب المعتمدة المنشورة للجميع */}
      <div className="space-y-2">
        <h4 className="text-xs font-black text-gray-300">
          المكاتب المعتمدة والمنشورة لكل المحلات ({approvedOffices.length})
        </h4>
        {approvedOffices.length === 0 ? (
          <p className="text-xs text-gray-400 p-4 rounded-xl bg-navy-950/50 text-center">
            لم تتم إضافة مكاتب أمانات معتمدة بعد.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {approvedOffices.map((o) => {
              const st = statsMap.get(o.id) || { held: 0, delivered: 0 };
              return (
                <div key={o.id} className="p-3.5 rounded-2xl bg-navy-950/60 border border-white/10 flex items-center justify-between gap-2 text-xs">
                  <div className="space-y-0.5 min-w-0">
                    <div className="font-black text-white truncate">{o.name}</div>
                    <div className="text-[11px] text-gray-400">
                      {o.governorate}{o.area ? ` — ${o.area}` : ''}{o.phone ? ` | ${o.phone}` : ''}
                    </div>
                    <div className="text-[10px] text-cyan-300 font-bold tabular-nums">
                      عنده: {st.held} | سلّم: {st.delivered}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busyId === o.id}
                    onClick={() => handleDelete(o)}
                    className="p-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/25 text-rose-400 cursor-pointer shrink-0"
                    title="حذف المكتب"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

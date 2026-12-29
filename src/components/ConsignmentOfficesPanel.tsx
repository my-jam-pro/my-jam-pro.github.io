/**
 * 📦 ConsignmentOfficesPanel.tsx
 * ----------------------------------------------------
 * منظومة مكاتب الأمانات والتوصيل لكل محل (داخل بوابة التوصيل والأمانات):
 * - عرض مراكز الأمانات المعتمدة من المالك الأعلى + المراكز التي أضافها المحل
 * - زر "+ إضافة مكتب أمانات" (يُستخدم فوراً للمحل ويُرفع للمالك الأعلى للموافقة والنشر العام)
 * - ضبط رسوم الأمانات للمحل (نسبة مئوية % أو مبلغ ثابت + على التاجر / الزبون / مناصفة)
 * - عدادات لحظية لكل مكتب: كم عنده حالياً (at_office) وكم سلّم (delivered)
 * - إيداع طرد جديد + تأكيد استلام الطرد مع إشعارات فورية حقيقية لصاحب الطرد
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Plus,
  Package,
  CheckCircle2,
  Clock,
  Phone,
  MapPin,
  Settings2,
  Send,
  ShieldCheck,
  AlertTriangle,
  X,
  Save,
  Bell
} from 'lucide-react';
import { UserProfile } from '../types';
import { MultiTenantService } from '../services/multiTenantService';
import {
  ConsignmentOffice,
  ConsignmentParcel,
  ShopConsignmentSettings,
  ConsignmentFeeType,
  ConsignmentFeePayer,
  DEFAULT_CONSIGNMENT_SETTINGS,
  calculateConsignmentFee,
  getFeePayerLabel,
  subscribeToConsignmentOffices,
  subscribeToShopConsignmentSettings,
  subscribeToConsignmentParcels,
  createConsignmentOffice,
  saveShopConsignmentSettings,
  depositConsignmentParcel,
  markConsignmentParcelDelivered
} from '../services/consignmentOfficesService';

interface ConsignmentOfficesPanelProps {
  profile: UserProfile | null;
  onActiveCountChange?: (count: number) => void;
}

const YEMEN_GOVERNORATES = [
  'صنعاء',
  'عدن',
  'تعز',
  'إب',
  'الحديدة',
  'حضرموت',
  'مأرب',
  'ذمار',
  'عمران',
  'حجة',
  'البيضاء',
  'شبوة',
  'لحج',
  'أبين',
  'الضالع',
  'صعدة',
  'المحويت',
  'المهرة',
  'ريمة',
  'الجوف',
  'سقطرى'
];

export const ConsignmentOfficesPanel: React.FC<ConsignmentOfficesPanelProps> = ({
  profile,
  onActiveCountChange
}) => {
  const shopId = MultiTenantService.getEffectiveStoreId(profile) || profile?.ownerId || profile?.uid || 'default_store';
  const shopName = profile?.shopName || profile?.name || 'المتجر';
  const isSuperAdmin =
    profile?.role === 'superadmin' ||
    String(profile?.email || '').toLowerCase() === 'a777503191@gmail.com';

  const [offices, setOffices] = useState<ConsignmentOffice[]>([]);
  const [parcels, setParcels] = useState<ConsignmentParcel[]>([]);
  const [settings, setSettings] = useState<ShopConsignmentSettings>(() => DEFAULT_CONSIGNMENT_SETTINGS(shopId));
  const [draftSettings, setDraftSettings] = useState<ShopConsignmentSettings>(() => DEFAULT_CONSIGNMENT_SETTINGS(shopId));

  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [showSettingsBox, setShowSettingsBox] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);

  // Add Office Modal
  const [showAddOfficeModal, setShowAddOfficeModal] = useState(false);
  const [officeName, setOfficeName] = useState('');
  const [officeGov, setOfficeGov] = useState('صنعاء');
  const [officeArea, setOfficeArea] = useState('');
  const [officePhone, setOfficePhone] = useState('');
  const [officeAddress, setOfficeAddress] = useState('');
  const [submittingOffice, setSubmittingOffice] = useState(false);

  // Deposit Parcel Modal
  const [showDepositModal, setShowDepositModal] = useState(false);
  const [selectedOfficeId, setSelectedOfficeId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [parcelDescription, setParcelDescription] = useState('');
  const [parcelValue, setParcelValue] = useState('');
  const [parcelNotes, setParcelNotes] = useState('');
  const [submittingParcel, setSubmittingParcel] = useState(false);

  // Parcel list filters
  const [parcelFilter, setParcelFilter] = useState<'all' | 'at_office' | 'delivered'>('all');
  const [filterOfficeId, setFilterOfficeId] = useState<string>('all');
  const [deliveringId, setDeliveringId] = useState<string | null>(null);

  useEffect(() => {
    const unsubOffices = subscribeToConsignmentOffices(shopId, isSuperAdmin, (list) => {
      setOffices(list);
    });
    const unsubSettings = subscribeToShopConsignmentSettings(shopId, (cfg) => {
      setSettings(cfg);
      setDraftSettings(cfg);
    });
    const unsubParcels = subscribeToConsignmentParcels(shopId, isSuperAdmin, (list) => {
      setParcels(list);
    });

    return () => {
      unsubOffices();
      unsubSettings();
      unsubParcels();
    };
  }, [shopId, isSuperAdmin]);

  const activeParcelsCount = useMemo(
    () => parcels.filter((p) => p.status === 'at_office').length,
    [parcels]
  );

  const deliveredParcelsCount = useMemo(
    () => parcels.filter((p) => p.status === 'delivered').length,
    [parcels]
  );

  useEffect(() => {
    onActiveCountChange?.(activeParcelsCount);
  }, [activeParcelsCount, onActiveCountChange]);

  const showToast = (type: 'success' | 'error', text: string) => {
    setBanner({ type, text });
    setTimeout(() => {
      setBanner((prev) => (prev?.text === text ? null : prev));
    }, 6000);
  };

  // المكاتب القابلة للاستخدام (المعتمدة + التي أضافها المحل ولم ترفض)
  const usableOffices = useMemo(
    () => offices.filter((o) => o.status === 'approved' || (o.status === 'pending' && o.createdByShopId === shopId)),
    [offices, shopId]
  );

  // حساب إحصائيات كل مكتب: كم عنده / كم سلم / إجمالي الرسوم
  const officeStatsMap = useMemo(() => {
    const map = new Map<string, { held: number; delivered: number; fees: number }>();
    parcels.forEach((p) => {
      const curr = map.get(p.officeId) || { held: 0, delivered: 0, fees: 0 };
      if (p.status === 'at_office') curr.held += 1;
      if (p.status === 'delivered') curr.delivered += 1;
      curr.fees += Number(p.feeAmount || 0);
      map.set(p.officeId, curr);
    });
    return map;
  }, [parcels]);

  const filteredParcels = useMemo(() => {
    return parcels.filter((p) => {
      if (parcelFilter !== 'all' && p.status !== parcelFilter) return false;
      if (filterOfficeId !== 'all' && p.officeId !== filterOfficeId) return false;
      return true;
    });
  }, [parcels, parcelFilter, filterOfficeId]);

  const previewFee = useMemo(() => {
    return calculateConsignmentFee(
      parseFloat(parcelValue) || 0,
      settings.feeType,
      settings.feeValue
    );
  }, [parcelValue, settings]);

  const handleAddOffice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!officeName.trim()) {
      showToast('error', 'يرجى إدخال اسم مكتب الأمانات.');
      return;
    }
    setSubmittingOffice(true);
    try {
      const res = await createConsignmentOffice({
        name: officeName,
        governorate: officeGov,
        area: officeArea,
        phone: officePhone,
        address: officeAddress,
        createdByShopId: shopId,
        createdByShopName: shopName,
        isSuperAdmin
      });
      if (res.success) {
        showToast(
          'success',
          res.status === 'approved'
            ? `تمت إضافة مكتب "${officeName.trim()}" ونشره رسمياً لجميع المحلات.`
            : `تمت إضافة مكتب "${officeName.trim()}" وهو متاح لمحلك الآن، وتم إرساله للمالك الأعلى للموافقة على نشره للجميع.`
        );
        setShowAddOfficeModal(false);
        setOfficeName('');
        setOfficeArea('');
        setOfficePhone('');
        setOfficeAddress('');
      } else {
        showToast('error', res.error || 'تعذر إضافة المكتب');
      }
    } finally {
      setSubmittingOffice(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const res = await saveShopConsignmentSettings({ ...draftSettings, shopId });
      if (res.success) {
        showToast('success', 'تم حفظ إعدادات رسوم مكاتب الأمانات لهذا المحل بنجاح.');
        setShowSettingsBox(false);
      } else {
        showToast('error', res.error || 'تعذر حفظ الإعدادات');
      }
    } finally {
      setSavingSettings(false);
    }
  };

  const openDepositModal = (preselectedOfficeId?: string) => {
    setSelectedOfficeId(preselectedOfficeId || usableOffices[0]?.id || '');
    setCustomerName('');
    setCustomerPhone('');
    setParcelDescription('');
    setParcelValue('');
    setParcelNotes('');
    setShowDepositModal(true);
  };

  const handleDepositParcel = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetOffice = usableOffices.find((o) => o.id === selectedOfficeId);
    if (!targetOffice) {
      showToast('error', 'يرجى اختيار مكتب أمانات أولاً أو إضافة مكتب جديد.');
      return;
    }

    setSubmittingParcel(true);
    try {
      const res = await depositConsignmentParcel({
        shopId,
        shopName,
        office: targetOffice,
        customerName,
        customerPhone,
        parcelDescription,
        parcelValue: parseFloat(parcelValue) || 0,
        settings,
        notes: parcelNotes,
        depositedByName: profile?.name || shopName
      });
      if (res.success && res.parcel) {
        showToast(
          'success',
          `تم تسليم الطرد (#${res.parcel.trackingCode}) إلى "${targetOffice.name}" وإرسال إشعار فوري لصاحب الطرد.`
        );
        setShowDepositModal(false);
      } else {
        showToast('error', res.error || 'تعذر تسجيل الطرد');
      }
    } finally {
      setSubmittingParcel(false);
    }
  };

  const handleMarkDelivered = async (parcel: ConsignmentParcel) => {
    setDeliveringId(parcel.id);
    try {
      const res = await markConsignmentParcelDelivered({
        parcel,
        deliveredByName: profile?.name || shopName
      });
      if (res.success) {
        showToast(
          'success',
          `تم تأكيد استلام الطرد (#${parcel.trackingCode}) وإرسال إشعار الاستلام لصاحب الطرد بنجاح.`
        );
      } else {
        showToast('error', res.error || 'تعذر تحديث حالة الطرد');
      }
    } finally {
      setDeliveringId(null);
    }
  };

  return (
    <div className="space-y-5" dir="rtl">
      {/* Header & Main Action Buttons */}
      <div className="p-5 bg-gradient-to-r from-cyan-950/70 via-slate-900 to-navy-950 border border-cyan-500/25 rounded-3xl flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-400 flex items-center justify-center shrink-0">
            <ShieldCheck size={26} />
          </div>
          <div>
            <h3 className="text-base sm:text-lg font-black text-white">
              منظومة مكاتب ومراكز الأمانات والتوصيل
            </h3>
            <p className="text-xs text-gray-300 mt-0.5">
              إضافة مراكز الأمانات، ضبط النسبة أو الأجرة وعلى من، متابعة الطرود (كم عنده / كم سلّم) مع إشعارات فورية لصاحب الطرد.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
          <button
            type="button"
            onClick={() => setShowAddOfficeModal(true)}
            className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 shadow-lg shadow-cyan-500/20 cursor-pointer transition"
          >
            <Plus size={16} />
            <span>إضافة مكتب أمانات</span>
          </button>

          <button
            type="button"
            onClick={() => openDepositModal()}
            disabled={usableOffices.length === 0}
            className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 shadow-lg shadow-emerald-500/20 cursor-pointer transition disabled:opacity-40"
          >
            <Send size={15} />
            <span>تسليم طرد لمكتب</span>
          </button>

          <button
            type="button"
            onClick={() => setShowSettingsBox((prev) => !prev)}
            className="px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer transition"
          >
            <Settings2 size={15} />
            <span>ضبط الرسوم</span>
          </button>
        </div>
      </div>

      {/* Inline Status Banner */}
      {banner && (
        <div
          className={`p-3.5 rounded-2xl border text-xs font-bold flex items-center justify-between gap-2 ${
            banner.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.type === 'success' ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
            <span>{banner.text}</span>
          </div>
          <button type="button" onClick={() => setBanner(null)} className="p-1 hover:bg-white/10 rounded-lg">
            <X size={14} />
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 rounded-2xl bg-navy-900/70 border border-white/10">
          <span className="text-[11px] font-bold text-gray-400 block">مكاتب الأمانات المتاحة</span>
          <span className="text-xl font-black text-white mt-1 block tabular-nums">{usableOffices.length} مكتب</span>
        </div>
        <div className="p-4 rounded-2xl bg-navy-900/70 border border-amber-500/20">
          <span className="text-[11px] font-bold text-amber-300 block">طرود حالياً عند المكاتب</span>
          <span className="text-xl font-black text-amber-400 mt-1 block tabular-nums">{activeParcelsCount} طرد</span>
        </div>
        <div className="p-4 rounded-2xl bg-navy-900/70 border border-emerald-500/20">
          <span className="text-[11px] font-bold text-emerald-300 block">طرود تم تسليمها واستلامها</span>
          <span className="text-xl font-black text-emerald-400 mt-1 block tabular-nums">{deliveredParcelsCount} طرد</span>
        </div>
        <div className="p-4 rounded-2xl bg-navy-900/70 border border-cyan-500/20">
          <span className="text-[11px] font-bold text-cyan-300 block">سياسة رسوم المحل الحالية</span>
          <span className="text-sm font-black text-white mt-1 block tabular-nums">
            {settings.feeType === 'percentage'
              ? `${settings.feeValue}% من قيمة الطرد`
              : `${settings.feeValue.toLocaleString()} ${settings.currency} ثابت`}
          </span>
          <span className="text-[10px] text-cyan-300/90 block mt-0.5">{getFeePayerLabel(settings.feePayer)}</span>
        </div>
      </div>

      {/* Collapsible Per-Shop Consignment Fee Settings */}
      {showSettingsBox && (
        <form
          onSubmit={handleSaveSettings}
          className="p-5 rounded-3xl bg-navy-900/90 border border-cyan-500/30 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <h4 className="text-sm font-black text-cyan-300 flex items-center gap-2">
              <Settings2 size={16} />
              ضبط رسوم ونسبة مكاتب الأمانات الخاصة بمحلك
            </h4>
            <button type="button" onClick={() => setShowSettingsBox(false)} className="text-gray-400 hover:text-white">
              <X size={16} />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div>
              <label className="block font-bold text-gray-300 mb-1">طريقة الاحتساب</label>
              <select
                value={draftSettings.feeType}
                onChange={(e) => setDraftSettings({ ...draftSettings, feeType: e.target.value as ConsignmentFeeType })}
                className="w-full p-2.5 rounded-xl bg-navy-950 border border-white/15 text-white font-bold"
              >
                <option value="fixed">مبلغ ثابت لكل طرد</option>
                <option value="percentage">نسبة مئوية (%) من قيمة الطرد</option>
              </select>
            </div>

            <div>
              <label className="block font-bold text-gray-300 mb-1">
                {draftSettings.feeType === 'percentage' ? 'النسبة المئوية (%)' : 'قيمة الأجرة الثابتة'}
              </label>
              <input
                type="number"
                step="any"
                min="0"
                value={draftSettings.feeValue}
                onChange={(e) => setDraftSettings({ ...draftSettings, feeValue: parseFloat(e.target.value) || 0 })}
                className="w-full p-2.5 rounded-xl bg-navy-950 border border-white/15 text-white font-black tabular-nums"
              />
            </div>

            <div>
              <label className="block font-bold text-gray-300 mb-1">على من تُحتسب الأجرة؟</label>
              <select
                value={draftSettings.feePayer}
                onChange={(e) => setDraftSettings({ ...draftSettings, feePayer: e.target.value as ConsignmentFeePayer })}
                className="w-full p-2.5 rounded-xl bg-navy-950 border border-white/15 text-white font-bold"
              >
                <option value="customer">على الزبون (صاحب الطرد)</option>
                <option value="merchant">على التاجر (المحل)</option>
                <option value="split">مناصفة (50% التاجر / 50% الزبون)</option>
              </select>
            </div>

            <div>
              <label className="block font-bold text-gray-300 mb-1">العملة</label>
              <select
                value={draftSettings.currency}
                onChange={(e) => setDraftSettings({ ...draftSettings, currency: e.target.value as 'YER' | 'SAR' | 'USD' })}
                className="w-full p-2.5 rounded-xl bg-navy-950 border border-white/15 text-white font-bold"
              >
                <option value="YER">ريال يمني (YER)</option>
                <option value="SAR">ريال سعودي (SAR)</option>
                <option value="USD">دولار أمريكي (USD)</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingSettings}
              className="px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Save size={15} />
              <span>{savingSettings ? 'جاري الحفظ...' : 'حفظ إعدادات الرسوم'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Offices Directory Grid */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-black text-white flex items-center gap-2">
            <Building2 size={17} className="text-cyan-400" />
            مراكز ومكاتب الأمانات ({usableOffices.length})
          </h4>
        </div>

        {usableOffices.length === 0 ? (
          <div className="p-10 rounded-3xl bg-navy-900/30 border border-white/10 text-center space-y-3">
            <Building2 size={42} className="mx-auto text-cyan-500/40" />
            <p className="text-xs font-bold text-gray-300">
              لا توجد مكاتب أمانات مسجلة بعد. اضغط على "إضافة مكتب أمانات" لإضافة أول مركز توصيل.
            </p>
            <button
              type="button"
              onClick={() => setShowAddOfficeModal(true)}
              className="px-4 py-2 rounded-xl bg-cyan-500 text-slate-950 font-black text-xs cursor-pointer"
            >
              + إضافة مكتب أمانات الآن
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {usableOffices.map((office) => {
              const stats = officeStatsMap.get(office.id) || { held: 0, delivered: 0, fees: 0 };
              const isPending = office.status === 'pending';

              return (
                <div
                  key={office.id}
                  className="p-4 rounded-2xl bg-navy-900/75 border border-white/10 hover:border-cyan-500/35 transition flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <h5 className="text-sm font-black text-white flex items-center gap-1.5">
                        <Building2 size={15} className="text-cyan-400 shrink-0" />
                        <span>{office.name}</span>
                      </h5>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-md shrink-0 ${
                          isPending
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                            : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/25'
                        }`}
                      >
                        {isPending ? 'بانتظار موافقة النشر العام' : 'معتمد للجميع'}
                      </span>
                    </div>

                    <div className="text-[11px] text-gray-400 flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="flex items-center gap-1">
                        <MapPin size={12} className="text-cyan-400" />
                        {office.governorate}{office.area ? ` — ${office.area}` : ''}
                      </span>
                      {office.phone && (
                        <span className="flex items-center gap-1 font-mono">
                          <Phone size={11} className="text-emerald-400" />
                          {office.phone}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* عداد كم عنده وكم سلم */}
                  <div className="grid grid-cols-2 gap-2 text-center">
                    <div className="p-2 rounded-xl bg-amber-500/10 border border-amber-500/20">
                      <span className="text-[10px] text-amber-300 block font-bold">عنده الآن (قيد التسليم)</span>
                      <span className="text-base font-black text-amber-400 tabular-nums">{stats.held}</span>
                    </div>
                    <div className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
                      <span className="text-[10px] text-emerald-300 block font-bold">سلّمها بنجاح</span>
                      <span className="text-base font-black text-emerald-400 tabular-nums">{stats.delivered}</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => openDepositModal(office.id)}
                    className="w-full py-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-cyan-300 font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer transition"
                  >
                    <Send size={13} />
                    <span>تسليم طرد لهذا المكتب</span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Parcels Tracking Ledger */}
      <div className="bg-navy-900/70 border border-white/10 rounded-3xl overflow-hidden">
        <div className="p-4 border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
          <h4 className="text-sm font-black text-white flex items-center gap-2">
            <Package size={17} className="text-emerald-400" />
            سجل الطرود المودعة بمكاتب الأمانات ({filteredParcels.length})
          </h4>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={filterOfficeId}
              onChange={(e) => setFilterOfficeId(e.target.value)}
              className="px-3 py-1.5 rounded-xl bg-navy-950 border border-white/15 text-xs font-bold text-white"
            >
              <option value="all">جميع المكاتب</option>
              {usableOffices.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>

            {(
              [
                { id: 'all', label: 'الكل' },
                { id: 'at_office', label: `عند المكتب (${activeParcelsCount})` },
                { id: 'delivered', label: `تم الاستلام (${deliveredParcelsCount})` }
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setParcelFilter(tab.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition ${
                  parcelFilter === tab.id
                    ? 'bg-cyan-500 text-slate-950'
                    : 'bg-white/5 text-gray-300 hover:bg-white/10'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-white/5">
          {filteredParcels.length === 0 ? (
            <div className="p-10 text-center text-xs text-gray-400 font-bold">
              لا توجد طرود مسجلة في هذا القسم حالياً.
            </div>
          ) : (
            filteredParcels.map((p) => {
              const isHeld = p.status === 'at_office';
              return (
                <div
                  key={p.id}
                  className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-white/[0.02] transition"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[11px] font-black px-2 py-0.5 rounded-md bg-cyan-500/15 text-cyan-300">
                        {p.trackingCode}
                      </span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-md flex items-center gap-1 ${
                          isHeld
                            ? 'bg-amber-500/15 text-amber-300'
                            : 'bg-emerald-500/15 text-emerald-300'
                        }`}
                      >
                        {isHeld ? <Clock size={11} /> : <CheckCircle2 size={11} />}
                        {isHeld ? 'مودع عند المكتب — بانتظار الاستلام' : 'تم الاستلام بنجاح'}
                      </span>
                      <span className="text-xs font-black text-white">{p.officeName}</span>
                    </div>

                    <div className="text-xs text-gray-200 font-bold">
                      صاحب الطرد: {p.customerName} ({p.customerPhone}) — {p.parcelDescription}
                    </div>

                    <div className="text-[11px] text-gray-400 flex flex-wrap items-center gap-x-4 gap-y-1 tabular-nums">
                      <span>قيمة الطرد: {Number(p.parcelValue || 0).toLocaleString()} {p.currency}</span>
                      <span className="text-cyan-300 font-bold">
                        أجرة الأمانة: {Number(p.feeAmount || 0).toLocaleString()} {p.currency} ({getFeePayerLabel(p.feePayer)})
                      </span>
                      <span>الإيداع: {new Date(p.depositedAt).toLocaleString('ar-YE')}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {isHeld ? (
                      <button
                        type="button"
                        disabled={deliveringId === p.id}
                        onClick={() => handleMarkDelivered(p)}
                        className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs flex items-center gap-1.5 cursor-pointer transition disabled:opacity-50"
                      >
                        <CheckCircle2 size={14} />
                        <span>{deliveringId === p.id ? 'جاري التأكيد...' : 'تأكيد استلام الطرد + إشعار'}</span>
                      </button>
                    ) : (
                      <span className="text-[11px] font-bold text-emerald-400 flex items-center gap-1">
                        <Bell size={13} /> تم إشعار صاحب الطرد بالاستلام
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Add Consignment Office Modal */}
      {showAddOfficeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm" dir="rtl">
          <div className="w-full max-w-md bg-navy-900 border border-cyan-500/30 rounded-3xl p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h4 className="text-base font-black text-white flex items-center gap-2">
                <Building2 size={19} className="text-cyan-400" />
                إضافة مكتب / مركز أمانات جديد
              </h4>
              <button type="button" onClick={() => setShowAddOfficeModal(false)} className="text-gray-400 hover:text-white">
                <X size={18} />
              </button>
            </div>

            {!isSuperAdmin && (
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-[11px] text-amber-200 font-bold">
                سيصبح المكتب متاحاً لمحلك فوراً، كما سيظهر للمالك الأعلى للموافقة على نشره لجميع المحلات في المنصة.
              </div>
            )}

            <form onSubmit={handleAddOffice} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-gray-300 mb-1">اسم مكتب / مركز الأمانات *</label>
                <input
                  type="text"
                  required
                  placeholder="مثال: مكتب أمانات الفرزة - شارع تعز"
                  value={officeName}
                  onChange={(e) => setOfficeName(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-navy-950 border border-white/15 text-white font-bold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-gray-300 mb-1">المحافظة *</label>
                  <select
                    value={officeGov}
                    onChange={(e) => setOfficeGov(e.target.value)}
                    className="w-full p-2.5 rounded-xl bg-navy-950 border border-white/15 text-white font-bold"
                  >
                    {YEMEN_GOVERNORATES.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-gray-300 mb-1">المنطقة / الفرزة</label>
                  <input
                    type="text"
                    placeholder="مثال: شميلة / باب اليمن"
                    value={officeArea}
                    onChange={(e) => setOfficeArea(e.target.value)}
                    className="w-full p-2.5 rounded-xl bg-navy-950 border border-white/15 text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-gray-300 mb-1">رقم هاتف المكتب</label>
                <input
                  type="tel"
                  placeholder="77xxxxxxx"
                  value={officePhone}
                  onChange={(e) => setOfficePhone(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-navy-950 border border-white/15 text-white font-mono"
                />
              </div>

              <div>
                <label className="block font-bold text-gray-300 mb-1">العنوان التفصيلي (اختياري)</label>
                <input
                  type="text"
                  placeholder="جوار..."
                  value={officeAddress}
                  onChange={(e) => setOfficeAddress(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-navy-950 border border-white/15 text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setShowAddOfficeModal(false)}
                  className="px-4 py-2 rounded-xl bg-white/10 text-gray-300 font-bold cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={submittingOffice}
                  className="px-5 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black cursor-pointer disabled:opacity-50"
                >
                  {submittingOffice ? 'جاري الإضافة...' : 'حفظ وإضافة المكتب'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Deposit Parcel Modal */}
      {showDepositModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm overflow-y-auto" dir="rtl">
          <div className="w-full max-w-lg bg-navy-900 border border-emerald-500/30 rounded-3xl p-6 space-y-4 shadow-2xl my-auto">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h4 className="text-base font-black text-white flex items-center gap-2">
                <Send size={18} className="text-emerald-400" />
                تسليم طرد لمكتب أمانات وإشعار صاحب الطرد
              </h4>
              <button type="button" onClick={() => setShowDepositModal(false)} className="text-gray-400 hover:text-white">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleDepositParcel} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-gray-300 mb-1">اختر مكتب الأمانات *</label>
                <select
                  required
                  value={selectedOfficeId}
                  onChange={(e) => setSelectedOfficeId(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-navy-950 border border-white/15 text-white font-bold"
                >
                  {usableOffices.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name} ({o.governorate}{o.area ? ` - ${o.area}` : ''})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-gray-300 mb-1">اسم صاحب الطرد (الزبون) *</label>
                  <input
                    type="text"
                    required
                    placeholder="اسم المستلم"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    className="w-full p-2.5 rounded-xl bg-navy-950 border border-white/15 text-white font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-gray-300 mb-1">رقم هاتف صاحب الطرد *</label>
                  <input
                    type="tel"
                    required
                    placeholder="77xxxxxxx (لوصول الإشعار)"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    className="w-full p-2.5 rounded-xl bg-navy-950 border border-white/15 text-white font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-gray-300 mb-1">وصف الطرد / المحتوى *</label>
                  <input
                    type="text"
                    required
                    placeholder="مثال: كرتون قطع غيار / جهاز صيانة"
                    value={parcelDescription}
                    onChange={(e) => setParcelDescription(e.target.value)}
                    className="w-full p-2.5 rounded-xl bg-navy-950 border border-white/15 text-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-gray-300 mb-1">قيمة الطرد ({settings.currency})</label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    placeholder="0"
                    value={parcelValue}
                    onChange={(e) => setParcelValue(e.target.value)}
                    className="w-full p-2.5 rounded-xl bg-navy-950 border border-white/15 text-white font-black tabular-nums"
                  />
                </div>
              </div>

              {/* معاينة احتساب الأجرة والإشعار */}
              <div className="p-3 rounded-2xl bg-cyan-500/10 border border-cyan-500/25 space-y-1">
                <div className="flex justify-between font-bold text-cyan-300 tabular-nums">
                  <span>أجرة الأمانة المحتسبة تلقائياً:</span>
                  <span>{previewFee.toLocaleString()} {settings.currency}</span>
                </div>
                <div className="flex justify-between text-[11px] text-gray-300">
                  <span>جهة التحمل:</span>
                  <span className="font-bold">{getFeePayerLabel(settings.feePayer)}</span>
                </div>
                <div className="text-[11px] text-emerald-300 flex items-center gap-1 pt-1">
                  <Bell size={12} /> سيصل إشعار فوري لصاحب الطرد باسم مكتب الأمانات ورقم التتبع.
                </div>
              </div>

              <div>
                <label className="block font-bold text-gray-300 mb-1">ملاحظات إضافية</label>
                <input
                  type="text"
                  placeholder="اختياري..."
                  value={parcelNotes}
                  onChange={(e) => setParcelNotes(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-navy-950 border border-white/15 text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setShowDepositModal(false)}
                  className="px-4 py-2 rounded-xl bg-white/10 text-gray-300 font-bold cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={submittingParcel}
                  className="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black cursor-pointer disabled:opacity-50"
                >
                  {submittingParcel ? 'جاري التسجيل والإشعار...' : 'تسليم الطرد وإشعار الزبون'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

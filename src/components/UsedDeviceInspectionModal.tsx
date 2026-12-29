import React, { useState } from 'react';
import { 
  ShieldCheck, 
  Smartphone, 
  Battery, 
  Eye, 
  Camera, 
  Fingerprint, 
  FileText, 
  Printer, 
  Check, 
  X, 
  AlertTriangle,
  QrCode,
  User,
  Phone,
  CreditCard,
  Sparkles
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { UsedDeviceInspectionRecord } from '../types';
import { 
  validateIMEI, 
  saveUsedDeviceInspection, 
  generateLegalDisclaimerText 
} from '../services/hybridInvoiceService';
import { printReceipt } from '../services/printService';

interface UsedDeviceInspectionModalProps {
  isOpen: boolean;
  onClose: () => void;
  ownerId: string;
  shopId: string;
  shopName?: string;
  initialImei?: string;
  initialBrand?: string;
  initialModel?: string;
  customerName?: string;
  customerPhone?: string;
  onInspectionSaved?: (record: UsedDeviceInspectionRecord) => void;
}

export default function UsedDeviceInspectionModal({
  isOpen,
  onClose,
  ownerId,
  shopId,
  shopName = 'JAM Pro System',
  initialImei = '',
  initialBrand = '',
  initialModel = '',
  customerName = '',
  customerPhone = '',
  onInspectionSaved
}: UsedDeviceInspectionModalProps) {
  const [imei, setImei] = useState(initialImei);
  const [brand, setBrand] = useState(initialBrand || 'Apple');
  const [model, setModel] = useState(initialModel || 'iPhone');
  const [color, setColor] = useState('رمادي فلكي');
  const [storageCapacity, setStorageCapacity] = useState('128GB');
  const [condition, setCondition] = useState<'used_like_new' | 'used_good' | 'used_fair'>('used_like_new');
  
  // الفحص الفني
  const [batteryHealth, setBatteryHealth] = useState<number>(88);
  const [screenStatus, setScreenStatus] = useState<UsedDeviceInspectionRecord['screenStatus']>('original');
  const [camerasStatus, setCamerasStatus] = useState<UsedDeviceInspectionRecord['camerasStatus']>('perfect');
  const [faceIdOrFingerprint, setFaceIdOrFingerprint] = useState<UsedDeviceInspectionRecord['faceIdOrFingerprint']>('working');
  const [bodyCondition, setBodyCondition] = useState<UsedDeviceInspectionRecord['bodyCondition']>('flawless');
  const [icloudOrFrpStatus, setIcloudOrFrpStatus] = useState<UsedDeviceInspectionRecord['icloudOrFrpStatus']>('clean_ready');
  const [speakersAndMic, setSpeakersAndMic] = useState<UsedDeviceInspectionRecord['speakersAndMic']>('working');
  
  // الضمان
  const [warrantyDays, setWarrantyDays] = useState<number>(7);
  const [warrantyTerms, setWarrantyTerms] = useState<string>('ضمان تشغيلي تجريبي لمدة 7 أيام يشمل الشاشة واللوحة الأم ولا يشمل الكسر وسوء الاستخدام أو التعرض للماء.');
  
  // بيانات العميل والعقد القانوني
  const [cName, setCName] = useState(customerName);
  const [cPhone, setCPhone] = useState(customerPhone);
  const [nationalId, setNationalId] = useState('');
  const [acknowledged, setAcknowledged] = useState(true);
  const [technicianNotes, setTechnicianNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedRecord, setSavedRecord] = useState<UsedDeviceInspectionRecord | null>(null);

  if (!isOpen) return null;

  const imeiCheck = validateIMEI(imei);

  const handleSave = async () => {
    if (!imei.trim()) {
      alert('⚠️ يرجى إدخال رقم الـ IMEI للجهاز');
      return;
    }
    if (!cName.trim()) {
      alert('⚠️ يرجى إدخال اسم العميل لإصدار سند الاستلام وعقد إخلاء المسؤولية');
      return;
    }
    if (!acknowledged) {
      alert('⚠️ يجب الموافقة على إقرار ملكية الجهاز وإخلاء المسؤولية القانونية');
      return;
    }

    try {
      setSaving(true);
      const record = await saveUsedDeviceInspection({
        ownerId,
        shopId,
        imei: imei.trim(),
        brand: brand.trim(),
        model: model.trim(),
        color,
        storageCapacity,
        condition,
        batteryHealth,
        screenStatus,
        camerasStatus,
        faceIdOrFingerprint,
        bodyCondition,
        icloudOrFrpStatus,
        speakersAndMic,
        wifiAndNetwork: 'working',
        warrantyDays,
        warrantyTerms,
        customerName: cName.trim(),
        customerPhone: cPhone.trim(),
        customerNationalId: nationalId.trim(),
        legalAcknowledgment: acknowledged,
        technicianNotes,
        inspectorName: 'فني الفحص المعتمد',
        updatedAt: null
      });

      setSavedRecord(record);
      if (onInspectionSaved) onInspectionSaved(record);
      alert('✅ تم حفظ سجل فحص الجهاز وعقد إخلاء المسؤولية بنجاح!');
    } catch (err: any) {
      console.error('Error saving inspection:', err);
      alert('❌ فشل حفظ السجل: ' + (err.message || 'خطأ غير متوقع'));
    } finally {
      setSaving(false);
    }
  };

  const handlePrintContract = () => {
    const activeData = savedRecord || {
      id: 'DISCL-' + Date.now().toString().slice(-6),
      ownerId,
      shopId,
      imei: imei.trim(),
      brand,
      model,
      condition: condition === 'used_like_new' ? 'مستعمل كالجديد' : condition === 'used_good' ? 'مستعمل نظيف' : 'مستعمل بحالة مقبولة',
      batteryHealth,
      warrantyDays,
      customerName: cName,
      customerPhone: cPhone,
      customerNationalId: nationalId,
      disclaimerText: generateLegalDisclaimerText({
        customerName: cName,
        customerNationalId: nationalId,
        customerPhone: cPhone,
        imei,
        brand,
        model,
        shopName,
        condition: condition === 'used_like_new' ? 'مستعمل كالجديد' : 'مستعمل نظيف',
        warrantyDays
      })
    };

    printReceipt('user_registration' as any, {
      ...activeData,
      type: 'used_device_contract',
      contractTitle: 'سند فحص واستلام وعقد إخلاء مسؤولية جهاز مستعمل',
      disclaimerDetails: generateLegalDisclaimerText({
        customerName: cName,
        customerNationalId: nationalId,
        customerPhone: cPhone,
        imei,
        brand,
        model,
        shopName,
        condition: condition === 'used_like_new' ? 'مستعمل كالجديد' : 'مستعمل نظيف',
        warrantyDays
      })
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-md overflow-y-auto">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="w-full max-w-4xl bg-white dark:bg-navy-900 border border-gold-500/30 rounded-3xl shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col"
        dir="rtl"
      >
        {/* Header */}
        <div className="p-4 sm:p-5 bg-gradient-to-r from-navy-950 via-navy-900 to-navy-950 text-white border-b border-gold-500/30 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-gold-500/20 text-gold-400 border border-gold-500/40 shadow-inner">
              <ShieldCheck className="w-6 h-6 text-gold-400" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-black tracking-tight text-white flex items-center gap-2">
                سجل فحص وضمان الأجهزة المستعملة وعقد إخلاء المسؤولية
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-gold-500/20 text-gold-300 font-mono border border-gold-500/30">
                  IMEI Protocol
                </span>
              </h3>
              <p className="text-xs text-slate-400 font-medium mt-0.5">
                توثيق الحالة الفنية، نسبة البطارية، الشاشة، وإقرار الملكية القانونية وسند الاستلام
              </p>
            </div>
          </div>
          <button 
            type="button" 
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
          {/* Section 1: Device Identity & IMEI */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-navy-800/60 border border-slate-200 dark:border-navy-700/80 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-navy-700 pb-2">
              <span className="text-xs font-black text-navy-900 dark:text-white flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-gold-500" />
                1. هوية الجهاز والسيريال (IMEI Tracking)
              </span>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${imeiCheck.isValid ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20' : 'bg-amber-500/10 text-amber-500 border border-amber-500/20'}`}>
                {imeiCheck.message}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-300 mb-1">
                  رقم الـ IMEI الموحد (15 رقماً) *
                </label>
                <input 
                  type="text" 
                  value={imei}
                  onChange={(e) => setImei(e.target.value)}
                  placeholder="مثال: 358921104856712"
                  className="w-full px-3 py-2 text-xs font-mono font-bold bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-700 rounded-xl outline-none focus:border-gold-500 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-300 mb-1">
                  الماركة (Brand)
                </label>
                <input 
                  type="text" 
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  placeholder="Apple / Samsung / Xiaomi"
                  className="w-full px-3 py-2 text-xs font-bold bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-700 rounded-xl outline-none focus:border-gold-500 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-300 mb-1">
                  الموديل (Model)
                </label>
                <input 
                  type="text" 
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  placeholder="iPhone 13 Pro Max"
                  className="w-full px-3 py-2 text-xs font-bold bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-700 rounded-xl outline-none focus:border-gold-500 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-300 mb-1">
                  السعة التخزينية
                </label>
                <select 
                  value={storageCapacity}
                  onChange={(e) => setStorageCapacity(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-bold bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-700 rounded-xl outline-none focus:border-gold-500 text-slate-900 dark:text-white"
                >
                  <option value="64GB">64GB</option>
                  <option value="128GB">128GB</option>
                  <option value="256GB">256GB</option>
                  <option value="512GB">512GB</option>
                  <option value="1TB">1TB</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-300 mb-1">
                  تصنيف النظافة
                </label>
                <select 
                  value={condition}
                  onChange={(e) => setCondition(e.target.value as any)}
                  className="w-full px-3 py-2 text-xs font-bold bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-700 rounded-xl outline-none focus:border-gold-500 text-slate-900 dark:text-white"
                >
                  <option value="used_like_new">مستعمل كالجديد (كسر زيرو)</option>
                  <option value="used_good">مستعمل نظيف جداً</option>
                  <option value="used_fair">مستعمل بحالة مقبولة</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-300 mb-1">
                  اللون
                </label>
                <input 
                  type="text" 
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-bold bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-700 rounded-xl outline-none focus:border-gold-500 text-slate-900 dark:text-white"
                />
              </div>
            </div>
          </div>

          {/* Section 2: Technical Inspection Checklist */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-navy-800/60 border border-slate-200 dark:border-navy-700/80 space-y-4">
            <span className="text-xs font-black text-navy-900 dark:text-white flex items-center gap-2 border-b border-slate-200 dark:border-navy-700 pb-2">
              <Eye className="w-4 h-4 text-gold-500" />
              2. تقرير الفحص الفني والعتاد الداخلي (Inspection Checklist)
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {/* Battery Health */}
              <div className="p-3 rounded-xl bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-700">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[11px] font-bold text-slate-500 dark:text-slate-300 flex items-center gap-1.5">
                    <Battery className="w-3.5 h-3.5 text-emerald-500" />
                    صحة البطارية (Battery)
                  </span>
                  <span className="text-xs font-black text-emerald-500 font-mono">{batteryHealth}%</span>
                </div>
                <input 
                  type="range" 
                  min="50" 
                  max="100" 
                  value={batteryHealth}
                  onChange={(e) => setBatteryHealth(Number(e.target.value))}
                  className="w-full accent-emerald-500"
                />
              </div>

              {/* Screen */}
              <div className="p-3 rounded-xl bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-700">
                <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-300 mb-1">
                  حالة الشاشة (Display)
                </label>
                <select 
                  value={screenStatus}
                  onChange={(e) => setScreenStatus(e.target.value as any)}
                  className="w-full p-1.5 text-xs font-bold bg-transparent border-none outline-none text-slate-900 dark:text-white"
                >
                  <option value="original">أصلية وكالة 100%</option>
                  <option value="replaced_oled">مبدلة أوليد ممتازة</option>
                  <option value="replaced_lcd">مبدلة شاشة LCD عادية</option>
                  <option value="minor_scratches">أصلية وبها خدوش خفيفة</option>
                  <option value="cracked">بها كسر سطحي في الزجاج</option>
                </select>
              </div>

              {/* FaceID / Fingerprint */}
              <div className="p-3 rounded-xl bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-700">
                <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-300 mb-1 flex items-center gap-1">
                  <Fingerprint className="w-3.5 h-3.5 text-gold-500" />
                  البصمة / Face ID
                </label>
                <select 
                  value={faceIdOrFingerprint}
                  onChange={(e) => setFaceIdOrFingerprint(e.target.value as any)}
                  className="w-full p-1.5 text-xs font-bold bg-transparent border-none outline-none text-slate-900 dark:text-white"
                >
                  <option value="working">شغال بنجاح وطبيعي</option>
                  <option value="not_working">معطل / لا يستجيب</option>
                  <option value="not_supported">غير مدعوم بالجهاز</option>
                </select>
              </div>

              {/* Cameras */}
              <div className="p-3 rounded-xl bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-700">
                <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-300 mb-1 flex items-center gap-1">
                  <Camera className="w-3.5 h-3.5 text-blue-500" />
                  الكاميرات والعدسات
                </label>
                <select 
                  value={camerasStatus}
                  onChange={(e) => setCamerasStatus(e.target.value as any)}
                  className="w-full p-1.5 text-xs font-bold bg-transparent border-none outline-none text-slate-900 dark:text-white"
                >
                  <option value="perfect">سليمة وتركيز فوري (صافية)</option>
                  <option value="main_only">الرئيسية تعمل فقط</option>
                  <option value="defective">بها اهتزاز أو غباش</option>
                </select>
              </div>

              {/* iCloud / FRP */}
              <div className="p-3 rounded-xl bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-700">
                <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-300 mb-1">
                  حسابات iCloud / Google
                </label>
                <select 
                  value={icloudOrFrpStatus}
                  onChange={(e) => setIcloudOrFrpStatus(e.target.value as any)}
                  className="w-full p-1.5 text-xs font-bold bg-transparent border-none outline-none text-emerald-600 dark:text-emerald-400"
                >
                  <option value="clean_ready">نظيف تماماً ومفرمت وجاهز</option>
                  <option value="no_account">لا يوجد أي حسابات مقفلة</option>
                  <option value="bypassed">معدل / تم عمل تخطي مسبق</option>
                </select>
              </div>

              {/* Audio / Mic */}
              <div className="p-3 rounded-xl bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-700">
                <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-300 mb-1">
                  السماعة والمايك
                </label>
                <select 
                  value={speakersAndMic}
                  onChange={(e) => setSpeakersAndMic(e.target.value as any)}
                  className="w-full p-1.5 text-xs font-bold bg-transparent border-none outline-none text-slate-900 dark:text-white"
                >
                  <option value="working">صوت نقي وسماعة ومايك ممتازين</option>
                  <option value="distorted">صوت خافت أو تشويش طفيف</option>
                  <option value="defective">معطل / يحتاج تنظيف أو تبديل</option>
                </select>
              </div>
            </div>
          </div>

          {/* Section 3: Warranty Terms */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-navy-800/60 border border-slate-200 dark:border-navy-700/80 space-y-3">
            <span className="text-xs font-black text-navy-900 dark:text-white flex items-center gap-2 border-b border-slate-200 dark:border-navy-700 pb-2">
              <ShieldCheck className="w-4 h-4 text-emerald-500" />
              3. شروط وضمان المتجر المعتمد
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-300 mb-1">
                  مدة الضمان التشغيلي (بالأيام)
                </label>
                <div className="flex gap-2">
                  {[0, 3, 7, 15, 30].map(days => (
                    <button
                      key={days}
                      type="button"
                      onClick={() => setWarrantyDays(days)}
                      className={`flex-1 py-1.5 text-xs font-black rounded-xl border transition-all ${warrantyDays === days ? 'bg-gold-500 text-navy-950 border-gold-500' : 'bg-white dark:bg-navy-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-navy-700'}`}
                    >
                      {days === 0 ? 'بدون' : `${days} أيام`}
                    </button>
                  ))}
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-300 mb-1">
                  صيغة شروط الضمان
                </label>
                <input 
                  type="text" 
                  value={warrantyTerms}
                  onChange={(e) => setWarrantyTerms(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-medium bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-700 rounded-xl outline-none focus:border-gold-500 text-slate-900 dark:text-white"
                />
              </div>
            </div>
          </div>

          {/* Section 4: Legal Disclaimer & Handover Contract */}
          <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 space-y-3">
            <span className="text-xs font-black text-amber-700 dark:text-amber-300 flex items-center gap-2 border-b border-amber-500/20 pb-2">
              <FileText className="w-4 h-4 text-amber-500" />
              4. عقد إخلاء المسؤولية القانوني وسند الاستلام (الضمانة وإثبات الملكية)
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  اسم العميل / المقر *
                </label>
                <input 
                  type="text" 
                  value={cName}
                  onChange={(e) => setCName(e.target.value)}
                  placeholder="الاسم الرباعي للعميل"
                  className="w-full px-3 py-2 text-xs font-bold bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-700 rounded-xl outline-none focus:border-amber-500 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  رقم الهاتف *
                </label>
                <input 
                  type="text" 
                  value={cPhone}
                  onChange={(e) => setCPhone(e.target.value)}
                  placeholder="77XXXXXXX"
                  className="w-full px-3 py-2 text-xs font-bold bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-700 rounded-xl outline-none focus:border-amber-500 text-slate-900 dark:text-white font-mono"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  رقم الهوية الوطنية / الجواز
                </label>
                <input 
                  type="text" 
                  value={nationalId}
                  onChange={(e) => setNationalId(e.target.value)}
                  placeholder="رقم البطاقة الشخصية"
                  className="w-full px-3 py-2 text-xs font-bold bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-700 rounded-xl outline-none focus:border-amber-500 text-slate-900 dark:text-white font-mono"
                />
              </div>
            </div>

            <div className="p-3 rounded-xl bg-white/80 dark:bg-navy-950/80 border border-amber-500/20 text-[11px] text-slate-700 dark:text-slate-300 leading-relaxed font-medium">
              <p>
                ⚖️ <strong>الإقرار والتعهد:</strong> يقر العميل بملكية الجهاز الشرعية وخلوه التام من أي شبهات جنائية أو بلاغات أمنية، ويتحمل كامل المسؤولية الجزائية والقانونية، كما يخلي الطرفان مسؤوليتهما المتبادلة عن أي بيانات سابقة بعد فحص الجهاز وتسليمه وفق المعاينة الموضحة أعلاه.
              </p>
            </div>

            <label className="flex items-center gap-2 cursor-pointer pt-1">
              <input 
                type="checkbox" 
                checked={acknowledged}
                onChange={(e) => setAcknowledged(e.target.checked)}
                className="w-4 h-4 rounded text-gold-500 focus:ring-gold-500"
              />
              <span className="text-xs font-black text-slate-900 dark:text-white">
                أقر بصحة البيانات وتم استلام/تسليم الجهاز بعد المعاينة وتوقيع العقد
              </span>
            </label>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-4 sm:p-5 bg-slate-50 dark:bg-navy-950 border-t border-slate-200 dark:border-navy-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrintContract}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-navy-800 hover:bg-navy-700 text-gold-400 font-bold text-xs border border-gold-500/30 transition-all shadow-sm"
            >
              <Printer className="w-4 h-4" />
              <span>طباعة سند الاستلام وعقد إخلاء المسؤولية</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-navy-700 text-slate-600 dark:text-slate-300 font-bold text-xs hover:bg-slate-100 dark:hover:bg-navy-800 transition-colors"
            >
              إلغاء
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-gold-500 to-gold-600 hover:from-gold-600 hover:to-gold-700 text-navy-950 font-black text-xs transition-all shadow-lg shadow-gold-500/20 disabled:opacity-50"
            >
              <Check className="w-4 h-4" />
              <span>{saving ? 'جاري الحفظ...' : 'اعتماد وحفظ سجل الفحص والعقد'}</span>
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

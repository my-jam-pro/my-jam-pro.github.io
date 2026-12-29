/**
 * 👑 RMAInspectionHub.tsx
 * -------------------------------------------------------------------------
 * محرك دورة حياة المرتجعات المعلقة، الضمان (RMA)، وسلسلة الفحص المهني
 * يتوافق مع العزل التام للبيانات (Multi-Tenant Isolation) وسندات الأمانة
 * والمستودعات المعزولة وقرارات الإدارة الخمسة الصارمة.
 */

import React, { useState, useEffect, useRef } from 'react';
import { 
  RotateCcw, 
  CheckCircle2, 
  XCircle, 
  AlertTriangle, 
  Search, 
  User, 
  Calendar, 
  DollarSign, 
  AlertCircle, 
  ClipboardCheck, 
  ShieldCheck, 
  Truck, 
  FileText, 
  Barcode, 
  Users, 
  Check, 
  Plus, 
  Trash2, 
  ArrowRight, 
  History, 
  Wrench,
  ShieldAlert,
  Sparkles,
  Mic,
  Square,
  Play,
  Pause,
  Image as ImageIcon,
  Camera,
  Printer,
  ChevronDown,
  Building,
  ArrowUpRight,
  Layers,
  Phone,
  CreditCard,
  Lock,
  ExternalLink,
  Award,
  RefreshCw,
  Clock,
  Volume2
} from 'lucide-react';
import { 
  collection, 
  query, 
  where, 
  onSnapshot, 
  orderBy, 
  doc, 
  updateDoc, 
  serverTimestamp 
} from 'firebase/firestore';
import { db } from '../firebase';
import { UserProfile, InventoryItem } from '../types';
import { 
  RMARecord, 
  RMAStatus, 
  WarehouseLocation, 
  TechnicalFunctionalStatus, 
  TechnicianRecommendation,
  AdminDecisionData,
  TemporaryLoanTrustNote,
  rmaInspectionService 
} from '../services/rmaInspectionService';
import { format } from 'date-fns';
import { ar } from 'date-fns/locale';
import RecursiveB2BReturnModal from './returns/RecursiveB2BReturnModal';

interface RMAInspectionHubProps {
  profile: UserProfile | null;
}

export default function RMAInspectionHub({ profile }: RMAInspectionHubProps) {
  // Navigation tabs for the RMA lifecycle
  const [activeMainTab, setActiveMainTab] = useState<'intake' | 'technician_queue' | 'manager_approvals' | 'quarantine_warehouses' | 'trust_notes'>('technician_queue');
  const [isRecursiveModalOpen, setIsRecursiveModalOpen] = useState(false);
  
  // Real-time collections
  const [rmaList, setRmaList] = useState<RMARecord[]>([]);
  const [inventoryList, setInventoryList] = useState<InventoryItem[]>([]);
  const [employeesList, setEmployeesList] = useState<UserProfile[]>([]);
  const [suppliersList, setSuppliersList] = useState<any[]>([]);
  const [customersList, setCustomersList] = useState<any[]>([]);

  // Search & Filter
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [warehouseFilter, setWarehouseFilter] = useState<WarehouseLocation | 'all'>('all');

  // Intake Form State
  const [intakeProductQuery, setIntakeProductQuery] = useState('');
  const [isSubmittingIntake, setIsSubmittingIntake] = useState(false);
  const [intakeFormData, setIntakeFormData] = useState({
    customerName: '',
    customerPhone: '',
    customerNationalId: '',
    productId: '',
    productName: '',
    barcode: '',
    quantity: 1,
    unitPrice: 0,
    costPrice: 0,
    supplierId: '',
    supplierName: '',
    serialNumber: '',
    warrantyType: 'limited' as 'none' | 'operational' | 'limited',
    warrantyDurationDays: 30,
    purchaseDate: new Date().toISOString().split('T')[0],
    initialReason: ''
  });

  // Technician Inspection Form State
  const [selectedRMAForInspection, setSelectedRMAForInspection] = useState<RMARecord | null>(null);
  const [diagnosisText, setDiagnosisText] = useState('');
  const [functionalStatus, setFunctionalStatus] = useState<TechnicalFunctionalStatus>('defective_repairable');
  const [technicianRecommendation, setTechnicianRecommendation] = useState<TechnicianRecommendation>('repair');
  const [technicianNotes, setTechnicianNotes] = useState('');
  const [defectPhotos, setDefectPhotos] = useState<string[]>([]);
  const [isSubmittingReport, setIsSubmittingReport] = useState(false);

  // Audio Recording States
  const [isRecordingAudio, setIsRecordingAudio] = useState(false);
  const [audioRecordingUrl, setAudioRecordingUrl] = useState<string | null>(null);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerIntervalRef = useRef<any>(null);

  // Manager Decision Modals States
  const [decisionModalItem, setDecisionModalItem] = useState<RMARecord | null>(null);
  const [decisionType, setDecisionType] = useState<'accept_to_stock' | 'temp_loan' | 'return_to_supplier' | 'repair' | 'scrap' | null>(null);
  const [decisionNotes, setDecisionNotes] = useState('');
  const [isExecutingDecision, setIsExecutingDecision] = useState(false);

  // Sub-forms for specific manager decisions:
  // 1. Temporary loan
  const [loanReplacementProductId, setLoanReplacementProductId] = useState('');
  const [loanReplacementProductName, setLoanReplacementProductName] = useState('');
  const [loanReplacementQty, setLoanReplacementQty] = useState(1);
  const [loanCollateralValue, setLoanCollateralValue] = useState(0);
  const [loanCustomerNationalId, setLoanCustomerNationalId] = useState('');
  const [loanNotes, setLoanNotes] = useState('');

  // 2. Return to supplier
  const [supplierReturnId, setSupplierReturnId] = useState('');
  const [supplierReturnName, setSupplierReturnName] = useState('');
  const [supplierDebitAmount, setSupplierDebitAmount] = useState(0);

  // 3. Repair details
  const [repairAction, setRepairAction] = useState<'add_to_cost' | 'operational_loss'>('add_to_cost');
  const [repairCostAmount, setRepairCostAmount] = useState(0);
  const [repairNewSellingPrice, setRepairNewSellingPrice] = useState(0);

  // 4. Scrap details
  const [scrapChargedTo, setScrapChargedTo] = useState<'store' | 'employee' | 'customer'>('store');
  const [scrapResponsibleEmployeeId, setScrapResponsibleEmployeeId] = useState('');
  const [scrapLossAmount, setScrapLossAmount] = useState(0);

  // Refurbishment Completion Modal State (for repair warehouse)
  const [refurbishModalItem, setRefurbishModalItem] = useState<RMARecord | null>(null);
  const [refurbishFinalCost, setRefurbishFinalCost] = useState(0);
  const [refurbishSellingPrice, setRefurbishSellingPrice] = useState(0);
  const [refurbishNotes, setRefurbishNotes] = useState('');
  const [isCompletingRefurbish, setIsCompletingRefurbish] = useState(false);

  // Trust Note Print / View Modal
  const [activeTrustNoteToPrint, setActiveTrustNoteToPrint] = useState<TemporaryLoanTrustNote | null>(null);

  // Feedback Notification
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const showFeedback = (type: 'success' | 'error', message: string) => {
    setFeedback({ type, message });
    setTimeout(() => setFeedback(null), 4000);
  };

  // -------------------------------------------------------------
  // Real-time Subscriptions (Tenant-Isolated by profile.ownerId)
  // -------------------------------------------------------------
  useEffect(() => {
    if (!profile?.ownerId) return;

    // 1. RMA records
    const qRMA = query(
      collection(db, 'rma_records'),
      where('ownerId', '==', profile.ownerId),
      orderBy('createdAt', 'desc')
    );
    const unsubRMA = onSnapshot(qRMA, (snapshot) => {
      setRmaList(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as RMARecord)));
    }, (err) => {
      console.warn("RMA records subscription notice:", err);
    });

    // 2. Inventory
    const qInv = query(
      collection(db, 'inventory'),
      where('ownerId', '==', profile.ownerId)
    );
    const unsubInv = onSnapshot(qInv, (snapshot) => {
      setInventoryList(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as InventoryItem)));
    });

    // 3. Employees
    const qEmp = query(
      collection(db, 'users'),
      where('ownerId', '==', profile.ownerId)
    );
    const unsubEmp = onSnapshot(qEmp, (snapshot) => {
      setEmployeesList(snapshot.docs.map(doc => ({ uid: doc.id, ...doc.data() } as UserProfile)));
    });

    // 4. Suppliers
    const qSup = query(
      collection(db, 'suppliers'),
      where('ownerId', '==', profile.ownerId)
    );
    const unsubSup = onSnapshot(qSup, (snapshot) => {
      setSuppliersList(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    });

    // 5. Customers
    const qCust = query(
      collection(db, 'customers'),
      where('ownerId', '==', profile.ownerId)
    );
    const unsubCust = onSnapshot(qCust, (snapshot) => {
      setCustomersList(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    });

    return () => {
      unsubRMA();
      unsubInv();
      unsubEmp();
      unsubSup();
      unsubCust();
    };
  }, [profile]);

  // -------------------------------------------------------------
  // Audio Recording Handlers (Microphone for technician report)
  // -------------------------------------------------------------
  const startAudioRecording = async () => {
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        alert("متصفحك الحالي لا يدعم تسجيل الصوت المباشر من الميكروفون.");
        return;
      }

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const reader = new FileReader();
        reader.readAsDataURL(audioBlob);
        reader.onloadend = () => {
          setAudioRecordingUrl(reader.result as string);
        };
        // Stop all audio tracks
        stream.getTracks().forEach(track => track.stop());
      };

      mediaRecorder.start();
      setIsRecordingAudio(true);
      setRecordingSeconds(0);

      timerIntervalRef.current = setInterval(() => {
        setRecordingSeconds(prev => prev + 1);
      }, 1000);
    } catch (err: any) {
      console.error("Error accessing microphone:", err);
      alert("تعذر الوصول إلى الميكروفون. يرجى منح الإذن للتسجيل.");
    }
  };

  const stopAudioRecording = () => {
    if (mediaRecorderRef.current && isRecordingAudio) {
      mediaRecorderRef.current.stop();
      setIsRecordingAudio(false);
      if (timerIntervalRef.current) {
        clearInterval(timerIntervalRef.current);
      }
    }
  };

  const resetAudioRecording = () => {
    setAudioRecordingUrl(null);
    setRecordingSeconds(0);
  };

  // Photo Attachment Handler
  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files) return;
    const files = Array.from(e.target.files);

    files.forEach(file => {
      const reader = new FileReader();
      reader.onloadend = () => {
        if (reader.result) {
          setDefectPhotos(prev => [...prev, reader.result as string]);
        }
      };
      reader.readAsDataURL(file);
    });
  };

  // -------------------------------------------------------------
  // Intake Form Submission
  // -------------------------------------------------------------
  const handleCreateIntake = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile?.ownerId) return;

    if (!intakeFormData.productId || !intakeFormData.productName) {
      alert("يرجى اختيار الصنف المرتجع من قائمة المخزون.");
      return;
    }

    setIsSubmittingIntake(true);
    try {
      const res = await rmaInspectionService.createRMARecord({
        ownerId: profile.ownerId,
        customerName: intakeFormData.customerName,
        customerPhone: intakeFormData.customerPhone,
        customerNationalId: intakeFormData.customerNationalId,
        productId: intakeFormData.productId,
        productName: intakeFormData.productName,
        barcode: intakeFormData.barcode,
        quantity: Number(intakeFormData.quantity),
        unitPrice: Number(intakeFormData.unitPrice),
        costPrice: Number(intakeFormData.costPrice),
        supplierId: intakeFormData.supplierId,
        supplierName: intakeFormData.supplierName,
        serialNumber: intakeFormData.serialNumber,
        warrantyType: intakeFormData.warrantyType,
        warrantyDurationDays: Number(intakeFormData.warrantyDurationDays),
        purchaseDate: intakeFormData.purchaseDate,
        initialReason: intakeFormData.initialReason,
        createdById: profile.uid || '',
        createdByName: profile.name || 'التاجر'
      });

      if (res.success) {
        showFeedback('success', `تم تسجيل المرتجع بنجاح برقم ${res.rmaNumber} وتوجيهه لمخزن تحت المعاينة والفحص.`);
        setIntakeFormData({
          customerName: '',
          customerPhone: '',
          customerNationalId: '',
          productId: '',
          productName: '',
          barcode: '',
          quantity: 1,
          unitPrice: 0,
          costPrice: 0,
          supplierId: '',
          supplierName: '',
          serialNumber: '',
          warrantyType: 'limited',
          warrantyDurationDays: 30,
          purchaseDate: new Date().toISOString().split('T')[0],
          initialReason: ''
        });
        setIntakeProductQuery('');
        setActiveMainTab('technician_queue');
      } else {
        showFeedback('error', res.error || 'فشل تسجيل المرتجع.');
      }
    } catch (err: any) {
      console.error(err);
      showFeedback('error', err.message);
    } finally {
      setIsSubmittingIntake(false);
    }
  };

  // -------------------------------------------------------------
  // Technician Report Submission
  // -------------------------------------------------------------
  const handleSubmitTechnicianReport = async () => {
    if (!selectedRMAForInspection || !profile?.ownerId) return;

    if (!diagnosisText.trim()) {
      alert("يرجى كتابة التشخيص الفني للصنف قبل الإرسال.");
      return;
    }

    setIsSubmittingReport(true);
    try {
      const res = await rmaInspectionService.submitInspectionReport(selectedRMAForInspection.id, {
        technicianId: profile.uid || 'tech_id',
        technicianName: profile.name || 'فني الفحص والمستودع',
        diagnosisText: diagnosisText.trim(),
        audioRecordingUrl: audioRecordingUrl || undefined,
        audioDurationSeconds: recordingSeconds,
        defectPhotos: defectPhotos.length > 0 ? defectPhotos : undefined,
        functionalStatus,
        recommendation: technicianRecommendation,
        technicianNotes: technicianNotes.trim()
      });

      if (res.success) {
        showFeedback('success', `تم اعتماد تقرير الفحص الفني بنجاح للصنف (${selectedRMAForInspection.productName}) ونقله للمدير.`);
        setSelectedRMAForInspection(null);
        setDiagnosisText('');
        setAudioRecordingUrl(null);
        setRecordingSeconds(0);
        setDefectPhotos([]);
        setTechnicianNotes('');
        setActiveMainTab('manager_approvals');
      } else {
        showFeedback('error', res.error || 'فشل إرسال التقرير الفني.');
      }
    } catch (err: any) {
      console.error(err);
      showFeedback('error', err.message);
    } finally {
      setIsSubmittingReport(false);
    }
  };

  // -------------------------------------------------------------
  // Manager Decision Execution
  // -------------------------------------------------------------
  const handleConfirmDecision = async () => {
    if (!decisionModalItem || !decisionType || !profile?.ownerId) return;

    setIsExecutingDecision(true);
    try {
      const decisionData: AdminDecisionData = {
        decision: decisionType,
        decisionDate: serverTimestamp(),
        decisionMakerId: profile.uid || '',
        decisionMakerName: profile.name || 'مدير النظام',
        notes: decisionNotes.trim(),
        repairDetails: decisionType === 'repair' ? {
          action: repairAction,
          costAmount: Number(repairCostAmount),
          newSellingPrice: Number(repairNewSellingPrice) || decisionModalItem.unitPrice
        } : undefined,
        scrapDetails: decisionType === 'scrap' ? {
          chargedTo: scrapChargedTo,
          responsibleEmployeeId: scrapResponsibleEmployeeId,
          responsibleEmployeeName: employeesList.find(e => e.uid === scrapResponsibleEmployeeId)?.name || '',
          lossAmount: Number(scrapLossAmount) || (decisionModalItem.costPrice || decisionModalItem.unitPrice) * decisionModalItem.quantity
        } : undefined,
        supplierReturnDetails: decisionType === 'return_to_supplier' ? {
          supplierId: supplierReturnId || decisionModalItem.supplierId || '',
          supplierName: supplierReturnName || decisionModalItem.supplierName || 'المورد المعتمد',
          debitNoteNumber: `DN-${Date.now().toString().slice(-6)}`,
          debitAmount: Number(supplierDebitAmount) || (decisionModalItem.costPrice || decisionModalItem.unitPrice) * decisionModalItem.quantity
        } : undefined
      };

      const res = await rmaInspectionService.executeAdminDecision(decisionModalItem, decisionData);

      if (res.success) {
        showFeedback('success', res.message || 'تم اعتماد القرار الإداري بنجاح.');

        // إذا كان القرار "بديل مؤقت"، افتح نموذج سند الأمانة فوراً
        if (decisionType === 'temp_loan') {
          setLoanCollateralValue((decisionModalItem.unitPrice || 0) * decisionModalItem.quantity);
          setLoanCustomerNationalId(decisionModalItem.customerNationalId || '');
        } else {
          setDecisionModalItem(null);
          setDecisionType(null);
        }
      } else {
        showFeedback('error', res.error || 'فشل تنفيذ القرار الإداري.');
      }
    } catch (err: any) {
      console.error(err);
      showFeedback('error', err.message);
    } finally {
      setIsExecutingDecision(false);
    }
  };

  // Issue Temporary Loan Trust Note
  const handleIssueTrustNote = async () => {
    if (!decisionModalItem || !profile?.ownerId) return;

    if (!loanCustomerNationalId.trim()) {
      alert("يرجى إدخال رقم الهوية أو الجواز للعميل لضمان السند المالي قانونياً.");
      return;
    }

    if (!loanReplacementProductId) {
      alert("يرجى اختيار القطعة البديلة المسلمة مؤقتاً للزبون من المخزن.");
      return;
    }

    setIsExecutingDecision(true);
    try {
      const res = await rmaInspectionService.issueTemporaryLoanTrustNote(decisionModalItem.id, {
        ownerId: profile.ownerId,
        customerName: decisionModalItem.customerName,
        customerPhone: decisionModalItem.customerPhone,
        customerNationalId: loanCustomerNationalId.trim(),
        replacementProductId: loanReplacementProductId,
        replacementProductName: loanReplacementProductName || 'قطعة بديلة مؤقتة',
        replacementQuantity: Number(loanReplacementQty) || 1,
        collateralValue: Number(loanCollateralValue) || 0,
        notes: loanNotes.trim()
      });

      if (res.success && res.trustNoteNumber) {
        showFeedback('success', `تم إصدار سند أمانة مؤقتة برقم #${res.trustNoteNumber} وتخصيص البديل للعميل.`);
        setDecisionModalItem(null);
        setDecisionType(null);
        setActiveMainTab('trust_notes');
      } else {
        showFeedback('error', res.error || 'فشل إصدار سند الأمانة.');
      }
    } catch (err: any) {
      console.error(err);
      showFeedback('error', err.message);
    } finally {
      setIsExecutingDecision(false);
    }
  };

  // Complete Refurbishment & Return to Stock for Sale
  const handleCompleteRefurbishment = async () => {
    if (!refurbishModalItem) return;

    setIsCompletingRefurbish(true);
    try {
      const res = await rmaInspectionService.completeRefurbishment(refurbishModalItem.id, {
        finalCost: Number(refurbishFinalCost),
        sellingPrice: Number(refurbishSellingPrice),
        technicianNotes: refurbishNotes.trim()
      });

      if (res.success) {
        showFeedback('success', `تم اكتمال صيانة وتجديد القطعة (${refurbishModalItem.productName}) وإعادتها للمخزن للبيع بنجاح.`);
        setRefurbishModalItem(null);
      } else {
        showFeedback('error', res.error || 'فشل إتمام التجديد.');
      }
    } catch (err: any) {
      console.error(err);
      showFeedback('error', err.message);
    } finally {
      setIsCompletingRefurbish(false);
    }
  };

  // Settle Temporary Loan
  const handleSettleLoan = async (rmaId: string, action: 'recover_stock' | 'convert_to_sale') => {
    const confirmMsg = action === 'recover_stock' 
      ? 'هل استلمت القطعة البديلة المؤقتة بالفعل من العميل وترغب في إرجاعها إلى رصيد المخزن؟'
      : 'هل ترغب في تحويل هذه القطعة البديلة إلى مبيع نهائي للعميل وتثبيتها في حسابه؟';
    if (!window.confirm(confirmMsg)) return;

    try {
      const res = await rmaInspectionService.settleTemporaryLoan(rmaId, action);
      if (res.success) {
        showFeedback('success', action === 'recover_stock' ? 'تمت استعادة البديل للمخزن وإلغاء الأمانة.' : 'تم اعتماد البديل كمبيع نهائي للعميل.');
      } else {
        showFeedback('error', res.error || 'فشل تسوية سند الأمانة.');
      }
    } catch (err: any) {
      showFeedback('error', err.message);
    }
  };

  // -------------------------------------------------------------
  // Filtered Lists
  // -------------------------------------------------------------
  const filteredRMA = rmaList.filter(item => {
    const matchesSearch = 
      item.productName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.customerName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.customerPhone.includes(searchQuery) ||
      item.rmaNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (item.serialNumber && item.serialNumber.toLowerCase().includes(searchQuery.toLowerCase()));

    const matchesStatus = statusFilter === 'all' || item.status === statusFilter;
    const matchesWarehouse = warehouseFilter === 'all' || item.warehouseLocation === warehouseFilter;

    return matchesSearch && matchesStatus && matchesWarehouse;
  });

  const pendingInspectionCount = rmaList.filter(i => i.status === 'pending_inspection' || i.status === 'under_technician_review').length;
  const completedInspectionCount = rmaList.filter(i => i.status === 'inspection_completed').length;
  const repairStockCount = rmaList.filter(i => i.warehouseLocation === 'repair_refurbish').length;
  const activeTrustNotesCount = rmaList.filter(i => i.temporaryLoan?.status === 'active').length;

  return (
    <div className="space-y-6 text-right" dir="rtl">
      {/* 👑 Top Executive Brushed Metal & Gold Header */}
      <div className="p-6 rounded-[2.5rem] bg-gradient-to-r from-slate-950 via-[#0a0f24] to-slate-900 border-2 border-amber-500/20 shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-amber-500/5 rounded-full blur-3xl pointer-events-none" />
        
        <div className="flex flex-col lg:flex-row items-center justify-between gap-6 relative z-10">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-[#cf8a3c] to-[#d4af37] text-slate-950 flex items-center justify-center font-black shadow-xl shadow-amber-500/10 shrink-0">
              <RotateCcw size={32} />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                  محرك دورة حياة المرتجعات المعلقة والضمان (RMA)
                </h1>
                <span className="px-3 py-1 rounded-full text-[10px] font-black bg-gradient-to-r from-amber-500/20 to-yellow-500/20 text-[#cf8a3c] border border-amber-500/30">
                  المحور الأول • سلسلة الفحص المهني والمستودعات
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-1 font-semibold max-w-2xl leading-relaxed">
                سلسلة فحص متكاملة: من تسجيل المرتجع المعلق، الفحص الفني بالصوت والصور، مستودعات العزل، وحتى الاعتماد الإداري وسندات الأمانة.
              </p>
            </div>
          </div>

          {/* Quick Metrics Badges */}
          <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
            <div className="px-4 py-2.5 rounded-2xl bg-amber-500/10 border border-amber-500/25 text-amber-400 text-center">
              <span className="text-[10px] font-bold block text-slate-400">بانتظار الفحص</span>
              <span className="text-lg font-black">{pendingInspectionCount} صنف</span>
            </div>
            <div className="px-4 py-2.5 rounded-2xl bg-blue-500/10 border border-blue-500/25 text-blue-400 text-center">
              <span className="text-[10px] font-bold block text-slate-400">بانتظار اعتماد المدير</span>
              <span className="text-lg font-black">{completedInspectionCount} تقرير</span>
            </div>
            <div className="px-4 py-2.5 rounded-2xl bg-purple-500/10 border border-purple-500/25 text-purple-400 text-center">
              <span className="text-[10px] font-bold block text-slate-400">مخزن الإصلاح</span>
              <span className="text-lg font-black">{repairStockCount} قطع</span>
            </div>
            <div className="px-4 py-2.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-400 text-center">
              <span className="text-[10px] font-bold block text-slate-400">سندات أمانة معلقة</span>
              <span className="text-lg font-black">{activeTrustNotesCount} سند</span>
            </div>
          </div>
        </div>

        {/* Global Feedback Banner */}
        {feedback && (
          <div className={`mt-4 p-3.5 rounded-2xl text-xs font-black flex items-center gap-2 border animate-in fade-in duration-200 ${
            feedback.type === 'success' 
              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' 
              : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
          }`}>
            {feedback.type === 'success' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
            <span>{feedback.message}</span>
          </div>
        )}

        {/* Multi-Role RMA Navigation Tabs */}
        <div className="mt-6 pt-4 border-t border-white/10 flex items-center gap-2 overflow-x-auto pb-1 text-xs font-black">
          <button
            type="button"
            onClick={() => setActiveMainTab('intake')}
            className={`px-4 py-3 rounded-2xl transition-all flex items-center gap-2 shrink-0 cursor-pointer border ${
              activeMainTab === 'intake'
                ? 'bg-gradient-to-r from-[#cf8a3c] to-[#d4af37] text-slate-950 border-[#d4af37] shadow-lg shadow-amber-500/20'
                : 'bg-slate-900/60 text-slate-300 hover:text-white border-white/5 hover:border-white/10'
            }`}
          >
            <Plus size={16} />
            <span>تسجيل مرتجع جديد (معلق للفحص)</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveMainTab('technician_queue')}
            className={`px-4 py-3 rounded-2xl transition-all flex items-center gap-2 shrink-0 cursor-pointer border relative ${
              activeMainTab === 'technician_queue'
                ? 'bg-gradient-to-r from-[#cf8a3c] to-[#d4af37] text-slate-950 border-[#d4af37] shadow-lg shadow-amber-500/20'
                : 'bg-slate-900/60 text-slate-300 hover:text-white border-white/5 hover:border-white/10'
            }`}
          >
            <ClipboardCheck size={16} />
            <span>شاشة مهام الفني وعامل المستودع</span>
            {pendingInspectionCount > 0 && (
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                activeMainTab === 'technician_queue' ? 'bg-slate-950 text-amber-400' : 'bg-amber-500 text-slate-950'
              }`}>
                {pendingInspectionCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveMainTab('manager_approvals')}
            className={`px-4 py-3 rounded-2xl transition-all flex items-center gap-2 shrink-0 cursor-pointer border relative ${
              activeMainTab === 'manager_approvals'
                ? 'bg-gradient-to-r from-[#cf8a3c] to-[#d4af37] text-slate-950 border-[#d4af37] shadow-lg shadow-amber-500/20'
                : 'bg-slate-900/60 text-slate-300 hover:text-white border-white/5 hover:border-white/10'
            }`}
          >
            <ShieldCheck size={16} />
            <span>لوحة الاعتماد الإداري وقرارات المدير</span>
            {completedInspectionCount > 0 && (
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                activeMainTab === 'manager_approvals' ? 'bg-slate-950 text-amber-400' : 'bg-blue-500 text-white'
              }`}>
                {completedInspectionCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveMainTab('quarantine_warehouses')}
            className={`px-4 py-3 rounded-2xl transition-all flex items-center gap-2 shrink-0 cursor-pointer border ${
              activeMainTab === 'quarantine_warehouses'
                ? 'bg-gradient-to-r from-[#cf8a3c] to-[#d4af37] text-slate-950 border-[#d4af37] shadow-lg shadow-amber-500/20'
                : 'bg-slate-900/60 text-slate-300 hover:text-white border-white/5 hover:border-white/10'
            }`}
          >
            <Building size={16} />
            <span>مستودعات العزل (الفحص • الإصلاح • التوالف)</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveMainTab('trust_notes')}
            className={`px-4 py-3 rounded-2xl transition-all flex items-center gap-2 shrink-0 cursor-pointer border relative ${
              activeMainTab === 'trust_notes'
                ? 'bg-gradient-to-r from-[#cf8a3c] to-[#d4af37] text-slate-950 border-[#d4af37] shadow-lg shadow-amber-500/20'
                : 'bg-slate-900/60 text-slate-300 hover:text-white border-white/5 hover:border-white/10'
            }`}
          >
            <FileText size={16} />
            <span>سندات الأمانة المعلقة للبدائل المؤقتة</span>
            {activeTrustNotesCount > 0 && (
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                activeMainTab === 'trust_notes' ? 'bg-slate-950 text-amber-400' : 'bg-emerald-500 text-slate-950'
              }`}>
                {activeTrustNotesCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setIsRecursiveModalOpen(true)}
            className="px-4 py-3 rounded-2xl transition-all flex items-center gap-2 shrink-0 cursor-pointer border bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border-amber-500/30"
          >
            <RotateCcw size={16} />
            <span>مسار المرتجع الهرمي B2B (تفكيك التوالف للموردين) 🚀</span>
          </button>
        </div>
      </div>

      {/* ============================================================= */}
      {/* TAB 1: NEW RMA INTAKE (تسجيل مرتجع جديد)                     */}
      {/* ============================================================= */}
      {activeMainTab === 'intake' && (
        <div className="bg-slate-900/90 border border-white/10 rounded-3xl p-6 shadow-xl space-y-6">
          <div className="border-b border-white/10 pb-4">
            <h3 className="text-lg font-black text-white flex items-center gap-2">
              <Plus size={20} className="text-[#cf8a3c]" />
              تسجيل واستلام صنف مرتجع (توجيه تلقائي لمخزن تحت المعاينة والفحص)
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              يتم استلام الصنف من الزبون وإدراجه كـ "معلق للفحص" ليتحول مباشرة إلى عهدة فني المستودع للمعاينة الفنية.
            </p>
          </div>

          <form onSubmit={handleCreateIntake} className="space-y-6">
            {/* 1. بيانات العميل */}
            <div className="p-4 bg-slate-950/60 rounded-2xl border border-white/5 space-y-3">
              <span className="text-xs font-black text-[#cf8a3c] block">1. بيانات العميل والاتصال:</span>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="block text-[11px] font-bold text-slate-400 mb-1">اسم العميل *</label>
                  <input
                    type="text"
                    required
                    placeholder="اسم العميل الرباعي..."
                    value={intakeFormData.customerName}
                    onChange={(e) => setIntakeFormData({ ...intakeFormData, customerName: e.target.value })}
                    className="w-full p-2.5 rounded-xl bg-slate-900 border border-white/10 text-white font-bold text-xs focus:border-[#cf8a3c] outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-400 mb-1">رقم الهاتف *</label>
                  <input
                    type="tel"
                    required
                    placeholder="77XXXXXXX"
                    value={intakeFormData.customerPhone}
                    onChange={(e) => setIntakeFormData({ ...intakeFormData, customerPhone: e.target.value })}
                    className="w-full p-2.5 rounded-xl bg-slate-900 border border-white/10 text-white font-mono text-xs focus:border-[#cf8a3c] outline-none text-left"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-400 mb-1">
                    رقم الهوية / الجواز (لغير الدائمين أو لسند الأمانة)
                  </label>
                  <input
                    type="text"
                    placeholder="رقم البطاقة الشخصية أو الجواز..."
                    value={intakeFormData.customerNationalId}
                    onChange={(e) => setIntakeFormData({ ...intakeFormData, customerNationalId: e.target.value })}
                    className="w-full p-2.5 rounded-xl bg-slate-900 border border-white/10 text-white font-mono text-xs focus:border-[#cf8a3c] outline-none"
                  />
                </div>
              </div>
            </div>

            {/* 2. اختيار الصنف من المخزون */}
            <div className="p-4 bg-slate-950/60 rounded-2xl border border-white/5 space-y-3">
              <span className="text-xs font-black text-[#cf8a3c] block">2. اختيار وتحديد الصنف المرتجع من المخزون:</span>
              
              <div className="relative">
                <input
                  type="text"
                  placeholder="ابحث باسم الصنف أو الباركود لاختياره..."
                  value={intakeProductQuery}
                  onChange={(e) => setIntakeProductQuery(e.target.value)}
                  className="w-full p-3 pr-10 rounded-xl bg-slate-900 border border-white/10 text-white text-xs font-bold focus:border-[#cf8a3c] outline-none"
                />
                <Search size={16} className="absolute right-3 top-3.5 text-slate-400" />
              </div>

              {/* Product selector dropdown preview */}
              {intakeProductQuery.trim().length > 1 && (
                <div className="max-h-48 overflow-y-auto space-y-1 p-2 bg-slate-900 rounded-xl border border-white/10">
                  {inventoryList
                    .filter(i => i.name.toLowerCase().includes(intakeProductQuery.toLowerCase()) || (i.barcode && i.barcode.includes(intakeProductQuery)))
                    .slice(0, 8)
                    .map(item => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setIntakeFormData({
                            ...intakeFormData,
                            productId: item.id,
                            productName: item.name,
                            barcode: item.barcode || '',
                            unitPrice: item.price || 0,
                            costPrice: item.cost || (item.price * 0.8),
                            supplierId: item.supplierId || '',
                            supplierName: item.supplierName || '',
                            warrantyType: (item.warrantyType as any) || 'limited',
                            warrantyDurationDays: item.warrantyDuration || 30
                          });
                          setIntakeProductQuery(item.name);
                        }}
                        className="w-full p-2.5 rounded-lg hover:bg-slate-800 text-right flex items-center justify-between text-xs transition cursor-pointer"
                      >
                        <span className="font-black text-white">{item.name}</span>
                        <div className="flex items-center gap-3 text-slate-400 font-mono text-[11px]">
                          <span>السعر: {item.price?.toLocaleString()} ر.ي</span>
                          {item.barcode && <span>🏷️ {item.barcode}</span>}
                        </div>
                      </button>
                    ))}
                </div>
              )}

              {intakeFormData.productName && (
                <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-xl text-xs flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 size={16} className="text-amber-400" />
                    <span className="font-black text-white">الصنف المختار: {intakeFormData.productName}</span>
                  </div>
                  <span className="text-amber-400 font-mono font-bold">{intakeFormData.unitPrice?.toLocaleString()} ر.ي</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 text-xs pt-2">
                <div>
                  <label className="block text-[11px] font-bold text-slate-400 mb-1">الكمية المرتجعة *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={intakeFormData.quantity}
                    onChange={(e) => setIntakeFormData({ ...intakeFormData, quantity: Math.max(1, Number(e.target.value)) })}
                    className="w-full p-2.5 rounded-xl bg-slate-900 border border-white/10 text-white font-mono text-xs focus:border-[#cf8a3c] outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-400 mb-1">السيريال / IMEI (إن وجد)</label>
                  <input
                    type="text"
                    placeholder="سيريال الجهاز أو القطعة..."
                    value={intakeFormData.serialNumber}
                    onChange={(e) => setIntakeFormData({ ...intakeFormData, serialNumber: e.target.value })}
                    className="w-full p-2.5 rounded-xl bg-slate-900 border border-white/10 text-white font-mono text-xs focus:border-[#cf8a3c] outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-400 mb-1">نوع الضمان</label>
                  <select
                    value={intakeFormData.warrantyType}
                    onChange={(e) => setIntakeFormData({ ...intakeFormData, warrantyType: e.target.value as any })}
                    className="w-full p-2.5 rounded-xl bg-slate-900 border border-white/10 text-white font-bold text-xs focus:border-[#cf8a3c] outline-none"
                  >
                    <option value="limited">ضمان محدد بالمدة</option>
                    <option value="operational">ضمان تشغيل</option>
                    <option value="none">بدون ضمان</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-400 mb-1">مدة الضمان (بالأيام)</label>
                  <input
                    type="number"
                    value={intakeFormData.warrantyDurationDays}
                    onChange={(e) => setIntakeFormData({ ...intakeFormData, warrantyDurationDays: Number(e.target.value) })}
                    className="w-full p-2.5 rounded-xl bg-slate-900 border border-white/10 text-white font-mono text-xs focus:border-[#cf8a3c] outline-none"
                  />
                </div>
              </div>
            </div>

            {/* 3. سبب الإرجاع المبدئي */}
            <div>
              <label className="block text-xs font-black text-slate-300 mb-1.5">
                سبب الإرجاع وشكوى العميل المبدئية *
              </label>
              <textarea
                required
                rows={3}
                placeholder="أدخل وصف العميل للمشكلة أو سبب إرجاع الصنف (مثلاً: الشاشة بها خطوط، الصوت لا يعمل، لا يشحن...)"
                value={intakeFormData.initialReason}
                onChange={(e) => setIntakeFormData({ ...intakeFormData, initialReason: e.target.value })}
                className="w-full p-3 rounded-2xl bg-slate-950 border border-white/10 text-white font-bold text-xs focus:border-[#cf8a3c] outline-none leading-relaxed"
              />
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={isSubmittingIntake}
                className="px-8 py-3.5 rounded-2xl bg-gradient-to-r from-[#cf8a3c] to-[#d4af37] text-slate-950 font-black text-xs shadow-xl shadow-amber-500/20 hover:scale-[1.02] active:scale-95 transition cursor-pointer disabled:opacity-50 flex items-center gap-2"
              >
                <Plus size={16} />
                <span>{isSubmittingIntake ? 'جاري التسجيل والترحيل...' : 'تسجيل المرتجع ونقله لعامل المستودع والفني'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ============================================================= */}
      {/* TAB 2: TECHNICIAN QUEUE & INSPECTION (شاشة مهام الفني)         */}
      {/* ============================================================= */}
      {activeMainTab === 'technician_queue' && (
        <div className="space-y-6">
          {/* Header & Pending Summary */}
          <div className="bg-slate-900/90 border border-white/10 rounded-3xl p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-black text-white flex items-center gap-2">
                <ClipboardCheck size={20} className="text-[#cf8a3c]" />
                شاشة مهام عامل المستودع والفني (فحص المرتجعات المعلقة)
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                الأصناف المستلمة والمحولة تلقائياً لعهدتك لإجراء الفحص الفني، توثيق العيب بالصوت والصور، ورفع التوصية للإدارة.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="px-3 py-1.5 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/20 text-xs font-black">
                {pendingInspectionCount} أصناف قيد الانتظار
              </span>
            </div>
          </div>

          {/* Inspection Workstation Modal / Drawer */}
          {selectedRMAForInspection && (
            <div className="fixed inset-0 z-[10010] flex items-center justify-center p-3 sm:p-4 bg-slate-950/85 backdrop-blur-md overflow-y-auto" dir="rtl">
              <div className="relative w-full max-w-3xl bg-slate-900 border-2 border-[#cf8a3c]/40 rounded-3xl shadow-2xl p-6 space-y-5 my-auto animate-in zoom-in-95 duration-200 text-right text-white max-h-[92vh] flex flex-col">
                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-2xl bg-amber-500/20 text-[#cf8a3c] flex items-center justify-center font-bold">
                      <Wrench size={22} />
                    </div>
                    <div>
                      <h4 className="text-base font-black text-white">
                        محطة الفحص الفني: {selectedRMAForInspection.productName}
                      </h4>
                      <p className="text-xs text-slate-400">
                        رقم المرتجع: <span className="font-mono text-amber-400 font-bold">{selectedRMAForInspection.rmaNumber}</span> • العميل: {selectedRMAForInspection.customerName} ({selectedRMAForInspection.customerPhone})
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedRMAForInspection(null)}
                    className="p-1.5 text-slate-400 hover:text-white rounded-lg cursor-pointer"
                  >
                    ✕
                  </button>
                </div>

                <div className="space-y-4 overflow-y-auto flex-1 pr-1 pl-1 text-xs">
                  {/* شكوى العميل */}
                  <div className="p-3.5 bg-slate-950/80 rounded-2xl border border-white/5">
                    <span className="text-[10px] text-slate-400 block font-bold">شكوى العميل وسبب الإرجاع المسجل:</span>
                    <p className="text-xs text-amber-200 mt-1 font-semibold leading-relaxed">
                      "{selectedRMAForInspection.initialReason}"
                    </p>
                  </div>

                  {/* 1. التسجيل الصوتي للفحص (Voice Report) */}
                  <div className="p-4 bg-slate-950/60 rounded-2xl border border-white/5 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black text-[#cf8a3c] flex items-center gap-1.5">
                        <Mic size={15} />
                        1. تقرير الفحص الصوتي المباشر (تسجيل صوت الفني لشرح العيب):
                      </span>
                      {audioRecordingUrl && (
                        <span className="text-[10px] text-emerald-400 font-bold bg-emerald-500/10 px-2 py-0.5 rounded-full">
                          تم توثيق التسجيل بنجاح
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-3 flex-wrap">
                      {!isRecordingAudio ? (
                        <button
                          type="button"
                          onClick={startAudioRecording}
                          className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black text-xs flex items-center gap-2 shadow-md cursor-pointer transition"
                        >
                          <Mic size={14} />
                          <span>{audioRecordingUrl ? 'إعادة تسجيل صوتي جديد' : 'بدء تسجيل صوتي للمدير'}</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={stopAudioRecording}
                          className="px-4 py-2.5 rounded-xl bg-amber-500 text-slate-950 font-black text-xs flex items-center gap-2 shadow-lg animate-pulse cursor-pointer transition"
                        >
                          <Square size={14} />
                          <span>إيقاف التسجيل ({recordingSeconds} ثانية)</span>
                        </button>
                      )}

                      {audioRecordingUrl && !isRecordingAudio && (
                        <div className="flex items-center gap-2">
                          <audio src={audioRecordingUrl} controls className="h-9 rounded-xl max-w-xs" />
                          <button
                            type="button"
                            onClick={resetAudioRecording}
                            className="p-2 text-rose-400 hover:bg-rose-500/10 rounded-xl transition cursor-pointer"
                            title="حذف التسجيل"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* 2. إرفاق صور العيب واللصقات والضمان */}
                  <div className="p-4 bg-slate-950/60 rounded-2xl border border-white/5 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black text-[#cf8a3c] flex items-center gap-1.5">
                        <Camera size={15} />
                        2. إرفاق صور العيب، ولصقات الضمان، وحالة القطعة:
                      </span>
                      <label className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-[11px] font-bold cursor-pointer border border-white/10 flex items-center gap-1.5 transition">
                        <Plus size={14} />
                        <span>إضافة صور</span>
                        <input
                          type="file"
                          accept="image/*"
                          multiple
                          onChange={handlePhotoUpload}
                          className="hidden"
                        />
                      </label>
                    </div>

                    {defectPhotos.length > 0 ? (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                        {defectPhotos.map((photo, idx) => (
                          <div key={idx} className="relative rounded-xl overflow-hidden border border-white/10 group aspect-video bg-black">
                            <img src={photo} alt="Defect" className="w-full h-full object-cover" />
                            <button
                              type="button"
                              onClick={() => setDefectPhotos(prev => prev.filter((_, i) => i !== idx))}
                              className="absolute top-1 left-1 p-1 bg-rose-600/90 text-white rounded-lg opacity-0 group-hover:opacity-100 transition cursor-pointer"
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[11px] text-slate-500 text-center py-2 font-bold">
                        لم يتم إرفاق صور بعد. يُفضل تصوير العيب ولصقة الضمان إن وجدت.
                      </p>
                    )}
                  </div>

                  {/* 3. تقرير الفحص المكتوب وتحديد الحالة */}
                  <div className="space-y-3">
                    <label className="block text-xs font-black text-slate-300">
                      3. كتابة التقرير الفني والتشخيص المهني *
                    </label>
                    <textarea
                      rows={3}
                      required
                      placeholder="صف نتائج الفحص الفني بدقة (مثال: تم فحص البورد وتبين وجود التماس في آيسي الشحن، الشاشة سليمة ولكن التاتش متوقف...)"
                      value={diagnosisText}
                      onChange={(e) => setDiagnosisText(e.target.value)}
                      className="w-full p-3 rounded-2xl bg-slate-950 border border-white/10 text-white text-xs font-bold focus:border-[#cf8a3c] outline-none leading-relaxed"
                    />

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-400 mb-1">الحالة الفنية للصنف</label>
                        <select
                          value={functionalStatus}
                          onChange={(e) => setFunctionalStatus(e.target.value as any)}
                          className="w-full p-2.5 rounded-xl bg-slate-950 border border-white/10 text-white font-bold text-xs focus:border-[#cf8a3c] outline-none"
                        >
                          <option value="functional">✓ سليم ومطابق تماماً بدون عيوب</option>
                          <option value="defective_repairable">🔧 معيب قابل للإصلاح والتجديد</option>
                          <option value="defective_unrepairable">✖ معيب غير قابل للإصلاح (تالف)</option>
                          <option value="misuse">⚠️ سوء استخدام / خارج شروط الضمان</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-slate-400 mb-1">توصية الفني المرفوعة للمدير</label>
                        <select
                          value={technicianRecommendation}
                          onChange={(e) => setTechnicianRecommendation(e.target.value as any)}
                          className="w-full p-2.5 rounded-xl bg-slate-950 border border-white/10 text-white font-bold text-xs focus:border-[#cf8a3c] outline-none"
                        >
                          <option value="return_to_stock">إرجاع للمخزن الأصلي (سليم)</option>
                          <option value="temporary_loan">معيب وله بديل مؤقت بسند أمانة</option>
                          <option value="return_to_supplier">إرجاع للمورد مع إشعار مدين</option>
                          <option value="repair">تحويل للإصلاح والتجديد</option>
                          <option value="scrap">ترحيل لمخزن التوالف</option>
                        </select>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-white/10 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedRMAForInspection(null)}
                    className="px-4 py-2.5 rounded-xl bg-slate-800 text-slate-300 font-bold text-xs"
                  >
                    إلغاء
                  </button>
                  <button
                    type="button"
                    disabled={isSubmittingReport || !diagnosisText.trim()}
                    onClick={handleSubmitTechnicianReport}
                    className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#cf8a3c] to-[#d4af37] text-slate-950 font-black text-xs shadow-lg shadow-amber-500/20 hover:scale-[1.02] cursor-pointer disabled:opacity-50"
                  >
                    {isSubmittingReport ? 'جاري الاعتماد...' : 'رفع تقرير الفحص للمدير لاتخاذ القرار النهائي 🚀'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Queue Items Table */}
          <div className="bg-slate-900/90 border border-white/10 rounded-3xl overflow-hidden shadow-xl">
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-950/80 text-slate-400 font-bold border-b border-white/5">
                  <tr>
                    <th className="p-3.5">رقم المرتجع والتاريخ</th>
                    <th className="p-3.5">الصنف والسيريال</th>
                    <th className="p-3.5">العميل وشكواه</th>
                    <th className="p-3.5">الموقع المخزني</th>
                    <th className="p-3.5">حالة المهمة</th>
                    <th className="p-3.5 text-center">إجراء الفحص</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {rmaList
                    .filter(i => i.status === 'pending_inspection' || i.status === 'under_technician_review')
                    .map((item) => (
                      <tr key={item.id} className="hover:bg-slate-800/40 transition">
                        <td className="p-3.5 font-mono">
                          <span className="font-black text-amber-400">{item.rmaNumber}</span>
                          <span className="text-[10px] text-slate-500 block">
                            {item.createdAt?.toDate ? format(item.createdAt.toDate(), 'yyyy-MM-dd HH:mm') : 'اليوم'}
                          </span>
                        </td>
                        <td className="p-3.5">
                          <span className="font-black text-white block text-sm">{item.productName}</span>
                          <div className="flex items-center gap-2 text-[10px] text-slate-400 font-mono mt-0.5">
                            <span>الكمية: {item.quantity}</span>
                            {item.serialNumber && <span>SN: {item.serialNumber}</span>}
                          </div>
                        </td>
                        <td className="p-3.5 max-w-xs">
                          <span className="font-bold text-slate-200 block">{item.customerName} ({item.customerPhone})</span>
                          <span className="text-[11px] text-amber-300/80 line-clamp-1 mt-0.5">
                            "{item.initialReason}"
                          </span>
                        </td>
                        <td className="p-3.5">
                          <span className="px-2.5 py-1 rounded-full text-[10px] font-black bg-amber-500/10 text-amber-400 border border-amber-500/20">
                            مخزن تحت المعاينة والفحص
                          </span>
                        </td>
                        <td className="p-3.5">
                          <span className={`px-2.5 py-1 rounded-full text-[10px] font-black ${
                            item.status === 'under_technician_review'
                              ? 'bg-blue-500/15 text-blue-400 border border-blue-500/30'
                              : 'bg-yellow-500/15 text-yellow-400 border border-yellow-500/30 animate-pulse'
                          }`}>
                            {item.status === 'under_technician_review' ? 'قيد الفحص الآن' : 'بانتظار الاستلام'}
                          </span>
                        </td>
                        <td className="p-3.5 text-center">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedRMAForInspection(item);
                              setDiagnosisText(item.technicianReport?.diagnosisText || '');
                              setFunctionalStatus(item.technicianReport?.functionalStatus || 'defective_repairable');
                              setTechnicianRecommendation(item.technicianReport?.recommendation || 'repair');
                              setAudioRecordingUrl(item.technicianReport?.audioRecordingUrl || null);
                              setDefectPhotos(item.technicianReport?.defectPhotos || []);
                              rmaInspectionService.startTechnicianInspection(item.id, {
                                id: profile?.uid || 'tech',
                                name: profile?.name || 'الفني'
                              });
                            }}
                            className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-slate-950 font-black text-xs shadow-md transition cursor-pointer flex items-center gap-1.5 mx-auto"
                          >
                            <Wrench size={14} />
                            <span>استلام وفحص الصنف</span>
                          </button>
                        </td>
                      </tr>
                    ))}

                  {rmaList.filter(i => i.status === 'pending_inspection' || i.status === 'under_technician_review').length === 0 && (
                    <tr>
                      <td colSpan={6} className="p-10 text-center text-slate-500 font-bold">
                        🎉 لا توجد أصناف معلقة بانتظار الفحص حالياً. كل المرتجعات مفحوصة ومحدثة.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================= */}
      {/* TAB 3: MANAGER APPROVAL & DECISIONS (لوحة قرارات المدير)      */}
      {/* ============================================================= */}
      {activeMainTab === 'manager_approvals' && (
        <div className="space-y-6">
          <div className="bg-slate-900/90 border border-white/10 rounded-3xl p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-black text-white flex items-center gap-2">
                <ShieldCheck size={20} className="text-[#cf8a3c]" />
                لوحة الاعتماد الإداري وقرارات المدير الخمسة
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                مراجعة تقارير الفحص الفني، الاستماع للتسجيل الصوتي ومعاينة الصور، لاتخاذ القرار الحاسم وفق المسارات الخمسة المعتمدة.
              </p>
            </div>
            <span className="px-3 py-1.5 rounded-xl bg-blue-500/10 text-blue-400 border border-blue-500/20 text-xs font-black">
              {completedInspectionCount} تقارير بانتظار الاعتماد
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4">
            {rmaList
              .filter(i => i.status === 'inspection_completed')
              .map((item) => (
                <div key={item.id} className="bg-slate-900/95 border-2 border-white/10 hover:border-amber-500/30 rounded-3xl p-5 sm:p-6 shadow-xl space-y-4 transition">
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-white/10 pb-3">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-2xl bg-amber-500/15 text-amber-400 flex items-center justify-center font-black text-base shrink-0">
                        RMA
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="text-base font-black text-white">{item.productName}</h4>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-slate-800 text-amber-400">
                            #{item.rmaNumber}
                          </span>
                        </div>
                        <p className="text-xs text-slate-400 mt-0.5">
                          العميل: <span className="text-white font-bold">{item.customerName}</span> ({item.customerPhone}) • الكمية: {item.quantity} • القيمة: {item.totalPrice?.toLocaleString()} ر.ي
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="px-3 py-1 rounded-full text-xs font-black bg-blue-500/15 text-blue-400 border border-blue-500/25">
                        فحص بواسطة: {item.technicianReport?.technicianName || 'الفني'}
                      </span>
                    </div>
                  </div>

                  {/* Dossier: Audio, Photos, Text */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-slate-950/70 p-4 rounded-2xl border border-white/5 text-xs">
                    {/* 1. Written diagnosis */}
                    <div className="space-y-1.5 md:col-span-1">
                      <span className="text-[10px] text-slate-400 font-bold block">التشخيص الفني المكتوب:</span>
                      <p className="text-xs text-slate-200 font-semibold leading-relaxed">
                        "{item.technicianReport?.diagnosisText}"
                      </p>
                      <div className="pt-2 flex items-center gap-2">
                        <span className="text-[10px] text-slate-400">توصية الفني:</span>
                        <span className="px-2 py-0.5 rounded-lg text-[10px] font-black bg-amber-500/20 text-amber-400 border border-amber-500/30">
                          {item.technicianReport?.recommendation === 'return_to_stock' ? 'إرجاع للمخزن الأصلي' :
                           item.technicianReport?.recommendation === 'temporary_loan' ? 'بديل مؤقت بسند أمانة' :
                           item.technicianReport?.recommendation === 'return_to_supplier' ? 'إرجاع للمورد' :
                           item.technicianReport?.recommendation === 'repair' ? 'تحويل للإصلاح' : 'ترحيل للتوالف'}
                        </span>
                      </div>
                    </div>

                    {/* 2. Voice recording */}
                    <div className="space-y-1.5 md:col-span-1 border-r border-white/5 pr-3">
                      <span className="text-[10px] text-slate-400 font-bold block flex items-center gap-1">
                        <Volume2 size={13} className="text-amber-400" />
                        التسجيل الصوتي للفني:
                      </span>
                      {item.technicianReport?.audioRecordingUrl ? (
                        <audio src={item.technicianReport.audioRecordingUrl} controls className="w-full h-8 mt-1" />
                      ) : (
                        <p className="text-[11px] text-slate-500 font-bold mt-2">لا يوجد تسجيل صوتي مرفق</p>
                      )}
                    </div>

                    {/* 3. Photos */}
                    <div className="space-y-1.5 md:col-span-1 border-r border-white/5 pr-3">
                      <span className="text-[10px] text-slate-400 font-bold block flex items-center gap-1">
                        <ImageIcon size={13} className="text-blue-400" />
                        صور العيب ولصقات الضمان:
                      </span>
                      {item.technicianReport?.defectPhotos && item.technicianReport.defectPhotos.length > 0 ? (
                        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                          {item.technicianReport.defectPhotos.map((img, idx) => (
                            <a key={idx} href={img} target="_blank" rel="noopener noreferrer" className="block shrink-0 w-14 h-14 rounded-lg overflow-hidden border border-white/10 hover:border-amber-400 transition">
                              <img src={img} alt="Defect" className="w-full h-full object-cover" />
                            </a>
                          ))}
                        </div>
                      ) : (
                        <p className="text-[11px] text-slate-500 font-bold mt-2">لم تُرفق صور</p>
                      )}
                    </div>
                  </div>

                  {/* 👑 The 5 Manager Administrative Decision Action Buttons */}
                  <div className="pt-2 border-t border-white/5 space-y-2">
                    <span className="text-[11px] font-black text-slate-400 block">
                      اتخاذ القرار الإداري النهائي للصنف:
                    </span>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs font-black">
                      {/* 1. قبول وسليم -> إرجاع للمخزن الأصلي */}
                      <button
                        type="button"
                        onClick={() => {
                          setDecisionModalItem(item);
                          setDecisionType('accept_to_stock');
                          setDecisionNotes('الصنف سليم ومطابق للمواصفات وتم إرجاعه للمخزون الأصلي للبيع.');
                        }}
                        className="p-3 rounded-2xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-400 border border-emerald-500/30 flex flex-col items-center justify-center gap-1 transition cursor-pointer text-center"
                      >
                        <CheckCircle2 size={16} />
                        <span>1. قبول وسليم</span>
                        <span className="text-[9px] font-normal text-slate-400">إرجاع للمخزن الأصلي</span>
                      </button>

                      {/* 2. معيب وله بديل مؤقت -> سند أمانة */}
                      <button
                        type="button"
                        onClick={() => {
                          setDecisionModalItem(item);
                          setDecisionType('temp_loan');
                          setLoanCollateralValue(item.totalPrice);
                          setLoanCustomerNationalId(item.customerNationalId || '');
                          setDecisionNotes('تسليم بديل مؤقت للزبون بسند أمانة معلقة لحين انتهاء المعالجة.');
                        }}
                        className="p-3 rounded-2xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-400 border border-amber-500/30 flex flex-col items-center justify-center gap-1 transition cursor-pointer text-center"
                      >
                        <FileText size={16} />
                        <span>2. بديل مؤقت</span>
                        <span className="text-[9px] font-normal text-slate-400">سند أمانة معلقة</span>
                      </button>

                      {/* 3. إرجاع للمورد -> إشعار مدين */}
                      <button
                        type="button"
                        onClick={() => {
                          setDecisionModalItem(item);
                          setDecisionType('return_to_supplier');
                          setSupplierReturnId(item.supplierId || '');
                          setSupplierReturnName(item.supplierName || '');
                          setSupplierDebitAmount(item.costPrice ? item.costPrice * item.quantity : item.totalPrice);
                          setDecisionNotes('إرجاع الصنف المعيب للمورد وتوليد إشعار مدين بالخصم من حسابه.');
                        }}
                        className="p-3 rounded-2xl bg-blue-500/15 hover:bg-blue-500/25 text-blue-400 border border-blue-500/30 flex flex-col items-center justify-center gap-1 transition cursor-pointer text-center"
                      >
                        <Truck size={16} />
                        <span>3. إرجاع للمورد</span>
                        <span className="text-[9px] font-normal text-slate-400">توليد إشعار مدين</span>
                      </button>

                      {/* 4. تحويل للإصلاح والتجديد */}
                      <button
                        type="button"
                        onClick={() => {
                          setDecisionModalItem(item);
                          setDecisionType('repair');
                          setRepairCostAmount(0);
                          setRepairNewSellingPrice(item.unitPrice);
                          setDecisionNotes('توجيه القطعة لمخزن الإصلاح والتجديد لتأهيلها للبيع.');
                        }}
                        className="p-3 rounded-2xl bg-purple-500/15 hover:bg-purple-500/25 text-purple-400 border border-purple-500/30 flex flex-col items-center justify-center gap-1 transition cursor-pointer text-center"
                      >
                        <Wrench size={16} />
                        <span>4. تحويل للإصلاح</span>
                        <span className="text-[9px] font-normal text-slate-400">إعادة تأهيل وتجديد</span>
                      </button>

                      {/* 5. تالف -> ترحيل للتوالف */}
                      <button
                        type="button"
                        onClick={() => {
                          setDecisionModalItem(item);
                          setDecisionType('scrap');
                          setScrapChargedTo('store');
                          setScrapLossAmount(item.costPrice ? item.costPrice * item.quantity : item.totalPrice);
                          setDecisionNotes('الصنف تالف تماماً وغير قابل للإصلاح.');
                        }}
                        className="p-3 rounded-2xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-400 border border-rose-500/30 flex flex-col items-center justify-center gap-1 transition cursor-pointer text-center col-span-2 sm:col-span-1"
                      >
                        <Trash2 size={16} />
                        <span>5. تالف وتخريب</span>
                        <span className="text-[9px] font-normal text-slate-400">ترحيل لمخزن التوالف</span>
                      </button>
                    </div>
                  </div>
                </div>
              ))}

            {rmaList.filter(i => i.status === 'inspection_completed').length === 0 && (
              <div className="bg-slate-900/60 border border-white/10 rounded-3xl p-12 text-center text-slate-500 font-bold space-y-2">
                <CheckCircle2 size={36} className="mx-auto text-emerald-400/50" />
                <p className="text-base text-white">لا توجد تقارير فحص معلقة بانتظار قرار المدير حالياً.</p>
                <p className="text-xs text-slate-400">كافة الفحوصات المنجزة تم اعتمادها وترحيلها لمستودعاتها وحساباتها المحددة.</p>
              </div>
            )}
          </div>

          {/* Decision Execution Modal Dialog */}
          {decisionModalItem && decisionType && (
            <div className="fixed inset-0 z-[10020] flex items-center justify-center p-3 sm:p-4 bg-slate-950/85 backdrop-blur-md overflow-y-auto" dir="rtl">
              <div className="relative w-full max-w-xl bg-slate-900 border-2 border-amber-500/40 rounded-3xl shadow-2xl p-6 space-y-4 my-auto animate-in zoom-in-95 duration-200 text-right text-white">
                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-[#cf8a3c] flex items-center justify-center font-bold">
                      <ShieldCheck size={20} />
                    </div>
                    <div>
                      <h4 className="text-base font-black text-white">
                        {decisionType === 'accept_to_stock' && 'اعتماد قبول وسليم (إرجاع للمخزن الأصلي)'}
                        {decisionType === 'temp_loan' && 'إصدار وتوثيق سند أمانة معلقة لبديل مؤقت'}
                        {decisionType === 'return_to_supplier' && 'اعتماد إرجاع الصنف للمورد وتوليد إشعار مدين'}
                        {decisionType === 'repair' && 'تحويل الصنف لمخزن الإصلاح والتجديد'}
                        {decisionType === 'scrap' && 'اعتماد ترحيل الصنف لمخزن التوالف وتحديد جهة التحميل'}
                      </h4>
                      <p className="text-xs text-slate-400">
                        الصنف: <span className="text-white font-bold">{decisionModalItem.productName}</span> • رقم: {decisionModalItem.rmaNumber}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setDecisionModalItem(null);
                      setDecisionType(null);
                    }}
                    className="p-1.5 text-slate-400 hover:text-white rounded-lg cursor-pointer"
                  >
                    ✕
                  </button>
                </div>

                {/* Sub-form based on decision type */}
                <div className="space-y-3 text-xs">
                  {/* Option 2: Temporary Loan Trust Note */}
                  {decisionType === 'temp_loan' && (
                    <div className="p-4 bg-amber-500/10 border border-amber-500/25 rounded-2xl space-y-3">
                      <span className="text-xs font-black text-amber-400 block">
                        تفاصيل سند الأمانة للبديل المؤقت لضمان الحق المالي:
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-400 mb-1">رقم هاتف العميل *</label>
                          <input
                            type="text"
                            required
                            readOnly
                            value={decisionModalItem.customerPhone}
                            className="w-full p-2.5 rounded-xl bg-slate-950 border border-white/10 text-white font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-amber-300 mb-1">رقم الهوية / الجواز لضمان الحق *</label>
                          <input
                            type="text"
                            required
                            placeholder="أدخل رقم هوية الزبون..."
                            value={loanCustomerNationalId}
                            onChange={(e) => setLoanCustomerNationalId(e.target.value)}
                            className="w-full p-2.5 rounded-xl bg-slate-950 border border-amber-500/40 text-white font-mono font-bold"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-slate-400 mb-1">اختر القطعة البديلة المسلمة مؤقتاً من المخزن *</label>
                        <select
                          value={loanReplacementProductId}
                          onChange={(e) => {
                            setLoanReplacementProductId(e.target.value);
                            const matched = inventoryList.find(i => i.id === e.target.value);
                            setLoanReplacementProductName(matched?.name || '');
                            if (matched?.price) setLoanCollateralValue(matched.price);
                          }}
                          className="w-full p-2.5 rounded-xl bg-slate-950 border border-white/10 text-white font-bold"
                        >
                          <option value="">-- اضغط لاختيار القطعة البديلة --</option>
                          {inventoryList.map(item => (
                            <option key={item.id} value={item.id}>
                              {item.name} (المخزون الحالي: {item.quantity} | السعر: {item.price} ر.ي)
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-400 mb-1">قيمة الأمانة المالية للبديل (ر.ي)</label>
                          <input
                            type="number"
                            value={loanCollateralValue}
                            onChange={(e) => setLoanCollateralValue(Number(e.target.value))}
                            className="w-full p-2.5 rounded-xl bg-slate-950 border border-white/10 text-amber-400 font-mono font-black"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-400 mb-1">الكمية المسلمة</label>
                          <input
                            type="number"
                            min="1"
                            value={loanReplacementQty}
                            onChange={(e) => setLoanReplacementQty(Number(e.target.value))}
                            className="w-full p-2.5 rounded-xl bg-slate-950 border border-white/10 text-white font-mono font-bold"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Option 3: Return to Supplier */}
                  {decisionType === 'return_to_supplier' && (
                    <div className="p-4 bg-blue-500/10 border border-blue-500/25 rounded-2xl space-y-3">
                      <span className="text-xs font-black text-blue-400 block">
                        توليد إشعار مدين وتوجيه الصنف لقسم أمانات ومرتجعات الموردين:
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-400 mb-1">المورد المستهدف *</label>
                          <select
                            value={supplierReturnId}
                            onChange={(e) => {
                              setSupplierReturnId(e.target.value);
                              const sup = suppliersList.find(s => s.id === e.target.value);
                              setSupplierReturnName(sup?.name || '');
                            }}
                            className="w-full p-2.5 rounded-xl bg-slate-950 border border-white/10 text-white font-bold"
                          >
                            <option value="">-- اختر المورد --</option>
                            {suppliersList.map(sup => (
                              <option key={sup.id} value={sup.id}>{sup.name}</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-400 mb-1">مبلغ الإشعار المدين (ر.ي) *</label>
                          <input
                            type="number"
                            value={supplierDebitAmount}
                            onChange={(e) => setSupplierDebitAmount(Number(e.target.value))}
                            className="w-full p-2.5 rounded-xl bg-slate-950 border border-white/10 text-blue-400 font-mono font-black"
                          />
                        </div>
                      </div>
                      <p className="text-[10px] text-slate-400">
                        💡 سيتم قيد الإشعار المدين مباشرة وتخفيض مديونية المورد في جدول الحسابات ونقل الصنف لمستودع أمانات الموردين.
                      </p>
                    </div>
                  )}

                  {/* Option 4: Route to Repair */}
                  {decisionType === 'repair' && (
                    <div className="p-4 bg-purple-500/10 border border-purple-500/25 rounded-2xl space-y-3">
                      <span className="text-xs font-black text-purple-400 block">
                        توجيه الصنف لمخزن قطع قيد الإصلاح والتجديد والمعالجة المالية:
                      </span>
                      <div className="space-y-2">
                        <label className="block text-[11px] font-bold text-slate-400">المعالجة المحاسبية لتكلفة الإصلاح *</label>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => setRepairAction('add_to_cost')}
                            className={`p-2.5 rounded-xl font-bold border transition cursor-pointer text-center ${
                              repairAction === 'add_to_cost'
                                ? 'bg-purple-600 text-white border-purple-500 font-black'
                                : 'bg-slate-950 text-slate-400 border-white/5'
                            }`}
                          >
                            <span>(أ) إضافة التكلفة لرأس المال</span>
                            <span className="block text-[9px] opacity-80">تحديد سعر بيع جديد للصنف</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setRepairAction('operational_loss')}
                            className={`p-2.5 rounded-xl font-bold border transition cursor-pointer text-center ${
                              repairAction === 'operational_loss'
                                ? 'bg-purple-600 text-white border-purple-500 font-black'
                                : 'bg-slate-950 text-slate-400 border-white/5'
                            }`}
                          >
                            <span>(ب) خسارة تشغيلية</span>
                            <span className="block text-[9px] opacity-80">تحميل التكلفة على المحل</span>
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-400 mb-1">تكلفة الإصلاح التقديرية (ر.ي)</label>
                          <input
                            type="number"
                            value={repairCostAmount}
                            onChange={(e) => setRepairCostAmount(Number(e.target.value))}
                            className="w-full p-2.5 rounded-xl bg-slate-950 border border-white/10 text-white font-mono font-bold"
                          />
                        </div>
                        {repairAction === 'add_to_cost' && (
                          <div>
                            <label className="block text-[11px] font-bold text-slate-400 mb-1">سعر البيع الجديد المستهدف (ر.ي)</label>
                            <input
                              type="number"
                              value={repairNewSellingPrice}
                              onChange={(e) => setRepairNewSellingPrice(Number(e.target.value))}
                              className="w-full p-2.5 rounded-xl bg-slate-950 border border-white/10 text-purple-400 font-mono font-black"
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Option 5: Scrap Details */}
                  {decisionType === 'scrap' && (
                    <div className="p-4 bg-rose-500/10 border border-rose-500/25 rounded-2xl space-y-3">
                      <span className="text-xs font-black text-rose-400 block">
                        ترحيل الصنف إلى مخزن التوالف وتحديد جهة التحميل:
                      </span>
                      <div className="space-y-2">
                        <label className="block text-[11px] font-bold text-slate-400">جهة تحميل الخسارة المالية *</label>
                        <div className="grid grid-cols-3 gap-2">
                          {[
                            { id: 'store', label: 'المحل (المتجر)' },
                            { id: 'employee', label: 'الموظف المسؤول' },
                            { id: 'customer', label: 'العميل' }
                          ].map(t => (
                            <button
                              key={t.id}
                              type="button"
                              onClick={() => setScrapChargedTo(t.id as any)}
                              className={`p-2 rounded-xl font-bold border transition text-center ${
                                scrapChargedTo === t.id
                                  ? 'bg-rose-600 text-white border-rose-500 font-black'
                                  : 'bg-slate-950 text-slate-400 border-white/5'
                              }`}
                            >
                              {t.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {scrapChargedTo === 'employee' && (
                        <div>
                          <label className="block text-[11px] font-bold text-slate-400 mb-1">حدد الموظف المسؤول عن التلف *</label>
                          <select
                            value={scrapResponsibleEmployeeId}
                            onChange={(e) => setScrapResponsibleEmployeeId(e.target.value)}
                            className="w-full p-2.5 rounded-xl bg-slate-950 border border-white/10 text-white font-bold"
                          >
                            <option value="">-- اختر الموظف --</option>
                            {employeesList.map(emp => (
                              <option key={emp.uid} value={emp.uid}>{emp.name} ({emp.role})</option>
                            ))}
                          </select>
                        </div>
                      )}

                      <div>
                        <label className="block text-[11px] font-bold text-slate-400 mb-1">قيمة الخسارة المسجلة بالدفاتر (ر.ي)</label>
                        <input
                          type="number"
                          value={scrapLossAmount}
                          onChange={(e) => setScrapLossAmount(Number(e.target.value))}
                          className="w-full p-2.5 rounded-xl bg-slate-950 border border-white/10 text-rose-400 font-mono font-black"
                        />
                      </div>
                    </div>
                  )}

                  {/* Decision Notes */}
                  <div>
                    <label className="block text-[11px] font-bold text-slate-400 mb-1">ملاحظات القرار الإداري</label>
                    <input
                      type="text"
                      value={decisionNotes}
                      onChange={(e) => setDecisionNotes(e.target.value)}
                      className="w-full p-2.5 rounded-xl bg-slate-950 border border-white/10 text-white font-bold text-xs"
                      placeholder="أدخل أي ملاحظات توثيقية..."
                    />
                  </div>
                </div>

                <div className="pt-3 border-t border-white/10 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setDecisionModalItem(null);
                      setDecisionType(null);
                    }}
                    className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 font-bold text-xs"
                  >
                    إلغاء
                  </button>

                  {decisionType === 'temp_loan' ? (
                    <button
                      type="button"
                      disabled={isExecutingDecision || !loanCustomerNationalId || !loanReplacementProductId}
                      onClick={handleIssueTrustNote}
                      className="px-6 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 text-slate-950 font-black text-xs shadow-lg cursor-pointer disabled:opacity-50"
                    >
                      {isExecutingDecision ? 'جاري الإصدار...' : 'إصدار سند الأمانة وتخصيص البديل 📄'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={isExecutingDecision}
                      onClick={handleConfirmDecision}
                      className="px-6 py-2 rounded-xl bg-gradient-to-r from-[#cf8a3c] to-[#d4af37] text-slate-950 font-black text-xs shadow-lg cursor-pointer disabled:opacity-50"
                    >
                      {isExecutingDecision ? 'جاري الاعتماد والترحيل...' : 'تأكيد القرار والترحيل الفوري للمستودع'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ============================================================= */}
      {/* TAB 4: QUARANTINE WAREHOUSES (مستودعات العزل)                 */}
      {/* ============================================================= */}
      {activeMainTab === 'quarantine_warehouses' && (
        <div className="space-y-6">
          {/* Header & Filter Controls */}
          <div className="bg-slate-900/90 border border-white/10 rounded-3xl p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-black text-white flex items-center gap-2">
                <Building size={20} className="text-[#cf8a3c]" />
                مستودعات العزل المخزنية (Inspection & Refurbish Quarantine Warehouses)
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                فصل حقيقي ومستقل لأصناف المعاينة، قطع الصيانة وإعادة التأهيل، وأمانات الموردين، والتوالف لمنع خلط المخزون التجاري السليم.
              </p>
            </div>

            {/* Warehouse selector pills */}
            <div className="flex items-center gap-1.5 flex-wrap text-xs font-bold">
              {[
                { id: 'all', label: 'كافة المستودعات المعزولة' },
                { id: 'inspection_quarantine', label: 'مخزن المعاينة والفحص' },
                { id: 'repair_refurbish', label: 'مخزن الإصلاح والتجديد' },
                { id: 'supplier_pending', label: 'أمانات الموردين' },
                { id: 'scrap_damaged', label: 'مخزن التوالف' }
              ].map(w => (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => setWarehouseFilter(w.id as any)}
                  className={`px-3 py-1.5 rounded-xl transition cursor-pointer border ${
                    warehouseFilter === w.id
                      ? 'bg-[#cf8a3c] text-slate-950 border-[#cf8a3c] font-black shadow-sm'
                      : 'bg-slate-950 text-slate-400 border-white/5 hover:text-white'
                  }`}
                >
                  {w.label}
                </button>
              ))}
            </div>
          </div>

          {/* Warehouse Stock Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {rmaList
              .filter(i => warehouseFilter === 'all' || i.warehouseLocation === warehouseFilter)
              .map(item => (
                <div key={item.id} className="bg-slate-900/90 border border-white/10 hover:border-amber-500/30 rounded-3xl p-5 shadow-lg space-y-3 relative overflow-hidden">
                  <div className={`absolute top-0 right-0 w-2 h-full ${
                    item.warehouseLocation === 'inspection_quarantine' ? 'bg-amber-500' :
                    item.warehouseLocation === 'repair_refurbish' ? 'bg-purple-500' :
                    item.warehouseLocation === 'supplier_pending' ? 'bg-blue-500' :
                    item.warehouseLocation === 'scrap_damaged' ? 'bg-rose-500' : 'bg-emerald-500'
                  }`} />

                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-mono font-bold text-amber-400 block">{item.rmaNumber}</span>
                      <h4 className="text-sm font-black text-white mt-0.5">{item.productName}</h4>
                      <p className="text-[11px] text-slate-400 font-bold mt-0.5">
                        الكمية: {item.quantity} • القيمة: {item.totalPrice?.toLocaleString()} ر.ي
                      </p>
                    </div>

                    <span className={`px-2.5 py-1 rounded-full text-[10px] font-black shrink-0 ${
                      item.warehouseLocation === 'inspection_quarantine' ? 'bg-amber-500/15 text-amber-400 border border-amber-500/25' :
                      item.warehouseLocation === 'repair_refurbish' ? 'bg-purple-500/15 text-purple-400 border border-purple-500/25' :
                      item.warehouseLocation === 'supplier_pending' ? 'bg-blue-500/15 text-blue-400 border border-blue-500/25' :
                      'bg-rose-500/15 text-rose-400 border border-rose-500/25'
                    }`}>
                      {item.warehouseLocation === 'inspection_quarantine' ? 'مخزن المعاينة والفحص' :
                       item.warehouseLocation === 'repair_refurbish' ? 'مخزن الإصلاح والتجديد' :
                       item.warehouseLocation === 'supplier_pending' ? 'أمانات الموردين' : 'مخزن التوالف'}
                    </span>
                  </div>

                  {/* Details pill */}
                  <div className="p-3 bg-slate-950/60 rounded-2xl border border-white/5 text-[11px] space-y-1">
                    <div className="flex justify-between text-slate-400">
                      <span>العميل:</span>
                      <span className="text-white font-bold">{item.customerName}</span>
                    </div>
                    {item.adminDecision?.repairDetails && (
                      <div className="flex justify-between text-purple-300 font-bold pt-1 border-t border-white/5">
                        <span>تكلفة التجديد:</span>
                        <span>{item.adminDecision.repairDetails.costAmount} ر.ي ({item.adminDecision.repairDetails.action === 'add_to_cost' ? 'رأس مال' : 'خسارة تشغيلية'})</span>
                      </div>
                    )}
                    {item.adminDecision?.supplierReturnDetails && (
                      <div className="flex justify-between text-blue-300 font-bold pt-1 border-t border-white/5">
                        <span>إشعار مدين:</span>
                        <span>#{item.adminDecision.supplierReturnDetails.debitNoteNumber} ({item.adminDecision.supplierReturnDetails.debitAmount} ر.ي)</span>
                      </div>
                    )}
                    {item.adminDecision?.scrapDetails && (
                      <div className="flex justify-between text-rose-300 font-bold pt-1 border-t border-white/5">
                        <span>الجهة المحملة:</span>
                        <span>{item.adminDecision.scrapDetails.chargedTo === 'employee' ? `الموظف (${item.adminDecision.scrapDetails.responsibleEmployeeName})` : item.adminDecision.scrapDetails.chargedTo === 'customer' ? 'العميل' : 'المحل'}</span>
                      </div>
                    )}
                  </div>

                  {/* Action for repair warehouse */}
                  {item.warehouseLocation === 'repair_refurbish' && (
                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={() => {
                          setRefurbishModalItem(item);
                          setRefurbishFinalCost(item.adminDecision?.repairDetails?.costAmount || 0);
                          setRefurbishSellingPrice(item.adminDecision?.repairDetails?.newSellingPrice || item.unitPrice);
                        }}
                        className="w-full py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-black text-xs shadow-md transition cursor-pointer flex items-center justify-center gap-1.5"
                      >
                        <Wrench size={14} />
                        <span>اكتمال الصيانة والتجديد ← نقل للمخزن للبيع</span>
                      </button>
                    </div>
                  )}
                </div>
              ))}

            {rmaList.filter(i => warehouseFilter === 'all' || i.warehouseLocation === warehouseFilter).length === 0 && (
              <div className="col-span-full p-12 text-center text-slate-500 font-bold bg-slate-900/40 rounded-3xl border border-white/5">
                لا توجد أصناف في هذا المستودع المعزول حالياً.
              </div>
            )}
          </div>

          {/* Refurbishment Completion Modal */}
          {refurbishModalItem && (
            <div className="fixed inset-0 z-[10020] flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md overflow-y-auto" dir="rtl">
              <div className="relative w-full max-w-md bg-slate-900 border-2 border-purple-500/40 rounded-3xl shadow-2xl p-6 space-y-4 my-auto animate-in zoom-in-95 duration-200 text-right text-white">
                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                  <h4 className="text-base font-black text-white flex items-center gap-2">
                    <Wrench size={18} className="text-purple-400" />
                    اكتمال الصيانة والتجديد ونقل الصنف للمخزن للبيع
                  </h4>
                  <button type="button" onClick={() => setRefurbishModalItem(null)} className="p-1 text-slate-400 hover:text-white">✕</button>
                </div>

                <div className="space-y-3 text-xs">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-400 mb-1">اسم الصنف المتجدد</label>
                    <input type="text" readOnly value={refurbishModalItem.productName} className="w-full p-2.5 rounded-xl bg-slate-950 border border-white/10 text-white font-bold" />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-400 mb-1">التكلفة النهائية الإجمالية (ر.ي)</label>
                      <input
                        type="number"
                        value={refurbishFinalCost}
                        onChange={(e) => setRefurbishFinalCost(Number(e.target.value))}
                        className="w-full p-2.5 rounded-xl bg-slate-950 border border-white/10 text-white font-mono font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-400 mb-1">سعر البيع الجديد بالمخزن (ر.ي) *</label>
                      <input
                        type="number"
                        value={refurbishSellingPrice}
                        onChange={(e) => setRefurbishSellingPrice(Number(e.target.value))}
                        className="w-full p-2.5 rounded-xl bg-slate-950 border border-purple-500/40 text-purple-400 font-mono font-black"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-400 mb-1">ملاحظات الفني وتقرير التجديد</label>
                    <input
                      type="text"
                      placeholder="تم استبدال آيسي الشحن وتنظيف البورد واختبار البطارية بنجاح..."
                      value={refurbishNotes}
                      onChange={(e) => setRefurbishNotes(e.target.value)}
                      className="w-full p-2.5 rounded-xl bg-slate-950 border border-white/10 text-white text-xs"
                    />
                  </div>
                </div>

                <div className="pt-3 border-t border-white/10 flex justify-end gap-2">
                  <button type="button" onClick={() => setRefurbishModalItem(null)} className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 font-bold text-xs">إلغاء</button>
                  <button
                    type="button"
                    disabled={isCompletingRefurbish || refurbishSellingPrice <= 0}
                    onClick={handleCompleteRefurbishment}
                    className="px-6 py-2 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 text-white font-black text-xs shadow-lg cursor-pointer disabled:opacity-50"
                  >
                    {isCompletingRefurbish ? 'جاري النقل...' : 'تأكيد التجديد والإتاحة للبيع بالمخزن 🚀'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ============================================================= */}
      {/* TAB 5: TEMPORARY LOAN TRUST NOTES (سندات الأمانة المعلقة)      */}
      {/* ============================================================= */}
      {activeMainTab === 'trust_notes' && (
        <div className="space-y-6">
          <div className="bg-slate-900/90 border border-white/10 rounded-3xl p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-black text-white flex items-center gap-2">
                <FileText size={20} className="text-[#cf8a3c]" />
                سجل وإدارة سندات الأمانة المعلقة (Temporary Loan Trust Notes)
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                حفظ الحقوق المالية للبدائل المسلمة للزبائن أثناء فترة فحص ومعاينة أجهزتهم وقطعهم المعيبة، ومقيدة برقم الهوية والهاتف.
              </p>
            </div>
            <span className="px-3 py-1.5 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-xs font-black">
              {activeTrustNotesCount} سندات أمانة نشطة
            </span>
          </div>

          <div className="bg-slate-900/90 border border-white/10 rounded-3xl overflow-hidden shadow-xl">
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-950/80 text-slate-400 font-bold border-b border-white/5">
                  <tr>
                    <th className="p-3.5">رقم السند والتاريخ</th>
                    <th className="p-3.5">بيانات العميل والهوية</th>
                    <th className="p-3.5">القطعة البديلة المسلمة</th>
                    <th className="p-3.5">قيمة الأمانة المالية</th>
                    <th className="p-3.5">حالة السند</th>
                    <th className="p-3.5 text-center">إجراءات التسوية والطباعة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {rmaList
                    .filter(i => i.temporaryLoan && i.temporaryLoan.isIssued)
                    .map(item => {
                      const loan = item.temporaryLoan!;
                      return (
                        <tr key={item.id} className="hover:bg-slate-800/40 transition">
                          <td className="p-3.5 font-mono">
                            <span className="font-black text-[#cf8a3c] block">{loan.trustNoteNumber}</span>
                            <span className="text-[10px] text-slate-500">
                              مرتبط بمرتجع #{item.rmaNumber}
                            </span>
                          </td>
                          <td className="p-3.5">
                            <span className="font-black text-white block text-sm">{loan.customerName}</span>
                            <div className="flex items-center gap-2 text-[10px] text-slate-400 font-mono mt-0.5">
                              <span>📞 {loan.customerPhone}</span>
                              <span className="text-amber-400 font-bold">🪪 هوية: {loan.customerNationalId}</span>
                            </div>
                          </td>
                          <td className="p-3.5">
                            <span className="font-bold text-white block">{loan.replacementProductName}</span>
                            <span className="text-[10px] text-slate-400 font-mono">الكمية: {loan.replacementQuantity}</span>
                          </td>
                          <td className="p-3.5 font-mono">
                            <span className="font-black text-emerald-400 text-sm">{loan.collateralValue?.toLocaleString()} ر.ي</span>
                          </td>
                          <td className="p-3.5">
                            <span className={`px-2.5 py-1 rounded-full text-[10px] font-black ${
                              loan.status === 'active' ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30 animate-pulse' :
                              loan.status === 'recovered' ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30' :
                              'bg-blue-500/15 text-blue-400 border border-blue-500/30'
                            }`}>
                              {loan.status === 'active' ? 'أمانة معلقة ونشطة' :
                               loan.status === 'recovered' ? 'تمت استعادة البديل' : 'تم التحويل لمبيع نهائي'}
                            </span>
                          </td>
                          <td className="p-3.5 text-center">
                            <div className="flex items-center justify-center gap-2">
                              <button
                                type="button"
                                onClick={() => setActiveTrustNoteToPrint(loan)}
                                className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 transition cursor-pointer"
                                title="عرض وطباعة سند الأمانة"
                              >
                                <Printer size={15} />
                              </button>

                              {loan.status === 'active' && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleSettleLoan(item.id, 'recover_stock')}
                                    className="px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-400 border border-emerald-500/30 text-[11px] font-black transition cursor-pointer"
                                    title="استعادة القطعة البديلة وإرجاعها للمخزن"
                                  >
                                    استعادة البديل للمخزن
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleSettleLoan(item.id, 'convert_to_sale')}
                                    className="px-3 py-1.5 rounded-xl bg-blue-500/15 hover:bg-blue-500/25 text-blue-400 border border-blue-500/30 text-[11px] font-black transition cursor-pointer"
                                    title="اعتماد البديل كمبيع نهائي للعميل"
                                  >
                                    تحويل لمبيع نهائي
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}

                  {rmaList.filter(i => i.temporaryLoan && i.temporaryLoan.isIssued).length === 0 && (
                    <tr>
                      <td colSpan={6} className="p-10 text-center text-slate-500 font-bold">
                        لا توجد سندات أمانة مسجلة حتى الآن.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Formal Trust Note Printable Receipt Modal */}
          {activeTrustNoteToPrint && (
            <div className="fixed inset-0 z-[10030] flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md overflow-y-auto" dir="rtl">
              <div className="relative w-full max-w-xl bg-white text-slate-950 rounded-3xl p-6 sm:p-8 space-y-5 my-auto shadow-2xl print:m-0 print:p-0">
                <div className="flex items-center justify-between border-b-2 border-slate-900 pb-3">
                  <div>
                    <h3 className="text-xl font-black">{profile?.shopName || 'سند أمانة مؤقتة واستلام بديل'}</h3>
                    <p className="text-xs text-slate-600 font-bold">وثيقة تعهد والتزام مالي رسمي</p>
                  </div>
                  <div className="text-left font-mono">
                    <span className="text-xs font-black block">رقم السند: {activeTrustNoteToPrint.trustNoteNumber}</span>
                    <span className="text-[10px] text-slate-500 block">{new Date().toLocaleDateString('ar-YE')}</span>
                  </div>
                </div>

                <div className="space-y-3 text-xs leading-relaxed">
                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                    <p className="font-bold">
                      أقر أنا الموقع أدناه / <span className="font-black text-sm">{activeTrustNoteToPrint.customerName}</span>، 
                      حامل هوية رقم: <span className="font-mono font-black">{activeTrustNoteToPrint.customerNationalId}</span>، 
                      وهاتف: <span className="font-mono font-black">{activeTrustNoteToPrint.customerPhone}</span>،
                    </p>
                    <p className="mt-1">
                      بأنني استلمت القطعة/الجهاز البديل المؤقت التالي: 
                      <strong className="text-slate-900 text-sm block mt-1">({activeTrustNoteToPrint.replacementProductName}) بكمية ({activeTrustNoteToPrint.replacementQuantity})</strong>
                      على سبيل الأمانة المؤقتة بقيمة مالية مقدرة بـ: 
                      <strong className="text-emerald-700 font-black font-mono text-sm"> {activeTrustNoteToPrint.collateralValue.toLocaleString()} ر.ي</strong>، 
                      لحين الانتهاء من فحص الصنف المرتجع، وأتعهد بإعادة هذه الأمانة بحالتها أو دفع قيمتها بالكامل عند الطلب.
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-4 pt-6 text-center text-xs font-black">
                    <div className="border-t border-slate-300 pt-2">
                      <span>توقيع العميل المستلم للأمانة:</span>
                      <div className="h-10" />
                    </div>
                    <div className="border-t border-slate-300 pt-2">
                      <span>ختم وتوقيع إدارة المستودع:</span>
                      <div className="h-10" />
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-200 flex justify-end gap-2 print:hidden">
                  <button
                    type="button"
                    onClick={() => setActiveTrustNoteToPrint(null)}
                    className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 font-bold text-xs cursor-pointer"
                  >
                    إغلاق
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="px-6 py-2 rounded-xl bg-slate-950 text-white font-black text-xs shadow-md cursor-pointer flex items-center gap-1.5"
                  >
                    <Printer size={15} />
                    <span>طباعة السند الآن</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      <RecursiveB2BReturnModal
        isOpen={isRecursiveModalOpen}
        onClose={() => setIsRecursiveModalOpen(false)}
        profile={profile}
      />
    </div>
  );
}

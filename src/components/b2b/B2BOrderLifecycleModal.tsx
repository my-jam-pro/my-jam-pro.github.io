import React, { useState, useEffect } from 'react';
import { 
  X, 
  CheckCircle2, 
  XCircle, 
  AlertTriangle, 
  Clock, 
  DollarSign, 
  Package, 
  Truck, 
  Building2, 
  Layers, 
  Boxes, 
  Barcode as BarcodeIcon, 
  Search, 
  Plus, 
  Minus, 
  RefreshCw, 
  Image as ImageIcon, 
  Camera, 
  CreditCard, 
  Wallet, 
  FileText, 
  ExternalLink,
  ShieldCheck,
  Zap,
  Check,
  Percent,
  Sparkles,
  ArrowRight,
  Eye,
  CornerDownLeft
} from 'lucide-react';
import { 
  collection, 
  doc, 
  updateDoc, 
  addDoc, 
  serverTimestamp, 
  query, 
  where, 
  onSnapshot, 
  getDocs, 
  getDoc,
  writeBatch,
  increment 
} from 'firebase/firestore';
import { db } from '../../firebase';
import { UserProfile, InventoryItem } from '../../types';
import { generateParcelBarcode } from '../../services/b2bRecursiveReturnEngine';
import { b2bLifecycleService } from '../../services/b2bLifecycleService';

export interface B2BLifecycleOrder {
  id: string;
  orderNumber?: string;
  wholesalerId: string;
  wholesalerName: string;
  retailerId: string;
  retailerName: string;
  retailerPhone?: string;
  items: {
    productId: string;
    itemId?: string;
    name: string;
    quantity: number;
    price: number;
    status?: 'pending' | 'ready' | 'missing' | 'damaged' | 'matched';
    preparedQty?: number;
    barcode?: string;
    imageUrl?: string;
    category?: string;
  }[];
  total: number;
  status: 'pending' | 'approved' | 'prepping' | 'needs_settlement' | 'ready' | 'shipped' | 'delivered' | 'received' | 'rejected' | 'cancelled';
  paymentType: 'cash' | 'debt' | 'money_transfer';
  paymentVerified?: boolean;
  transferRefNum?: string;
  transferSenderName?: string;
  attachedReceiptUrl?: string;
  exchangeNetwork?: string;
  shippingMode?: 'express_on_demand' | 'scheduled_delayed';
  deliveryFee?: number;
  deliveryFeePaidBy?: 'buyer' | 'supplier';
  rejectionReason?: string;
  notes?: string;
  createdAt: any;
  updatedAt?: any;
}

interface B2BOrderLifecycleModalProps {
  isOpen: boolean;
  onClose: () => void;
  order: B2BLifecycleOrder | null;
  profile: UserProfile | null;
  mode: 'supplier_payment_verification' | 'supplier_manager_settlement' | 'buyer_inspection_matching' | 'buyer_smart_shelving';
  onOrderUpdated?: () => void;
}

export default function B2BOrderLifecycleModal({
  isOpen,
  onClose,
  order,
  profile,
  mode,
  onOrderUpdated
}: B2BOrderLifecycleModalProps) {
  const [isProcessing, setIsProcessing] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // 1. Payment verification states
  const [rejectionReasonInput, setRejectionReasonInput] = useState('');
  const [showRejectBox, setShowRejectBox] = useState(false);

  // 2. Manager settlement states (substitutions & shortages)
  const [substitutionItems, setSubstitutionItems] = useState<{
    productId: string;
    name: string;
    quantity: number;
    price: number;
  }[]>([]);
  const [supplierInventory, setSupplierInventory] = useState<InventoryItem[]>([]);
  const [inventorySearchTerm, setInventorySearchTerm] = useState('');
  const [dispatchType, setDispatchType] = useState<'express_on_demand' | 'scheduled_delayed'>('express_on_demand');

  // 3. Buyer inspection matching states
  const [inspectedItemsMap, setInspectedItemsMap] = useState<Record<string, {
    matchedQty: number;
    damagedQty: number;
    unexpectedQty: number;
    status: 'intact' | 'damaged' | 'mismatch';
    notes: string;
  }>>({});
  const [scannedBarcode, setScannedBarcode] = useState('');

  // 4. Buyer Smart Shelving & Pricing states
  const [profitMarginPercent, setProfitMarginPercent] = useState<number>(20); // Default 20%
  const [barcodeStrategy, setBarcodeStrategy] = useState<'keep_with_prefix' | 'new_sequential'>('keep_with_prefix');
  const [photoOption, setPhotoOption] = useState<'keep_supplier' | 'new_custom'>('keep_supplier');
  const [customShelfLocation, setCustomShelfLocation] = useState('الرف الرئيسي A1');
  const [customInternalCategory, setCustomInternalCategory] = useState('إلكترونيات وهواتف');
  const [customProductNames, setCustomProductNames] = useState<Record<string, string>>({});
  const [customRetailPrices, setCustomRetailPrices] = useState<Record<string, number>>({});
  const [customWholesalePrices, setCustomWholesalePrices] = useState<Record<string, number>>({});
  
  // Delivery Fee allocation
  const [deliveryFeeAmount, setDeliveryFeeAmount] = useState<number>(order?.deliveryFee || 2000);
  const [deliveryFeePayer, setDeliveryFeePayer] = useState<'buyer' | 'supplier'>(order?.deliveryFeePaidBy || 'buyer');

  // Initialize and load inventory for substitutions
  useEffect(() => {
    if (!order || !isOpen) return;

    // Reset inspections
    const initialMap: Record<string, any> = {};
    const initialNames: Record<string, string> = {};
    const initialRetail: Record<string, number> = {};
    const initialWholesale: Record<string, number> = {};

    order.items.forEach(it => {
      const id = it.productId || it.itemId || it.name;
      initialMap[id] = {
        matchedQty: it.quantity,
        damagedQty: 0,
        unexpectedQty: 0,
        status: 'intact',
        notes: ''
      };
      initialNames[id] = it.name;
      const cost = Number(it.price) || 0;
      initialRetail[id] = Math.round(cost * (1 + profitMarginPercent / 100));
      initialWholesale[id] = Math.round(cost * (1 + (profitMarginPercent * 0.5) / 100));
    });

    setInspectedItemsMap(initialMap);
    setCustomProductNames(initialNames);
    setCustomRetailPrices(initialRetail);
    setCustomWholesalePrices(initialWholesale);

    // If manager settlement mode, load supplier inventory
    if (mode === 'supplier_manager_settlement' && profile?.ownerId) {
      const qInv = query(collection(db, 'inventory'), where('ownerId', '==', profile.ownerId));
      getDocs(qInv).then(snap => {
        setSupplierInventory(snap.docs.map(d => ({ id: d.id, ...d.data() } as InventoryItem)));
      }).catch(err => console.warn(err));
    }
  }, [order, isOpen, mode, profile]);

  // Recalculate prices when margin changes
  const handleMarginChange = (margin: number) => {
    setProfitMarginPercent(margin);
    if (!order) return;
    const updatedRetail: Record<string, number> = {};
    const updatedWholesale: Record<string, number> = {};
    order.items.forEach(it => {
      const id = it.productId || it.itemId || it.name;
      const cost = Number(it.price) || 0;
      updatedRetail[id] = Math.round(cost * (1 + margin / 100));
      updatedWholesale[id] = Math.round(cost * (1 + (margin * 0.5) / 100));
    });
    setCustomRetailPrices(updatedRetail);
    setCustomWholesalePrices(updatedWholesale);
  };

  // --------------------------------------------------------------------------
  // ACTION 1: Supplier Payment Approval [موافقة]
  // --------------------------------------------------------------------------
  const handleApprovePayment = async () => {
    if (!order || !profile) return;
    try {
      setIsProcessing(true);
      setFeedback(null);
      const batch = writeBatch(db);
      const orderRef = doc(db, 'orders', order.id);

      // 1. Update order status to prepping
      batch.update(orderRef, {
        status: 'prepping',
        paymentVerified: true,
        paymentVerifiedAt: serverTimestamp(),
        paymentVerifiedBy: profile.name || 'مدير حسابات المورد',
        updatedAt: serverTimestamp()
      });

      // 2. Pass order to warehouse prep worker (warehousePreps & warehousePrepOrders)
      const prepDocRef = doc(collection(db, 'warehousePreps'));
      const prepPayload = {
        id: prepDocRef.id,
        ownerId: order.wholesalerId || profile.ownerId,
        orderId: order.id,
        customerName: order.retailerName,
        customerPhone: order.retailerPhone || '',
        items: order.items.map(it => ({
          itemId: it.productId || it.itemId,
          name: it.name,
          requestedQty: it.quantity,
          preparedQty: it.quantity,
          status: 'pending'
        })),
        prepStatus: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      };
      batch.set(prepDocRef, prepPayload);

      // Mirror to warehousePrepOrders
      const prepOrderRef = doc(db, 'warehousePrepOrders', prepDocRef.id);
      batch.set(prepOrderRef, prepPayload);

      // 3. Post financial ledger entry if cash/transfer
      if (order.paymentType === 'cash' || order.paymentType === 'money_transfer') {
        const transRef = doc(collection(db, 'transactions'));
        batch.set(transRef, {
          ownerId: order.wholesalerId || profile.ownerId,
          type: 'income',
          category: 'مبيعات B2B معتمدة',
          amount: order.total,
          referenceId: order.id,
          description: `تأكيد استلام الدفع المسبق (${order.paymentType === 'money_transfer' ? `حوالة #${order.transferRefNum || ''}` : 'نقداً'}) من ${order.retailerName}`,
          createdAt: serverTimestamp()
        });
      }

      await batch.commit();

      setFeedback({ type: 'success', text: '✅ تمت الموافقة على الدفع وتمرير الطلب بنجاح إلى شاشة عامل التجهيز بالمستودع!' });
      onOrderUpdated?.();
      setTimeout(() => { onClose(); }, 2000);
    } catch (err: any) {
      console.error(err);
      setFeedback({ type: 'error', text: err.message || 'فشل اعتماد الدفع' });
    } finally {
      setIsProcessing(false);
    }
  };

  // --------------------------------------------------------------------------
  // ACTION 1B: Supplier Payment Rejection [رفض]
  // --------------------------------------------------------------------------
  const handleRejectPayment = async () => {
    if (!order || !profile) return;
    if (!rejectionReasonInput.trim()) {
      alert('يرجى كتابة سبب رفض الطلب/الدفع لتوضيحه للتاجر.');
      return;
    }

    try {
      setIsProcessing(true);
      setFeedback(null);
      const orderRef = doc(db, 'orders', order.id);

      await updateDoc(orderRef, {
        status: 'rejected',
        paymentVerified: false,
        rejectionReason: rejectionReasonInput.trim(),
        rejectedBy: profile.name || 'مدير المورد',
        rejectedAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });

      setFeedback({ type: 'success', text: '✕ تم رفض الطلب وإشعار المشتري بسبب الرفض بنجاح.' });
      onOrderUpdated?.();
      setTimeout(() => { onClose(); }, 2000);
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setIsProcessing(false);
    }
  };

  // --------------------------------------------------------------------------
  // ACTION 2: Supplier Manager Settlement (Substitutes & Dispatch Type)
  // --------------------------------------------------------------------------
  const handleManagerSettlementApprove = async () => {
    if (!order || !profile) return;
    try {
      setIsProcessing(true);
      setFeedback(null);
      const batch = writeBatch(db);
      const orderRef = doc(db, 'orders', order.id);

      // Check if items were modified (substitutions or quantity changes)
      const hasModifications = substitutionItems.length > 0;
      const finalItems = [...order.items, ...substitutionItems.map(s => ({
        productId: s.productId,
        name: s.name,
        quantity: s.quantity,
        price: s.price,
        status: 'ready' as const
      }))];

      const newTotal = finalItems.reduce((sum, it) => sum + (it.price * it.quantity), 0);

      if (hasModifications) {
        // Return to warehouse prep worker to adjust boxes!
        batch.update(orderRef, {
          items: finalItems,
          total: newTotal,
          status: 'prepping', // Re-prep loop!
          shippingMode: dispatchType,
          managerSettledAt: serverTimestamp(),
          managerSettledBy: profile.name || 'مدير المورد',
          notes: (order.notes || '') + '\n[تم تعديل الأصناف وإعادتها لعامل التجهيز لتعديل الصناديق]',
          updatedAt: serverTimestamp()
        });

        // Update corresponding prep documents
        const qPrep = query(collection(db, 'warehousePreps'), where('orderId', '==', order.id));
        const prepDocs = await getDocs(qPrep);
        prepDocs.forEach(pDoc => {
          batch.update(pDoc.ref, {
            items: finalItems.map(it => ({
              itemId: it.productId,
              name: it.name,
              requestedQty: it.quantity,
              preparedQty: 0,
              status: 'pending'
            })),
            prepStatus: 'in_progress',
            updatedAt: serverTimestamp()
          });
        });

        await batch.commit();
        setFeedback({ 
          type: 'success', 
          text: `🔄 تم تعديل الفاتورة وإعادتها فوراً لعامل التجهيز لتعديل الصناديق وإعادة مطابقتها!` 
        });
      } else {
        // Approved for dispatch (Express vs Scheduled)
        const parcelBarcode = generateParcelBarcode('PKG');
        batch.update(orderRef, {
          status: 'ready', // Ready for driver dispatch
          shippingMode: dispatchType,
          parcelBarcode,
          managerSettledAt: serverTimestamp(),
          managerSettledBy: profile.name || 'مدير المورد',
          updatedAt: serverTimestamp()
        });

        await batch.commit();
        setFeedback({ 
          type: 'success', 
          text: `🚀 تم اعتماد الفاتورة وتحديد نوع الإرسال: [${dispatchType === 'express_on_demand' ? 'توصيل سريع فوري ⚡' : 'شحن مجدول مؤخر 📦'}]!` 
        });
      }

      onOrderUpdated?.();
      setTimeout(() => { onClose(); }, 2500);
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setIsProcessing(false);
    }
  };

  // --------------------------------------------------------------------------
  // ACTION 3: Buyer Inspection & Matching (Intact vs Damaged Returns)
  // --------------------------------------------------------------------------
  const handleConfirmInspection = async () => {
    if (!order || !profile) return;
    try {
      setIsProcessing(true);
      setFeedback(null);
      const batch = writeBatch(db);

      let hasDamagedOrMismatch = false;
      const damagedItemsToReturn: any[] = [];

      Object.entries(inspectedItemsMap).forEach(([itemId, data]) => {
        if (data.damagedQty > 0 || data.status === 'damaged' || data.status === 'mismatch') {
          hasDamagedOrMismatch = true;
          const origItem = order.items.find(it => (it.productId || it.itemId || it.name) === itemId);
          damagedItemsToReturn.push({
            productId: itemId,
            productName: origItem?.name || 'صنف معيب',
            quantity: data.damagedQty || 1,
            unitCost: origItem?.price || 0,
            supplierId: order.wholesalerId,
            supplierName: order.wholesalerName,
            defectReason: data.notes || 'خلل مصنعي / بضاعة غير مطابقة عند الفحص الميداني',
            sourceWarehouse: 'damaged'
          });
        }
      });

      // 1. If damaged/unexpected items detected -> route immediately to Reverse Logistics & Delivery Agent!
      if (hasDamagedOrMismatch && damagedItemsToReturn.length > 0) {
        const returnDocRef = doc(collection(db, 'b2b_return_invoices'));
        const returnBarcode = generateParcelBarcode('RET-PKG');
        
        batch.set(returnDocRef, {
          id: returnDocRef.id,
          returnInvoiceNumber: `RET-REV-${Date.now().toString().slice(-6)}`,
          parcelBarcode: returnBarcode,
          senderStoreId: order.retailerId,
          senderStoreName: order.retailerName,
          targetSupplierId: order.wholesalerId,
          targetSupplierName: order.wholesalerName,
          items: damagedItemsToReturn,
          totalQuantity: damagedItemsToReturn.reduce((sum, it) => sum + it.quantity, 0),
          totalAmount: damagedItemsToReturn.reduce((sum, it) => sum + (it.quantity * it.unitCost), 0),
          status: 'driver_assigned', // Ready for immediate return by delivery courier
          deliveryFee: 1500,
          deliveryFeePaidBy: 'supplier', // Charged to supplier due to defect
          notes: 'مرتجع فوري مسجل من شاشة الفحص والمطابقة بالمستودع نتيجة عيوب مصنعية',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });
      }

      // 2. Update order status to 'delivered_inspected'
      const orderRef = doc(db, 'orders', order.id);
      batch.update(orderRef, {
        status: 'delivered_inspected',
        inspectionResult: hasDamagedOrMismatch ? 'partial_defect_with_returns' : 'all_intact_matched',
        inspectedBy: profile.name || 'عامل الفحص والمطابقة',
        inspectedAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });

      await batch.commit();

      setFeedback({ 
        type: 'success', 
        text: hasDamagedOrMismatch 
          ? `⚠️ تم توثيق الفحص بنجاح: تم تسجيل مرتجع فوري للأصناف التالفة وإحالتها لسائق التوصيل!` 
          : `✅ تم تأكيد مطابقة البضاعة بالكامل! تنتقل الفاتورة لمدير المحل لتسكينها وتسعيرها بالمخزن.` 
      });

      onOrderUpdated?.();
      setTimeout(() => { onClose(); }, 2500);
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setIsProcessing(false);
    }
  };

  // --------------------------------------------------------------------------
  // ACTION 4: Buyer Smart Shelving & Pricing Modal (الاعتماد النهائي والتسكين)
  // --------------------------------------------------------------------------
  const handleExecuteSmartShelving = async () => {
    if (!order || !profile?.ownerId) return;
    try {
      setIsProcessing(true);
      setFeedback(null);
      const batch = writeBatch(db);
      const shopOwnerId = profile.ownerId;
      const shopPrefix = profile.shopId ? profile.shopId.toUpperCase().slice(0, 4) : 'JAM';

      // 1. Process each item into the buyer's physical inventory
      for (const item of order.items) {
        const id = item.productId || item.itemId || item.name;
        const retailPrice = customRetailPrices[id] || (item.price * 1.2);
        const wholesalePrice = customWholesalePrices[id] || (item.price * 1.1);
        const commercialName = customProductNames[id] || item.name;

        // Barcode Strategy Choice
        let finalBarcode = item.barcode || '';
        if (barcodeStrategy === 'keep_with_prefix') {
          finalBarcode = item.barcode ? `${shopPrefix}-${item.barcode}` : `${shopPrefix}-${Math.floor(100000 + Math.random() * 900000)}`;
        } else {
          finalBarcode = `SHP-${shopPrefix}-${Math.floor(100000 + Math.random() * 900000)}`;
        }

        // Photo Strategy
        const finalImage = photoOption === 'keep_supplier' ? (item.imageUrl || '') : '';

        // Query if product exists in local inventory
        const qInv = query(
          collection(db, 'inventory'),
          where('ownerId', '==', shopOwnerId),
          where('name', '==', commercialName)
        );
        const snapInv = await getDocs(qInv);

        if (!snapInv.empty) {
          // Update existing item
          const existRef = snapInv.docs[0].ref;
          batch.update(existRef, {
            stock: increment(item.quantity),
            cost: item.price,
            price: retailPrice,
            wholesalePrice: wholesalePrice,
            category: customInternalCategory,
            shelfLocation: customShelfLocation,
            barcode: finalBarcode,
            updatedAt: serverTimestamp()
          });
        } else {
          // Insert new inventory item
          const newInvRef = doc(collection(db, 'inventory'));
          batch.set(newInvRef, {
            id: newInvRef.id,
            ownerId: shopOwnerId,
            shopId: profile.shopId || shopOwnerId,
            name: commercialName,
            category: customInternalCategory,
            shelfLocation: customShelfLocation,
            stock: item.quantity,
            cost: item.price,
            price: retailPrice,
            wholesalePrice: wholesalePrice,
            barcode: finalBarcode,
            imageUrl: finalImage,
            supplierId: order.wholesalerId,
            supplierName: order.wholesalerName,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
          });
        }
      }

      // 2. Delivery Fee Accounting Deduction
      if (deliveryFeeAmount > 0) {
        const transRef = doc(collection(db, 'transactions'));
        batch.set(transRef, {
          ownerId: shopOwnerId,
          type: 'expense',
          category: 'مصاريف نقل وشحن بضائع',
          amount: deliveryFeeAmount,
          chargedTo: deliveryFeePayer,
          referenceId: order.id,
          description: `قيد مصاريف نقل شحنة البضائع #${order.id.slice(-6)} - محسوبة على: [${deliveryFeePayer === 'buyer' ? 'المشتري' : 'المورد المعتمد'}]`,
          createdAt: serverTimestamp()
        });

        // If charged to supplier, deduct from supplier balance
        if (deliveryFeePayer === 'supplier' && order.wholesalerId) {
          const supRef = doc(db, 'suppliers', order.wholesalerId);
          batch.update(supRef, {
            debt: increment(-deliveryFeeAmount),
            updatedAt: serverTimestamp()
          }).catch(() => {});
        }
      }

      // 3. Mark Order as completely Received & Shelved
      const orderRef = doc(db, 'orders', order.id);
      batch.update(orderRef, {
        status: 'received',
        shelvingCompleted: true,
        shelvedBy: profile.name || 'مدير المحل المشتري',
        shelvedAt: serverTimestamp(),
        deliveryFee: deliveryFeeAmount,
        deliveryFeePaidBy: deliveryFeePayer,
        updatedAt: serverTimestamp()
      });

      await batch.commit();

      setFeedback({ 
        type: 'success', 
        text: `🎉 تم بنجاح تسكين البضاعة بالمخزن، اعتماد الأسعار بهامش ${profitMarginPercent}%، وتوليد الباركود وقيد مصاريف الشحن!` 
      });

      onOrderUpdated?.();
      setTimeout(() => { onClose(); }, 2500);
    } catch (err: any) {
      console.error(err);
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setIsProcessing(false);
    }
  };

  if (!isOpen || !order) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 md:p-6 bg-slate-950/80 backdrop-blur-md overflow-y-auto">
      <div 
        className="w-full max-w-4xl bg-navy-900 border border-white/10 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] text-right"
        dir="rtl"
      >
        {/* Top Header */}
        <div className="p-6 bg-gradient-to-r from-navy-950 via-slate-900 to-navy-950 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className={`p-3 rounded-2xl border ${
              mode === 'supplier_payment_verification' ? 'bg-amber-500/20 text-amber-400 border-amber-500/30' :
              mode === 'supplier_manager_settlement' ? 'bg-blue-500/20 text-blue-400 border-blue-500/30' :
              mode === 'buyer_inspection_matching' ? 'bg-purple-500/20 text-purple-400 border-purple-500/30' :
              'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
            }`}>
              {mode === 'supplier_payment_verification' && <CreditCard size={24} />}
              {mode === 'supplier_manager_settlement' && <Boxes size={24} />}
              {mode === 'buyer_inspection_matching' && <BarcodeIcon size={24} />}
              {mode === 'buyer_smart_shelving' && <Sparkles size={24} />}
            </div>

            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-mono font-bold bg-white/10 px-2.5 py-0.5 rounded-full text-white">
                  طلب #{order.id.slice(-6)}
                </span>
                <h3 className="text-lg font-black text-white">
                  {mode === 'supplier_payment_verification' && 'التحقق من الدفع المسبق والموافقة على الطلب'}
                  {mode === 'supplier_manager_settlement' && 'تسوية المدير: النواقص، البدائل، وتحديد نوع الإرسال'}
                  {mode === 'buyer_inspection_matching' && 'استلام المحل الطالب: المطابقة وفحص الباركود'}
                  {mode === 'buyer_smart_shelving' && 'نافذة التسكين الذكي بالمخزن والتسعير الآلي'}
                </h3>
              </div>
              <p className="text-xs text-gray-400 font-bold mt-1">
                المشتري: <span className="text-white">{order.retailerName}</span> | المورد: <span className="text-amber-400">{order.wholesalerName}</span> | الإجمالي: <span className="text-emerald-400 font-mono">{(order.total || 0).toLocaleString()} ر.ي</span>
              </p>
            </div>
          </div>

          <button 
            onClick={onClose}
            className="p-2.5 text-gray-400 hover:text-white hover:bg-white/5 rounded-2xl transition-all"
          >
            <X size={20} />
          </button>
        </div>

        {/* Feedback Banner */}
        {feedback && (
          <div className={`mx-6 mt-4 p-3 rounded-2xl text-xs font-bold text-center flex items-center justify-center gap-2 ${
            feedback.type === 'success' 
              ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' 
              : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
          }`}>
            {feedback.type === 'success' ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
            {feedback.text}
          </div>
        )}

        {/* Modal Content Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-6">

          {/* ========================================================================= */}
          {/* 1. MODE: SUPPLIER PAYMENT VERIFICATION (التحقق من الدفع مع زري موافقة أو رفض) */}
          {/* ========================================================================= */}
          {mode === 'supplier_payment_verification' && (
            <div className="space-y-5">
              <div className="p-4 bg-navy-950 border border-white/10 rounded-2xl space-y-3">
                <h4 className="text-xs font-black text-amber-400 flex items-center gap-2">
                  <CreditCard size={16} />
                  بيانات السداد والدفع المرفقة من المشتري:
                </h4>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                  <div className="p-3 bg-white/5 rounded-xl">
                    <span className="text-gray-400 block text-[10px]">طريقة الدفع المحددة:</span>
                    <strong className="text-white font-bold text-sm">
                      {order.paymentType === 'cash' ? '💵 نقد عند التسليم' :
                       order.paymentType === 'money_transfer' ? '🏦 حوالة مصرفية / شبكة تحويل' : '📝 آجل على ذمة الدفتر'}
                    </strong>
                  </div>

                  <div className="p-3 bg-white/5 rounded-xl font-mono">
                    <span className="text-gray-400 block text-[10px]">رقم إشعار / مرجع الحوالة:</span>
                    <strong className="text-amber-400 font-bold text-sm">
                      {order.transferRefNum || 'غير متوفر'}
                    </strong>
                  </div>

                  <div className="p-3 bg-white/5 rounded-xl">
                    <span className="text-gray-400 block text-[10px]">اسم مرسل الحوالة:</span>
                    <strong className="text-white font-bold text-sm">
                      {order.transferSenderName || order.retailerName}
                    </strong>
                  </div>
                </div>

                {/* Attached Slip View */}
                {order.attachedReceiptUrl && (
                  <div className="p-3 bg-white/5 rounded-xl space-y-2">
                    <span className="text-gray-400 block text-[10px] font-bold">صورة إشعار / سند التحويل البنكي:</span>
                    <div className="flex items-center gap-4">
                      <img 
                        src={order.attachedReceiptUrl} 
                        alt="Receipt Slip" 
                        className="w-24 h-24 object-cover rounded-xl border border-white/10 shadow-md"
                      />
                      <a 
                        href={order.attachedReceiptUrl} 
                        target="_blank" 
                        rel="noreferrer"
                        className="px-3 py-1.5 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-bold flex items-center gap-1.5"
                      >
                        <ExternalLink size={14} /> عرض الصورة بحجم كامل
                      </a>
                    </div>
                  </div>
                )}
              </div>

              {/* Order Items Preview */}
              <div className="border border-white/5 rounded-2xl p-4 bg-white/5 space-y-2">
                <h5 className="text-xs font-black text-gray-300">الأصناف المطلوبة بالفاتورة ({order.items.length}):</h5>
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {order.items.map((it, idx) => (
                    <div key={idx} className="flex justify-between items-center text-xs p-2 bg-navy-950/70 rounded-xl">
                      <span className="text-white font-bold">• {it.name}</span>
                      <span className="font-mono text-gray-400">{it.quantity} قطعة × {(it.price || 0).toLocaleString()} ر.ي</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Rejection box if triggered */}
              {showRejectBox && (
                <div className="p-4 bg-rose-500/10 border border-rose-500/20 rounded-2xl space-y-2">
                  <label className="text-xs text-rose-300 font-bold block">سبب رفض الطلب/الدفع (سيظهر للمشتري):</label>
                  <input 
                    type="text" 
                    value={rejectionReasonInput}
                    onChange={(e) => setRejectionReasonInput(e.target.value)}
                    placeholder="مثال: رقم الحوالة غير مطابق، أو لم تصل الحوالة للبنك..."
                    className="w-full bg-navy-950 border border-white/10 rounded-xl p-2.5 text-xs text-white outline-none focus:border-rose-500"
                  />
                  <div className="flex gap-2 pt-2">
                    <button
                      onClick={handleRejectPayment}
                      disabled={isProcessing}
                      className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white font-bold rounded-xl text-xs"
                    >
                      تأكيد الرفض النهائي ✕
                    </button>
                    <button
                      onClick={() => setShowRejectBox(false)}
                      className="px-4 py-2 bg-white/5 text-gray-400 rounded-xl text-xs"
                    >
                      إلغاء
                    </button>
                  </div>
                </div>
              )}

              {/* Action Buttons: [موافقة] أو [رفض] */}
              {!showRejectBox && (
                <div className="flex gap-3 pt-2">
                  <button
                    onClick={handleApprovePayment}
                    disabled={isProcessing}
                    className="flex-1 py-3.5 bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-600 text-navy-950 font-black rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-emerald-500/20"
                  >
                    <CheckCircle2 size={16} />
                    موافقة على الدفع وتمرير الطلب لعامل التجهيز ✓
                  </button>

                  <button
                    onClick={() => setShowRejectBox(true)}
                    disabled={isProcessing}
                    className="px-6 py-3.5 bg-rose-600/20 hover:bg-rose-600 text-rose-300 hover:text-white border border-rose-500/30 font-black rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer transition-all"
                  >
                    <XCircle size={16} />
                    رفض الطلب والدفع ✕
                  </button>
                </div>
              )}
            </div>
          )}

          {/* ========================================================================= */}
          {/* 2. MODE: SUPPLIER MANAGER SETTLEMENT (النواقص، البدائل، ونوع الإرسال) */}
          {/* ========================================================================= */}
          {mode === 'supplier_manager_settlement' && (
            <div className="space-y-5">
              <div className="p-4 bg-blue-500/10 border border-blue-500/20 rounded-2xl flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-black text-blue-300">تسوية وإقرار مدير المورد:</h4>
                  <p className="text-[11px] text-gray-300 mt-1">
                    في حال وجود نواقص، يمكنك إضافة منتجات بديلة. سيقوم النظام تلقائياً بإعادة الفاتورة لعامل التجهيز لتعديل الصناديق قبل الشحن!
                  </p>
                </div>
              </div>

              {/* Items Shortages Check */}
              <div className="space-y-2">
                <h5 className="text-xs font-black text-white">حالة تجهيز الأصناف بالمستودع:</h5>
                <div className="space-y-2">
                  {order.items.map((it, idx) => (
                    <div key={idx} className="p-3 bg-navy-950 border border-white/5 rounded-xl flex items-center justify-between text-xs">
                      <div>
                        <strong className="text-white block">{it.name}</strong>
                        <span className="text-[10px] text-gray-400 font-mono">الكمية المطلوبة: {it.quantity} قطعة</span>
                      </div>
                      <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${
                        it.status === 'ready' ? 'bg-emerald-500/20 text-emerald-300' :
                        it.status === 'missing' ? 'bg-rose-500/20 text-rose-300' : 'bg-amber-500/20 text-amber-300'
                      }`}>
                        {it.status === 'ready' ? '✓ تم التجهيز' : it.status === 'missing' ? '⚠️ يوجد نقص' : 'قيد الفحص'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Substitution Picker */}
              <div className="p-4 bg-navy-950 border border-white/10 rounded-2xl space-y-3">
                <h5 className="text-xs font-black text-amber-400 flex items-center gap-1.5">
                  <Plus size={14} /> اقتراح وإضافة منتجات بديلة للنواقص من المخزن:
                </h5>

                <div className="relative">
                  <Search className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400" size={14} />
                  <input 
                    type="text" 
                    placeholder="ابحث في مخزون المورد لإضافة صنف بديل..."
                    value={inventorySearchTerm}
                    onChange={(e) => setInventorySearchTerm(e.target.value)}
                    className="w-full pr-9 pl-3 py-2 bg-navy-900 border border-white/10 rounded-xl text-xs text-white outline-none"
                  />
                </div>

                {inventorySearchTerm && (
                  <div className="max-h-32 overflow-y-auto space-y-1 bg-navy-900/90 p-2 rounded-xl border border-white/5">
                    {supplierInventory
                      .filter(inv => inv.name.toLowerCase().includes(inventorySearchTerm.toLowerCase()))
                      .slice(0, 5)
                      .map(inv => (
                        <div key={inv.id} className="flex justify-between items-center p-2 hover:bg-white/5 rounded-lg text-xs">
                          <span className="text-white">{inv.name} (متوفر: {inv.stock})</span>
                          <button
                            onClick={() => {
                              setSubstitutionItems(prev => [...prev, {
                                productId: inv.id,
                                name: inv.name,
                                quantity: 1,
                                price: inv.price || inv.cost || 0
                              }]);
                              setInventorySearchTerm('');
                            }}
                            className="px-2.5 py-1 bg-amber-500 text-navy-950 font-bold rounded-lg text-[10px]"
                          >
                            + إضافة كبديل
                          </button>
                        </div>
                      ))}
                  </div>
                )}

                {/* Added Substitutes List */}
                {substitutionItems.length > 0 && (
                  <div className="space-y-1 pt-2 border-t border-white/5">
                    <span className="text-[10px] text-gray-400 font-bold">الأصناف البديلة المضافة:</span>
                    {substitutionItems.map((sub, i) => (
                      <div key={i} className="flex justify-between items-center p-2 bg-amber-500/10 border border-amber-500/20 rounded-xl text-xs">
                        <span className="text-white font-bold">{sub.name}</span>
                        <div className="flex items-center gap-3">
                          <span className="font-mono text-amber-300">الكمية: {sub.quantity}</span>
                          <button 
                            onClick={() => setSubstitutionItems(prev => prev.filter((_, idx) => idx !== i))}
                            className="text-rose-400 hover:text-rose-300"
                          >
                            <X size={14} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Choice of Dispatch Type */}
              <div className="p-4 bg-navy-950 border border-white/10 rounded-2xl space-y-2">
                <label className="text-xs text-gray-300 font-bold block">تحديد نوع الإرسال والشحن:</label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setDispatchType('express_on_demand')}
                    className={`p-3 rounded-xl border text-xs font-black transition-all flex items-center justify-center gap-2 ${
                      dispatchType === 'express_on_demand'
                        ? 'bg-amber-500 text-navy-950 border-amber-500 shadow-md'
                        : 'bg-white/5 text-gray-400 border-white/5 hover:text-white'
                    }`}
                  >
                    <Zap size={16} />
                    [توصيل سريع فوري]
                  </button>

                  <button
                    type="button"
                    onClick={() => setDispatchType('scheduled_delayed')}
                    className={`p-3 rounded-xl border text-xs font-black transition-all flex items-center justify-center gap-2 ${
                      dispatchType === 'scheduled_delayed'
                        ? 'bg-amber-500 text-navy-950 border-amber-500 shadow-md'
                        : 'bg-white/5 text-gray-400 border-white/5 hover:text-white'
                    }`}
                  >
                    <Clock size={16} />
                    [منتجات مؤخرة / شحن مجدول]
                  </button>
                </div>
              </div>

              <button
                onClick={handleManagerSettlementApprove}
                disabled={isProcessing}
                className="w-full py-3.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 text-white font-black rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer shadow-lg"
              >
                <CheckCircle2 size={16} />
                {substitutionItems.length > 0 
                  ? 'اعتماد التعديل وإعادة الفاتورة لعامل التجهيز لتعديل الصناديق 🔄' 
                  : 'اعتماد الفاتورة وتمريرها للشحن اللوجستي 🚀'}
              </button>
            </div>
          )}

          {/* ========================================================================= */}
          {/* 3. MODE: BUYER INSPECTION & BARCODE MATCHING (فحص ومطابقة استلام المحل) */}
          {/* ========================================================================= */}
          {mode === 'buyer_inspection_matching' && (
            <div className="space-y-5">
              <div className="p-4 bg-purple-500/10 border border-purple-500/20 rounded-2xl flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-black text-purple-300 flex items-center gap-2">
                    <BarcodeIcon size={16} />
                    شاشة عامل التجهيز والمطابقة بالمحل المشتري:
                  </h4>
                  <p className="text-[11px] text-gray-300 mt-1">
                    قم بفحص ومطابقة الباركود لكل قطعة مستلمة. في حال وجود أي تالف أو صنف غير مطلوب، يتم إرجاعه فوراً لسائق التوصيل!
                  </p>
                </div>
              </div>

              {/* Items matching list */}
              <div className="space-y-3">
                {order.items.map((it, idx) => {
                  const id = it.productId || it.itemId || it.name;
                  const data = inspectedItemsMap[id] || { matchedQty: it.quantity, damagedQty: 0, unexpectedQty: 0, status: 'intact', notes: '' };

                  return (
                    <div key={idx} className="p-4 bg-navy-950 border border-white/10 rounded-2xl space-y-3">
                      <div className="flex justify-between items-start">
                        <div>
                          <strong className="text-white text-xs block">{it.name}</strong>
                          <span className="text-[10px] text-gray-400 font-mono">الكمية بالفاتورة: {it.quantity} قطعة</span>
                        </div>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => setInspectedItemsMap(p => ({
                              ...p,
                              [id]: { ...p[id], status: 'intact', damagedQty: 0 }
                            }))}
                            className={`px-3 py-1 rounded-lg text-[10px] font-bold ${
                              data.status === 'intact' ? 'bg-emerald-500 text-navy-950 font-black' : 'bg-white/5 text-gray-400'
                            }`}
                          >
                            ✓ سليم ومطابق
                          </button>

                          <button
                            type="button"
                            onClick={() => setInspectedItemsMap(p => ({
                              ...p,
                              [id]: { ...p[id], status: 'damaged', damagedQty: p[id]?.damagedQty || 1 }
                            }))}
                            className={`px-3 py-1 rounded-lg text-[10px] font-bold ${
                              data.status === 'damaged' ? 'bg-rose-500 text-white font-black' : 'bg-white/5 text-gray-400'
                            }`}
                          >
                            ⚠️ بضاعة تالفة / عيب
                          </button>

                          <button
                            type="button"
                            onClick={() => setInspectedItemsMap(p => ({
                              ...p,
                              [id]: { ...p[id], status: 'mismatch', unexpectedQty: 1 }
                            }))}
                            className={`px-3 py-1 rounded-lg text-[10px] font-bold ${
                              data.status === 'mismatch' ? 'bg-amber-500 text-navy-950 font-black' : 'bg-white/5 text-gray-400'
                            }`}
                          >
                            ✕ صنف غير مطلوب
                          </button>
                        </div>
                      </div>

                      {/* Damaged quantity & defect reason */}
                      {data.status !== 'intact' && (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-2 border-t border-white/5">
                          <div>
                            <label className="text-[10px] text-rose-300 font-bold block mb-1">الكمية التالفة/المردودة فوراً:</label>
                            <input 
                              type="number"
                              min={1}
                              max={it.quantity}
                              value={data.damagedQty || 1}
                              onChange={(e) => setInspectedItemsMap(p => ({
                                ...p,
                                [id]: { ...p[id], damagedQty: Number(e.target.value) }
                              }))}
                              className="w-full bg-navy-900 border border-white/10 rounded-xl p-2 text-xs text-white font-mono"
                            />
                          </div>

                          <div>
                            <label className="text-[10px] text-gray-400 font-bold block mb-1">ملاحظة الخلل أو سبب الإرجاع:</label>
                            <input 
                              type="text"
                              value={data.notes}
                              onChange={(e) => setInspectedItemsMap(p => ({
                                ...p,
                                [id]: { ...p[id], notes: e.target.value }
                              }))}
                              placeholder="مثال: شاشة مكسورة، عيب مصنعي في الباور..."
                              className="w-full bg-navy-900 border border-white/10 rounded-xl p-2 text-xs text-white"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <button
                onClick={handleConfirmInspection}
                disabled={isProcessing}
                className="w-full py-3.5 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 text-white font-black rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer shadow-lg"
              >
                <CheckCircle2 size={16} />
                تأكيد الفحص والمطابقة وإرسال التقرير للمدير والتسكين 📝
              </button>
            </div>
          )}

          {/* ========================================================================= */}
          {/* 4. MODE: BUYER SMART SHELVING & PRICING (الاعتماد والتسكين الذكي بالمخزن) */}
          {/* ========================================================================= */}
          {mode === 'buyer_smart_shelving' && (
            <div className="space-y-5">
              <div className="p-4 bg-emerald-500/10 border border-emerald-500/20 rounded-2xl flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-black text-emerald-300 flex items-center gap-2">
                    <Sparkles size={16} />
                    اعتماد مدير المحل المشتري: التسكين الذكي والتسعير الآلي
                  </h4>
                  <p className="text-[11px] text-gray-300 mt-1">
                    حدد استراتيجية الباركود، هامش الربح، موقع الرفوف ومصاريف التوصيل لتغذية المخزن والحسابات تلقائياً.
                  </p>
                </div>
              </div>

              {/* 1. Profit Margin & Pricing Strategy */}
              <div className="p-4 bg-navy-950 border border-white/10 rounded-2xl space-y-3">
                <div className="flex items-center justify-between">
                  <h5 className="text-xs font-black text-amber-400 flex items-center gap-1.5">
                    <Percent size={14} /> 1. تحديد هامش الربح وأسعار البيع:
                  </h5>
                  <div className="flex items-center gap-2">
                    {[10, 15, 20, 25, 30].map(m => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => handleMarginChange(m)}
                        className={`px-2.5 py-1 rounded-lg text-[10px] font-bold ${
                          profitMarginPercent === m ? 'bg-amber-500 text-navy-950 font-black' : 'bg-white/5 text-gray-400'
                        }`}
                      >
                        {m}%
                      </button>
                    ))}
                  </div>
                </div>

                {/* Per-item Pricing Editor */}
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {order.items.map((it, idx) => {
                    const id = it.productId || it.itemId || it.name;
                    return (
                      <div key={idx} className="p-3 bg-white/5 rounded-xl grid grid-cols-1 md:grid-cols-4 gap-2 text-xs items-center">
                        <div className="md:col-span-2">
                          <input 
                            type="text" 
                            value={customProductNames[id] || it.name}
                            onChange={(e) => setCustomProductNames(p => ({ ...p, [id]: e.target.value }))}
                            className="w-full bg-navy-900 border border-white/10 rounded-lg p-1.5 text-xs text-white"
                          />
                          <span className="text-[10px] text-gray-400 font-mono">سعر التكلفة: {(it.price || 0).toLocaleString()} ر.ي</span>
                        </div>

                        <div>
                          <label className="text-[10px] text-gray-400 block">سعر التجزئة (مفرق):</label>
                          <input 
                            type="number" 
                            value={customRetailPrices[id] || 0}
                            onChange={(e) => setCustomRetailPrices(p => ({ ...p, [id]: Number(e.target.value) }))}
                            className="w-full bg-navy-900 border border-white/10 rounded-lg p-1.5 text-xs text-emerald-400 font-mono font-bold"
                          />
                        </div>

                        <div>
                          <label className="text-[10px] text-gray-400 block">سعر الجملة الداخلي:</label>
                          <input 
                            type="number" 
                            value={customWholesalePrices[id] || 0}
                            onChange={(e) => setCustomWholesalePrices(p => ({ ...p, [id]: Number(e.target.value) }))}
                            className="w-full bg-navy-900 border border-white/10 rounded-lg p-1.5 text-xs text-cyan-400 font-mono font-bold"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 2. Barcode Strategy Option */}
              <div className="p-4 bg-navy-950 border border-white/10 rounded-2xl space-y-2">
                <h5 className="text-xs font-black text-cyan-400 flex items-center gap-1.5">
                  <BarcodeIcon size={14} /> 2. استراتيجية الباركود للمحل:
                </h5>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div 
                    onClick={() => setBarcodeStrategy('keep_with_prefix')}
                    className={`p-3 rounded-xl border cursor-pointer transition-all ${
                      barcodeStrategy === 'keep_with_prefix'
                        ? 'bg-cyan-500/20 border-cyan-500 text-white'
                        : 'bg-white/5 border-white/5 text-gray-400'
                    }`}
                  >
                    <strong className="text-xs font-black block">استخدام نفس الباركود الدولي مع بادئة المحل (Shop Prefix)</strong>
                    <span className="text-[10px] text-gray-400 mt-1 block">مثال: {profile?.shopId ? profile.shopId.slice(0, 4) : 'JAM'}-629100...</span>
                  </div>

                  <div 
                    onClick={() => setBarcodeStrategy('new_sequential')}
                    className={`p-3 rounded-xl border cursor-pointer transition-all ${
                      barcodeStrategy === 'new_sequential'
                        ? 'bg-cyan-500/20 border-cyan-500 text-white'
                        : 'bg-white/5 border-white/5 text-gray-400'
                    }`}
                  >
                    <strong className="text-xs font-black block">توليد باركود تسلسلي جديد بالكامل للمحل</strong>
                    <span className="text-[10px] text-gray-400 mt-1 block">مثال: SHP-XXXX-102948</span>
                  </div>
                </div>
              </div>

              {/* 3. Category, Shelf & Photo options */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="p-3 bg-navy-950 border border-white/10 rounded-2xl">
                  <label className="text-[10px] text-gray-400 font-bold block mb-1">القسم الداخلي بالمحل:</label>
                  <input 
                    type="text" 
                    value={customInternalCategory}
                    onChange={(e) => setCustomInternalCategory(e.target.value)}
                    className="w-full bg-navy-900 border border-white/10 rounded-xl p-2 text-xs text-white"
                  />
                </div>

                <div className="p-3 bg-navy-950 border border-white/10 rounded-2xl">
                  <label className="text-[10px] text-gray-400 font-bold block mb-1">الرف / المستودع الداخلي:</label>
                  <input 
                    type="text" 
                    value={customShelfLocation}
                    onChange={(e) => setCustomShelfLocation(e.target.value)}
                    className="w-full bg-navy-900 border border-white/10 rounded-xl p-2 text-xs text-white"
                  />
                </div>

                <div className="p-3 bg-navy-950 border border-white/10 rounded-2xl">
                  <label className="text-[10px] text-gray-400 font-bold block mb-1">صور المنتجات:</label>
                  <select
                    value={photoOption}
                    onChange={(e) => setPhotoOption(e.target.value as any)}
                    className="w-full bg-navy-900 border border-white/10 rounded-xl p-2 text-xs text-white"
                  >
                    <option value="keep_supplier">الاحتفاظ بصور المورد الأصلية</option>
                    <option value="new_custom">التقاط/رفع صور جديدة للمحل</option>
                  </select>
                </div>
              </div>

              {/* 4. Delivery Fee Allocation & Deduction */}
              <div className="p-4 bg-amber-500/10 border border-amber-500/20 rounded-2xl space-y-3">
                <h5 className="text-xs font-black text-amber-300 flex items-center gap-1.5">
                  <Truck size={14} /> 4. مصاريف التوصيل وتحديد التحمل المحاسبي:
                </h5>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="text-[10px] text-gray-400 font-bold block mb-1">أجرة التوصيل (ر.ي):</label>
                    <input 
                      type="number"
                      value={deliveryFeeAmount}
                      onChange={(e) => setDeliveryFeeAmount(Number(e.target.value))}
                      className="w-full bg-navy-950 border border-white/10 rounded-xl p-2.5 text-xs text-white font-mono"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] text-gray-400 font-bold block mb-1">على من تُحسب الأجرة؟</label>
                    <div className="grid grid-cols-2 gap-2 mt-1">
                      <button
                        type="button"
                        onClick={() => setDeliveryFeePayer('buyer')}
                        className={`py-2 rounded-xl text-xs font-bold ${
                          deliveryFeePayer === 'buyer' ? 'bg-amber-500 text-navy-950 font-black' : 'bg-white/5 text-gray-400'
                        }`}
                      >
                        على المحل المشتري
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeliveryFeePayer('supplier')}
                        className={`py-2 rounded-xl text-xs font-bold ${
                          deliveryFeePayer === 'supplier' ? 'bg-amber-500 text-navy-950 font-black' : 'bg-white/5 text-gray-400'
                        }`}
                      >
                        على المورد (خصم)
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Final Confirm Button */}
              <button
                onClick={handleExecuteSmartShelving}
                disabled={isProcessing}
                className="w-full py-3.5 bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-600 text-navy-950 font-black rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-emerald-500/20"
              >
                <Sparkles size={16} />
                تسكين البضاعة رسمياً بالمخزن وتطبيق الأسعار المحاسبية 🚀
              </button>
            </div>
          )}

        </div>
      </div>
    </div>
  );
}

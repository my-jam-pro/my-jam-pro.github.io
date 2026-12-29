import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  Truck, 
  Search, 
  MapPin, 
  Phone, 
  Calendar, 
  Lock, 
  Unlock, 
  CheckCircle2, 
  AlertTriangle, 
  Clock, 
  Hash, 
  DollarSign, 
  User, 
  Power, 
  Zap,
  RotateCcw,
  ShieldCheck,
  Building2,
  Barcode as BarcodeIcon,
  Camera,
  MessageCircle,
  CreditCard,
  Wallet,
  Compass,
  Filter,
  Check,
  ArrowUpRight,
  Package,
  Boxes,
  HelpCircle
} from 'lucide-react';
import { 
  collection, 
  onSnapshot, 
  query, 
  where, 
  doc, 
  updateDoc, 
  setDoc,
  serverTimestamp, 
  getDocs,
  addDoc,
  increment,
  writeBatch,
  limit,
  or
} from 'firebase/firestore';
import { db } from '../firebase';
import { UserProfile } from '../types';
import { motion, AnimatePresence } from 'motion/react';
import BarcodeScanner from './BarcodeScanner';
import { generateParcelBarcode } from '../services/b2bRecursiveReturnEngine';
import { MultiTenantService } from '../services/multiTenantService';
import { accountingService } from '../services/accountingService';
import { ConsignmentOfficesPanel } from './ConsignmentOfficesPanel';
import { resolveCanonicalStaffRole } from '../utils/staffRolesRbac';

interface DeliveryAgentPortalProps {
  profile: UserProfile | null;
}

// Geographic predefined popular business zones for quick routing
const POPULAR_ZONES = [
  'الكل',
  'صنعاء - حدة وشارع بيروت',
  'صنعاء - الأصبحي وبيت بوس',
  'صنعاء - التحرير وشارع القصر',
  'صنعاء - شارع تعز وشميلة',
  'صنعاء - الحصبة والدائري',
  'صنعاء - مذبح وشارع الستين',
  'صنعاء - سعوان ونقم',
  'عدن - المنصورة والشيخ عثمان',
  'عدن - كريتر والمعلا',
  'مأرب - السوق العام',
  'تعز - شارع جمال والتحرير'
];

export default function DeliveryAgentPortal({ profile }: DeliveryAgentPortalProps) {
  const canonicalRole = resolveCanonicalStaffRole(profile?.role);
  const isConsignmentOfficer = canonicalRole === 'consignment_office' && !(profile as any)?.isOwner;
  const isDeliveryCourier = canonicalRole === 'delivery_courier' && !(profile as any)?.isOwner;

  // 1. Navigation Tabs as mandated:
  // [بضائع قيد التوصيل] | [بضائع تم توصيلها] | [مرتجعات مستلمة للعودة] | [مكاتب الأمانات]
  const [activeTab, setActiveTab] = useState<'pending' | 'delivered' | 'returns' | 'escrow'>(
    isConsignmentOfficer ? 'escrow' : 'pending'
  );

  // Orders, returns, and custody data
  const [deliveryOrders, setDeliveryOrders] = useState<any[]>([]);
  const [returnShipments, setReturnShipments] = useState<any[]>([]);
  const [escrowParcels, setEscrowParcels] = useState<any[]>([]);
  const [activeConsignmentCount, setActiveConsignmentCount] = useState<number>(0);

  // Search & Filtering
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedZone, setSelectedZone] = useState<string>('الكل');

  // Passcode & Action states
  const [passcodeInputs, setPasscodeInputs] = useState<Record<string, string>>({});
  const [loadingOrderId, setLoadingOrderId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Camera Barcode Scanner Modal State
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [scannedResultModal, setScannedResultModal] = useState<any | null>(null);

  // Live Firestore subscriptions (Orders + Merchant Network Orders + Customer Self-Orders) filtered & bounded via where + limit
  useEffect(() => {
    if (!profile?.uid) return;
    // Consignment office staff are strictly isolated to consignment offices/parcels (no access to store accounting/orders)
    if (isConsignmentOfficer) {
      setDeliveryOrders([]);
      setReturnShipments([]);
      return;
    }

    const storeOwner = MultiTenantService.getEffectiveStoreId(profile) || profile.uid;
    const isSuperAdmin = profile.role === 'superadmin' || storeOwner === 'master' || storeOwner === 'joad7723';

    let mainOrdersList: any[] = [];
    let networkOrdersList: any[] = [];
    let customerSelfOrdersList: any[] = [];

    const mergeAndSetOrders = () => {
      const mergedMap = new Map<string, any>();
      [...mainOrdersList, ...networkOrdersList, ...customerSelfOrdersList].forEach(item => {
        if (item?.id) mergedMap.set(item.id, item);
      });
      setDeliveryOrders(Array.from(mergedMap.values()));
    };

    // 1. Subscribe to forward deliveries (orders): Delivery couriers strictly query ONLY orders assigned to them
    const ordersQuery = isSuperAdmin
      ? query(collection(db, 'orders'), limit(100))
      : isDeliveryCourier
      ? query(collection(db, 'orders'), where('deliveryAgentId', '==', profile.uid), limit(100))
      : query(
          collection(db, 'orders'),
          or(
            where('ownerId', '==', storeOwner),
            where('storeId', '==', storeOwner),
            where('wholesalerId', '==', storeOwner),
            where('retailerId', '==', storeOwner),
            where('deliveryAgentId', '==', profile.uid)
          ),
          limit(100)
        );

    const unsubOrders = onSnapshot(ordersQuery, (snapshot) => {
      const ordersData = snapshot.docs.map(doc => ({ id: doc.id, _sourceCollection: 'orders', ...doc.data() as any }));
      mainOrdersList = ordersData.filter(ord => {
        if (isSuperAdmin) return true;
        const isAssigned = ord.deliveryAgentId === profile.uid;
        if (isDeliveryCourier) return isAssigned;
        const ordStore = ord.ownerId || ord.store_id || ord.wholesalerId || ord.retailerId || ord.storeId;
        const isMyStore = ordStore && (ordStore === storeOwner || ordStore === profile.uid);
        return isAssigned || isMyStore || (!ordStore && !ord.deliveryAgentId);
      });
      mergeAndSetOrders();
    }, () => {});

    // 1b. Subscribe to merchant B2B orders (networkOrders)
    const netOrdersQuery = isSuperAdmin
      ? query(collection(db, 'networkOrders'), limit(100))
      : isDeliveryCourier
      ? query(collection(db, 'networkOrders'), where('deliveryAgentId', '==', profile.uid), limit(100))
      : query(
          collection(db, 'networkOrders'),
          or(
            where('wholesalerId', '==', storeOwner),
            where('supplierId', '==', storeOwner),
            where('ownerId', '==', storeOwner),
            where('storeId', '==', storeOwner),
            where('deliveryAgentId', '==', profile.uid)
          ),
          limit(100)
        );

    const unsubNetworkOrders = onSnapshot(netOrdersQuery, (snapshot) => {
      const netData = snapshot.docs.map(doc => {
        const d = doc.data() as any;
        return {
          id: doc.id,
          _sourceCollection: 'networkOrders',
          orderSourceLabel: 'طلب تاجر (جملة)',
          retailerName: d.retailerName || d.buyerName || d.customerName || 'تاجر مرتبط',
          retailerPhone: d.retailerPhone || d.buyerPhone || d.phone || '',
          wholesalerName: d.wholesalerName || d.supplierName || profile?.shopName || 'المتجر الرئيسي',
          total: d.total || d.totalAmount || 0,
          ...d
        };
      });
      networkOrdersList = netData.filter(ord => {
        if (isSuperAdmin) return true;
        const isAssigned = ord.deliveryAgentId === profile.uid;
        if (isDeliveryCourier) return isAssigned;
        const ordStore = ord.wholesalerId || ord.supplierId || ord.ownerId || ord.storeId;
        const isMyStore = ordStore && (ordStore === storeOwner || ordStore === profile.uid);
        return isAssigned || isMyStore;
      });
      mergeAndSetOrders();
    }, () => {});

    // 1c. Subscribe to customer self-orders / VIP portal orders (self_orders)
    const selfOrdersQuery = isSuperAdmin
      ? query(collection(db, 'self_orders'), limit(100))
      : isDeliveryCourier
      ? query(collection(db, 'self_orders'), where('deliveryAgentId', '==', profile.uid), limit(100))
      : query(
          collection(db, 'self_orders'),
          or(
            where('shopId', '==', storeOwner),
            where('ownerId', '==', storeOwner),
            where('storeId', '==', storeOwner),
            where('deliveryAgentId', '==', profile.uid)
          ),
          limit(100)
        );

    const unsubSelfOrders = onSnapshot(selfOrdersQuery, (snapshot) => {
      const selfData = snapshot.docs.map(doc => {
        const d = doc.data() as any;
        return {
          id: doc.id,
          _sourceCollection: 'self_orders',
          orderSourceLabel: 'طلب عميل (تطبيق الزبائن)',
          retailerName: d.customerName || d.clientName || 'عميل المتجر',
          retailerPhone: d.customerPhone || d.phone || '',
          wholesalerName: d.shopName || profile?.shopName || 'المتجر',
          total: d.totalAmount || d.total || 0,
          ...d
        };
      });
      customerSelfOrdersList = selfData.filter(ord => {
        if (isSuperAdmin) return true;
        const isAssigned = ord.deliveryAgentId === profile.uid;
        if (isDeliveryCourier) return isAssigned;
        const ordStore = ord.shopId || ord.ownerId || ord.storeId;
        const isMyStore = ordStore && (ordStore === storeOwner || ordStore === profile.uid);
        return isAssigned || isMyStore;
      });
      mergeAndSetOrders();
    }, () => {});

    // 2. Subscribe to reverse logistics (b2b_return_invoices & RMA returns) using where + limit
    const returnsQuery = isSuperAdmin
      ? query(collection(db, 'b2b_return_invoices'), limit(100))
      : isDeliveryCourier
      ? query(collection(db, 'b2b_return_invoices'), where('deliveryAgentId', '==', profile.uid), limit(100))
      : query(
          collection(db, 'b2b_return_invoices'),
          or(
            where('senderStoreId', '==', storeOwner),
            where('targetSupplierId', '==', storeOwner),
            where('ownerId', '==', storeOwner),
            where('deliveryAgentId', '==', profile.uid)
          ),
          limit(100)
        );

    const unsubReturns = onSnapshot(returnsQuery, (snapshot) => {
      const returnsData = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() as any }));
      const myReturns = returnsData.filter(ret => {
        if (isSuperAdmin) return true;
        return ret.deliveryAgentId === profile.uid || ret.senderStoreId === storeOwner || ret.targetSupplierId === storeOwner;
      });
      setReturnShipments(myReturns);
    });

    // 3. Subscribe to custody / escrow offices collection with ownerId scoping and limit
    const escrowQuery = isSuperAdmin
      ? query(collection(db, 'custody_offices'), limit(100))
      : query(
          collection(db, 'custody_offices'),
          where('ownerId', '==', storeOwner),
          limit(100)
        );
    const unsubEscrow = onSnapshot(escrowQuery, (snapshot) => {
      const escrowData = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() as any }));
      setEscrowParcels(escrowData);
    });

    return () => {
      unsubOrders();
      unsubNetworkOrders();
      unsubSelfOrders();
      unsubReturns();
      unsubEscrow();
    };
  }, [profile]);

  // Handle claiming order across orders / networkOrders / self_orders
  const handleClaimOrder = async (orderId: string) => {
    try {
      setLoadingOrderId(orderId);
      const targetOrd = deliveryOrders.find(o => o.id === orderId);
      const colName = targetOrd?._sourceCollection || 'orders';
      const docRef = doc(db, colName, orderId);
      const generatedBarcode = generateParcelBarcode('PKG');

      await updateDoc(docRef, {
        deliveryAgentId: profile?.uid || '',
        deliveryAgentName: profile?.name || 'عامل التوصيل',
        status: 'shipped',
        parcelBarcode: generatedBarcode,
        deliveryFee: 1500,
        deliveryFeePaidBy: 'receiver',
        deliveryFeePaid: false,
        cancelFrozen: true,
        dispatchedAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });

      setStatusMsg({ type: 'success', text: `📦 تم تأكيد استلام الطلب (${generatedBarcode}) وبدء مهمة التوصيل!` });
    } catch (e: any) {
      console.error(e);
      setStatusMsg({ type: 'error', text: e.message || 'فشل في استلام الشحنة.' });
    } finally {
      setLoadingOrderId(null);
      setTimeout(() => setStatusMsg(null), 3500);
    }
  };

  // Change Delivery Fee Payer (المرسل أم المستلم)
  const handleChangeFeePayer = async (orderId: string, paidBy: 'sender' | 'receiver', isReturn: boolean = false) => {
    try {
      const targetOrd = deliveryOrders.find(o => o.id === orderId);
      const targetCol = isReturn ? 'b2b_return_invoices' : (targetOrd?._sourceCollection || 'orders');
      const docRef = doc(db, targetCol, orderId);
      await updateDoc(docRef, {
        deliveryFeePaidBy: paidBy,
        updatedAt: serverTimestamp()
      });
      setStatusMsg({ type: 'success', text: `تم تعديل أجرة التوصيل لتكون على: [${paidBy === 'sender' ? 'المرسل' : 'المستلم'}]` });
    } catch (e: any) {
      setStatusMsg({ type: 'error', text: e.message });
    } finally {
      setTimeout(() => setStatusMsg(null), 2500);
    }
  };

  // Financial Action: Collect Cash (استلام النقدية)
  const handleCollectCash = async (item: any, isReturn: boolean = false) => {
    try {
      setLoadingOrderId(item.id);
      const fee = Number(item.deliveryFee) || 1500;
      const targetCol = isReturn ? 'b2b_return_invoices' : (item?._sourceCollection || 'orders');
      const docRef = doc(db, targetCol, item.id);
      const effectiveOwnerId = item.ownerId || item.wholesalerId || profile?.ownerId || 'store_general';
      const effectiveStoreId = item.shopId || item.storeId || (profile as any)?.shopId || effectiveOwnerId;

      // 1. Update order
      await updateDoc(docRef, {
        deliveryFeePaid: true,
        deliveryFeePaymentMethod: 'cash',
        deliveryFeeCollectedAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });

      // 2. Register cash receipt voucher in driver's custody vault
      const txRef = await addDoc(collection(db, 'transactions'), {
        ownerId: effectiveOwnerId,
        type: 'income',
        category: 'أجرة توصيل لوجستي نقدي',
        amount: fee,
        collectedByDriverId: profile?.uid,
        collectedByDriverName: profile?.name,
        referenceId: item.parcelBarcode || item.id,
        description: `استلام نقدي لأجرة توصيل الشحنة #${(item.parcelBarcode || item.id).slice(-8)} من (${
          item.deliveryFeePaidBy === 'sender' ? (item.wholesalerName || item.senderStoreName) : (item.retailerName || item.targetSupplierName)
        })`,
        createdAt: serverTimestamp()
      });

      // 3. Increment Driver Custody Balance & Custody Vault (v3)
      if (profile?.uid) {
        try {
          await updateDoc(doc(db, 'users', profile.uid), {
            custodyBalance: increment(fee)
          });
        } catch {}
      }

      if (effectiveOwnerId && effectiveOwnerId !== 'store_general') {
        try {
          await setDoc(doc(db, 'vaults', `${effectiveOwnerId}-v3`), {
            id: 'v3',
            name: 'عهدة الموظفين والمناديب',
            type: 'custody',
            balance: increment(fee),
            ownerId: effectiveOwnerId,
            storeId: effectiveStoreId,
            updatedAt: serverTimestamp()
          }, { merge: true });
          await setDoc(doc(db, 'stores', effectiveStoreId, 'vaults', 'v3'), {
            id: 'v3',
            name: 'عهدة الموظفين والمناديب',
            type: 'custody',
            balance: increment(fee),
            ownerId: effectiveOwnerId,
            storeId: effectiveStoreId,
            updatedAt: serverTimestamp()
          }, { merge: true });

          await accountingService.recordJournalEntry(
            effectiveOwnerId,
            `تحصيل أجرة توصيل نقدية في عهدة السائق (${profile?.name || 'مندوب توصيل'}) للشحنة #${(item.parcelBarcode || item.id).slice(-8)}`,
            [
              {
                accountId: '1150',
                accountName: `عهدة السائقين والموزعين المعلقة - ${profile?.name || 'مندوب'}`,
                debit: fee,
                credit: 0
              },
              {
                accountId: '4100',
                accountName: 'إيرادات المبيعات وخدمات التوصيل',
                debit: 0,
                credit: fee
              }
            ],
            txRef.id,
            { storeId: effectiveStoreId, skipVaultSync: true }
          );
        } catch (vErr) {
          console.warn('Driver custody vault/GL sync notice:', vErr);
        }
      }

      setStatusMsg({ type: 'success', text: `💵 تم استلام النقدية (${fee.toLocaleString()} ر.ي) وتقييدها في عهدة السائق (خزنة v3) بنجاح.` });
    } catch (e: any) {
      setStatusMsg({ type: 'error', text: e.message });
    } finally {
      setLoadingOrderId(null);
      setTimeout(() => setStatusMsg(null), 3000);
    }
  };

  // Financial Action: Charge to Account (التقييد على الحساب)
  const handleChargeToAccount = async (item: any, isReturn: boolean = false) => {
    try {
      setLoadingOrderId(item.id);
      const fee = Number(item.deliveryFee) || 1500;
      const targetCol = isReturn ? 'b2b_return_invoices' : (item?._sourceCollection || 'orders');
      const docRef = doc(db, targetCol, item.id);

      const targetPartyName = item.deliveryFeePaidBy === 'sender' 
        ? (item.wholesalerName || item.senderStoreName || 'المتجر المرسل')
        : (item.retailerName || item.targetSupplierName || 'المحل المستلم');

      const effectiveOwnerId = item.ownerId || item.wholesalerId || profile?.ownerId || 'store_general';
      const effectiveStoreId = item.shopId || item.storeId || (profile as any)?.shopId || effectiveOwnerId;
      const targetCustomerId = item.deliveryFeePaidBy === 'sender'
        ? (item.wholesalerId || item.senderStoreId || item.ownerId)
        : (item.customerId || item.retailerId || item.buyerId || item.targetSupplierId);

      // 1. Update order
      await updateDoc(docRef, {
        deliveryFeePaid: true,
        deliveryFeePaymentMethod: 'on_account',
        deliveryFeeChargedParty: targetPartyName,
        deliveryFeeChargedCustomerId: targetCustomerId || null,
        deliveryFeeCollectedAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });

      // 2. Directly update Customer Debt in customers collection & isolated store customers collection
      let resolvedCustomerDocId = targetCustomerId || '';
      if (resolvedCustomerDocId) {
        await setDoc(doc(db, 'customers', resolvedCustomerDocId), {
          ownerId: effectiveOwnerId,
          name: targetPartyName,
          debt: increment(fee),
          updatedAt: serverTimestamp()
        }, { merge: true }).catch(() => {});

        await setDoc(doc(db, 'stores', effectiveOwnerId, 'customers', resolvedCustomerDocId), {
          ownerId: effectiveOwnerId,
          name: targetPartyName,
          debt: increment(fee),
          updatedAt: serverTimestamp()
        }, { merge: true }).catch(() => {});
      } else {
        // Fallback: lookup customer by name within the store's ownerId
        const custQuery = query(
          collection(db, 'customers'),
          where('ownerId', '==', effectiveOwnerId),
          where('name', '==', targetPartyName),
          limit(1)
        );
        const custSnap = await getDocs(custQuery);
        if (!custSnap.empty) {
          resolvedCustomerDocId = custSnap.docs[0].id;
          await updateDoc(doc(db, 'customers', resolvedCustomerDocId), {
            debt: increment(fee),
            updatedAt: serverTimestamp()
          });
        }
      }

      // 3. Register debt transaction in ledger linked to customerId
      await addDoc(collection(db, 'transactions'), {
        ownerId: effectiveOwnerId,
        storeId: effectiveStoreId,
        customerId: resolvedCustomerDocId || null,
        customerName: targetPartyName,
        type: 'debt_incurred',
        category: 'قيد أجرة توصيل على الحساب',
        amount: fee,
        chargedToName: targetPartyName,
        referenceId: item.parcelBarcode || item.id,
        description: `تقييد أجرة توصيل بقيمة ${fee.toLocaleString()} ر.ي ديناً رسمياً على حساب (${targetPartyName}) للشحنة #${(item.parcelBarcode || item.id).slice(-8)}`,
        createdAt: serverTimestamp()
      });

      // 4. Post journal entry to General Ledger (Debit 1200 Accounts Receivable / Credit 4100 Delivery Revenue)
      await accountingService.recordJournalEntry(
        effectiveOwnerId,
        `تقييد أجرة توصيل على الحساب (${targetPartyName}) - شحنة #${(item.parcelBarcode || item.id).slice(-8)}`,
        [
          { accountId: '1200', accountName: 'العملاء (المدينون)', debit: fee, credit: 0 },
          { accountId: '4100', accountName: 'إيرادات المبيعات والتوصيل', debit: 0, credit: fee }
        ],
        `DELIV_ON_ACC_${item.id}`,
        { storeId: effectiveStoreId, skipVaultSync: true }
      ).catch(err => console.warn('GL entry warning on driver charge to account:', err));

      setStatusMsg({ type: 'success', text: `📝 تم تقييد أجرة التوصيل (${fee.toLocaleString()} ر.ي) ديناً رسمياً على حساب (${targetPartyName}).` });
    } catch (e: any) {
      setStatusMsg({ type: 'error', text: e.message });
    } finally {
      setLoadingOrderId(null);
      setTimeout(() => setStatusMsg(null), 3000);
    }
  };

  // Deliver forward order across orders / networkOrders / self_orders
  const handleDeliverOrder = async (orderId: string) => {
    try {
      setLoadingOrderId(orderId);
      const targetOrd = deliveryOrders.find(o => o.id === orderId);
      const colName = targetOrd?._sourceCollection || 'orders';
      const docRef = doc(db, colName, orderId);
      await updateDoc(docRef, {
        status: 'delivered',
        deliveredAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
      setStatusMsg({ type: 'success', text: '🏆 تم تأكيد توصيل وتسليم الطلب للعميل/التاجر بنجاح!' });
    } catch (e: any) {
      setStatusMsg({ type: 'error', text: e.message });
    } finally {
      setLoadingOrderId(null);
      setTimeout(() => setStatusMsg(null), 3000);
    }
  };

  // Deliver return shipment to supplier
  const handleDeliverReturn = async (returnId: string) => {
    try {
      setLoadingOrderId(returnId);
      const docRef = doc(db, 'b2b_return_invoices', returnId);
      await updateDoc(docRef, {
        status: 'delivered_to_supplier',
        deliveredToSupplierAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
      setStatusMsg({ type: 'success', text: '🏆 تم تسليم طرد المرتجع لمستودع المورد بنجاح!' });
    } catch (e: any) {
      setStatusMsg({ type: 'error', text: e.message });
    } finally {
      setLoadingOrderId(null);
      setTimeout(() => setStatusMsg(null), 3000);
    }
  };

  // Transfer shipment to Escrow / Custody Office (إيداع بمكتب الأمانات)
  const handleTransferToEscrow = async (item: any, isReturn: boolean = false) => {
    const officeName = prompt("أدخل اسم أو فرع مكتب الأمانات (مثال: أمانات فرع حدة، مكتب النقل السريع):", "مكتب أمانات حدة المركزي");
    if (!officeName) return;

    try {
      setLoadingOrderId(item.id);
      const batch = writeBatch(db);

      const effectiveOwnerId = item.ownerId || item.wholesalerId || profile?.ownerId || profile?.uid || 'store_general';
      const effectiveStoreId = item.shopId || item.storeId || (profile as any)?.shopId || effectiveOwnerId;
      const sourceCol = item._sourceCollection || 'orders';

      // 1. Add record to custody_offices
      const escrowRef = doc(collection(db, 'custody_offices'));
      batch.set(escrowRef, {
        ownerId: effectiveOwnerId,
        storeId: effectiveStoreId,
        _sourceCollection: sourceCol,
        parcelBarcode: item.parcelBarcode || `PKG-${item.id.slice(-6)}`,
        originId: item.id,
        isReturn,
        officeName,
        shopName: item.retailerName || item.targetSupplierName || 'محل تجاري',
        phone: item.retailerPhone || item.targetSupplierPhone || '',
        zone: item.zone || item.retailerAddress || 'صنعاء',
        totalAmount: item.total || item.totalAmount || 0,
        deliveryFee: item.deliveryFee || 1500,
        deliveryFeePaidBy: item.deliveryFeePaidBy || 'receiver',
        deliveryFeePaid: item.deliveryFeePaid || false,
        status: 'held_in_office',
        depositedByDriverName: profile?.name || 'سائق التوصيل',
        depositedAt: serverTimestamp()
      });

      // 2. Update order/return status to held_in_escrow
      const targetCol = isReturn ? 'b2b_return_invoices' : (item._sourceCollection || 'orders');
      const orderRef = doc(db, targetCol, item.id);
      batch.update(orderRef, {
        status: 'held_in_escrow',
        escrowOfficeName: officeName,
        updatedAt: serverTimestamp()
      });

      await batch.commit();
      setStatusMsg({ type: 'success', text: `🏢 تم إيداع الطرد بمكتب الأمانات (${officeName}) بنجاح.` });
    } catch (e: any) {
      setStatusMsg({ type: 'error', text: e.message });
    } finally {
      setLoadingOrderId(null);
      setTimeout(() => setStatusMsg(null), 3000);
    }
  };

  // Release from Escrow
  const handleReleaseFromEscrow = async (escrowId: string, originId: string, isReturn: boolean) => {
    try {
      setLoadingOrderId(escrowId);
      const batch = writeBatch(db);
      const item = escrowParcels.find(p => p.id === escrowId);

      const escRef = doc(db, 'custody_offices', escrowId);
      batch.update(escRef, {
        status: 'released_and_delivered',
        releasedAt: serverTimestamp()
      });

      const targetCol = isReturn ? 'b2b_return_invoices' : (item?._sourceCollection || 'orders');
      const ordRef = doc(db, targetCol, originId);
      batch.update(ordRef, {
        status: 'delivered',
        deliveredAt: serverTimestamp()
      });

      await batch.commit();
      setStatusMsg({ type: 'success', text: '✓ تم استلام الطرد من مكتب الأمانات وتسليمه بنجاح!' });
    } catch (e: any) {
      setStatusMsg({ type: 'error', text: e.message });
    } finally {
      setLoadingOrderId(null);
      setTimeout(() => setStatusMsg(null), 3000);
    }
  };

  // Camera Barcode Scanning Handler
  const handleBarcodeScanned = (scannedCode: string) => {
    setIsScannerOpen(false);
    const clean = scannedCode.trim().toUpperCase();

    // Look up in forward orders
    const matchedOrder = deliveryOrders.find(o => 
      (o.parcelBarcode && o.parcelBarcode.toUpperCase() === clean) ||
      o.id.toUpperCase() === clean ||
      o.id.toUpperCase().includes(clean)
    );

    if (matchedOrder) {
      setScannedResultModal({
        type: 'forward_order',
        item: matchedOrder
      });
      return;
    }

    // Look up in return invoices
    const matchedReturn = returnShipments.find(r => 
      (r.parcelBarcode && r.parcelBarcode.toUpperCase() === clean) ||
      (r.returnInvoiceNumber && r.returnInvoiceNumber.toUpperCase() === clean) ||
      r.id.toUpperCase() === clean
    );

    if (matchedReturn) {
      setScannedResultModal({
        type: 'return_shipment',
        item: matchedReturn
      });
      return;
    }

    setStatusMsg({ type: 'error', text: `لم يتم العثور على أي شحنة مطابقة للرمز (${clean})!` });
    setTimeout(() => setStatusMsg(null), 4000);
  };

  // ==========================================
  // SMART GEOGRAPHIC FILTERING LOGIC
  // ==========================================
  // Extract all distinct zones from orders & merchants
  const availableZones = useMemo(() => {
    const zoneSet = new Set<string>();
    deliveryOrders.forEach(o => {
      const z = o.zone || o.retailerAddress || o.shippingAddress;
      if (z) zoneSet.add(z.trim());
    });
    return Array.from(zoneSet);
  }, [deliveryOrders]);

  // Filter Forward Orders (قيد التوصيل)
  const pendingOrders = useMemo(() => {
    return deliveryOrders.filter(order => {
      const isAssigned = order.deliveryAgentId === profile?.uid;
      const isNotDelivered = order.status !== 'delivered' && order.status !== 'held_in_escrow';
      const matchesSearch = 
        (order.retailerName || '').toLowerCase().includes(searchTerm.toLowerCase()) || 
        order.id.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (order.wholesalerName || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (order.parcelBarcode || '').toLowerCase().includes(searchTerm.toLowerCase());

      const orderZone = order.zone || order.retailerAddress || 'صنعاء';
      const matchesZone = selectedZone === 'الكل' || orderZone.includes(selectedZone.replace('صنعاء - ', '').split(' ')[0]);

      return isAssigned && isNotDelivered && matchesSearch && matchesZone;
    });
  }, [deliveryOrders, profile, searchTerm, selectedZone]);

  // Filter Delivered Orders (تم توصيلها)
  const deliveredOrders = useMemo(() => {
    return deliveryOrders.filter(order => {
      const isAssigned = order.deliveryAgentId === profile?.uid;
      const isDelivered = order.status === 'delivered';
      const matchesSearch = 
        (order.retailerName || '').toLowerCase().includes(searchTerm.toLowerCase()) || 
        order.id.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (order.parcelBarcode || '').toLowerCase().includes(searchTerm.toLowerCase());

      return isAssigned && isDelivered && matchesSearch;
    });
  }, [deliveryOrders, profile, searchTerm]);

  // Filter Picked Up Returns (مرتجعات مستلمة للعودة)
  const activeReturns = useMemo(() => {
    return returnShipments.filter(ret => {
      const isAssigned = ret.deliveryAgentId === profile?.uid;
      const matchesSearch = 
        (ret.targetSupplierName || '').toLowerCase().includes(searchTerm.toLowerCase()) || 
        (ret.senderStoreName || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (ret.returnInvoiceNumber || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (ret.parcelBarcode || '').toLowerCase().includes(searchTerm.toLowerCase());

      return (isAssigned || profile?.role === 'superadmin') && matchesSearch;
    });
  }, [returnShipments, profile, searchTerm]);

  // Unassigned pool orders
  const unassignedOrders = useMemo(() => {
    return deliveryOrders.filter(order => {
      const isUnassigned = !order.deliveryAgentId;
      const isPendingDispatch = order.status === 'pending_dispatch' || order.status === 'dispatched' || order.status === 'shipped';
      return isUnassigned && isPendingDispatch;
    });
  }, [deliveryOrders]);

  // Shops along selected route (Smart Route Merchants List)
  const routeMerchants = useMemo(() => {
    if (selectedZone === 'الكل') return [];
    const shopsMap = new Map<string, { name: string; phone: string; address: string; pendingParcels: number }>();
    pendingOrders.forEach(ord => {
      const name = ord.retailerName || 'محل تجزئة';
      const phone = ord.retailerPhone || 'N/A';
      const address = ord.zone || ord.retailerAddress || selectedZone;
      const existing = shopsMap.get(name);
      if (existing) {
        existing.pendingParcels += 1;
      } else {
        shopsMap.set(name, { name, phone, address, pendingParcels: 1 });
      }
    });
    return Array.from(shopsMap.values());
  }, [pendingOrders, selectedZone]);

  return (
    <div className="space-y-6 text-right" dir="rtl">
      {/* Top Header Panel */}
      <div className="bg-gradient-to-r from-navy-950 via-slate-900 to-navy-950 p-6 rounded-3xl border border-white/10 flex flex-col md:flex-row items-center justify-between gap-4 shadow-xl">
        <div className="flex items-center gap-4">
          <div className="p-4 bg-amber-500/10 text-amber-500 rounded-2xl border border-amber-500/20 shadow-inner">
            <Truck size={36} className="animate-pulse" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 text-[10px] font-mono font-bold bg-amber-500/20 text-amber-300 rounded-full">
                LOGISTICS HUB PRO
              </span>
              <h2 className="text-2xl font-black text-white">محطة اللوجستيات وبوابة عامل التوصيل</h2>
            </div>
            <p className="text-xs text-gray-400 font-bold mt-1">
              إدارة التوصيل الميداني | الفلترة الجغرافية الذكية | تتبع المرتجعات | مكاتب الأمانات | الباركود الموحد
            </p>
          </div>
        </div>

        {/* Camera Scanner Quick Trigger */}
        <div className="flex items-center gap-3">
          <button
            onClick={() => setIsScannerOpen(true)}
            className="px-5 py-3 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-600 hover:to-blue-700 text-white font-black text-xs rounded-2xl shadow-lg shadow-cyan-500/20 flex items-center gap-2 cursor-pointer transition-all active:scale-95 border-none"
          >
            <Camera size={18} />
            مسح باركود الطرد بالكاميرا 📷
          </button>
        </div>
      </div>

      {/* 🔔 Live Incoming Merchant & Customer Order Notifications Alert */}
      {pendingOrders.length > 0 && (
        <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-lg">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center font-black shrink-0 animate-bounce">
              🔔
            </div>
            <div>
              <h4 className="text-sm font-black text-amber-300">
                إشعارات طلبات التجار والعملاء الجاهزة للتوصيل ({pendingOrders.length})
              </h4>
              <p className="text-xs text-slate-300 font-bold">
                يرجى مراجعة الطلبات الواردة أدناه وتأكيد استلامها أو إثبات توصيلها للعميل/التاجر مباشرة.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('pending')}
            className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black rounded-xl text-xs shrink-0 cursor-pointer"
          >
            عرض الطلبات ({pendingOrders.length})
          </button>
        </div>
      )}

      {/* Status Message Banner */}
      {statusMsg && (
        <div className={`p-4 rounded-2xl text-xs font-bold text-center flex items-center justify-center gap-2 ${
          statusMsg.type === 'success' 
            ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' 
            : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
        }`}>
          {statusMsg.type === 'success' ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
          {statusMsg.text}
        </div>
      )}

      {/* The 4 Mandated Navigation Tabs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 bg-navy-950 p-2 rounded-2xl border border-white/5">
        <button 
          onClick={() => setActiveTab('pending')}
          className={`py-3 px-4 rounded-xl font-black text-xs transition-all flex items-center justify-center gap-2 ${
            activeTab === 'pending' 
              ? 'bg-amber-500 text-navy-950 shadow-lg shadow-amber-500/20' 
              : 'text-gray-400 hover:text-white hover:bg-white/5'
          }`}
        >
          <Truck size={16} />
          [بضائع قيد التوصيل] ({pendingOrders.length})
        </button>

        <button 
          onClick={() => setActiveTab('delivered')}
          className={`py-3 px-4 rounded-xl font-black text-xs transition-all flex items-center justify-center gap-2 ${
            activeTab === 'delivered' 
              ? 'bg-emerald-500 text-navy-950 shadow-lg shadow-emerald-500/20' 
              : 'text-gray-400 hover:text-white hover:bg-white/5'
          }`}
        >
          <CheckCircle2 size={16} />
          [بضائع تم توصيلها] ({deliveredOrders.length})
        </button>

        <button 
          onClick={() => setActiveTab('returns')}
          className={`py-3 px-4 rounded-xl font-black text-xs transition-all flex items-center justify-center gap-2 ${
            activeTab === 'returns' 
              ? 'bg-purple-600 text-white shadow-lg shadow-purple-600/20' 
              : 'text-gray-400 hover:text-white hover:bg-white/5'
          }`}
        >
          <RotateCcw size={16} />
          [مرتجعات مستلمة للعودة] ({activeReturns.length})
        </button>

        <button 
          onClick={() => setActiveTab('escrow')}
          className={`py-3 px-4 rounded-xl font-black text-xs transition-all flex items-center justify-center gap-2 ${
            activeTab === 'escrow' 
              ? 'bg-cyan-600 text-white shadow-lg shadow-cyan-600/20' 
              : 'text-gray-400 hover:text-white hover:bg-white/5'
          }`}
        >
          <ShieldCheck size={16} />
          [مكاتب الأمانات] ({escrowParcels.filter(p => p.status === 'held_in_office').length + activeConsignmentCount})
        </button>
      </div>

      {/* Smart Geographic & Route Filtering Toolbar */}
      <div className="bg-navy-900/40 p-4 rounded-2xl border border-white/5 space-y-3">
        <div className="flex flex-col md:flex-row items-center justify-between gap-4">
          
          {/* Search Box */}
          <div className="relative flex-1 w-full">
            <Search className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-500" size={18} />
            <input 
              type="text"
              placeholder="البحث باسم المحل، التاجر، رقم الهاتف، أو باركود الطرد الموحد..."
              className="w-full pr-12 pl-4 py-3 bg-navy-950 border border-white/10 rounded-xl font-bold text-white outline-none focus:ring-2 focus:ring-amber-500/50 text-xs"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>

          {/* Smart Geographic Zone Dropdown */}
          <div className="flex items-center gap-2 w-full md:w-auto">
            <Compass size={18} className="text-amber-500 flex-shrink-0" />
            <span className="text-xs text-gray-400 font-bold whitespace-nowrap">المسار الجغرافي:</span>
            <select
              value={selectedZone}
              onChange={(e) => setSelectedZone(e.target.value)}
              className="bg-navy-950 border border-white/10 rounded-xl px-4 py-3 text-xs font-bold text-amber-300 outline-none focus:border-amber-500 cursor-pointer w-full md:w-64"
            >
              {POPULAR_ZONES.map(z => (
                <option key={z} value={z}>{z}</option>
              ))}
              {availableZones.filter(az => !POPULAR_ZONES.includes(az)).map(az => (
                <option key={az} value={az}>{az}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Route Merchants Awareness Strip (تفادي النسيان) */}
        {selectedZone !== 'الكل' && routeMerchants.length > 0 && (
          <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-xl flex items-center justify-between overflow-x-auto gap-4">
            <div className="flex items-center gap-2">
              <span className="text-[10px] bg-amber-500 text-navy-950 font-black px-2 py-0.5 rounded-full">
                مسار: {selectedZone}
              </span>
              <span className="text-xs font-bold text-gray-300">
                المحلات والتجار الموجودين في هذا المسار لتفادي النسيان ({routeMerchants.length} محلات):
              </span>
            </div>
            <div className="flex items-center gap-2">
              {routeMerchants.map((shop, i) => (
                <div key={i} className="px-2.5 py-1 bg-navy-950 border border-white/10 rounded-lg text-[10px] text-white flex items-center gap-1.5 whitespace-nowrap font-bold">
                  <Building2 size={11} className="text-amber-400" />
                  <span>{shop.name}</span>
                  <span className="font-mono text-amber-400">({shop.pendingParcels} طرد)</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Unassigned Courier Jobs Pool */}
      {activeTab === 'pending' && unassignedOrders.length > 0 && (
        <div className="space-y-4 p-5 bg-amber-500/5 border border-amber-500/15 rounded-3xl">
          <div className="flex items-center justify-between">
            <span className="text-[10px] bg-amber-500/20 text-amber-300 font-mono font-bold px-2.5 py-0.5 rounded-full">
              POOL DISPATCH
            </span>
            <div className="flex items-center gap-2">
              <Zap className="text-amber-500 animate-pulse" size={16} />
              <h3 className="text-xs font-black text-amber-400">📦 شحنات جاهزة بالمستودع متاحة للالتقاط والاستلام:</h3>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {unassignedOrders.map((order) => (
              <div key={order.id} className="p-4 bg-navy-950 border border-white/10 rounded-2xl flex flex-col justify-between gap-3 text-right">
                <div className="flex justify-between items-start gap-4">
                  <div className="text-left font-mono">
                    <p className="text-[10px] text-gray-500">القيمة</p>
                    <p className="text-sm font-black text-brand-primary">{(order.total || 0).toLocaleString()} ر.ي</p>
                  </div>
                  <div className="text-right">
                    <span className="text-[9px] bg-amber-500/10 text-amber-400 font-bold px-2 py-0.5 rounded">
                      جاهز للشحن
                    </span>
                    <h5 className="font-black text-xs text-white mt-1">#{order.id.slice(-6)} | {order.retailerName}</h5>
                    <p className="text-[10px] text-gray-400 mt-0.5">المرسل: {order.wholesalerName || 'المستودع الرئيسي'}</p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={loadingOrderId === order.id}
                  onClick={() => handleClaimOrder(order.id)}
                  className="w-full py-2.5 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 text-navy-950 font-black rounded-xl text-xs transition-all cursor-pointer flex items-center justify-center gap-1.5"
                >
                  {loadingOrderId === order.id ? 'جاري الاستلام...' : <><Power size={14} /> قبول الشحنة وإضافتها لعهدتي 🚚</>}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 1: GOODS IN DELIVERY [بضائع قيد التوصيل] */}
      {/* ========================================================================= */}
      {activeTab === 'pending' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {pendingOrders.length === 0 ? (
            <div className="col-span-2 py-16 text-center space-y-3 bg-navy-900/20 rounded-3xl border border-white/5">
              <Truck size={48} className="mx-auto text-gray-600 animate-pulse" />
              <p className="text-gray-400 font-bold text-xs">لا توجد بضائع قيد التوصيل في هذا المسار حالياً</p>
            </div>
          ) : (
            pendingOrders.map(order => {
              const barcode = order.parcelBarcode || `PKG-${order.id.slice(-6)}`;
              const fee = Number(order.deliveryFee) || 1500;
              const feePaidBy = order.deliveryFeePaidBy || 'receiver';
              const isFeePaid = !!order.deliveryFeePaid;

              return (
                <div 
                  key={order.id}
                  className="bg-navy-900/70 border border-white/10 rounded-3xl p-5 flex flex-col justify-between space-y-4 hover:border-amber-500/30 transition-all shadow-lg"
                >
                  {/* Card Header & Barcode */}
                  <div className="flex items-start justify-between border-b border-white/5 pb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-mono font-bold text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded">
                          {barcode}
                        </span>
                        <span className="text-[9px] bg-blue-500/20 text-blue-300 font-bold px-2 py-0.5 rounded">
                          قيد التوصيل
                        </span>
                      </div>
                      <h4 className="text-sm font-black text-white mt-1.5 flex items-center gap-1.5">
                        <Building2 size={14} className="text-amber-400" />
                        {order.retailerName || 'اسم المحل / التاجر'}
                      </h4>
                    </div>

                    <div className="text-left font-mono">
                      <p className="text-[10px] text-gray-400">إجمالي الطلب</p>
                      <p className="text-base font-black text-brand-primary">{(order.total || 0).toLocaleString()} ر.ي</p>
                    </div>
                  </div>

                  {/* Shipment Details: Location, Contact, Delivery Fee, Fee Payer */}
                  <div className="space-y-2.5 text-xs">
                    {/* Location & Map */}
                    <div className="flex items-center justify-between p-2.5 bg-navy-950/60 rounded-xl border border-white/5">
                      <div className="flex items-center gap-2 text-gray-300">
                        <MapPin size={15} className="text-amber-500" />
                        <span className="font-bold">{order.zone || order.retailerAddress || 'صنعاء - الموقع محدد بالخريطة'}</span>
                      </div>
                      <a
                        href={`https://maps.google.com/?q=${encodeURIComponent(order.retailerAddress || order.zone || 'Sanaa')}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[10px] text-amber-400 hover:text-amber-300 font-bold flex items-center gap-1"
                      >
                        الخريطة <ArrowUpRight size={12} />
                      </a>
                    </div>

                    {/* Phone & Direct WhatsApp Action */}
                    <div className="flex items-center justify-between p-2.5 bg-navy-950/60 rounded-xl border border-white/5">
                      <div className="flex items-center gap-2 text-gray-300">
                        <Phone size={15} className="text-indigo-400" />
                        <span className="font-mono font-bold">{order.retailerPhone || '777000000'}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <a 
                          href={`tel:${order.retailerPhone}`}
                          className="px-2 py-1 bg-indigo-500/20 text-indigo-300 rounded text-[10px] font-bold"
                        >
                          اتصال
                        </a>
                        <a 
                          href={`https://wa.me/${(order.retailerPhone || '').replace(/\D/g, '')}`}
                          target="_blank"
                          rel="noreferrer"
                          className="px-2 py-1 bg-emerald-500/20 text-emerald-300 rounded text-[10px] font-bold flex items-center gap-1"
                        >
                          <MessageCircle size={11} /> واتساب
                        </a>
                      </div>
                    </div>

                    {/* Delivery Fee & Fee Payer Selector */}
                    <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-xl space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5 text-amber-300 font-bold">
                          <DollarSign size={14} />
                          <span>أجرة التوصيل: {fee.toLocaleString()} ر.ي</span>
                        </div>
                        <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded ${
                          isFeePaid ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'
                        }`}>
                          {isFeePaid ? '✓ مدفوعة / مقيدة' : '⚠️ غير مستلمة بعد'}
                        </span>
                      </div>

                      {/* Fee Payer Choice: على المرسل أم المستلم */}
                      <div className="flex items-center justify-between pt-2 border-t border-white/5 text-[11px]">
                        <span className="text-gray-300 font-bold">تحديد على من تُحسب:</span>
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleChangeFeePayer(order.id, 'sender')}
                            className={`px-2.5 py-1 rounded text-[10px] font-bold transition-all ${
                              feePaidBy === 'sender'
                                ? 'bg-amber-500 text-navy-950 font-black'
                                : 'bg-white/5 text-gray-400 hover:text-white'
                            }`}
                          >
                            على المرسل
                          </button>
                          <button
                            type="button"
                            onClick={() => handleChangeFeePayer(order.id, 'receiver')}
                            className={`px-2.5 py-1 rounded text-[10px] font-bold transition-all ${
                              feePaidBy === 'receiver'
                                ? 'bg-amber-500 text-navy-950 font-black'
                                : 'bg-white/5 text-gray-400 hover:text-white'
                            }`}
                          >
                            على المستلم
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Financial Buttons: استلام النقدية أو التقييد على الحساب */}
                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/5">
                    <button
                      type="button"
                      disabled={loadingOrderId === order.id || isFeePaid}
                      onClick={() => handleCollectCash(order)}
                      className="py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
                    >
                      <Wallet size={14} />
                      استلام النقدية 💵
                    </button>

                    <button
                      type="button"
                      disabled={loadingOrderId === order.id || isFeePaid}
                      onClick={() => handleChargeToAccount(order)}
                      className="py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
                    >
                      <CreditCard size={14} />
                      التقييد على الحساب 📝
                    </button>
                  </div>

                  {/* Delivery Confirmation & Escrow Transfer */}
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={loadingOrderId === order.id}
                      onClick={() => handleDeliverOrder(order.id)}
                      className="flex-1 py-3 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 text-navy-950 font-black rounded-xl text-xs transition-all flex items-center justify-center gap-1.5 shadow-lg shadow-amber-500/10 cursor-pointer"
                    >
                      <CheckCircle2 size={16} />
                      تأكيد التسليم الميداني للمحل ✓
                    </button>

                    <button
                      type="button"
                      onClick={() => handleTransferToEscrow(order, false)}
                      title="إيداع الشحنة بمكتب الأمانات"
                      className="px-3.5 py-3 bg-white/5 hover:bg-white/10 text-cyan-300 rounded-xl text-xs font-bold transition-all flex items-center justify-center"
                    >
                      <ShieldCheck size={16} />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: DELIVERED GOODS [بضائع تم توصيلها] */}
      {/* ========================================================================= */}
      {activeTab === 'delivered' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {deliveredOrders.length === 0 ? (
            <div className="col-span-2 py-16 text-center space-y-3 bg-navy-900/20 rounded-3xl border border-white/5">
              <CheckCircle2 size={48} className="mx-auto text-emerald-500 animate-pulse" />
              <p className="text-gray-400 font-bold text-xs">لا توجد شحنات موصلة في الأرشيف حتى الآن</p>
            </div>
          ) : (
            deliveredOrders.map(order => (
              <div 
                key={order.id}
                className="bg-navy-900/60 border border-emerald-500/20 rounded-3xl p-5 flex flex-col justify-between space-y-4"
              >
                <div className="flex items-start justify-between border-b border-white/5 pb-3">
                  <div>
                    <span className="text-[10px] font-mono text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded font-bold">
                      {order.parcelBarcode || `PKG-${order.id.slice(-6)}`}
                    </span>
                    <h4 className="text-sm font-black text-white mt-1.5">
                      {order.retailerName}
                    </h4>
                  </div>
                  <div className="text-left font-mono">
                    <span className="text-[10px] px-2 py-0.5 bg-emerald-500/20 text-emerald-300 font-bold rounded-full">
                      تم التوصيل بنجاح
                    </span>
                    <p className="text-sm font-black text-emerald-400 mt-1">
                      {(order.total || 0).toLocaleString()} ر.ي
                    </p>
                  </div>
                </div>

                <div className="text-xs text-gray-400 space-y-1">
                  <p>الموقع: {order.zone || order.retailerAddress || 'صنعاء'}</p>
                  <p>أجرة التوصيل: {(order.deliveryFee || 1500).toLocaleString()} ر.ي ({order.deliveryFeePaymentMethod === 'cash' ? 'نقدية' : 'على الحساب'})</p>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 3: RETURNS PICKED UP [مرتجعات مستلمة للعودة] */}
      {/* ========================================================================= */}
      {activeTab === 'returns' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {activeReturns.length === 0 ? (
            <div className="col-span-2 py-16 text-center space-y-3 bg-navy-900/20 rounded-3xl border border-white/5">
              <RotateCcw size={48} className="mx-auto text-purple-500 animate-pulse" />
              <p className="text-gray-400 font-bold text-xs">لا توجد طرود مرتجعات قيد النقل للعودة للموردين</p>
            </div>
          ) : (
            activeReturns.map(ret => {
              const fee = Number(ret.deliveryFee) || 1500;
              const isDeliveredToSup = ret.status === 'delivered_to_supplier';

              return (
                <div 
                  key={ret.id}
                  className="bg-navy-900/70 border border-purple-500/20 rounded-3xl p-5 flex flex-col justify-between space-y-4 hover:border-purple-500/40 transition-all shadow-lg"
                >
                  <div className="flex items-start justify-between border-b border-white/5 pb-3">
                    <div>
                      <span className="text-[10px] font-mono font-bold text-purple-400 bg-purple-500/10 px-2 py-0.5 rounded">
                        {ret.parcelBarcode || ret.returnInvoiceNumber}
                      </span>
                      <h4 className="text-sm font-black text-white mt-1.5 flex items-center gap-1.5">
                        <RotateCcw size={14} className="text-purple-400" />
                        إلى مستودع: {ret.targetSupplierName}
                      </h4>
                      <p className="text-[10px] text-gray-400 mt-0.5">
                        مرسل من: {ret.senderStoreName}
                      </p>
                    </div>

                    <div className="text-left font-mono">
                      <span className="text-[10px] px-2 py-0.5 bg-purple-500/20 text-purple-300 font-bold rounded-full">
                        {isDeliveredToSup ? 'تم تسليمها للمورد' : 'قيد النقل للمورد'}
                      </span>
                      <p className="text-sm font-black text-purple-300 mt-1">
                        {(ret.totalAmount || 0).toLocaleString()} ر.ي
                      </p>
                    </div>
                  </div>

                  {/* Return Items Details */}
                  <div className="bg-navy-950/70 p-3 rounded-xl border border-white/5 space-y-1 text-xs">
                    <p className="text-gray-400 font-bold text-[10px]">محتويات طرد المرتجع:</p>
                    {ret.items?.map((it: any, i: number) => (
                      <div key={i} className="flex justify-between text-[11px] text-gray-300">
                        <span>• {it.productName}</span>
                        <span className="font-mono">x{it.quantity}</span>
                      </div>
                    ))}
                  </div>

                  {/* Delivery Fee Controls */}
                  <div className="p-3 bg-purple-500/10 border border-purple-500/20 rounded-xl space-y-2">
                    <div className="flex items-center justify-between text-xs font-bold text-purple-300">
                      <span>أجرة توصيل المرتجع: {fee.toLocaleString()} ر.ي</span>
                      <span className="text-[10px] font-mono">
                        {ret.deliveryFeePaid ? '✓ تم السداد' : 'غير مسددة'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between pt-1 border-t border-white/5 text-[11px]">
                      <span className="text-gray-300 font-bold">تحديد التحمل:</span>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleChangeFeePayer(ret.id, 'sender', true)}
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            ret.deliveryFeePaidBy === 'sender' ? 'bg-purple-600 text-white' : 'bg-white/5 text-gray-400'
                          }`}
                        >
                          على المتجر المرسل
                        </button>
                        <button
                          type="button"
                          onClick={() => handleChangeFeePayer(ret.id, 'receiver', true)}
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            ret.deliveryFeePaidBy === 'receiver' ? 'bg-purple-600 text-white' : 'bg-white/5 text-gray-400'
                          }`}
                        >
                          على المورد المستلم
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/5">
                    <button
                      type="button"
                      disabled={loadingOrderId === ret.id || ret.deliveryFeePaid}
                      onClick={() => handleCollectCash(ret, true)}
                      className="py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1"
                    >
                      استلام نقدية 💵
                    </button>
                    <button
                      type="button"
                      disabled={loadingOrderId === ret.id || ret.deliveryFeePaid}
                      onClick={() => handleChargeToAccount(ret, true)}
                      className="py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1"
                    >
                      تقييد على الحساب 📝
                    </button>
                  </div>

                  {!isDeliveredToSup ? (
                    <button
                      type="button"
                      disabled={loadingOrderId === ret.id}
                      onClick={() => handleDeliverReturn(ret.id)}
                      className="w-full py-2.5 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 text-white font-black rounded-xl text-xs transition-all flex items-center justify-center gap-1.5"
                    >
                      <CheckCircle2 size={14} />
                      تأكيد تسليم المرتجع لمستودع المورد 🏢
                    </button>
                  ) : (
                    <div className="p-2.5 bg-emerald-500/10 border border-emerald-500/20 rounded-xl text-center text-emerald-400 text-xs font-bold">
                      ✓ تم تسليم طرد المرتجع لمستودع المورد بنجاح
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 4: ESCROW / CUSTODY OFFICES [مكاتب الأمانات] */}
      {/* ========================================================================= */}
      {activeTab === 'escrow' && (
        <div className="space-y-6">
          <ConsignmentOfficesPanel
            profile={profile}
            onActiveCountChange={setActiveConsignmentCount}
          />

          {escrowParcels.length > 0 && (
            <div className="space-y-4">
              <div className="p-4 bg-cyan-500/10 border border-cyan-500/20 rounded-2xl flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <ShieldCheck size={22} className="text-cyan-400" />
                  <div>
                    <h4 className="text-sm font-black text-cyan-300">شحنات التوصيل المحولة سابقاً للأمانات</h4>
                    <p className="text-[11px] text-gray-300 font-medium">
                      طرود الطلبات المحولة من المناديب إلى مكاتب الأمانات.
                    </p>
                  </div>
                </div>
                <span className="text-xs font-mono font-bold text-white bg-cyan-500/20 px-3 py-1 rounded-xl">
                  {escrowParcels.filter(p => p.status === 'held_in_office').length} قيد الانتظار
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {escrowParcels.length === 0 ? (
              <div className="col-span-2 py-16 text-center space-y-3 bg-navy-900/20 rounded-3xl border border-white/5">
                <ShieldCheck size={48} className="mx-auto text-cyan-500/40" />
                <p className="text-gray-400 font-bold text-xs">لا توجد طرود مودعة في مكاتب الأمانات حالياً</p>
              </div>
            ) : (
              escrowParcels.map(parcel => (
                <div 
                  key={parcel.id}
                  className="bg-navy-900/70 border border-cyan-500/20 rounded-3xl p-5 flex flex-col justify-between space-y-4"
                >
                  <div className="flex items-start justify-between border-b border-white/5 pb-3">
                    <div>
                      <span className="text-[10px] font-mono text-cyan-400 bg-cyan-500/10 px-2 py-0.5 rounded font-bold">
                        {parcel.parcelBarcode}
                      </span>
                      <h4 className="text-sm font-black text-white mt-1.5 flex items-center gap-1.5">
                        <Building2 size={14} className="text-cyan-400" />
                        {parcel.officeName}
                      </h4>
                      <p className="text-[10px] text-gray-400 mt-0.5">
                        العميل المستلم: {parcel.shopName} ({parcel.phone})
                      </p>
                    </div>

                    <div className="text-left font-mono">
                      <span className={`text-[10px] px-2.5 py-1 rounded-full font-bold ${
                        parcel.status === 'held_in_office' ? 'bg-amber-500/20 text-amber-300' : 'bg-emerald-500/20 text-emerald-300'
                      }`}>
                        {parcel.status === 'held_in_office' ? 'مودع بالأمانات' : 'تم استلامه من المكتب'}
                      </span>
                      <p className="text-sm font-black text-cyan-300 mt-1">
                        {(parcel.totalAmount || 0).toLocaleString()} ر.ي
                      </p>
                    </div>
                  </div>

                  <div className="text-xs text-gray-300 space-y-1">
                    <p>المنطقة: {parcel.zone}</p>
                    <p>أودعت بواسطة: {parcel.depositedByDriverName || 'سائق التوصيل'}</p>
                    <p className="font-bold text-cyan-400">
                      أجرة التوصيل: {(parcel.deliveryFee || 1500).toLocaleString()} ر.ي ({parcel.deliveryFeePaid ? 'مسددة' : 'على الحساب'})
                    </p>
                  </div>

                  {parcel.status === 'held_in_office' && (
                    <button
                      type="button"
                      disabled={loadingOrderId === parcel.id}
                      onClick={() => handleReleaseFromEscrow(parcel.id, parcel.originId, parcel.isReturn)}
                      className="w-full py-2.5 bg-cyan-600 hover:bg-cyan-500 text-white font-black rounded-xl text-xs transition-all flex items-center justify-center gap-1.5"
                    >
                      <Unlock size={14} />
                      تأكيد خروج الطرد وتسليمه النهائي للمحل
                    </button>
                  )}
                </div>
              ))
            )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* CAMERA BARCODE SCANNER MODAL */}
      {/* ========================================================================= */}
      {isScannerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-md">
          <div className="bg-navy-900 border border-white/10 rounded-3xl max-w-lg w-full p-6 space-y-4 text-center">
            <div className="flex justify-between items-center border-b border-white/10 pb-3">
              <h4 className="text-sm font-black text-white flex items-center gap-2">
                <Camera size={18} className="text-cyan-400" />
                مسح باركود الطرد الموحد بالكاميرا
              </h4>
              <button 
                onClick={() => setIsScannerOpen(false)}
                className="text-gray-400 hover:text-white"
              >
                ✕
              </button>
            </div>

            <p className="text-xs text-gray-300">
              وجّه الكاميرا نحو الباركود أو رمز الـ QR الملصق على الطرد لتأكيد الاستلام أو التسليم اللحظي:
            </p>

            <div className="rounded-2xl overflow-hidden border border-white/10 max-h-72">
              <BarcodeScanner 
                onScan={handleBarcodeScanned}
                onClose={() => setIsScannerOpen(false)}
              />
            </div>
          </div>
        </div>
      )}

      {/* SCANNED PARCEL QUICK ACTION MODAL */}
      {scannedResultModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-navy-900 border border-white/10 rounded-3xl max-w-md w-full p-6 space-y-4 text-right" dir="rtl">
            <div className="flex justify-between items-center border-b border-white/10 pb-3">
              <h5 className="text-sm font-black text-white flex items-center gap-2">
                <CheckCircle2 size={18} className="text-emerald-400" />
                تم التعرف على الطرد بنجاح!
              </h5>
              <button onClick={() => setScannedResultModal(null)} className="text-gray-400 hover:text-white">
                ✕
              </button>
            </div>

            <div className="p-4 bg-navy-950 rounded-2xl border border-white/5 space-y-2 text-xs">
              <div className="flex justify-between items-center font-mono">
                <span className="text-gray-400">رمز الباركود:</span>
                <span className="text-amber-400 font-bold">{scannedResultModal.item.parcelBarcode || scannedResultModal.item.id}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-gray-400">اسم المحل:</span>
                <span className="text-white font-bold">{scannedResultModal.item.retailerName || scannedResultModal.item.targetSupplierName}</span>
              </div>
              <div className="flex justify-between items-center font-mono">
                <span className="text-gray-400">المبلغ الإجمالي:</span>
                <span className="text-emerald-400 font-bold">{(scannedResultModal.item.total || scannedResultModal.item.totalAmount || 0).toLocaleString()} ر.ي</span>
              </div>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                onClick={() => {
                  if (scannedResultModal.type === 'forward_order') {
                    handleDeliverOrder(scannedResultModal.item.id);
                  } else {
                    handleDeliverReturn(scannedResultModal.item.id);
                  }
                  setScannedResultModal(null);
                }}
                className="flex-1 py-3 bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-600 text-navy-950 font-black rounded-xl text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-lg"
              >
                <CheckCircle2 size={16} />
                تأكيد التسليم الفوري الآن ✓
              </button>
              <button
                onClick={() => setScannedResultModal(null)}
                className="px-4 py-3 bg-white/5 text-gray-300 rounded-xl text-xs font-bold"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

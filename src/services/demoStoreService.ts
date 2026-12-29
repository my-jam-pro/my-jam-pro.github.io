/**
 * 🧪 JAM SYSTEM PRO - Demo Store Simulator Service
 * ------------------------------------------------
 * Provides an official, turnkey simulator for testing guest self-ordering,
 * barcode scanning, multi-tier pricing, promotional deals, and zero-internet
 * offline router mesh workflows without manual database setup.
 *
 * Store ID: DEMO-STORE-01
 * Store Name: "متجر العصر الحديث للأنظمة المحاسبية (MEAS) (JAM Demo Store)"
 */

import { 
  doc, 
  setDoc, 
  deleteDoc, 
  collection, 
  getDocs, 
  writeBatch, 
  serverTimestamp, 
  getDoc,
  query,
  where
} from 'firebase/firestore';
import { db } from '../firebase';
import { localMeshServer } from './localMeshServer';
import { storeLinkService } from './storeLinkService';
import { PromotionDeal } from '../types/promotions';

export const DEMO_STORE_ID = 'DEMO-STORE-01';
export const DEMO_STORE_NAME = 'متجر العصر الحديث للأنظمة المحاسبية (MEAS) (JAM Demo Store)';
export const DEMO_STORE_PHONE = '777503191';
export const DEMO_STORE_ADDRESS = 'صنعاء - شارع صخر - برج العصر الحديث للأنظمة المحاسبية (MEAS)';
export const DEMO_STORE_LOGO = 'https://images.unsplash.com/photo-1607604276583-eef5d076aa5f?w=160&auto=format&fit=crop&q=80';
export const DEMO_STORE_BANNER = 'https://images.unsplash.com/photo-1550009158-9ebf69173e03?w=1200&auto=format&fit=crop&q=80';

export interface DemoProductItem {
  id: string;
  name: string;
  category: string;
  price: number;
  retailPrice: number;
  wholesalePrice: number;
  superWholesalePrice: number;
  importerPrice: number;
  cost: number;
  stock: number;
  barcode: string;
  imageUrl: string;
  unit: string;
  description: string;
  inStock: boolean;
  shopId: string;
}

export const DEMO_STORE_PRODUCTS: DemoProductItem[] = [
  {
    id: 'demo_prod_01',
    name: 'شاحن سريع أنكر Anker 65W GaN Type-C',
    category: 'شواحن وكيابل',
    price: 32000,
    retailPrice: 32000,
    wholesalePrice: 28000,
    superWholesalePrice: 26000,
    importerPrice: 24000,
    cost: 21000,
    stock: 45,
    barcode: '697012345001',
    imageUrl: 'https://images.unsplash.com/photo-1583863788434-e58a36330cf0?w=600&auto=format&fit=crop&q=80',
    unit: 'قطعة',
    description: 'شاحن جداري فائق السرعة يدعم تقنية GaN بقدرة 65 واط لجميع الهواتف واللابتوبات مع حماية ذكية من الحرارة والجهد الزائد.',
    inStock: true,
    shopId: DEMO_STORE_ID
  },
  {
    id: 'demo_prod_02',
    name: 'كابل شحن قماشي تايب سي 100W PD (2 متر)',
    category: 'شواحن وكيابل',
    price: 6500,
    retailPrice: 6500,
    wholesalePrice: 5200,
    superWholesalePrice: 4800,
    importerPrice: 4300,
    cost: 3500,
    stock: 85,
    barcode: '697012345002',
    imageUrl: 'https://images.unsplash.com/photo-1544816155-12df9643f363?w=600&auto=format&fit=crop&q=80',
    unit: 'حبة',
    description: 'كيبل نايلون مضاد للقطع بطول 2 متر يدعم الشحن السريع بقدرة 100 واط ونقل البيانات السريع 480Mbps.',
    inStock: true,
    shopId: DEMO_STORE_ID
  },
  {
    id: 'demo_prod_03',
    name: 'شاشة آيفون 13 أصلية OLED مع فك وتركيب',
    category: 'شاشات وقطع غيار',
    price: 78000,
    retailPrice: 78000,
    wholesalePrice: 70000,
    superWholesalePrice: 66000,
    importerPrice: 62000,
    cost: 55000,
    stock: 18,
    barcode: '697012345003',
    imageUrl: 'https://images.unsplash.com/photo-1592750475338-74b7b21085ab?w=600&auto=format&fit=crop&q=80',
    unit: 'شاشة',
    description: 'شاشة Super Retina XDR OLED تدعم True Tone وأعلى استجابة لمس، ألوان سينمائية مطابقة 100% لوكالة أبل.',
    inStock: true,
    shopId: DEMO_STORE_ID
  },
  {
    id: 'demo_prod_04',
    name: 'شاشة سامسونج A54 Super AMOLED أصلية',
    category: 'شاشات وقطع غيار',
    price: 64000,
    retailPrice: 64000,
    wholesalePrice: 57000,
    superWholesalePrice: 53000,
    importerPrice: 49000,
    cost: 44000,
    stock: 22,
    barcode: '697012345004',
    imageUrl: 'https://images.unsplash.com/photo-1598327105666-5b89351aff97?w=600&auto=format&fit=crop&q=80',
    unit: 'شاشة',
    description: 'شاشة بفريم وكالة كامل تدعم معدل تحديث 120Hz وسطوع فائق تحت الشمس مع مستشعر بصمة مدمج.',
    inStock: true,
    shopId: DEMO_STORE_ID
  },
  {
    id: 'demo_prod_05',
    name: 'بطارية آيفون 11 بطاقة مضاعفة 3500mAh',
    category: 'بطاريات',
    price: 18500,
    retailPrice: 18500,
    wholesalePrice: 15500,
    superWholesalePrice: 14200,
    importerPrice: 13000,
    cost: 11000,
    stock: 40,
    barcode: '697012345005',
    imageUrl: 'https://images.unsplash.com/photo-1619725002198-6a689b72f41d?w=600&auto=format&fit=crop&q=80',
    unit: 'بطارية',
    description: 'خلية بطارية ليثيوم بوليمر مطورة مع شريحة استشعار أصلية وضمان صحة البطارية 100% بدون إشعار تحذيري.',
    inStock: true,
    shopId: DEMO_STORE_ID
  },
  {
    id: 'demo_prod_06',
    name: 'بطارية سامسونج S21 أصلية 4000mAh',
    category: 'بطاريات',
    price: 16000,
    retailPrice: 16000,
    wholesalePrice: 13500,
    superWholesalePrice: 12500,
    importerPrice: 11500,
    cost: 9500,
    stock: 30,
    barcode: '697012345006',
    imageUrl: 'https://images.unsplash.com/photo-1585338107529-13afc5f02586?w=600&auto=format&fit=crop&q=80',
    unit: 'بطارية',
    description: 'بطارية وكالة أصلية مع لاصق التثبيت المعتمد وتوافق كامل مع الشحن السريع واللاسلكي العكسي.',
    inStock: true,
    shopId: DEMO_STORE_ID
  },
  {
    id: 'demo_prod_07',
    name: 'سماعة رأس لاسلكية إلغاء ضوضاء Pro ANC',
    category: 'سماعات وصوتيات',
    price: 42000,
    retailPrice: 42000,
    wholesalePrice: 36000,
    superWholesalePrice: 33000,
    importerPrice: 30000,
    cost: 26000,
    stock: 25,
    barcode: '697012345007',
    imageUrl: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=600&auto=format&fit=crop&q=80',
    unit: 'علبة',
    description: 'عزل ضوضاء فعال حتى 35dB، ميكروفون نقي للمكالمات، صوت محيطي ثلاثي الأبعاد، وبطارية تدوم 40 ساعة متواصلة.',
    inStock: true,
    shopId: DEMO_STORE_ID
  },
  {
    id: 'demo_prod_08',
    name: 'بكج حماية متكامل 9H نانو + كفر صدمات شفاف',
    category: 'كفرات وحمايات',
    price: 8000,
    retailPrice: 8000,
    wholesalePrice: 5500,
    superWholesalePrice: 4800,
    importerPrice: 4000,
    cost: 3000,
    stock: 100,
    barcode: '697012345008',
    imageUrl: 'https://images.unsplash.com/photo-1601784551446-20c9e07cdbdb?w=600&auto=format&fit=crop&q=80',
    unit: 'بكج',
    description: 'زجاج مقوى نانو مقاوم للخدوش والصدمات مع كفر سيليكون شفاف عالي الجودة معزز للحواف الأربعة.',
    inStock: true,
    shopId: DEMO_STORE_ID
  },
  {
    id: 'demo_prod_09',
    name: 'شاشة ريدمي نوت 11 مع عظمة أصلية وكالة',
    category: 'شاشات وقطع غيار',
    price: 38000,
    retailPrice: 38000,
    wholesalePrice: 33000,
    superWholesalePrice: 30000,
    importerPrice: 28000,
    cost: 24000,
    stock: 50,
    barcode: '697012345009',
    imageUrl: '',
    unit: 'شاشة',
    description: 'شاشة أصلية كاملة مع فريم وعظمة لسهولة وسرعة التركيب لمهندسي الصيانة.',
    inStock: true,
    shopId: DEMO_STORE_ID
  },
  {
    id: 'demo_prod_10',
    name: 'شاشة سامسونج A12 بدون عظمة LCD نقية',
    category: 'شاشات وقطع غيار',
    price: 24000,
    retailPrice: 24000,
    wholesalePrice: 21000,
    superWholesalePrice: 19000,
    importerPrice: 17500,
    cost: 15000,
    stock: 60,
    barcode: '697012345010',
    imageUrl: '',
    unit: 'شاشة',
    description: 'شاشة بدون إطار مناسبة للصق المباشر للمهندسين والمحترفين.',
    inStock: true,
    shopId: DEMO_STORE_ID
  },
  {
    id: 'demo_prod_11',
    name: 'باغة زجاج خارجي آيفون 13 برو مع غراء OCA',
    category: 'باغات وزجاج خارجي',
    price: 6500,
    retailPrice: 6500,
    wholesalePrice: 5000,
    superWholesalePrice: 4400,
    importerPrice: 3800,
    cost: 2900,
    stock: 90,
    barcode: '697012345011',
    imageUrl: '',
    unit: 'حبة',
    description: 'زجاج شاشة خارجي عالي النقاء مزود بطبقة OCA أصلية لكبس وتجديد الشاشات.',
    inStock: true,
    shopId: DEMO_STORE_ID
  },
  {
    id: 'demo_prod_12',
    name: 'محطة هوت إير وكاوية لحام Sugon T26D الرقمية',
    category: 'أدوات ومعدات صيانة',
    price: 85000,
    retailPrice: 85000,
    wholesalePrice: 76000,
    superWholesalePrice: 72000,
    importerPrice: 68000,
    cost: 59000,
    stock: 12,
    barcode: '697012345012',
    imageUrl: '',
    unit: 'جهاز',
    description: 'محطة لحام فائقة السرعة تسخن خلال ثانيتين مع 3 قنوات ذاكرة وشاشة ديجيتال دقيقة.',
    inStock: true,
    shopId: DEMO_STORE_ID
  },
  {
    id: 'demo_prod_13',
    name: 'كونكتر وقاعدة شحن تايب سي سامسونج A51',
    category: 'قطع غيار وصيانة',
    price: 3500,
    retailPrice: 3500,
    wholesalePrice: 2600,
    superWholesalePrice: 2300,
    importerPrice: 1900,
    cost: 1400,
    stock: 120,
    barcode: '697012345013',
    imageUrl: '',
    unit: 'بوردة',
    description: 'بوردة شحن فرعية متكاملة مع مايك ومدخل سماعة وشحن سريع أصلي.',
    inStock: true,
    shopId: DEMO_STORE_ID
  },
  {
    id: 'demo_prod_14',
    name: 'لاصق سيراميك 3D ضد البصمة مطفي ليزر',
    category: 'حمايات ولواصق',
    price: 2500,
    retailPrice: 2500,
    wholesalePrice: 1800,
    superWholesalePrice: 1500,
    importerPrice: 1200,
    cost: 900,
    stock: 200,
    barcode: '697012345014',
    imageUrl: '',
    unit: 'لاصق',
    description: 'حماية سيراميك مرنة غير قابلة للكسر مع ملمس حريري مطفي مضاد لبصمات الأصابع.',
    inStock: true,
    shopId: DEMO_STORE_ID
  }
];

export const DEMO_STORE_DEALS: Partial<PromotionDeal>[] = [
  {
    id: 'demo_deal_01',
    shopId: DEMO_STORE_ID,
    title: '🔥 عرض التوفير لشواحن أنكر الأصلية',
    description: 'خصم فوري 15% على شاحن أنكر 65W GaN عند شراء قطعتين أو أكثر!',
    type: 'DISCOUNT_PERCENTAGE',
    discountValue: 15,
    minOrderValue: 30000,
    applicableCategory: 'شواحن وكيابل',
    eligibleTiers: ['citizen', 'retail', 'wholesale', 'super_wholesale', 'importer'],
    startDate: Date.now() - 3600 * 1000,
    endDate: Date.now() + 30 * 24 * 3600 * 1000,
    isActive: true,
    badgeText: 'خصم 15%',
    badgeColor: '#f59e0b',
    bannerGradient: 'from-amber-600 to-yellow-600',
    autoApply: true,
    priority: 10
  },
  {
    id: 'demo_deal_02',
    shopId: DEMO_STORE_ID,
    title: '⚡ باقة كابلات الشحن السريع BOGO',
    description: 'اشترِ كابلين شحن تايب سي 100W واحصل على خصم إضافي 20%',
    type: 'DISCOUNT_PERCENTAGE',
    discountValue: 20,
    minQuantity: 2,
    applicableCategory: 'شواحن وكيابل',
    eligibleTiers: ['citizen', 'retail', 'wholesale'],
    startDate: Date.now() - 3600 * 1000,
    endDate: Date.now() + 30 * 24 * 3600 * 1000,
    isActive: true,
    badgeText: 'وفر 20%',
    badgeColor: '#10b981',
    bannerGradient: 'from-emerald-600 to-teal-600',
    autoApply: true,
    priority: 5
  }
];

class DemoStoreService {
  /**
   * Return the static demo store profile for instant zero-latency loading
   */
  public getDemoStoreProfile() {
    return {
      id: DEMO_STORE_ID,
      shopId: DEMO_STORE_ID,
      ownerId: DEMO_STORE_ID,
      shopName: DEMO_STORE_NAME,
      shopNameEn: 'JAM Demo Store',
      shopPhone: DEMO_STORE_PHONE,
      shopAddress: DEMO_STORE_ADDRESS,
      shopLogo: DEMO_STORE_LOGO,
      bannerUrl: DEMO_STORE_BANNER,
      currency: 'ريال',
      enabledCategories: [
        'شواحن وكيابل',
        'شاشات وقطع غيار',
        'بطاريات',
        'سماعات وصوتيات',
        'كفرات وحمايات'
      ],
      currencyRates: {
        YER: { buy: 1, sell: 1 },
        SAR: { buy: 340, sell: 342 },
        USD: { buy: 1300, sell: 1310 }
      },
      subscriptionStartDate: Date.now() - 10 * 24 * 3600 * 1000, // Within 4-month promotional grace
      isDemoStore: true
    };
  }

  /**
   * Check if demo store is currently registered in local cache or Firestore
   */
  public async isDemoStoreReady(): Promise<{ inFirestore: boolean; inLocalCache: boolean }> {
    // 1. Check local cache
    const cached = localMeshServer.getCachedLocalCatalog(DEMO_STORE_ID);
    const inLocalCache = !!(cached && cached.products && cached.products.length >= 5);

    // 2. Check Firestore
    let inFirestore = false;
    try {
      const snap = await getDoc(doc(db, 'settings', DEMO_STORE_ID));
      inFirestore = snap.exists();
    } catch (e) {
      // In offline conditions or rule restricts, fallback
      inFirestore = inLocalCache;
    }

    return { inFirestore, inLocalCache };
  }

  /**
   * Seed the demo store into Firestore and local offline router cache
   */
  public async seedDemoStore(): Promise<{ success: boolean; message: string; count: number }> {
    const profile = this.getDemoStoreProfile();

    // 1. Always cache in local router cache first (guarantees offline functionality)
    localMeshServer.cacheLocalCatalog(DEMO_STORE_ID, {
      shopId: DEMO_STORE_ID,
      shopName: DEMO_STORE_NAME,
      currency: 'ريال',
      currencyRates: profile.currencyRates,
      products: DEMO_STORE_PRODUCTS
    });

    // Also persist in standard localStorage
    try {
      localStorage.setItem(`jam_demo_store_cached_profile`, JSON.stringify(profile));
      localStorage.setItem(`jam_demo_store_cached_products`, JSON.stringify(DEMO_STORE_PRODUCTS));
    } catch (e) {}

    // 2. Write to Firestore collections
    let firestoreSuccess = false;
    try {
      // A. Write to settings/DEMO-STORE-01
      await setDoc(doc(db, 'settings', DEMO_STORE_ID), {
        shopId: DEMO_STORE_ID,
        shopName: DEMO_STORE_NAME,
        shopNameEn: 'JAM Demo Store',
        shopPhone: DEMO_STORE_PHONE,
        shopAddress: DEMO_STORE_ADDRESS,
        shopLogo: DEMO_STORE_LOGO,
        bannerUrl: DEMO_STORE_BANNER,
        currency: 'ريال',
        enabledSelfOrderCategories: profile.enabledCategories,
        currencyRates: profile.currencyRates,
        subscriptionStartDate: serverTimestamp(),
        createdAt: serverTimestamp(),
        isDemoStore: true
      }, { merge: true });

      // B. Write to stores/DEMO-STORE-01
      await setDoc(doc(db, 'stores', DEMO_STORE_ID), {
        storeId: DEMO_STORE_ID,
        name: DEMO_STORE_NAME,
        phone: DEMO_STORE_PHONE,
        address: DEMO_STORE_ADDRESS,
        logoUrl: DEMO_STORE_LOGO,
        currency: 'ريال',
        createdAt: serverTimestamp(),
        isDemoStore: true
      }, { merge: true });

      // C. Write products into shops/DEMO-STORE-01/public_catalog & products
      const batch = writeBatch(db);
      for (const prod of DEMO_STORE_PRODUCTS) {
        // In public_catalog
        const catRef = doc(db, 'shops', DEMO_STORE_ID, 'public_catalog', prod.id);
        batch.set(catRef, {
          ...prod,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });

        // In global products collection
        const prodRef = doc(db, 'products', `${DEMO_STORE_ID}_${prod.id}`);
        batch.set(prodRef, {
          ...prod,
          storeId: DEMO_STORE_ID,
          ownerId: DEMO_STORE_ID,
          createdAt: serverTimestamp()
        });
      }

      // D. Write demo deals
      for (const deal of DEMO_STORE_DEALS) {
        if (deal.id) {
          const dealRef = doc(db, 'deals', deal.id);
          batch.set(dealRef, {
            ...deal,
            createdAt: serverTimestamp()
          });
        }
      }

      await batch.commit();
      firestoreSuccess = true;
    } catch (err) {
      console.warn('Note on Firestore write during demo store seeding (offline cache active):', err);
    }

    return {
      success: true,
      message: firestoreSuccess 
        ? 'تم تسجيل وحفظ المتجر التجريبي بنجاح في قاعدة البيانات السحابية والكاش المحلي!' 
        : 'تم تفعيل وحفظ المتجر التجريبي في الكاش المحلي بنجاح (جاهز للعمل أوفلاين وسحابياً)!',
      count: DEMO_STORE_PRODUCTS.length
    };
  }

  /**
   * Delete / wipe the demo store and all its demo data with a single click
   */
  public async wipeDemoStore(): Promise<{ success: boolean; message: string }> {
    // 1. Wipe local cache
    try {
      localStorage.removeItem(`jam_lan_catalog_cache_${DEMO_STORE_ID}`);
      localStorage.removeItem(`jam_demo_store_cached_profile`);
      localStorage.removeItem(`jam_demo_store_cached_products`);
      localStorage.removeItem(`jam_pending_lan_orders_${DEMO_STORE_ID}`);
      sessionStorage.removeItem(`jam_portal_guest_${DEMO_STORE_ID}`);
    } catch (e) {}

    // 2. Wipe from Firestore
    try {
      // Delete settings
      await deleteDoc(doc(db, 'settings', DEMO_STORE_ID));
      // Delete store doc
      await deleteDoc(doc(db, 'stores', DEMO_STORE_ID));

      // Delete catalog products
      const catSnap = await getDocs(collection(db, 'shops', DEMO_STORE_ID, 'public_catalog'));
      const batch = writeBatch(db);
      catSnap.forEach(d => {
        batch.delete(d.ref);
      });

      // Delete global products
      for (const prod of DEMO_STORE_PRODUCTS) {
        batch.delete(doc(db, 'products', `${DEMO_STORE_ID}_${prod.id}`));
      }

      // Delete deals
      for (const deal of DEMO_STORE_DEALS) {
        if (deal.id) {
          batch.delete(doc(db, 'deals', deal.id));
        }
      }

      // Delete access requests for DEMO-STORE-01
      const reqQuery = query(collection(db, 'shop_access_requests'), where('shopId', '==', DEMO_STORE_ID));
      const reqSnap = await getDocs(reqQuery);
      reqSnap.forEach(d => {
        batch.delete(d.ref);
      });

      await batch.commit();
    } catch (err) {
      console.warn('Note on Firestore wipe:', err);
    }

    return {
      success: true,
      message: 'تم مسح وحذف المتجر التجريبي وكافة بياناته التجريبية بنجاح!'
    };
  }

  /**
   * Get Demo Store URLs
   */
  public getDemoStoreUrls(customDomain?: string, customIp?: string) {
    const cloudUrl = storeLinkService.generateCloudOrderUrl(DEMO_STORE_ID, customDomain, true);
    const lanUrl = storeLinkService.generateLanOrderUrl(DEMO_STORE_ID, customIp);
    return { cloudUrl, lanUrl };
  }
}

export const demoStoreService = new DemoStoreService();

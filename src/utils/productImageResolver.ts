/**
 * 🧠 JAM System Pro - Smart Product Image & Asset Resolver
 * محرك المطابقة الذكي التلقائي لأسماء المنتجات وقطع الغيار
 * 100% Offline • 0ms Latency • Instant Vector Fallback
 */

import { 
  PRODUCT_PLACEHOLDER_DEFINITIONS, 
  getPlaceholderDataUri, 
  PlaceholderMeta 
} from '../constants/productPlaceholders';

/**
 * Normalizes Arabic & English text for resilient keyword matching
 */
export function normalizeProductText(text?: string): string {
  if (!text) return '';
  return text
    .toLowerCase()
    // Remove Arabic diacritics (Tashkeel)
    .replace(/[\u064B-\u065F\u0670]/g, '')
    // Normalize Alef variations
    .replace(/[إأآا]/g, 'ا')
    // Normalize Teh Marbuta and Heh
    .replace(/ة/g, 'ه')
    // Normalize Yeh variations
    .replace(/[ىي]/g, 'ي')
    // Remove Tatweel / Kashida
    .replace(/ـ/g, '')
    // Remove special punctuation
    .replace(/[-_./,+*&^%$#@!()[\]{}|]/g, ' ')
    // Squeeze multiple spaces
    .replace(/\s+/g, ' ')
    .trim();
}

export interface ResolvedImageResult {
  url: string;
  isPlaceholder: boolean;
  key: string;
  label: string;
  badge: string;
}

/**
 * Determines the most accurate placeholder key given a product's name and category
 */
export function matchPlaceholderKey(name?: string, category?: string): string {
  const normName = normalizeProductText(name);
  const normCat = normalizeProductText(category);
  const combined = `${normName} ${normCat}`;

  // 1. الشاشات وقطع الغيار
  const hasScreen = combined.includes('شاشه') || combined.includes('شاشات') || combined.includes('lcd') || combined.includes('oled') || combined.includes('اموليد') || combined.includes('ديسبلاي');
  
  if (hasScreen) {
    if (combined.includes('عظمه') || combined.includes('فريم') || combined.includes('اطار') || combined.includes('شاسيه') || combined.includes('مع فريم') || combined.includes('with frame')) {
      return 'spare_parts_lcd_frame';
    }
    if (combined.includes('بدون عظمه') || combined.includes('بدون فريم') || combined.includes('بدون اطار') || combined.includes('no frame') || combined.includes('without frame')) {
      return 'spare_parts_lcd_no_frame';
    }
    return 'spare_parts_lcd_frame'; // Default screen
  }

  // باغات وزجاج خارجي
  if (combined.includes('باغه') || combined.includes('باغات') || combined.includes('زجاج خارجي') || combined.includes('زجاج شاشه') || combined.includes('oca') || combined.includes('outer glass')) {
    return 'spare_parts_outer_glass';
  }

  // بطاريات داخلية
  if (combined.includes('بطاريه') || combined.includes('بطاريات') || combined.includes('battery') || (combined.includes('mah') && !combined.includes('باور بانك'))) {
    return 'spare_parts_battery_internal';
  }

  // كونكترات وقواعد شحن
  if (combined.includes('كونكتر') || combined.includes('كونكتور') || combined.includes('قاعده شحن') || combined.includes('مدخل شحن') || combined.includes('منفذ شحن') || combined.includes('بورده شحن') || combined.includes('فلاته شحن') || combined.includes('sub board') || combined.includes('charging port')) {
    return 'spare_parts_charging_connector';
  }

  // آيسيات وفلاتات باور
  if (combined.includes('ايسي') || combined.includes('ايسيات') || combined.includes('ic ') || combined.includes('power ic') || combined.includes('فلاته باور') || combined.includes('فلاته بصمه') || combined.includes('فلاته تشغيل') || combined.includes('فلاته') || combined.includes('flex cable')) {
    return 'spare_parts_ic_flex';
  }

  // بوردات وخرائط هواتف
  if (combined.includes('ماذربورد') || combined.includes('ماذر بورد') || combined.includes('لوحه ام') || combined.includes('خريطه') || combined.includes('خرائط') || combined.includes('بورده هاتف') || combined.includes('motherboard') || combined.includes('logic board')) {
    return 'spare_parts_motherboard';
  }

  // أزرار ومدخل شريحة
  if (combined.includes('بيت شريحه') || combined.includes('درج شريحه') || combined.includes('مدخل شريحه') || combined.includes('ازرار') || combined.includes('زرار') || combined.includes('مفتاح باور') || combined.includes('sim tray') || combined.includes('sim card tray')) {
    return 'spare_parts_sim_buttons';
  }

  // 2. أدوات ومعدات مهندسي الصيانة
  if (combined.includes('كاويه') || combined.includes('هوت اير') || combined.includes('محطه لحام') || combined.includes('لحام') || combined.includes('سولدر') || combined.includes('soldering') || combined.includes('hot air')) {
    return 'tools_soldering';
  }

  if (combined.includes('مفك') || combined.includes('مفكات') || combined.includes('بنسه') || combined.includes('ملقاط') || combined.includes('مشرط') || combined.includes('طقم صيانه') || combined.includes('تويزر') || combined.includes('tweezers') || combined.includes('screwdriver')) {
    return 'tools_precision';
  }

  if (combined.includes('ميكروسكوب') || combined.includes('مجهر') || combined.includes('باور سبلاي') || combined.includes('افوميتر') || combined.includes('ملتيميتر') || combined.includes('فاحص') || combined.includes('تستر') || combined.includes('tester') || combined.includes('microscope') || combined.includes('power supply')) {
    return 'tools_tester';
  }

  if (combined.includes('شبلونه') || combined.includes('شبلونات') || combined.includes('فلكس') || combined.includes('قصدير') || combined.includes('معجون قصدير') || combined.includes('bga stencil') || combined.includes('flux')) {
    return 'tools_flux_stencil';
  }

  // 3. كابلات وتوصيلات
  if (combined.includes('كابل') || combined.includes('كيبل') || combined.includes('سلك شحن') || combined.includes('cable') || combined.includes('cord')) {
    if ((combined.includes('تايب سي') || combined.includes('type c') || combined.includes('type-c')) && (combined.includes('c to c') || combined.includes('تايب سي الي تايب سي') || combined.includes('pd'))) {
      return 'cables_typec_c';
    }
    if (combined.includes('تايب سي') || combined.includes('type c') || combined.includes('type-c')) {
      return 'cables_typec_usb';
    }
    if (combined.includes('لايتنينج') || combined.includes('lightning') || combined.includes('ايفون') || combined.includes('مايكرو') || combined.includes('micro')) {
      return 'cables_lightning_micro';
    }
    return 'cables_typec_usb';
  }

  if (combined.includes('otg') || combined.includes('تحويله') || combined.includes('محول') || combined.includes('وصله') || combined.includes('كونفرتر') || combined.includes('converter') || combined.includes('adapter')) {
    return 'cables_otg_adapters';
  }

  // 4. اللواصق والحمايات
  if (combined.includes('لاصق') || combined.includes('لزقه') || combined.includes('حمايه شاشه') || combined.includes('سكرين بروتكتور') || combined.includes('protector') || combined.includes('شاشه حمايه')) {
    if (combined.includes('مطفي') || combined.includes('مات') || combined.includes('ضد البصمه') || combined.includes('ليزر') || combined.includes('matte')) {
      return 'protector_matte';
    }
    if (combined.includes('نانو') || combined.includes('حراري') || combined.includes('هيدروجيل') || combined.includes('hydrogel') || combined.includes('thermal')) {
      return 'protector_hydrogel';
    }
    if (combined.includes('سيراميك') || combined.includes('3d') || combined.includes('5d') || combined.includes('9d') || combined.includes('11d') || combined.includes('ceramic')) {
      return 'protector_ceramic_3d';
    }
    return 'protector_glass';
  }

  if (combined.includes('عدسه') || combined.includes('حمايه كاميرا') || combined.includes('كاميرا خلفيه') || combined.includes('camera lens')) {
    return 'protector_camera_lens';
  }

  // 5. الصوتيات والسماعات
  if (combined.includes('ايربودز') || combined.includes('airpods') || combined.includes('tws') || combined.includes('earbuds') || combined.includes('سماعه بلوتوث') || combined.includes('سماعات بلوتوث')) {
    return 'audio_tws_earbuds';
  }

  if (combined.includes('سماعه راس') || combined.includes('محيطيه') || combined.includes('headphones') || combined.includes('headset')) {
    return 'audio_headphones';
  }

  if (combined.includes('سماعه رقبه') || combined.includes('عنقيه') || combined.includes('سماعه سلكيه') || combined.includes('neckband') || combined.includes('earphones')) {
    return 'audio_neckband';
  }

  if (combined.includes('سبيكر') || combined.includes('مكبر صوت') || combined.includes('صب') || combined.includes('speaker') || combined.includes('صوتيه')) {
    return 'audio_speaker_mp3';
  }

  // 6. الشواحن وبنوك الطاقة
  if (combined.includes('باور بانك') || combined.includes('باوربانك') || combined.includes('بنك طاقه') || combined.includes('بطاريه متنقله') || combined.includes('power bank') || combined.includes('powerbank')) {
    return 'power_powerbank';
  }

  if (combined.includes('شاحن سياره') || combined.includes('ولاعه') || combined.includes('car charger')) {
    return 'power_car_charger';
  }

  if (combined.includes('لاسلكي') || combined.includes('وايرلس') || combined.includes('ماج سيف') || combined.includes('magsafe') || combined.includes('wireless charger')) {
    return 'power_wireless';
  }

  if (combined.includes('شاحن') || combined.includes('راس شاحن') || combined.includes('شاحن جداري') || combined.includes('charger') || combined.includes('شواحن')) {
    return 'power_wall_charger';
  }

  // 7. الهواتف والأجهزة الذكية وملحقاتها
  if (combined.includes('ايفون') || combined.includes('آيفون') || combined.includes('iphone') || combined.includes('apple')) {
    return 'phone_iphone';
  }

  if (combined.includes('سامسونج') || combined.includes('جالاكسي') || combined.includes('samsung') || combined.includes('galaxy')) {
    return 'phone_samsung';
  }

  if (combined.includes('شاومي') || combined.includes('ريدمي') || combined.includes('تكنو') || combined.includes('انفينكس') || combined.includes('هواوي') || combined.includes('xiaomi') || combined.includes('redmi') || combined.includes('tecno') || combined.includes('infinix') || combined.includes('vivo') || combined.includes('oppo')) {
    return 'phone_xiaomi_other';
  }

  if (combined.includes('كفر') || combined.includes('جراب') || combined.includes('بيت هاتف') || combined.includes('حافظه') || combined.includes('case') || combined.includes('cover')) {
    return 'accessories_case_cover';
  }

  if (combined.includes('ستاند') || combined.includes('ماسك') || combined.includes('حامل هاتف') || combined.includes('مغناطيس') || combined.includes('holder') || combined.includes('mount') || combined.includes('grip')) {
    return 'accessories_holder_mount';
  }

  if (combined.includes('ساعه ذكيه') || combined.includes('سمارت ووتش') || combined.includes('رينج لايت') || combined.includes('smartwatch') || combined.includes('smart watch') || combined.includes('ring light')) {
    return 'accessories_watch_smart';
  }

  // Broad Category Fallbacks
  if (normCat.includes('شاش') || normCat.includes('قطع') || normCat.includes('صيان') || normCat.includes('spare')) {
    return 'general_phone_parts';
  }

  return 'general_electronics';
}

/**
 * Resolves a product image: returns the real imageUrl if present and non-empty,
 * otherwise immediately returns the smart offline SVG Data URI matching the product name/category.
 */
export function resolveProductImage(
  name?: string, 
  category?: string, 
  imageUrl?: string | null
): ResolvedImageResult {
  // If a valid custom image URL exists and isn't empty, use it
  if (imageUrl && typeof imageUrl === 'string' && imageUrl.trim().length > 5 && !imageUrl.includes('placeholder')) {
    const key = matchPlaceholderKey(name, category);
    const meta = PRODUCT_PLACEHOLDER_DEFINITIONS[key] || PRODUCT_PLACEHOLDER_DEFINITIONS['general_electronics'];
    return {
      url: imageUrl.trim(),
      isPlaceholder: false,
      key,
      label: meta.categoryAr,
      badge: meta.badge
    };
  }

  // Generate zero-latency offline smart placeholder
  const key = matchPlaceholderKey(name, category);
  const meta = PRODUCT_PLACEHOLDER_DEFINITIONS[key] || PRODUCT_PLACEHOLDER_DEFINITIONS['general_electronics'];
  const svgDataUri = getPlaceholderDataUri(key);

  return {
    url: svgDataUri,
    isPlaceholder: true,
    key,
    label: meta.categoryAr,
    badge: meta.badge
  };
}

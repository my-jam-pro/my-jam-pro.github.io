/**
 * 🎨 JAM System Pro - Local Built-in Smart Product Assets Engine
 * قاموس الأصول الافتراضية الذكية للمنتجات وقطع الغيار والصيانة والملحقات
 * 100% Offline • Zero Latency (0ms) • Crisp Vector SVGs • No Network Requests
 */

export interface PlaceholderMeta {
  key: string;
  categoryEn: string;
  categoryAr: string;
  badge: string;
  gradientFrom: string;
  gradientTo: string;
  accentColor: string;
  iconType: string;
}

export const PRODUCT_PLACEHOLDER_DEFINITIONS: Record<string, PlaceholderMeta> = {
  // 1. الشاشات وقطع الغيار
  spare_parts_lcd_frame: {
    key: 'spare_parts_lcd_frame',
    categoryEn: 'LCD with Frame',
    categoryAr: 'شاشة مع عظمة / إطار',
    badge: 'شاشة مع إطار',
    gradientFrom: '#0f172a',
    gradientTo: '#1e293b',
    accentColor: '#38bdf8',
    iconType: 'lcd_frame'
  },
  spare_parts_lcd_no_frame: {
    key: 'spare_parts_lcd_no_frame',
    categoryEn: 'LCD without Frame',
    categoryAr: 'شاشة بدون عظمة',
    badge: 'شاشة بدون إطار',
    gradientFrom: '#020617',
    gradientTo: '#1e1b4b',
    accentColor: '#818cf8',
    iconType: 'lcd_no_frame'
  },
  spare_parts_outer_glass: {
    key: 'spare_parts_outer_glass',
    categoryEn: 'Outer Glass / OCA',
    categoryAr: 'زجاج شاشة خارجي / باغة',
    badge: 'باغة خارجية',
    gradientFrom: '#042f2e',
    gradientTo: '#111827',
    accentColor: '#2dd4bf',
    iconType: 'outer_glass'
  },
  spare_parts_battery_internal: {
    key: 'spare_parts_battery_internal',
    categoryEn: 'Internal Battery',
    categoryAr: 'بطارية هاتف داخلية',
    badge: 'بطارية داخلية',
    gradientFrom: '#052e16',
    gradientTo: '#0f172a',
    accentColor: '#4ade80',
    iconType: 'battery'
  },
  spare_parts_charging_connector: {
    key: 'spare_parts_charging_connector',
    categoryEn: 'Charging Port & Board',
    categoryAr: 'كونكتر وقاعدة شحن',
    badge: 'كونكتر شحن',
    gradientFrom: '#1e1b4b',
    gradientTo: '#0f172a',
    accentColor: '#c084fc',
    iconType: 'connector'
  },
  spare_parts_ic_flex: {
    key: 'spare_parts_ic_flex',
    categoryEn: 'Power IC & Flex Cables',
    categoryAr: 'آيسيات وفلاتات تشغيل',
    badge: 'آيسي / فلاتة',
    gradientFrom: '#1c1917',
    gradientTo: '#292524',
    accentColor: '#fb923c',
    iconType: 'ic_chip'
  },
  spare_parts_motherboard: {
    key: 'spare_parts_motherboard',
    categoryEn: 'Motherboard / Logic Board',
    categoryAr: 'بوردة وخريطة هاتف',
    badge: 'بوردة رئيسية',
    gradientFrom: '#022c22',
    gradientTo: '#0f172a',
    accentColor: '#34d399',
    iconType: 'motherboard'
  },
  spare_parts_sim_buttons: {
    key: 'spare_parts_sim_buttons',
    categoryEn: 'SIM Tray & Power Buttons',
    categoryAr: 'أزرار ومدخل شريحة',
    badge: 'أزرار ودرج شريحة',
    gradientFrom: '#18181b',
    gradientTo: '#27272a',
    accentColor: '#a1a1aa',
    iconType: 'sim_tray'
  },

  // 2. أدوات ومعدات مهندسي الصيانة
  tools_soldering: {
    key: 'tools_soldering',
    categoryEn: 'Soldering & Hot Air Station',
    categoryAr: 'كاوية لحام ومحطة هوت إير',
    badge: 'كاوية وهوت إير',
    gradientFrom: '#450a0a',
    gradientTo: '#1c1917',
    accentColor: '#f87171',
    iconType: 'soldering'
  },
  tools_precision: {
    key: 'tools_precision',
    categoryEn: 'Precision Tools & Tweezers',
    categoryAr: 'مفكات دقيقة وبنسات صيانة',
    badge: 'مفكات وملقاط دقيق',
    gradientFrom: '#172554',
    gradientTo: '#0f172a',
    accentColor: '#60a5fa',
    iconType: 'precision_tools'
  },
  tools_tester: {
    key: 'tools_tester',
    categoryEn: 'Microscopes & Multimeter',
    categoryAr: 'أجهزة فحص وباور سبلاي وميكروسكوب',
    badge: 'ميكروسكوب وفحص',
    gradientFrom: '#1e1b4b',
    gradientTo: '#172554',
    accentColor: '#38bdf8',
    iconType: 'tester_scope'
  },
  tools_flux_stencil: {
    key: 'tools_flux_stencil',
    categoryEn: 'BGA Stencils, Flux & Solder',
    categoryAr: 'قوالب شبلونات وفلكس وقصدير',
    badge: 'شبلونات وفلكس',
    gradientFrom: '#2e1065',
    gradientTo: '#1e1b4b',
    accentColor: '#e879f9',
    iconType: 'stencil_flux'
  },

  // 3. كابلات وتوصيلات الشحن
  cables_typec_usb: {
    key: 'cables_typec_usb',
    categoryEn: 'Type-C to USB Cable',
    categoryAr: 'كابل تايب سي إلى يو إس بي',
    badge: 'كابل Type-C',
    gradientFrom: '#0c4a6e',
    gradientTo: '#0f172a',
    accentColor: '#0284c7',
    iconType: 'cable_typec'
  },
  cables_typec_c: {
    key: 'cables_typec_c',
    categoryEn: 'Type-C to Type-C Cable',
    categoryAr: 'كابل تايب سي إلى تايب سي PD',
    badge: 'كابل Type-C PD',
    gradientFrom: '#0369a1',
    gradientTo: '#0c4a6e',
    accentColor: '#38bdf8',
    iconType: 'cable_typec_c'
  },
  cables_lightning_micro: {
    key: 'cables_lightning_micro',
    categoryEn: 'Lightning & Micro-USB',
    categoryAr: 'كابلات لايتنينج ومايكرو يو إس بي',
    badge: 'كابل Lightning',
    gradientFrom: '#312e81',
    gradientTo: '#0f172a',
    accentColor: '#a5b4fc',
    iconType: 'cable_lightning'
  },
  cables_otg_adapters: {
    key: 'cables_otg_adapters',
    categoryEn: 'OTG & Fast Converters',
    categoryAr: 'محولات وتوصيلات OTG سريعة',
    badge: 'محول OTG',
    gradientFrom: '#1f2937',
    gradientTo: '#111827',
    accentColor: '#facc15',
    iconType: 'adapter_otg'
  },

  // 4. اللواصق والحمايات
  protector_glass: {
    key: 'protector_glass',
    categoryEn: 'Clear Glass Screen Protector',
    categoryAr: 'لاصق شاشة زجاجي شفاف',
    badge: 'لاصق زجاجي',
    gradientFrom: '#0f172a',
    gradientTo: '#1e293b',
    accentColor: '#7dd3fc',
    iconType: 'protector_glass'
  },
  protector_matte: {
    key: 'protector_matte',
    categoryEn: 'Matte / Laser Anti-Fingerprint',
    categoryAr: 'لاصق ليزر ومطفي ضد البصمة',
    badge: 'لاصق مطفي ليزر',
    gradientFrom: '#18181b',
    gradientTo: '#09090b',
    accentColor: '#d4d4d8',
    iconType: 'protector_matte'
  },
  protector_hydrogel: {
    key: 'protector_hydrogel',
    categoryEn: 'Hydrogel / Thermal Protector',
    categoryAr: 'لاصق حراري ونانو هيدروجيل',
    badge: 'لاصق نانو حراري',
    gradientFrom: '#042f2e',
    gradientTo: '#064e3b',
    accentColor: '#34d399',
    iconType: 'protector_hydrogel'
  },
  protector_ceramic_3d: {
    key: 'protector_ceramic_3d',
    categoryEn: '3D Full Ceramic Protector',
    categoryAr: 'لاصق 3D سيراميك حماية كاملة',
    badge: 'سيراميك 3D',
    gradientFrom: '#1e1b4b',
    gradientTo: '#312e81',
    accentColor: '#c084fc',
    iconType: 'protector_ceramic'
  },
  protector_camera_lens: {
    key: 'protector_camera_lens',
    categoryEn: 'Camera Lens Protector',
    categoryAr: 'حماية عدسات الكاميرا الخلفية',
    badge: 'حماية كاميرا',
    gradientFrom: '#0f172a',
    gradientTo: '#1e1b4b',
    accentColor: '#f43f5e',
    iconType: 'camera_lens'
  },

  // 5. الصوتيات والسماعات
  audio_tws_earbuds: {
    key: 'audio_tws_earbuds',
    categoryEn: 'TWS Wireless Earbuds',
    categoryAr: 'سماعات ايربودز وبلوتوث TWS',
    badge: 'سماعات TWS',
    gradientFrom: '#020617',
    gradientTo: '#1e293b',
    accentColor: '#38bdf8',
    iconType: 'earbuds_tws'
  },
  audio_headphones: {
    key: 'audio_headphones',
    categoryEn: 'Over-Ear Headphones',
    categoryAr: 'سماعات رأس محيطية وكبيرة',
    badge: 'سماعة رأس',
    gradientFrom: '#172554',
    gradientTo: '#1e1b4b',
    accentColor: '#60a5fa',
    iconType: 'headphones'
  },
  audio_neckband: {
    key: 'audio_neckband',
    categoryEn: 'Neckband Earphones',
    categoryAr: 'سماعات رياضية وعنقية',
    badge: 'سماعة رقبة',
    gradientFrom: '#1e293b',
    gradientTo: '#0f172a',
    accentColor: '#a78bfa',
    iconType: 'neckband'
  },
  audio_speaker_mp3: {
    key: 'audio_speaker_mp3',
    categoryEn: 'Bluetooth Speakers',
    categoryAr: 'مكبرات صوت وسبيكرات بلوتوث',
    badge: 'سبيكر بلوتوث',
    gradientFrom: '#3b0764',
    gradientTo: '#1e1b4b',
    accentColor: '#d946ef',
    iconType: 'speaker'
  },

  // 6. الشواحن وبنوك الطاقة
  power_wall_charger: {
    key: 'power_wall_charger',
    categoryEn: 'Fast Wall Charger PD/QC',
    categoryAr: 'رؤوس شواحن جدارية سريعة',
    badge: 'شاحن جداري PD',
    gradientFrom: '#1e293b',
    gradientTo: '#0f172a',
    accentColor: '#f59e0b',
    iconType: 'wall_charger'
  },
  power_powerbank: {
    key: 'power_powerbank',
    categoryEn: 'Power Bank',
    categoryAr: 'بنوك طاقة وبطاريات متنقلة',
    badge: 'باور بانك',
    gradientFrom: '#0f172a',
    gradientTo: '#14532d',
    accentColor: '#22c55e',
    iconType: 'powerbank'
  },
  power_car_charger: {
    key: 'power_car_charger',
    categoryEn: 'Smart Car Charger',
    categoryAr: 'شواحن سيارة ذكية وقواعد تثبيت',
    badge: 'شاحن سيارة',
    gradientFrom: '#18181b',
    gradientTo: '#27272a',
    accentColor: '#38bdf8',
    iconType: 'car_charger'
  },
  power_wireless: {
    key: 'power_wireless',
    categoryEn: 'Wireless & MagSafe Charger',
    categoryAr: 'شواحن لاسلكية وماج سيف',
    badge: 'شاحن لاسلكي',
    gradientFrom: '#1e1b4b',
    gradientTo: '#0f172a',
    accentColor: '#ec4899',
    iconType: 'wireless_charger'
  },

  // 7. الهواتف والأجهزة الذكية وملحقاتها
  phone_iphone: {
    key: 'phone_iphone',
    categoryEn: 'Apple iPhone Series',
    categoryAr: 'هواتف آبل آيفون',
    badge: 'Apple iPhone',
    gradientFrom: '#18181b',
    gradientTo: '#09090b',
    accentColor: '#e4e4e7',
    iconType: 'phone_apple'
  },
  phone_samsung: {
    key: 'phone_samsung',
    categoryEn: 'Samsung Galaxy Series',
    categoryAr: 'هواتف سامسونج جالاكسي',
    badge: 'Samsung Galaxy',
    gradientFrom: '#082f49',
    gradientTo: '#0f172a',
    accentColor: '#38bdf8',
    iconType: 'phone_samsung'
  },
  phone_xiaomi_other: {
    key: 'phone_xiaomi_other',
    categoryEn: 'Xiaomi / Redmi / Tecno / Infinix',
    categoryAr: 'هواتف شاومي وريدمي وتكنو',
    badge: 'هاتف ذكي',
    gradientFrom: '#431407',
    gradientTo: '#1c1917',
    accentColor: '#fb923c',
    iconType: 'phone_android'
  },
  accessories_case_cover: {
    key: 'accessories_case_cover',
    categoryEn: 'Protective Case & Cover',
    categoryAr: 'كفرات وجرابات حماية أنيقة',
    badge: 'كفر حماية',
    gradientFrom: '#1e1b4b',
    gradientTo: '#312e81',
    accentColor: '#818cf8',
    iconType: 'case_cover'
  },
  accessories_holder_mount: {
    key: 'accessories_holder_mount',
    categoryEn: 'Magnetic Mount & Grips',
    categoryAr: 'ماسكات وقواعد مغناطيسية',
    badge: 'ماسك وقاعدة',
    gradientFrom: '#1f2937',
    gradientTo: '#111827',
    accentColor: '#fbbf24',
    iconType: 'mount_holder'
  },
  accessories_watch_smart: {
    key: 'accessories_watch_smart',
    categoryEn: 'Smartwatches & Tech Gadgets',
    categoryAr: 'ساعات ذكية وإلكترونيات تصوير',
    badge: 'ساعة ذكية / إلكترونيات',
    gradientFrom: '#0f172a',
    gradientTo: '#1e293b',
    accentColor: '#34d399',
    iconType: 'smartwatch'
  },

  // Fallbacks
  general_phone_parts: {
    key: 'general_phone_parts',
    categoryEn: 'Phone Spare Parts',
    categoryAr: 'قطع غيار ولوازم هاتف',
    badge: 'قطع غيار',
    gradientFrom: '#0f172a',
    gradientTo: '#1e293b',
    accentColor: '#D4AF37',
    iconType: 'generic_part'
  },
  general_electronics: {
    key: 'general_electronics',
    categoryEn: 'Electronics & Hardware',
    categoryAr: 'إلكترونيات ومستلزمات عامة',
    badge: 'إلكترونيات',
    gradientFrom: '#020617',
    gradientTo: '#0f172a',
    accentColor: '#D4AF37',
    iconType: 'generic_box'
  }
};

/**
 * Generates an SVG path / vector geometry based on iconType
 */
function getIconSvg(iconType: string, accent: string): string {
  switch (iconType) {
    case 'lcd_frame':
      return `
        <!-- Display with Outer Frame -->
        <rect x="58" y="32" width="84" height="136" rx="14" fill="#030712" stroke="${accent}" stroke-width="4"/>
        <rect x="66" y="44" width="68" height="112" rx="6" fill="#0f172a" stroke="#334155" stroke-width="2"/>
        <path d="M72 50 L128 150" stroke="${accent}" stroke-width="1.5" stroke-opacity="0.3"/>
        <circle cx="100" cy="38" r="3" fill="#64748b"/>
        <!-- Frame border notches -->
        <line x1="56" y1="60" x2="56" y2="76" stroke="${accent}" stroke-width="3" stroke-linecap="round"/>
        <line x1="144" y1="60" x2="144" y2="76" stroke="${accent}" stroke-width="3" stroke-linecap="round"/>
      `;
    case 'lcd_no_frame':
      return `
        <!-- Pure Glass LCD No Frame -->
        <rect x="64" y="34" width="72" height="132" rx="6" fill="#090d16" stroke="${accent}" stroke-width="2" stroke-dasharray="4 2"/>
        <rect x="68" y="38" width="64" height="124" rx="4" fill="#030712"/>
        <!-- Flex cable coming off bottom -->
        <path d="M84 162 L84 176 L116 176 L116 162" fill="none" stroke="#f59e0b" stroke-width="3"/>
        <rect x="92" y="174" width="16" height="6" rx="1" fill="#f59e0b"/>
        <path d="M76 46 L124 140" stroke="${accent}" stroke-width="2" stroke-opacity="0.4"/>
      `;
    case 'outer_glass':
      return `
        <!-- OCA Outer Glass -->
        <rect x="62" y="34" width="76" height="132" rx="12" fill="none" stroke="${accent}" stroke-width="3"/>
        <path d="M76 46 L124 140" stroke="${accent}" stroke-width="3" stroke-opacity="0.5"/>
        <circle cx="100" cy="40" r="2.5" fill="${accent}"/>
        <rect x="68" y="48" width="64" height="106" rx="4" fill="${accent}" fill-opacity="0.08"/>
      `;
    case 'battery':
      return `
        <!-- Internal Battery -->
        <rect x="66" y="44" width="68" height="120" rx="8" fill="#022c22" stroke="${accent}" stroke-width="3"/>
        <!-- Terminal contacts -->
        <rect x="88" y="32" width="24" height="12" rx="3" fill="${accent}"/>
        <!-- Lightning bolt inside -->
        <path d="M102 70 L90 102 L100 102 L98 126 L112 96 L102 96 Z" fill="${accent}"/>
        <text x="100" y="146" font-family="sans-serif" font-size="9" font-weight="900" fill="#86efac" text-anchor="middle">Li-ion</text>
      `;
    case 'connector':
      return `
        <!-- Sub-board / Type-C Charging Port -->
        <rect x="52" y="70" width="96" height="60" rx="8" fill="#1e1b4b" stroke="${accent}" stroke-width="2"/>
        <rect x="82" y="86" width="36" height="18" rx="4" fill="#030712" stroke="${accent}" stroke-width="2"/>
        <rect x="90" y="92" width="20" height="6" rx="2" fill="${accent}"/>
        <!-- Micro circuits and pins -->
        <circle cx="64" cy="85" r="3" fill="#fbbf24"/>
        <circle cx="64" cy="115" r="3" fill="#fbbf24"/>
        <circle cx="136" cy="85" r="3" fill="#fbbf24"/>
        <circle cx="136" cy="115" r="3" fill="#fbbf24"/>
        <path d="M72 100 L82 100 M118 100 L128 100" stroke="${accent}" stroke-width="2"/>
      `;
    case 'ic_chip':
      return `
        <!-- BGA Power IC Chip -->
        <rect x="65" y="65" width="70" height="70" rx="8" fill="#18181b" stroke="${accent}" stroke-width="3"/>
        <circle cx="75" cy="75" r="4" fill="${accent}"/>
        <!-- Micro solder balls around -->
        <g fill="${accent}">
          <circle cx="78" cy="92" r="2.5"/><circle cx="78" cy="106" r="2.5"/><circle cx="78" cy="120" r="2.5"/>
          <circle cx="92" cy="92" r="2.5"/><circle cx="92" cy="106" r="2.5"/><circle cx="92" cy="120" r="2.5"/>
          <circle cx="106" cy="92" r="2.5"/><circle cx="106" cy="106" r="2.5"/><circle cx="106" cy="120" r="2.5"/>
          <circle cx="120" cy="92" r="2.5"/><circle cx="120" cy="106" r="2.5"/><circle cx="120" cy="120" r="2.5"/>
        </g>
      `;
    case 'motherboard':
      return `
        <!-- Logic Board Motherboard -->
        <path d="M60 40 L140 40 L140 160 L108 160 L108 132 L92 132 L92 160 L60 160 Z" fill="#064e3b" stroke="${accent}" stroke-width="2.5"/>
        <rect x="74" y="56" width="28" height="28" rx="4" fill="#0f172a" stroke="#fbbf24" stroke-width="2"/>
        <rect x="110" y="56" width="22" height="42" rx="3" fill="#1e293b" stroke="#94a3b8" stroke-width="1.5"/>
        <circle cx="76" cy="110" r="6" fill="#030712" stroke="${accent}" stroke-width="2"/>
        <path d="M74 136 L124 136" stroke="#fbbf24" stroke-width="2" stroke-dasharray="3 2"/>
      `;
    case 'soldering':
      return `
        <!-- Soldering Iron & Hot Air Handle -->
        <path d="M60 144 L110 94 L124 108 L74 158 Z" fill="#334155" stroke="${accent}" stroke-width="2"/>
        <path d="M110 94 L138 66 L144 72 L124 108 Z" fill="#64748b"/>
        <path d="M138 66 L156 48 L152 44 L134 62 Z" fill="${accent}"/>
        <!-- Heat Waves -->
        <path d="M152 38 Q158 32 152 26" fill="none" stroke="#ef4444" stroke-width="2" stroke-linecap="round"/>
        <path d="M162 46 Q168 40 162 34" fill="none" stroke="#f97316" stroke-width="2" stroke-linecap="round"/>
      `;
    case 'precision_tools':
      return `
        <!-- Precision Screwdriver & Tweezers -->
        <path d="M74 156 L74 90 L82 82 L82 50 L80 44 L86 44 L84 50 L84 82 L92 90 L92 156 Z" fill="#1e293b" stroke="${accent}" stroke-width="2"/>
        <!-- Fine tip -->
        <polygon points="80,44 86,44 83,32" fill="${accent}"/>
        <!-- Tweezer beside -->
        <path d="M116 36 L110 120 L126 156 M122 36 L128 120 L126 156" fill="none" stroke="#94a3b8" stroke-width="2.5" stroke-linecap="round"/>
      `;
    case 'tester_scope':
      return `
        <!-- Digital Multimeter / Microscope -->
        <rect x="64" y="44" width="72" height="112" rx="10" fill="#172554" stroke="${accent}" stroke-width="3"/>
        <rect x="74" y="56" width="52" height="28" rx="4" fill="#020617" stroke="#38bdf8" stroke-width="1.5"/>
        <text x="100" y="75" font-family="monospace" font-size="13" font-weight="900" fill="#38bdf8" text-anchor="middle">5.02V</text>
        <circle cx="100" cy="112" r="14" fill="#0f172a" stroke="#64748b" stroke-width="2"/>
        <line x1="100" y1="112" x2="108" y2="104" stroke="${accent}" stroke-width="3" stroke-linecap="round"/>
        <!-- Probes -->
        <circle cx="82" cy="142" r="4" fill="#ef4444"/>
        <circle cx="118" cy="142" r="4" fill="#020617"/>
      `;
    case 'cable_typec':
    case 'cable_typec_c':
      return `
        <!-- USB Type-C Cable Head & Braided Cord -->
        <path d="M60 160 C60 110, 84 90, 96 90" fill="none" stroke="${accent}" stroke-width="6" stroke-linecap="round"/>
        <rect x="92" y="74" width="36" height="28" rx="6" fill="#1e293b" stroke="${accent}" stroke-width="2.5"/>
        <rect x="128" y="80" width="18" height="16" rx="4" fill="#94a3b8" stroke="#cbd5e1" stroke-width="1.5"/>
        <rect x="134" y="84" width="6" height="8" rx="2" fill="#0f172a"/>
        <path d="M102 88 L118 88" stroke="${accent}" stroke-width="2"/>
      `;
    case 'cable_lightning':
      return `
        <!-- Lightning Cable Head -->
        <path d="M60 160 C60 110, 84 90, 96 90" fill="none" stroke="#cbd5e1" stroke-width="5" stroke-linecap="round"/>
        <rect x="92" y="76" width="34" height="24" rx="4" fill="#ffffff" stroke="#94a3b8" stroke-width="1.5"/>
        <rect x="126" y="80" width="16" height="16" rx="2" fill="#e2e8f0" stroke="#64748b" stroke-width="1"/>
        <!-- Pins -->
        <line x1="130" y1="83" x2="130" y2="93" stroke="#f59e0b" stroke-width="1.5"/>
        <line x1="134" y1="83" x2="134" y2="93" stroke="#f59e0b" stroke-width="1.5"/>
        <line x1="138" y1="83" x2="138" y2="93" stroke="#f59e0b" stroke-width="1.5"/>
      `;
    case 'protector_glass':
    case 'protector_matte':
    case 'protector_hydrogel':
    case 'protector_ceramic':
      return `
        <!-- Screen Protector Film / Sheet -->
        <rect x="62" y="36" width="76" height="128" rx="12" fill="none" stroke="${accent}" stroke-width="3"/>
        <rect x="70" y="44" width="60" height="112" rx="8" fill="${accent}" fill-opacity="0.1"/>
        <path d="M72 46 L128 142" stroke="${accent}" stroke-width="2.5" stroke-opacity="0.4"/>
        <circle cx="100" cy="42" r="3" fill="${accent}"/>
        <!-- 9H Shield Badge -->
        <path d="M100 82 L114 88 L114 104 C114 116, 100 124, 100 124 C100 124, 86 116, 86 104 L86 88 Z" fill="#0f172a" stroke="${accent}" stroke-width="2"/>
        <text x="100" y="108" font-family="sans-serif" font-size="10" font-weight="900" fill="${accent}" text-anchor="middle">9H</text>
      `;
    case 'earbuds_tws':
      return `
        <!-- TWS Wireless Earbuds Case & Pods -->
        <rect x="66" y="70" width="68" height="74" rx="24" fill="#0f172a" stroke="${accent}" stroke-width="3"/>
        <line x1="66" y1="96" x2="134" y2="96" stroke="${accent}" stroke-width="1.5" stroke-dasharray="2 2"/>
        <circle cx="100" cy="116" r="3" fill="#22c55e"/>
        <!-- Pod left -->
        <path d="M82 46 C76 46, 72 52, 74 60 L78 84 L86 84 L88 60 C88 52, 86 46, 82 46 Z" fill="#f8fafc" stroke="#94a3b8" stroke-width="1.5"/>
        <!-- Pod right -->
        <path d="M118 46 C124 46, 128 52, 126 60 L122 84 L114 84 L112 60 C112 52, 114 46, 118 46 Z" fill="#f8fafc" stroke="#94a3b8" stroke-width="1.5"/>
      `;
    case 'headphones':
      return `
        <!-- Over-ear Headphones -->
        <path d="M64 110 C64 68, 136 68, 136 110" fill="none" stroke="${accent}" stroke-width="5" stroke-linecap="round"/>
        <rect x="52" y="102" width="22" height="40" rx="8" fill="#1e293b" stroke="${accent}" stroke-width="2"/>
        <rect x="126" y="102" width="22" height="40" rx="8" fill="#1e293b" stroke="${accent}" stroke-width="2"/>
      `;
    case 'wall_charger':
      return `
        <!-- PD Fast Wall Charger Adapter -->
        <rect x="70" y="66" width="60" height="74" rx="10" fill="#1e293b" stroke="${accent}" stroke-width="3"/>
        <!-- Wall prongs -->
        <rect x="80" y="38" width="8" height="28" rx="2" fill="#cbd5e1"/>
        <rect x="112" y="38" width="8" height="28" rx="2" fill="#cbd5e1"/>
        <!-- USB-C PD Port -->
        <rect x="85" y="116" width="30" height="10" rx="4" fill="#020617" stroke="${accent}" stroke-width="1.5"/>
        <path d="M100 84 L94 98 L101 98 L98 108 L108 94 L101 94 Z" fill="${accent}"/>
      `;
    case 'powerbank':
      return `
        <!-- Heavy Duty Power Bank -->
        <rect x="66" y="46" width="68" height="114" rx="12" fill="#0f172a" stroke="${accent}" stroke-width="3"/>
        <line x1="78" y1="58" x2="122" y2="58" stroke="#334155" stroke-width="4" stroke-linecap="round"/>
        <!-- Power indicator LEDs -->
        <circle cx="82" cy="74" r="2.5" fill="${accent}"/>
        <circle cx="94" cy="74" r="2.5" fill="${accent}"/>
        <circle cx="106" cy="74" r="2.5" fill="${accent}"/>
        <circle cx="118" cy="74" r="2.5" fill="${accent}" opacity="0.3"/>
        <text x="100" y="136" font-family="monospace" font-size="11" font-weight="900" fill="${accent}" text-anchor="middle">20000</text>
        <text x="100" y="148" font-family="sans-serif" font-size="8" font-weight="700" fill="#94a3b8" text-anchor="middle">mAh • PD</text>
      `;
    case 'phone_apple':
    case 'phone_samsung':
    case 'phone_android':
      return `
        <!-- Modern Smartphone Outline -->
        <rect x="64" y="32" width="72" height="136" rx="16" fill="#030712" stroke="${accent}" stroke-width="3"/>
        <rect x="70" y="42" width="60" height="116" rx="10" fill="#0f172a"/>
        <!-- Dynamic Island / Punch Hole -->
        <rect x="91" y="46" width="18" height="6" rx="3" fill="#030712"/>
        <line x1="88" y1="152" x2="112" y2="152" stroke="#64748b" stroke-width="2" stroke-linecap="round"/>
      `;
    case 'case_cover':
      return `
        <!-- Protective Armor Phone Case -->
        <rect x="62" y="32" width="76" height="136" rx="18" fill="#1e1b4b" stroke="${accent}" stroke-width="3"/>
        <!-- Camera cutout -->
        <rect x="70" y="40" width="30" height="34" rx="8" fill="#030712" stroke="${accent}" stroke-width="1.5"/>
        <circle cx="80" cy="50" r="4" fill="#38bdf8"/>
        <circle cx="80" cy="64" r="4" fill="#38bdf8"/>
        <circle cx="92" cy="57" r="3" fill="#cbd5e1"/>
        <path d="M72 100 L128 100" stroke="${accent}" stroke-width="1.5" stroke-dasharray="3 3"/>
      `;
    default:
      return `
        <!-- Universal Hardware Box / Generic Part -->
        <rect x="60" y="55" width="80" height="90" rx="10" fill="#0f172a" stroke="${accent}" stroke-width="2.5"/>
        <path d="M60 75 L100 95 L140 75" fill="none" stroke="${accent}" stroke-width="2"/>
        <line x1="100" y1="95" x2="100" y2="145" stroke="${accent}" stroke-width="2"/>
        <circle cx="100" cy="62" r="3" fill="#fbbf24"/>
      `;
  }
}

/**
 * Cache for generated data URIs to ensure 0ms duplicate generation overhead
 */
const dataUriCache = new Map<string, string>();

/**
 * Builds a lightweight, standalone, vector SVG Data URI (no network, 0ms, offline)
 */
export function getPlaceholderDataUri(key: string): string {
  if (dataUriCache.has(key)) {
    return dataUriCache.get(key)!;
  }

  const meta = PRODUCT_PLACEHOLDER_DEFINITIONS[key] || PRODUCT_PLACEHOLDER_DEFINITIONS['general_electronics'];
  const iconMarkup = getIconSvg(meta.iconType, meta.accentColor);

  const svgString = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="100%" height="100%">
  <defs>
    <linearGradient id="bg_${meta.key}" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${meta.gradientFrom}"/>
      <stop offset="100%" stop-color="${meta.gradientTo}"/>
    </linearGradient>
    <radialGradient id="glow_${meta.key}" cx="50%" cy="40%" r="60%">
      <stop offset="0%" stop-color="${meta.accentColor}" stop-opacity="0.18"/>
      <stop offset="100%" stop-color="${meta.accentColor}" stop-opacity="0"/>
    </radialGradient>
  </defs>

  <!-- Background Base -->
  <rect width="200" height="200" fill="url(#bg_${meta.key})"/>
  <rect width="200" height="200" fill="url(#glow_${meta.key})"/>

  <!-- Subtle Blueprint Tech Grid -->
  <path d="M0 40 H200 M0 80 H200 M0 120 H200 M0 160 H200 M40 0 V200 M80 0 V200 M120 0 V200 M160 0 V200" stroke="#334155" stroke-opacity="0.12" stroke-width="1"/>

  <!-- Hardware Vector Illustration -->
  <g>
    ${iconMarkup}
  </g>

  <!-- Bottom Badge Bar -->
  <rect x="10" y="174" width="180" height="18" rx="5" fill="#030712" fill-opacity="0.85" stroke="${meta.accentColor}" stroke-opacity="0.4" stroke-width="1"/>
  <text x="100" y="186.5" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif" font-size="9" font-weight="800" fill="#f8fafc" text-anchor="middle">${meta.badge}</text>
</svg>`;

  const encoded = `data:image/svg+xml;utf8,${encodeURIComponent(svgString)}`;
  dataUriCache.set(key, encoded);
  return encoded;
}

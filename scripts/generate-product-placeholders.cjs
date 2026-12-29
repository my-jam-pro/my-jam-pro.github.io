/**
 * 🎨 generate-product-placeholders.cjs
 * Generates local ultra-lightweight, crisp vector SVG assets into public/assets/placeholders/
 * and writes src/constants/productPlaceholders.ts with built-in data URIs for 0ms offline rendering.
 */
const fs = require('fs');
const path = require('path');

const targetDir = path.join(__dirname, '..', 'public', 'assets', 'placeholders');
if (!fs.existsSync(targetDir)) {
  fs.mkdirSync(targetDir, { recursive: true });
}

// Helper to create beautiful SVGs
function createSvg(title, categoryName, primaryColor, secondaryColor, iconSvgContent) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="100%" height="100%">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0f172a" />
      <stop offset="50%" stop-color="#090d16" />
      <stop offset="100%" stop-color="#020617" />
    </linearGradient>
    <linearGradient id="accent" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${primaryColor}" />
      <stop offset="100%" stop-color="${secondaryColor}" />
    </linearGradient>
    <linearGradient id="metal" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#d4af37" />
      <stop offset="50%" stop-color="#f59e0b" />
      <stop offset="100%" stop-color="#78350f" />
    </linearGradient>
    <radialGradient id="glow" cx="50%" cy="45%" r="50%">
      <stop offset="0%" stop-color="${primaryColor}" stop-opacity="0.22" />
      <stop offset="100%" stop-color="${primaryColor}" stop-opacity="0" />
    </radialGradient>
    <filter id="shadow" x="-10%" y="-10%" width="120%" height="120%">
      <feDropShadow dx="0" dy="4" stdDeviation="6" flood-color="#000" flood-opacity="0.5" />
    </filter>
  </defs>

  <!-- Background Base -->
  <rect width="200" height="200" rx="32" fill="url(#bg)" />
  <circle cx="100" cy="85" r="70" fill="url(#glow)" />

  <!-- Outer Luxury Border -->
  <rect x="3" y="3" width="194" height="194" rx="29" fill="none" stroke="url(#metal)" stroke-width="1.5" stroke-opacity="0.4" />
  
  <!-- Circuit tech grid accents -->
  <path d="M 25 35 L 50 35 L 60 45" fill="none" stroke="${primaryColor}" stroke-width="1.2" stroke-opacity="0.25" />
  <circle cx="60" cy="45" r="2" fill="${primaryColor}" opacity="0.4" />
  <path d="M 175 35 L 150 35 L 140 45" fill="none" stroke="${primaryColor}" stroke-width="1.2" stroke-opacity="0.25" />
  <circle cx="140" cy="45" r="2" fill="${primaryColor}" opacity="0.4" />

  <!-- Central Visual Vector Icon -->
  <g transform="translate(100, 85)" filter="url(#shadow)">
    ${iconSvgContent}
  </g>

  <!-- Bottom Capsule Tag -->
  <rect x="20" y="152" width="160" height="34" rx="17" fill="#0b1120" stroke="url(#metal)" stroke-width="1.2" stroke-opacity="0.6" />
  <text x="100" y="174" font-family="system-ui, -apple-system, Cairo, sans-serif" font-size="11.5" font-weight="900" fill="#f8fafc" text-anchor="middle" direction="rtl">
    ${title}
  </text>
  <text x="100" y="145" font-family="system-ui, -apple-system, sans-serif" font-size="8.5" font-weight="700" fill="${primaryColor}" text-anchor="middle" letter-spacing="0.5">
    ${categoryName}
  </text>
</svg>`;
}

// 42 Highly Detailed Vector Models
const placeholders = [
  // 1. الشاشات وقطع الغيار
  {
    key: 'spare_parts_lcd_frame',
    title: 'شاشة مع عظمة (إطار)',
    category: 'الشاشات وقطع الغيار',
    primary: '#f59e0b',
    secondary: '#d97706',
    icon: `
      <!-- Phone Frame with LCD -->
      <rect x="-34" y="-50" width="68" height="96" rx="10" fill="#1e293b" stroke="#f59e0b" stroke-width="3" />
      <rect x="-28" y="-42" width="56" height="80" rx="4" fill="#0f172a" stroke="#38bdf8" stroke-width="1.5" />
      <path d="M -18 -32 L 18 20" stroke="#38bdf8" stroke-width="1.5" opacity="0.4" />
      <!-- Frame Ears & Screwholes -->
      <circle cx="-30" cy="-20" r="1.5" fill="#f59e0b" />
      <circle cx="30" cy="-20" r="1.5" fill="#f59e0b" />
      <circle cx="-30" cy="20" r="1.5" fill="#f59e0b" />
      <circle cx="30" cy="20" r="1.5" fill="#f59e0b" />
      <!-- Golden Ribbon Flex Cable -->
      <path d="M -8 38 L -8 52 L 12 52 L 12 45" fill="none" stroke="#d4af37" stroke-width="3.5" />
      <rect x="8" y="42" width="8" height="6" fill="#fbbf24" rx="1" />
    `
  },
  {
    key: 'spare_parts_lcd_no_frame',
    title: 'شاشة بدون عظمة',
    category: 'الشاشات وقطع الغيار',
    primary: '#38bdf8',
    secondary: '#0284c7',
    icon: `
      <!-- Glass LCD Panel Only -->
      <rect x="-30" y="-48" width="60" height="92" rx="4" fill="#0c1a2e" stroke="#38bdf8" stroke-width="2.2" />
      <path d="M -22 -38 L 22 36" stroke="#38bdf8" stroke-width="2" opacity="0.35" />
      <circle cx="0" cy="-40" r="2.5" fill="#38bdf8" />
      <!-- Copper flex tail -->
      <path d="M 0 44 L 0 54 L -12 54" fill="none" stroke="#eab308" stroke-width="3" />
      <rect x="-16" y="51" width="6" height="6" fill="#fde047" rx="1" />
    `
  },
  {
    key: 'spare_parts_outer_glass',
    title: 'زجاج شاشة خارجي (باغة)',
    category: 'الشاشات وقطع الغيار',
    primary: '#a855f7',
    secondary: '#7e22ce',
    icon: `
      <!-- Clear Glass Overlay -->
      <rect x="-28" y="-46" width="56" height="88" rx="6" fill="#a855f7" fill-opacity="0.12" stroke="#c084fc" stroke-width="2" stroke-dasharray="4,2" />
      <path d="M -15 -35 L 15 25" stroke="#ffffff" stroke-width="2" opacity="0.6" stroke-linecap="round" />
      <circle cx="0" cy="-38" r="3" fill="none" stroke="#c084fc" stroke-width="1.5" />
      <path d="M -22 15 L -5 32" stroke="#c084fc" stroke-width="1.5" opacity="0.5" />
    `
  },
  {
    key: 'spare_parts_battery_internal',
    title: 'بطارية هاتف داخلية',
    category: 'الشاشات وقطع الغيار',
    primary: '#10b981',
    secondary: '#059669',
    icon: `
      <!-- Li-ion Battery Pack -->
      <rect x="-26" y="-44" width="52" height="84" rx="5" fill="#1e293b" stroke="#10b981" stroke-width="2.5" />
      <path d="M -8 -44 L -8 -50 L 8 -50 L 8 -44" fill="#047857" stroke="#10b981" stroke-width="2" />
      <!-- Lightning power icon -->
      <path d="M 3 -20 L -8 2 L 1 2 L -3 22 L 8 0 L -1 0 Z" fill="#34d399" />
      <!-- Contact Flex Tail -->
      <path d="M 12 -44 L 18 -44 L 18 -36" fill="none" stroke="#d4af37" stroke-width="2.5" />
      <rect x="15" y="-36" width="6" height="4" fill="#fbbf24" rx="1" />
      <text x="0" y="32" font-family="monospace" font-size="7" font-weight="900" fill="#94a3b8" text-anchor="middle">Li-ion 5000mAh</text>
    `
  },
  {
    key: 'spare_parts_charging_connector',
    title: 'كونكتر وقاعدة شحن',
    category: 'الشاشات وقطع الغيار',
    primary: '#06b6d4',
    secondary: '#0891b2',
    icon: `
      <!-- Sub-board Charging Port PCB -->
      <rect x="-35" y="-18" width="70" height="38" rx="4" fill="#064e3b" stroke="#34d399" stroke-width="2" />
      <!-- Metallic USB-C Jack -->
      <rect x="-16" y="-30" width="32" height="16" rx="4" fill="#64748b" stroke="#e2e8f0" stroke-width="2" />
      <rect x="-10" y="-25" width="20" height="6" rx="2" fill="#0f172a" />
      <line x1="-6" y1="-22" x2="6" y2="-22" stroke="#d4af37" stroke-width="2" />
      <!-- PCB components -->
      <rect x="-26" y="-8" width="8" height="6" fill="#1e293b" />
      <rect x="18" y="-8" width="8" height="12" fill="#0f172a" stroke="#22d3ee" stroke-width="1" />
      <circle cx="-12" cy="8" r="3" fill="#cbd5e1" />
      <!-- Golden pins -->
      <path d="M -22 18 L -22 24 M -16 18 L -16 24 M -10 18 L -10 24 M 10 18 L 10 24 M 16 18 L 16 24" stroke="#eab308" stroke-width="1.5" />
    `
  },
  {
    key: 'spare_parts_ic_flex',
    title: 'آيسيات وفلاتات باور',
    category: 'الشاشات وقطع الغيار',
    primary: '#f43f5e',
    secondary: '#be123c',
    icon: `
      <!-- IC Chip Square -->
      <rect x="-24" y="-36" width="48" height="48" rx="5" fill="#090d16" stroke="#f43f5e" stroke-width="2.5" />
      <circle cx="-16" cy="-28" r="2.5" fill="#f43f5e" />
      <text x="0" y="-8" font-family="monospace" font-size="8" font-weight="900" fill="#fda4af" text-anchor="middle">PMIC</text>
      <!-- IC Silver Pins -->
      <path d="M -20 -40 L -20 -36 M -10 -40 L -10 -36 M 0 -40 L 0 -36 M 10 -40 L 10 -36 M 20 -40 L 20 -36" stroke="#cbd5e1" stroke-width="2" />
      <path d="M -20 12 L -20 16 M -10 12 L -10 16 M 0 12 L 0 16 M 10 12 L 10 16 M 20 12 L 20 16" stroke="#cbd5e1" stroke-width="2" />
      <!-- Flexible Power Cable below -->
      <path d="M -28 26 L 28 26 L 28 42 L 14 42" fill="none" stroke="#d4af37" stroke-width="3" />
      <circle cx="-24" cy="26" r="3.5" fill="#f59e0b" />
    `
  },
  {
    key: 'spare_parts_motherboard',
    title: 'بوردة وخريطة هاتف',
    category: 'الشاشات وقطع الغيار',
    primary: '#10b981',
    secondary: '#047857',
    icon: `
      <!-- Smartphone Main Motherboard -->
      <path d="M -30 -44 L 18 -44 L 28 -34 L 28 20 L 12 20 L 12 44 L -30 44 Z" fill="#064e3b" stroke="#10b981" stroke-width="2.5" />
      <!-- Shielding Cans -->
      <rect x="-24" y="-38" width="28" height="24" rx="2" fill="#334155" stroke="#94a3b8" stroke-width="1.5" />
      <rect x="-24" y="-8" width="30" height="20" rx="2" fill="#1e293b" stroke="#cbd5e1" stroke-width="1" />
      <!-- Gold Connectors -->
      <rect x="8" y="-30" width="16" height="6" fill="#eab308" />
      <rect x="-18" y="24" width="22" height="6" fill="#eab308" />
      <circle cx="20" cy="-8" r="3" fill="#cbd5e1" />
    `
  },
  {
    key: 'spare_parts_sim_tray',
    title: 'مدخل شريحة وأزرار',
    category: 'الشاشات وقطع الغيار',
    primary: '#94a3b8',
    secondary: '#64748b',
    icon: `
      <!-- Metal SIM Tray -->
      <rect x="-20" y="-38" width="40" height="54" rx="4" fill="#334155" stroke="#cbd5e1" stroke-width="2.2" />
      <!-- Cutouts for Nano SIM & MicroSD -->
      <path d="M -14 -30 L 6 -30 L 12 -24 L 12 -6 L -14 -6 Z" fill="#1e293b" stroke="#e2e8f0" stroke-width="1" />
      <rect x="-14" y="2" width="28" height="10" rx="2" fill="#1e293b" />
      <!-- Ejector Pinhole -->
      <circle cx="-14" cy="24" r="1.5" fill="#f8fafc" />
      <!-- Volume / Power Keys -->
      <rect x="-30" y="-10" width="6" height="20" rx="2" fill="#eab308" stroke="#d4af37" stroke-width="1.5" />
      <rect x="24" y="-20" width="6" height="36" rx="2" fill="#eab308" stroke="#d4af37" stroke-width="1.5" />
    `
  },

  // 2. أدوات ومعدات مهندسي الصيانة
  {
    key: 'tools_soldering',
    title: 'كاوية لحام وهوت إير',
    category: 'أدوات ومعدات الصيانة',
    primary: '#ef4444',
    secondary: '#b91c1c',
    icon: `
      <!-- Soldering Iron Handle & Tip -->
      <path d="M -30 35 L -10 15 L 15 -10 L 25 -20" stroke="#334155" stroke-width="10" stroke-linecap="round" />
      <path d="M 15 -10 L 32 -27" stroke="#94a3b8" stroke-width="6" stroke-linecap="round" />
      <!-- Glowing Copper Tip -->
      <path d="M 32 -27 L 42 -37" stroke="#ef4444" stroke-width="3" stroke-linecap="round" />
      <!-- Heat Wave Glow -->
      <path d="M 38 -42 Q 44 -46 40 -50" fill="none" stroke="#f59e0b" stroke-width="1.5" />
      <path d="M 44 -36 Q 50 -40 46 -44" fill="none" stroke="#f59e0b" stroke-width="1.5" />
      <!-- Hot Air Nozzle Outline -->
      <rect x="-35" y="-40" width="18" height="24" rx="3" fill="#1e293b" stroke="#cbd5e1" stroke-width="2" />
      <path d="M -26 -16 L -26 -8" stroke="#ef4444" stroke-width="3" />
    `
  },
  {
    key: 'tools_precision',
    title: 'طقم مفكات وملاقط دقيقة',
    category: 'أدوات ومعدات الصيانة',
    primary: '#3b82f6',
    secondary: '#1d4ed8',
    icon: `
      <!-- Precision Screwdriver -->
      <rect x="-24" y="-38" width="10" height="42" rx="3" fill="#2563eb" stroke="#60a5fa" stroke-width="1.5" />
      <rect x="-21" y="4" width="4" height="24" fill="#cbd5e1" />
      <path d="M -23 28 L -19 36 L -15 28 Z" fill="#94a3b8" />
      <!-- Curved Tweezers -->
      <path d="M 8 -38 C 16 -10, 22 15, 12 36" fill="none" stroke="#cbd5e1" stroke-width="3.5" stroke-linecap="round" />
      <path d="M 22 -38 C 24 -10, 26 15, 14 36" fill="none" stroke="#cbd5e1" stroke-width="3.5" stroke-linecap="round" />
      <!-- Golden Screws -->
      <circle cx="-2" cy="-10" r="3" fill="#eab308" />
      <circle cx="2" cy="10" r="3" fill="#eab308" />
    `
  },
  {
    key: 'tools_tester',
    title: 'باور سبلاي وميكروسكوب',
    category: 'أدوات ومعدات الصيانة',
    primary: '#06b6d4',
    secondary: '#0e7490',
    icon: `
      <!-- DC Power Supply Device -->
      <rect x="-34" y="-36" width="68" height="60" rx="6" fill="#0f172a" stroke="#06b6d4" stroke-width="2.5" />
      <!-- LED 7-Segment Screen -->
      <rect x="-26" y="-28" width="52" height="20" rx="3" fill="#020617" stroke="#0891b2" stroke-width="1.5" />
      <text x="0" y="-14" font-family="monospace" font-size="11" font-weight="900" fill="#22d3ee" text-anchor="middle">4.20 V</text>
      <!-- Voltage & Current Knobs -->
      <circle cx="-16" cy="10" r="6" fill="#334155" stroke="#38bdf8" stroke-width="1.5" />
      <circle cx="16" cy="10" r="6" fill="#334155" stroke="#38bdf8" stroke-width="1.5" />
      <!-- Terminals Red & Black -->
      <circle cx="-8" cy="32" r="3" fill="#ef4444" />
      <circle cx="8" cy="32" r="3" fill="#020617" stroke="#64748b" stroke-width="1.5" />
    `
  },
  {
    key: 'tools_flux_stencil',
    title: 'شبلونات صيانة وقصدير وفلكس',
    category: 'أدوات ومعدات الصيانة',
    primary: '#eab308',
    secondary: '#ca8a04',
    icon: `
      <!-- BGA Steel Stencil Grid -->
      <rect x="-32" y="-36" width="46" height="46" rx="4" fill="#334155" stroke="#cbd5e1" stroke-width="2" />
      <g fill="#cbd5e1">
        <circle cx="-24" cy="-28" r="1.5" /><circle cx="-18" cy="-28" r="1.5" /><circle cx="-12" cy="-28" r="1.5" />
        <circle cx="-24" cy="-22" r="1.5" /><circle cx="-18" cy="-22" r="1.5" /><circle cx="-12" cy="-22" r="1.5" />
        <circle cx="-24" cy="-16" r="1.5" /><circle cx="-18" cy="-16" r="1.5" /><circle cx="-12" cy="-16" r="1.5" />
      </g>
      <!-- Flux Syringe & Solder Paste -->
      <rect x="8" y="-15" width="22" height="38" rx="4" fill="#854d0e" stroke="#eab308" stroke-width="2" />
      <path d="M 19 23 L 19 36" stroke="#94a3b8" stroke-width="2" stroke-linecap="round" />
      <!-- Solder Wire Reel -->
      <circle cx="-8" cy="25" r="12" fill="none" stroke="#94a3b8" stroke-width="5" />
      <circle cx="-8" cy="25" r="5" fill="#38bdf8" />
    `
  },

  // 3. كابلات وتوصيلات الشحن
  {
    key: 'cables_typec_usb',
    title: 'كابل تايب سي (Type-C to USB)',
    category: 'كابلات وتوصيلات الشحن',
    primary: '#f59e0b',
    secondary: '#b45309',
    icon: `
      <!-- Braided Cord Curve -->
      <path d="M -30 20 C -20 -30, 20 -30, 30 20" fill="none" stroke="#f59e0b" stroke-width="5" stroke-linecap="round" />
      <!-- USB-A Head -->
      <rect x="-36" y="15" width="14" height="22" rx="2" fill="#1e293b" stroke="#e2e8f0" stroke-width="2" />
      <rect x="-34" y="27" width="10" height="12" fill="#94a3b8" />
      <!-- USB-C Reversible Head -->
      <rect x="22" y="15" width="14" height="22" rx="4" fill="#1e293b" stroke="#f59e0b" stroke-width="2" />
      <rect x="25" y="29" width="8" height="10" rx="3" fill="#cbd5e1" stroke="#d4af37" stroke-width="1.5" />
      <text x="0" y="4" font-family="monospace" font-size="8" font-weight="900" fill="#fde68a" text-anchor="middle">FAST 6A</text>
    `
  },
  {
    key: 'cables_typec_c',
    title: 'كابل تايب سي إلى تايب سي (PD)',
    category: 'كابلات وتوصيلات الشحن',
    primary: '#38bdf8',
    secondary: '#0284c7',
    icon: `
      <!-- High Power PD Cable -->
      <path d="M -28 15 C -25 -25, 25 -25, 28 15" fill="none" stroke="#38bdf8" stroke-width="5.5" stroke-linecap="round" />
      <!-- Left Type-C Head -->
      <rect x="-35" y="10" width="14" height="24" rx="4" fill="#0f172a" stroke="#38bdf8" stroke-width="2" />
      <rect x="-32" y="26" width="8" height="10" rx="3" fill="#e2e8f0" />
      <!-- Right Type-C Head -->
      <rect x="21" y="10" width="14" height="24" rx="4" fill="#0f172a" stroke="#38bdf8" stroke-width="2" />
      <rect x="24" y="26" width="8" height="10" rx="3" fill="#e2e8f0" />
      <!-- 65W/100W Badge -->
      <rect x="-16" y="-8" width="32" height="15" rx="4" fill="#0369a1" />
      <text x="0" y="3" font-family="monospace" font-size="8.5" font-weight="900" fill="#ffffff" text-anchor="middle">100W PD</text>
    `
  },
  {
    key: 'cables_lightning_micro',
    title: 'كابل آيفون ومايكرو يو إس بي',
    category: 'كابلات وتوصيلات الشحن',
    primary: '#e2e8f0',
    secondary: '#94a3b8',
    icon: `
      <!-- Cable Loops -->
      <path d="M -25 20 C -25 -25, 25 -25, 25 20" fill="none" stroke="#cbd5e1" stroke-width="4.5" stroke-linecap="round" />
      <!-- iPhone Lightning Golden Strip Pin -->
      <rect x="18" y="15" width="14" height="22" rx="3" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.5" />
      <rect x="21" y="29" width="8" height="10" fill="#f8fafc" stroke="#d4af37" stroke-width="1" />
      <line x1="23" y1="31" x2="27" y2="31" stroke="#d4af37" stroke-width="1.5" />
      <line x1="23" y1="34" x2="27" y2="34" stroke="#d4af37" stroke-width="1.5" />
      <!-- Micro USB Trapezoid -->
      <rect x="-32" y="15" width="14" height="22" rx="2" fill="#1e293b" stroke="#cbd5e1" stroke-width="1.5" />
      <path d="M -29 29 L -21 29 L -23 37 L -27 37 Z" fill="#94a3b8" />
    `
  },
  {
    key: 'cables_otg_adapter',
    title: 'محولات وتوصيلات OTG',
    category: 'كابلات وتوصيلات الشحن',
    primary: '#ec4899',
    secondary: '#be185d',
    icon: `
      <!-- Compact Metal OTG Adapter -->
      <rect x="-24" y="-18" width="48" height="36" rx="6" fill="#1e293b" stroke="#ec4899" stroke-width="2.5" />
      <!-- Female USB 3.0 Jack (Blue internal) -->
      <rect x="-16" y="-8" width="32" height="16" rx="2" fill="#0284c7" stroke="#e2e8f0" stroke-width="1.5" />
      <!-- Male Type-C Plug protruding left -->
      <rect x="-38" y="-7" width="14" height="14" rx="4" fill="#cbd5e1" stroke="#ec4899" stroke-width="1.5" />
      <!-- Keychain loop -->
      <circle cx="28" cy="0" r="4" fill="none" stroke="#ec4899" stroke-width="2" />
      <text x="0" y="-24" font-family="monospace" font-size="8" font-weight="900" fill="#f472b6" text-anchor="middle">OTG 3.0</text>
    `
  },

  // 4. اللواصق والحمايات
  {
    key: 'protector_glass',
    title: 'لاصق شاشة زجاجي شفاف',
    category: 'اللواصق والحمايات',
    primary: '#38bdf8',
    secondary: '#0369a1',
    icon: `
      <!-- Glass Screen Protector Layer -->
      <rect x="-26" y="-44" width="52" height="84" rx="6" fill="#38bdf8" fill-opacity="0.15" stroke="#38bdf8" stroke-width="2.5" />
      <path d="M -16 -32 L 16 28" stroke="#ffffff" stroke-width="3" stroke-linecap="round" opacity="0.75" />
      <circle cx="0" cy="-38" r="2.5" fill="none" stroke="#38bdf8" stroke-width="2" />
      <!-- 9H Hardness Badge -->
      <circle cx="16" cy="28" r="9" fill="#0284c7" />
      <text x="16" y="31.5" font-family="sans-serif" font-size="7.5" font-weight="900" fill="#ffffff" text-anchor="middle">9H</text>
    `
  },
  {
    key: 'protector_matte',
    title: 'لاصق ليزر / ضد البصمة (مطفي)',
    category: 'اللواصق والحمايات',
    primary: '#64748b',
    secondary: '#334155',
    icon: `
      <!-- Matte Textured Protector -->
      <rect x="-26" y="-44" width="52" height="84" rx="6" fill="#1e293b" stroke="#94a3b8" stroke-width="2.5" />
      <!-- Anti-fingerprint fingerprint symbol with slash -->
      <path d="M -8 -10 C -8 -20, 8 -20, 8 -10 C 8 0, -4 6, 0 16" fill="none" stroke="#94a3b8" stroke-width="2" stroke-linecap="round" />
      <line x1="-14" y1="-14" x2="14" y2="14" stroke="#ef4444" stroke-width="2.5" />
      <text x="0" y="30" font-family="sans-serif" font-size="7.5" font-weight="900" fill="#cbd5e1" text-anchor="middle">MATTE</text>
    `
  },
  {
    key: 'protector_hydrogel',
    title: 'لاصق حراري / نانو (Hydrogel)',
    category: 'اللواصق والحمايات',
    primary: '#10b981',
    secondary: '#059669',
    icon: `
      <!-- Flexible curved hydrogel sheet -->
      <path d="M -24 -42 Q 0 -46 24 -42 Q 28 0 24 42 Q 0 46 -24 42 Q -28 0 -24 -42 Z" fill="#10b981" fill-opacity="0.18" stroke="#34d399" stroke-width="2.5" />
      <!-- Flexible bend waves -->
      <path d="M -16 -20 Q 0 -24 16 -20" fill="none" stroke="#a7f3d0" stroke-width="2" />
      <path d="M -16 0 Q 0 -4 16 0" fill="none" stroke="#a7f3d0" stroke-width="2" />
      <path d="M -16 20 Q 0 16 16 20" fill="none" stroke="#a7f3d0" stroke-width="2" />
      <text x="0" y="-2" font-family="sans-serif" font-size="7.5" font-weight="900" fill="#34d399" text-anchor="middle">NANO</text>
    `
  },
  {
    key: 'protector_ceramic_3d',
    title: 'لاصق 3D وسيراميك حماية كاملة',
    category: 'اللواصق والحمايات',
    primary: '#8b5cf6',
    secondary: '#6d28d9',
    icon: `
      <!-- Curved 3D Edge Protector -->
      <rect x="-26" y="-44" width="52" height="84" rx="8" fill="#1e1b4b" stroke="#8b5cf6" stroke-width="3" />
      <rect x="-22" y="-40" width="44" height="76" rx="5" fill="none" stroke="#c4b5fd" stroke-width="1.5" />
      <!-- 3D Diamond shield icon -->
      <polygon points="0,-16 14,-2 0,16 -14,-2" fill="#8b5cf6" fill-opacity="0.5" stroke="#ddd6fe" stroke-width="1.5" />
      <text x="0" y="30" font-family="sans-serif" font-size="8" font-weight="900" fill="#c4b5fd" text-anchor="middle">11D CERAMIC</text>
    `
  },
  {
    key: 'protector_camera_skin',
    title: 'حمايات عدسات الكاميرا والظهر',
    category: 'اللواصق والحمايات',
    primary: '#f43f5e',
    secondary: '#be123c',
    icon: `
      <!-- Camera Lens Protector Block (iPhone/Samsung Triple Ring) -->
      <rect x="-26" y="-36" width="52" height="52" rx="14" fill="#1e293b" stroke="#f43f5e" stroke-width="2.5" />
      <circle cx="-11" cy="-21" r="7.5" fill="#0f172a" stroke="#cbd5e1" stroke-width="2" />
      <circle cx="-11" cy="-21" r="3.5" fill="#38bdf8" />
      <circle cx="-11" cy="0" r="7.5" fill="#0f172a" stroke="#cbd5e1" stroke-width="2" />
      <circle cx="-11" cy="0" r="3.5" fill="#38bdf8" />
      <circle cx="11" cy="-10.5" r="7.5" fill="#0f172a" stroke="#cbd5e1" stroke-width="2" />
      <circle cx="11" cy="-10.5" r="3.5" fill="#38bdf8" />
      <circle cx="11" cy="8" r="2.5" fill="#f59e0b" />
    `
  },

  // 5. السماعات والصوتيات
  {
    key: 'audio_tws_earbuds',
    title: 'سماعات بلوتوث لاسلكية (TWS)',
    category: 'السماعات والصوتيات',
    primary: '#06b6d4',
    secondary: '#0891b2',
    icon: `
      <!-- TWS Charging Case -->
      <rect x="-28" y="-12" width="56" height="46" rx="14" fill="#1e293b" stroke="#06b6d4" stroke-width="2.5" />
      <line x1="-28" y1="2" x2="28" y2="2" stroke="#06b6d4" stroke-width="1.5" />
      <circle cx="0" cy="18" r="2" fill="#22d3ee" />
      <!-- Left & Right Earbuds sticking out -->
      <rect x="-18" y="-40" width="10" height="26" rx="5" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.5" />
      <circle cx="-13" cy="-35" r="6" fill="#f8fafc" />
      <rect x="8" y="-40" width="10" height="26" rx="5" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.5" />
      <circle cx="13" cy="-35" r="6" fill="#f8fafc" />
    `
  },
  {
    key: 'audio_neckband',
    title: 'سماعات رقبة رياضية',
    category: 'السماعات والصوتيات',
    primary: '#f97316',
    secondary: '#c2410c',
    icon: `
      <!-- Horseshoe Neckband Collar -->
      <path d="M -30 20 C -35 -20, 35 -20, 30 20" fill="none" stroke="#f97316" stroke-width="6" stroke-linecap="round" />
      <!-- Collar Pod Endpoints -->
      <rect x="-35" y="10" width="10" height="26" rx="4" fill="#1e293b" stroke="#cbd5e1" stroke-width="1.5" />
      <rect x="25" y="10" width="10" height="26" rx="4" fill="#1e293b" stroke="#cbd5e1" stroke-width="1.5" />
      <!-- Thin Earbud Wires -->
      <path d="M -30 36 C -20 45, -15 -10, -5 -25" fill="none" stroke="#f97316" stroke-width="1.5" />
      <circle cx="-5" cy="-25" r="4.5" fill="#e2e8f0" stroke="#f97316" stroke-width="1.5" />
      <path d="M 30 36 C 20 45, 15 -10, 5 -25" fill="none" stroke="#f97316" stroke-width="1.5" />
      <circle cx="5" cy="-25" r="4.5" fill="#e2e8f0" stroke="#f97316" stroke-width="1.5" />
    `
  },
  {
    key: 'audio_mono_earbud',
    title: 'سماعة أذن واحدة للمكالمات',
    category: 'السماعات والصوتيات',
    primary: '#14b8a6',
    secondary: '#0f766e',
    icon: `
      <!-- Single Mono Business Earbud -->
      <rect x="-8" y="-30" width="16" height="48" rx="8" fill="#1e293b" stroke="#14b8a6" stroke-width="2.5" />
      <!-- In-ear silicone bud -->
      <circle cx="10" cy="-18" r="9" fill="#0f172a" stroke="#14b8a6" stroke-width="2" />
      <!-- Mic boom slit & Call button -->
      <circle cx="0" cy="-6" r="4" fill="#14b8a6" />
      <line x1="0" y1="10" x2="0" y2="15" stroke="#94a3b8" stroke-width="2" />
      <!-- Over-ear hook -->
      <path d="M 0 -22 C -24 -28, -26 6, -10 14" fill="none" stroke="#64748b" stroke-width="2.5" stroke-linecap="round" />
    `
  },
  {
    key: 'audio_wired_earphones',
    title: 'سماعات سلكية تقليدية',
    category: 'السماعات والصوتيات',
    primary: '#cbd5e1',
    secondary: '#64748b',
    icon: `
      <!-- 3.5mm Gold Jack -->
      <rect x="-4" y="24" width="8" height="18" rx="2" fill="#1e293b" stroke="#cbd5e1" stroke-width="1.5" />
      <rect x="-2" y="36" width="4" height="12" fill="#eab308" />
      <!-- Y-Split Cable -->
      <path d="M 0 24 L 0 5 M 0 5 L -20 -15 M 0 5 L 20 -15" fill="none" stroke="#cbd5e1" stroke-width="2" />
      <!-- In-line mic pod -->
      <rect x="-16" y="-8" width="5" height="10" rx="1.5" fill="#334155" />
      <!-- Left and right earbud speakers -->
      <circle cx="-25" cy="-24" r="7" fill="#f8fafc" stroke="#64748b" stroke-width="1.5" />
      <circle cx="25" cy="-24" r="7" fill="#f8fafc" stroke="#64748b" stroke-width="1.5" />
    `
  },
  {
    key: 'audio_speaker_mp3',
    title: 'مكبر صوت وإم بي ثري (Speaker)',
    category: 'السماعات والصوتيات',
    primary: '#a855f7',
    secondary: '#7e22ce',
    icon: `
      <!-- Cylindrical Bluetooth Speaker -->
      <rect x="-26" y="-36" width="52" height="72" rx="14" fill="#1e1b4b" stroke="#a855f7" stroke-width="2.5" />
      <!-- Speaker Cones -->
      <circle cx="0" cy="-14" r="14" fill="#0f172a" stroke="#c084fc" stroke-width="2" />
      <circle cx="0" cy="-14" r="6" fill="#a855f7" />
      <circle cx="0" cy="18" r="14" fill="#0f172a" stroke="#c084fc" stroke-width="2" />
      <circle cx="0" cy="18" r="6" fill="#a855f7" />
      <!-- Sound waves -->
      <path d="M 32 -18 C 36 -14, 36 -10, 32 -6" fill="none" stroke="#c084fc" stroke-width="2" stroke-linecap="round" />
      <path d="M 36 -22 C 42 -14, 42 -6, 36 2" fill="none" stroke="#c084fc" stroke-width="2" stroke-linecap="round" />
    `
  },

  // 6. الشواحن والبطاريات والكهربائيات
  {
    key: 'power_wall_charger',
    title: 'شاحن منزلي سريع (PD)',
    category: 'الشواحن والكهربائيات',
    primary: '#eab308',
    secondary: '#ca8a04',
    icon: `
      <!-- Wall Adapter Body -->
      <rect x="-26" y="-28" width="52" height="60" rx="8" fill="#1e293b" stroke="#eab308" stroke-width="2.5" />
      <!-- Wall Prongs protruding top -->
      <rect x="-16" y="-44" width="6" height="16" fill="#cbd5e1" rx="1" />
      <rect x="10" y="-44" width="6" height="16" fill="#cbd5e1" rx="1" />
      <!-- Dual Ports: Type-C PD + USB-A -->
      <rect x="-12" y="-12" width="24" height="6" rx="2" fill="#0284c7" />
      <rect x="-8" y="4" width="16" height="6" rx="2.5" fill="#f59e0b" />
      <text x="0" y="24" font-family="monospace" font-size="8" font-weight="900" fill="#fde047" text-anchor="middle">PD 45W</text>
    `
  },
  {
    key: 'power_powerbank_car',
    title: 'باور بنك وشاحن سيارة',
    category: 'الشواحن والكهربائيات',
    primary: '#10b981',
    secondary: '#047857',
    icon: `
      <!-- Heavy Duty Power Bank -->
      <rect x="-24" y="-38" width="48" height="76" rx="8" fill="#0f172a" stroke="#10b981" stroke-width="2.5" />
      <!-- LED Battery Level Bar -->
      <rect x="-16" y="-28" width="32" height="6" rx="3" fill="#1e293b" />
      <circle cx="-10" cy="-25" r="1.5" fill="#10b981" />
      <circle cx="-4" cy="-25" r="1.5" fill="#10b981" />
      <circle cx="2" cy="-25" r="1.5" fill="#10b981" />
      <circle cx="8" cy="-25" r="1.5" fill="#10b981" />
      <!-- Lightning Power Icon -->
      <path d="M 2 -12 L -6 4 L 1 4 L -2 18 L 6 2 L -1 2 Z" fill="#34d399" />
      <text x="0" y="30" font-family="monospace" font-size="7.5" font-weight="900" fill="#6ee7b7" text-anchor="middle">20000 mAh</text>
    `
  },
  {
    key: 'power_portable_battery',
    title: 'خازن طاقة وبطارية متنقلة',
    category: 'الشواحن والكهربائيات',
    primary: '#f59e0b',
    secondary: '#b45309',
    icon: `
      <!-- Rugged Outdoor Battery Station -->
      <rect x="-32" y="-26" width="64" height="54" rx="8" fill="#1c1917" stroke="#f59e0b" stroke-width="2.5" />
      <!-- Carrying Handle -->
      <path d="M -16 -26 L -16 -38 L 16 -38 L 16 -26" fill="none" stroke="#f59e0b" stroke-width="3" stroke-linecap="round" />
      <!-- AC Sockets & USB display -->
      <circle cx="-16" cy="2" r="8" fill="#292524" stroke="#78350f" stroke-width="1.5" />
      <rect x="4" y="-6" width="16" height="16" rx="2" fill="#0369a1" />
      <circle cx="12" cy="18" r="3" fill="#ef4444" />
      <circle cx="-12" cy="18" r="3" fill="#22c55e" />
    `
  },
  {
    key: 'electronics_led_lamp',
    title: 'لمبة ليد وكشاف إضاءة',
    category: 'الشواحن والكهربائيات',
    primary: '#fbbf24',
    secondary: '#d97706',
    icon: `
      <!-- LED Light Bulb Silhouette -->
      <path d="M -16 -10 C -22 -22, -14 -38, 0 -38 C 14 -38, 22 -22, 16 -10 C 12 -2, 10 4, 10 12 L -10 12 C -10 4, -12 -2, -16 -10 Z" fill="#fef08a" stroke="#f59e0b" stroke-width="2.2" />
      <!-- Base Screw Thread -->
      <rect x="-8" y="12" width="16" height="4" fill="#94a3b8" />
      <rect x="-7" y="17" width="14" height="4" fill="#94a3b8" />
      <rect x="-5" y="22" width="10" height="4" fill="#64748b" rx="2" />
      <!-- Light Rays -->
      <line x1="0" y1="-44" x2="0" y2="-50" stroke="#f59e0b" stroke-width="2" stroke-linecap="round" />
      <line x1="-26" y1="-34" x2="-31" y2="-38" stroke="#f59e0b" stroke-width="2" stroke-linecap="round" />
      <line x1="26" y1="-34" x2="31" y2="-38" stroke="#f59e0b" stroke-width="2" stroke-linecap="round" />
    `
  },
  {
    key: 'electronics_fan',
    title: 'مروحة شحن ومكتب USB',
    category: 'الشواحن والكهربائيات',
    primary: '#38bdf8',
    secondary: '#0284c7',
    icon: `
      <!-- Fan Cage Circle -->
      <circle cx="0" cy="-16" r="26" fill="#0f172a" stroke="#38bdf8" stroke-width="2.5" />
      <!-- Fan Blades Rotating -->
      <circle cx="0" cy="-16" r="6" fill="#38bdf8" />
      <path d="M 0 -16 C -8 -30, -2 -38, 0 -38 C 2 -38, 8 -30, 0 -16 Z" fill="#7dd3fc" />
      <path d="M 0 -16 C 14 -22, 22 -16, 22 -14 C 22 -12, 14 -6, 0 -16 Z" fill="#7dd3fc" />
      <path d="M 0 -16 C -14 -10, -22 -16, -22 -18 C -22 -20, -14 -26, 0 -16 Z" fill="#7dd3fc" />
      <!-- Fan Stand Base -->
      <path d="M -3 10 L -3 28 L -18 36 L 18 36 L 3 28 L 3 10 Z" fill="#1e293b" stroke="#38bdf8" stroke-width="1.5" />
    `
  },
  {
    key: 'electronics_receiver_remote',
    title: 'رسيفر وريموت تحكم',
    category: 'الشواحن والكهربائيات',
    primary: '#ef4444',
    secondary: '#991b1b',
    icon: `
      <!-- TV Remote Control -->
      <rect x="-14" y="-44" width="28" height="88" rx="8" fill="#1e293b" stroke="#ef4444" stroke-width="2.2" />
      <!-- IR Blaster Top LED -->
      <circle cx="0" cy="-44" r="2" fill="#ef4444" />
      <!-- Power Button Red -->
      <circle cx="-6" cy="-34" r="3" fill="#ef4444" />
      <!-- Directional D-Pad -->
      <circle cx="0" cy="-14" r="8" fill="#334155" stroke="#94a3b8" stroke-width="1.5" />
      <circle cx="0" cy="-14" r="3" fill="#ef4444" />
      <!-- Number Pads Grid -->
      <rect x="-8" y="2" width="4" height="3" rx="0.5" fill="#94a3b8" />
      <rect x="-2" y="2" width="4" height="3" rx="0.5" fill="#94a3b8" />
      <rect x="4" y="2" width="4" height="3" rx="0.5" fill="#94a3b8" />
      <rect x="-8" y="8" width="4" height="3" rx="0.5" fill="#94a3b8" />
      <rect x="-2" y="8" width="4" height="3" rx="0.5" fill="#94a3b8" />
      <rect x="4" y="8" width="4" height="3" rx="0.5" fill="#94a3b8" />
    `
  },
  {
    key: 'electronics_recharge_card',
    title: 'كروت واشتراكات شحن وتغذية',
    category: 'الشواحن والكهربائيات',
    primary: '#f59e0b',
    secondary: '#b45309',
    icon: `
      <!-- Telecom Scratch Card Stack -->
      <rect x="-26" y="-28" width="52" height="34" rx="4" fill="#1e293b" stroke="#cbd5e1" stroke-width="1.5" transform="rotate(-8)" />
      <rect x="-28" y="-18" width="56" height="36" rx="5" fill="#0f172a" stroke="#f59e0b" stroke-width="2.2" />
      <!-- Scratch Off Silver Bar -->
      <rect x="-18" y="-6" width="36" height="12" rx="2" fill="#cbd5e1" stroke="#94a3b8" stroke-width="1" />
      <line x1="-12" y1="0" x2="12" y2="0" stroke="#64748b" stroke-width="2" stroke-dasharray="2,2" />
      <circle cx="20" cy="-10" r="3" fill="#eab308" />
      <!-- SIM Chip pattern -->
      <rect x="-22" y="-12" width="8" height="6" rx="1" fill="#eab308" />
    `
  },

  // 7. الجوالات والأجهزة الذكية
  {
    key: 'phone_samsung',
    title: 'هواتف سامسونج (Galaxy Series)',
    category: 'الجوالات والأجهزة الذكية',
    primary: '#3b82f6',
    secondary: '#1d4ed8',
    icon: `
      <!-- Samsung Galaxy Curved Body -->
      <rect x="-28" y="-48" width="56" height="96" rx="12" fill="#020617" stroke="#3b82f6" stroke-width="2.5" />
      <rect x="-25" y="-44" width="50" height="88" rx="9" fill="#090d16" />
      <!-- Infinity-O Center Punch Hole Camera -->
      <circle cx="0" cy="-38" r="2.2" fill="#1e293b" stroke="#3b82f6" stroke-width="1" />
      <!-- Wallpaper curved gradient -->
      <path d="M -20 -10 C 0 -30, 10 10, 20 20" stroke="#3b82f6" stroke-width="2.5" opacity="0.6" fill="none" />
      <path d="M -15 0 C 5 -20, 15 20, 20 30" stroke="#60a5fa" stroke-width="1.5" opacity="0.4" fill="none" />
      <!-- Subtle Samsung Logo text -->
      <text x="0" y="36" font-family="sans-serif" font-size="5.5" font-weight="900" fill="#94a3b8" text-anchor="middle" letter-spacing="1">SAMSUNG</text>
    `
  },
  {
    key: 'phone_iphone',
    title: 'هواتف آبل (Apple iPhone)',
    category: 'الجوالات والأجهزة الذكية',
    primary: '#a855f7',
    secondary: '#7e22ce',
    icon: `
      <!-- iPhone Flat-edge Titanium Chassis -->
      <rect x="-28" y="-48" width="56" height="96" rx="14" fill="#0f172a" stroke="#a855f7" stroke-width="2.5" />
      <rect x="-25" y="-44" width="50" height="88" rx="11" fill="#090d16" />
      <!-- Dynamic Island Pill Cutout -->
      <rect x="-9" y="-40" width="18" height="6" rx="3" fill="#000000" stroke="#334155" stroke-width="0.8" />
      <circle cx="4" cy="-37" r="1.5" fill="#38bdf8" />
      <!-- Apple Iconic Silhouette -->
      <path d="M 0 -2 C 4 -6, 8 -3, 8 2 C 8 7, 5 11, 0 11 C -5 11, -8 7, -8 2 C -8 -3, -4 -6, 0 -2 Z" fill="#c084fc" opacity="0.3" />
      <!-- Home Indicator Bar -->
      <rect x="-10" y="38" width="20" height="2" rx="1" fill="#ffffff" opacity="0.8" />
    `
  },
  {
    key: 'phone_redmi_xiaomi',
    title: 'هواتف شاومي وريدمي (Redmi)',
    category: 'الجوالات والأجهزة الذكية',
    primary: '#f97316',
    secondary: '#c2410c',
    icon: `
      <!-- Xiaomi Redmi Modern Phone -->
      <rect x="-28" y="-48" width="56" height="96" rx="10" fill="#0f172a" stroke="#f97316" stroke-width="2.5" />
      <rect x="-25" y="-44" width="50" height="88" rx="8" fill="#020617" />
      <circle cx="0" cy="-38" r="2" fill="#f97316" />
      <!-- Dynamic Wallpaper Lines -->
      <polygon points="-15,10 0,-15 15,10 0,35" fill="#f97316" fill-opacity="0.25" stroke="#fb923c" stroke-width="1.5" />
      <text x="0" y="34" font-family="sans-serif" font-size="6" font-weight="900" fill="#fdba74" text-anchor="middle" letter-spacing="0.5">Redmi</text>
    `
  },
  {
    key: 'phone_tecno_infinix',
    title: 'هواتف تكنو وإنفينكس (Spark & Hot)',
    category: 'الجوالات والأجهزة الذكية',
    primary: '#06b6d4',
    secondary: '#0891b2',
    icon: `
      <!-- Tecno / Infinix Trendy Style -->
      <rect x="-28" y="-48" width="56" height="96" rx="10" fill="#090d16" stroke="#06b6d4" stroke-width="2.5" />
      <rect x="-25" y="-44" width="50" height="88" rx="8" fill="#020617" />
      <circle cx="0" cy="-38" r="2" fill="#22d3ee" />
      <!-- Cyber Holographic Geometric Grid -->
      <path d="M -20 -15 L 0 0 L -20 15 M 20 -15 L 0 0 L 20 15" stroke="#22d3ee" stroke-width="1.8" opacity="0.5" fill="none" />
      <text x="0" y="34" font-family="sans-serif" font-size="6" font-weight="900" fill="#67e8f9" text-anchor="middle" letter-spacing="0.5">TECNO / INFINIX</text>
    `
  },
  {
    key: 'phone_generic',
    title: 'هاتف ذكي وجوال (Smartphone)',
    category: 'الجوالات والأجهزة الذكية',
    primary: '#d4af37',
    secondary: '#b45309',
    icon: `
      <!-- General Luxury Smartphone Device -->
      <rect x="-28" y="-48" width="56" height="96" rx="12" fill="#090d16" stroke="url(#metal)" stroke-width="2.5" />
      <rect x="-25" y="-44" width="50" height="88" rx="9" fill="#020617" />
      <circle cx="0" cy="-38" r="2.2" fill="#d4af37" />
      <!-- Luxury Gold Emblem -->
      <circle cx="0" cy="-2" r="14" fill="none" stroke="#d4af37" stroke-width="1.5" stroke-dasharray="3,2" />
      <polygon points="0,-10 8,-2 0,6 -8,-2" fill="#f59e0b" opacity="0.6" />
      <rect x="-10" y="38" width="20" height="2" rx="1" fill="#f59e0b" />
    `
  },

  // 8. الإكسسوارات والمحافظ
  {
    key: 'accessories_case_cover',
    title: 'كفر وجراب حماية للجوال',
    category: 'الإكسسوارات والمحافظ',
    primary: '#e11d48',
    secondary: '#9f1239',
    icon: `
      <!-- Rugged Armored Phone Case -->
      <rect x="-28" y="-46" width="56" height="92" rx="14" fill="#1e293b" stroke="#e11d48" stroke-width="3" />
      <!-- Reinforced Bumper Corners -->
      <rect x="-32" y="-44" width="8" height="14" rx="2" fill="#e11d48" />
      <rect x="24" y="-44" width="8" height="14" rx="2" fill="#e11d48" />
      <rect x="-32" y="30" width="8" height="14" rx="2" fill="#e11d48" />
      <rect x="24" y="30" width="8" height="14" rx="2" fill="#e11d48" />
      <!-- Textured Carbon Fiber Back -->
      <rect x="-20" y="-36" width="40" height="72" rx="8" fill="#0f172a" stroke="#f43f5e" stroke-width="1" />
      <!-- Magnetic Ring kickstand (MagSafe style) -->
      <circle cx="0" cy="0" r="14" fill="none" stroke="#f43f5e" stroke-width="2.5" />
      <line x1="0" y1="14" x2="0" y2="22" stroke="#f43f5e" stroke-width="2.5" />
    `
  },
  {
    key: 'accessories_wallet_holder',
    title: 'محفظة وحامل بطاقات للجوال',
    category: 'الإكسسوارات والمحافظ',
    primary: '#b45309',
    secondary: '#78350f',
    icon: `
      <!-- Leather Flip Wallet Cover -->
      <rect x="-30" y="-44" width="60" height="88" rx="8" fill="#451a03" stroke="#b45309" stroke-width="2.5" />
      <!-- Leather stitching line -->
      <rect x="-26" y="-40" width="52" height="80" rx="5" fill="none" stroke="#d97706" stroke-width="1.2" stroke-dasharray="3,2" />
      <!-- Credit Card Pocket Slit -->
      <path d="M -20 -15 Q 0 -10 20 -15" fill="none" stroke="#f59e0b" stroke-width="2" />
      <rect x="-16" y="-28" width="32" height="12" rx="2" fill="#d97706" />
      <!-- Magnetic Clasp Strap -->
      <path d="M 24 -6 L 35 -6 L 35 6 L 24 6 Z" fill="#b45309" stroke="#fbbf24" stroke-width="1" />
      <circle cx="30" cy="0" r="2.5" fill="#fde68a" />
    `
  },
  {
    key: 'accessories_car_mount',
    title: 'حامل ومثبت هاتف للسيارة',
    category: 'الإكسسوارات والمحافظ',
    primary: '#64748b',
    secondary: '#334155',
    icon: `
      <!-- Car Air Vent Mount Base -->
      <circle cx="0" cy="-6" r="22" fill="#1e293b" stroke="#cbd5e1" stroke-width="2.5" />
      <!-- Magnetic Pad with Logo -->
      <circle cx="0" cy="-6" r="15" fill="#0f172a" stroke="#d4af37" stroke-width="2" />
      <polygon points="0,-14 6,-6 0,2 -6,-6" fill="#f59e0b" />
      <!-- Vent Grip Prong Clamps -->
      <path d="M -8 16 L -8 38 M 0 16 L 0 42 M 8 16 L 8 38" stroke="#94a3b8" stroke-width="3" stroke-linecap="round" />
    `
  },
  {
    key: 'general_default_product',
    title: 'صنف تقني معتمد',
    category: 'منتج معتمد',
    primary: '#d4af37',
    secondary: '#f59e0b',
    icon: `
      <!-- Luxury Hardware Box / Tech Shield -->
      <polygon points="0,-36 32,-18 32,20 0,38 -32,20 -32,-18" fill="#0f172a" stroke="url(#metal)" stroke-width="2.5" />
      <polygon points="0,-24 20,-12 20,12 0,24 -20,12 -20,-12" fill="none" stroke="#38bdf8" stroke-width="1.5" />
      <circle cx="0" cy="0" r="7" fill="#d4af37" />
      <text x="0" y="3" font-family="sans-serif" font-size="8" font-weight="900" fill="#090d16" text-anchor="middle">JAM</text>
    `
  }
];

// Write individual SVG files to public/assets/placeholders/
console.log(`🚀 Writing ${placeholders.length} high-definition vector SVGs to ${targetDir}...`);
const fileMap = {};

placeholders.forEach(p => {
  const fileName = `${p.key}.svg`;
  const filePath = path.join(targetDir, fileName);
  const svgContent = createSvg(p.title, p.category, p.primary, p.secondary, p.icon);
  fs.writeFileSync(filePath, svgContent, 'utf8');
  fileMap[p.key] = {
    key: p.key,
    title: p.title,
    category: p.category,
    path: `/assets/placeholders/${fileName}`,
    svg: svgContent
  };
});

console.log(`✅ ${placeholders.length} SVG files generated successfully in public/assets/placeholders/`);

// Now generate src/constants/productPlaceholders.ts with embedded Data URIs + local path references
const tsContent = `/**
 * 📦 productPlaceholders.ts
 * =========================================================================
 * JAM System Pro - Built-in Local Product Assets & Offline Vector Placeholders
 * =========================================================================
 * Ultra-fast 0ms local vector illustrations embedded as data URIs and local asset paths.
 * Guarantees crisp, instant, zero-data rendering on Mobile (APK), Desktop (EXE) & Web.
 */

export interface ProductPlaceholderDefinition {
  key: string;
  title: string;
  category: string;
  assetPath: string;
  dataUri: string;
  keywords: string[];
}

export const PRODUCT_PLACEHOLDERS: Record<string, ProductPlaceholderDefinition> = {
${placeholders.map(p => {
  const svgClean = createSvg(p.title, p.category, p.primary, p.secondary, p.icon)
    .replace(/\s+/g, ' ')
    .trim();
  const dataUri = `data:image/svg+xml;utf8,${encodeURIComponent(svgClean)}`;
  return `  ${JSON.stringify(p.key)}: {
    key: ${JSON.stringify(p.key)},
    title: ${JSON.stringify(p.title)},
    category: ${JSON.stringify(p.category)},
    assetPath: "/assets/placeholders/${p.key}.svg",
    dataUri: "${dataUri}",
    keywords: []
  },`;
}).join('\n')}
};

export const DEFAULT_PLACEHOLDER_KEY = 'general_default_product';
export const DEFAULT_PRODUCT_PLACEHOLDER = PRODUCT_PLACEHOLDERS[DEFAULT_PLACEHOLDER_KEY];
`;

const tsFilePath = path.join(__dirname, '..', 'src', 'constants', 'productPlaceholders.ts');
fs.writeFileSync(tsFilePath, tsContent, 'utf8');
console.log(`✅ Generated src/constants/productPlaceholders.ts successfully!`);

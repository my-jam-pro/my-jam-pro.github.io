const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

function resolveMasterIcon(candidates) {
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

const MERCHANT_MASTER_CANDIDATES = [
  'src/assets/images/merchant_erp_icon_1796596160609.jpg',
  'public/assets/icons/merchant-app-icon-1024.png',
  'public/assets/icons/merchant-app-icon.png',
];
const CUSTOMER_MASTER_CANDIDATES = [
  'src/assets/images/store_pro_citizen_icon_1796683327598.jpg',
  'public/assets/icons/customer-vip-icon-1024.png',
  'public/assets/icons/customer-vip-icon.png',
];

/**
 * Creates a rounded squircle SVG mask with a subtle royal gold rim for crisp icon presentation
 */
function createRoundedMaskSvg(size, radius) {
  return Buffer.from(`
    <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg">
      <rect x="0" y="0" width="${size}" height="${size}" rx="${radius}" ry="${radius}" fill="#ffffff"/>
    </svg>
  `);
}

function createRoyalBorderOverlaySvg(size, radius, borderColor1, borderColor2) {
  const strokeWidth = Math.max(2, Math.round(size * 0.02));
  const half = strokeWidth / 2;
  return Buffer.from(`
    <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="royalRim" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#FFF2B2" />
          <stop offset="35%" stop-color="${borderColor1}" />
          <stop offset="70%" stop-color="${borderColor2}" />
          <stop offset="100%" stop-color="#FDE047" />
        </linearGradient>
      </defs>
      <rect
        x="${half}"
        y="${half}"
        width="${size - strokeWidth}"
        height="${size - strokeWidth}"
        rx="${Math.max(1, radius - half)}"
        ry="${Math.max(1, radius - half)}"
        fill="none"
        stroke="url(#royalRim)"
        stroke-width="${strokeWidth}"
      />
    </svg>
  `);
}

async function renderRoyalIconAtSize(masterBuffer, size, isRounded = true, accentColor = '#D4AF37', alreadyStyledPng = false) {
  if (alreadyStyledPng) {
    return sharp(masterBuffer)
      .resize(size, size, {
        fit: 'contain',
        background: { r: 0, g: 0, b: 0, alpha: 0 },
        kernel: sharp.kernel.lanczos3,
      })
      .sharpen({
        sigma: size <= 64 ? 1.0 : 0.7,
      })
      .png({ quality: 100, compressionLevel: 6 })
      .toBuffer();
  }

  const radius = isRounded ? Math.round(size * 0.20) : 0;

  // Trim any white/outer border slightly (zoom 106%) so the 3D emblem fills the squircle edge-to-edge with zero white corners
  const zoomSize = Math.round(size * 1.06);
  let pipeline = sharp(masterBuffer)
    .flatten({ background: '#040B24' })
    .resize(zoomSize, zoomSize, {
      fit: 'cover',
      position: 'centre',
      kernel: sharp.kernel.lanczos3,
    })
    .extract({
      left: Math.floor((zoomSize - size) / 2),
      top: Math.floor((zoomSize - size) / 2),
      width: size,
      height: size,
    })
    .sharpen({
      sigma: size <= 64 ? 1.2 : 0.85,
      m1: 1.0,
      m2: 2.0,
    });

  if (isRounded) {
    const resizedBuf = await pipeline.png().toBuffer();
    const maskSvg = createRoundedMaskSvg(size, radius);
    const borderSvg = createRoyalBorderOverlaySvg(size, radius, '#F59E0B', accentColor);

    return sharp(resizedBuf)
      .composite([
        { input: maskSvg, blend: 'dest-in' },
        { input: borderSvg, blend: 'over' },
      ])
      .png({ quality: 100, compressionLevel: 6 })
      .toBuffer();
  }

  return pipeline.png({ quality: 100, compressionLevel: 6 }).toBuffer();
}

async function generateIcons() {
  console.log('👑 Generating Ultra-Luxury Royal Application Icons (Merchant EXE/APK & Citizen VIP)...');

  const merchantSourcePath = resolveMasterIcon(MERCHANT_MASTER_CANDIDATES);
  const customerSourcePath = resolveMasterIcon(CUSTOMER_MASTER_CANDIDATES);

  if (!merchantSourcePath) {
    throw new Error(`Missing merchant master icon (checked: ${MERCHANT_MASTER_CANDIDATES.join(', ')})`);
  }
  if (!customerSourcePath) {
    throw new Error(`Missing customer master icon (checked: ${CUSTOMER_MASTER_CANDIDATES.join(', ')})`);
  }

  const merchantAlreadyStyled = merchantSourcePath.endsWith('.png');
  const customerAlreadyStyled = customerSourcePath.endsWith('.png');
  const merchantMasterBuf = fs.readFileSync(merchantSourcePath);
  const customerMasterBuf = fs.readFileSync(customerSourcePath);

  // Ensure directories exist
  fs.mkdirSync('public/assets/icons', { recursive: true });
  fs.mkdirSync('src/assets/icons', { recursive: true });
  fs.mkdirSync('build', { recursive: true });

  // 1. Render Merchant Royal Icons (1024, 512, 192)
  console.log(`🖼️ Rendering Merchant Royal Icons from ${merchantSourcePath}...`);
  const merchant1024 = await renderRoyalIconAtSize(merchantMasterBuf, 1024, true, '#00F0FF', merchantAlreadyStyled);
  const merchant512 = await renderRoyalIconAtSize(merchantMasterBuf, 512, true, '#00F0FF', merchantAlreadyStyled);
  const merchant192 = await renderRoyalIconAtSize(merchantMasterBuf, 192, true, '#00F0FF', merchantAlreadyStyled);

  fs.writeFileSync('public/assets/icons/merchant-app-icon-1024.png', merchant1024);
  fs.writeFileSync('public/assets/icons/merchant-app-icon.png', merchant512);
  fs.writeFileSync('public/assets/icons/merchant-app-icon-192.png', merchant192);
  fs.writeFileSync('src/assets/icons/merchant-app-icon.png', merchant512);

  // 2. Render Citizen / Customer VIP Royal Icons (1024, 512, 192)
  console.log(`🖼️ Rendering Citizen VIP Royal Icons from ${customerSourcePath}...`);
  const customer1024 = await renderRoyalIconAtSize(customerMasterBuf, 1024, true, '#A855F7', customerAlreadyStyled);
  const customer512 = await renderRoyalIconAtSize(customerMasterBuf, 512, true, '#A855F7', customerAlreadyStyled);
  const customer192 = await renderRoyalIconAtSize(customerMasterBuf, 192, true, '#A855F7', customerAlreadyStyled);

  fs.writeFileSync('public/assets/icons/customer-vip-icon-1024.png', customer1024);
  fs.writeFileSync('public/assets/icons/customer-vip-icon.png', customer512);
  fs.writeFileSync('public/assets/icons/customer-vip-icon-192.png', customer192);
  fs.writeFileSync('src/assets/icons/customer-vip-icon.png', customer512);

  // 3. Create high-res embedded SVG wrappers so any .svg consumer renders the exact royal 3D art
  const merchantBase64 = `data:image/png;base64,${merchant512.toString('base64')}`;
  const customerBase64 = `data:image/png;base64,${customer512.toString('base64')}`;

  const merchantSvg = `<svg width="512" height="512" viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">
  <image width="512" height="512" xlink:href="${merchantBase64}" href="${merchantBase64}" />
</svg>`;

  const customerSvg = `<svg width="512" height="512" viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">
  <image width="512" height="512" xlink:href="${customerBase64}" href="${customerBase64}" />
</svg>`;

  fs.writeFileSync('public/assets/icons/merchant-icon.svg', merchantSvg);
  fs.writeFileSync('public/assets/icons/customer-icon.svg', customerSvg);

  // 4. Generate Multi-Resolution Windows .ICO bundles for EXE & Favicon
  console.log('💻 Creating multi-resolution Windows .ICO bundles for EXE & Desktop...');
  try {
    const mod = require('png-to-ico');
    const pngToIco = mod.default || mod;

    const m256 = await renderRoyalIconAtSize(merchantMasterBuf, 256, true, '#00F0FF', merchantAlreadyStyled);
    const m128 = await renderRoyalIconAtSize(merchantMasterBuf, 128, true, '#00F0FF', merchantAlreadyStyled);
    const m64 = await renderRoyalIconAtSize(merchantMasterBuf, 64, true, '#00F0FF', merchantAlreadyStyled);
    const m48 = await renderRoyalIconAtSize(merchantMasterBuf, 48, true, '#00F0FF', merchantAlreadyStyled);
    const m32 = await renderRoyalIconAtSize(merchantMasterBuf, 32, true, '#00F0FF', merchantAlreadyStyled);
    const m16 = await renderRoyalIconAtSize(merchantMasterBuf, 16, true, '#00F0FF', merchantAlreadyStyled);
    const merchantIcoBuf = await pngToIco([m256, m128, m64, m48, m32, m16]);

    fs.writeFileSync('public/assets/icons/merchant-app-icon.ico', merchantIcoBuf);
    fs.writeFileSync('public/icon.ico', merchantIcoBuf);
    fs.writeFileSync('build/icon.ico', merchantIcoBuf);
    fs.writeFileSync('public/favicon.ico', await pngToIco([m48, m32, m16]));

    const c256 = await renderRoyalIconAtSize(customerMasterBuf, 256, true, '#A855F7', customerAlreadyStyled);
    const c128 = await renderRoyalIconAtSize(customerMasterBuf, 128, true, '#A855F7', customerAlreadyStyled);
    const c64 = await renderRoyalIconAtSize(customerMasterBuf, 64, true, '#A855F7', customerAlreadyStyled);
    const c48 = await renderRoyalIconAtSize(customerMasterBuf, 48, true, '#A855F7', customerAlreadyStyled);
    const c32 = await renderRoyalIconAtSize(customerMasterBuf, 32, true, '#A855F7', customerAlreadyStyled);
    const c16 = await renderRoyalIconAtSize(customerMasterBuf, 16, true, '#A855F7', customerAlreadyStyled);
    const customerIcoBuf = await pngToIco([c256, c128, c64, c48, c32, c16]);
    fs.writeFileSync('public/assets/icons/customer-vip-icon.ico', customerIcoBuf);

    console.log('✅ Generated multi-resolution Windows ICO files (Merchant: ' + merchantIcoBuf.length + ' bytes, Citizen: ' + customerIcoBuf.length + ' bytes)');
  } catch (icoErr) {
    console.warn('⚠️ png-to-ico warning:', icoErr.message);
  }

  // 5. Write src/constants/appIcons.ts with real embedded Base64 Data URIs (256x256 crisp PNG)
  console.log('🔒 Updating src/constants/appIcons.ts with Royal Icon paths & embedded Base64 Data URIs...');
  const m256ForDataUri = await renderRoyalIconAtSize(merchantMasterBuf, 256, true, '#00F0FF', merchantAlreadyStyled);
  const c256ForDataUri = await renderRoyalIconAtSize(customerMasterBuf, 256, true, '#A855F7', customerAlreadyStyled);
  const merchantDataUri = `data:image/png;base64,${m256ForDataUri.toString('base64')}`;
  const customerDataUri = `data:image/png;base64,${c256ForDataUri.toString('base64')}`;

  const appIconsTsContent = `/**
 * 👑 OFFICIAL ROYAL APPLICATION ICONS (MERCHANT EXE/APK & CITIZEN VIP)
 * 
 * 1. Merchant & Enterprise Store Pro (Royal 24K Gold Crown & Diamond Financial Shield):
 *    - Android APK: JAM-System-Pro-Store.apk
 *    - Windows EXE: JAM-System-Pro-Setup.exe
 *    - Merchant Dashboard, Invoices & Financial Reports
 * 
 * 2. Citizen & VIP Customer Portal (Royal Emerald-Sapphire & 24K Gold Luxury Bag with Crown):
 *    - Android APK: JAM-Care-Portal-VIP-Customer.apk
 *    - Citizen Shopping Portal, VIP Ledger & Account Statements
 */

export const APP_ICONS = {
  // 🏢 تطبيق التجار والمنظومة الشاملة (EXE / APK)
  merchant: {
    id: 'merchant-store-pro',
    title: 'JAM System Pro - تطبيق التجار والمنظومة المحاسبية',
    path: '/assets/icons/merchant-app-icon.png',
    path1024: '/assets/icons/merchant-app-icon-1024.png',
    path192: '/assets/icons/merchant-app-icon-192.png',
    icoPath: '/assets/icons/merchant-app-icon.ico',
    svgPath: '/assets/icons/merchant-icon.svg',
    dataUri: '${merchantDataUri}',
  },

  // 👑 تطبيق الزبائن والمواطنين VIP
  customerVip: {
    id: 'customer-care-vip',
    title: 'Store Pro VIP - تطبيق الزبائن والمواطنين',
    path: '/assets/icons/customer-vip-icon.png',
    path1024: '/assets/icons/customer-vip-icon-1024.png',
    path192: '/assets/icons/customer-vip-icon-192.png',
    icoPath: '/assets/icons/customer-vip-icon.ico',
    svgPath: '/assets/icons/customer-icon.svg',
    dataUri: '${customerDataUri}',
  }
} as const;

export type AppIconType = typeof APP_ICONS;
export default APP_ICONS;
`;

  fs.writeFileSync('src/constants/appIcons.ts', appIconsTsContent);
  console.log('✅ Royal Icons Generation Completed Successfully!');
}

generateIcons().catch(err => {
  console.error('❌ Error generating royal icons:', err);
  process.exit(1);
});

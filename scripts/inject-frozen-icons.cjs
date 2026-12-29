const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

/**
 * 👑 ROYAL HARDENED ICON & SPLASH INJECTOR FOR ANDROID APK & WINDOWS EXE BUILDS
 * Applies the Royal Merchant or Royal Citizen VIP icon across all launcher mipmaps,
 * adaptive icon layers, splash screens, Windows .ICO bundles, and web manifests.
 */
async function injectFrozenIcons() {
  const variantCode = process.argv[2] || 'JAM_STORE';
  console.log(`👑 Injecting Royal Icons & Splash Screens for variant: [${variantCode}]...`);

  const isCustomerVariant = variantCode.includes('CUSTOMER') || variantCode.includes('PORTAL');
  const sourceIconPath = isCustomerVariant
    ? 'public/assets/icons/customer-vip-icon-1024.png'
    : 'public/assets/icons/merchant-app-icon-1024.png';

  const sourceMasterJpg = isCustomerVariant
    ? 'src/assets/images/store_pro_citizen_icon_1796683327598.jpg'
    : 'src/assets/images/merchant_erp_icon_1796596160609.jpg';

  const effectiveSource = fs.existsSync(sourceIconPath) ? sourceIconPath : sourceMasterJpg;

  if (!fs.existsSync(effectiveSource)) {
    console.error(`❌ Source icon not found at: ${effectiveSource}`);
    process.exit(1);
  }

  const iconBuffer = fs.readFileSync(effectiveSource);
  const fullBleedBuffer = fs.existsSync(sourceMasterJpg)
    ? fs.readFileSync(sourceMasterJpg)
    : iconBuffer;

  // 1. Android Mipmap Densities & Adaptive Icon Foregrounds
  const mipmaps = [
    { dir: 'mipmap-mdpi', size: 48, fgSize: 108 },
    { dir: 'mipmap-hdpi', size: 72, fgSize: 162 },
    { dir: 'mipmap-xhdpi', size: 96, fgSize: 216 },
    { dir: 'mipmap-xxhdpi', size: 144, fgSize: 324 },
    { dir: 'mipmap-xxxhdpi', size: 192, fgSize: 432 },
  ];

  const splashBg = isCustomerVariant
    ? { r: 4, g: 11, b: 36, alpha: 1 } // #040B24 Deep Royal Sapphire
    : { r: 5, g: 8, b: 20, alpha: 1 }; // #050814 Royal Obsidian Navy

  const splashConfigs = [
    { dir: 'drawable', width: 1080, height: 1920, iconSize: 380 },
    { dir: 'drawable-port-mdpi', width: 320, height: 480, iconSize: 140 },
    { dir: 'drawable-port-hdpi', width: 480, height: 800, iconSize: 210 },
    { dir: 'drawable-port-xhdpi', width: 720, height: 1280, iconSize: 300 },
    { dir: 'drawable-port-xxhdpi', width: 960, height: 1600, iconSize: 380 },
    { dir: 'drawable-port-xxxhdpi', width: 1280, height: 1920, iconSize: 460 },
    { dir: 'drawable-land-mdpi', width: 480, height: 320, iconSize: 140 },
    { dir: 'drawable-land-hdpi', width: 800, height: 480, iconSize: 210 },
    { dir: 'drawable-land-xhdpi', width: 1280, height: 720, iconSize: 300 },
    { dir: 'drawable-land-xxhdpi', width: 1600, height: 960, iconSize: 380 },
    { dir: 'drawable-land-xxxhdpi', width: 1920, height: 1280, iconSize: 460 },
  ];

  const resBase = 'android/app/src/main/res';
  if (fs.existsSync(resBase)) {
    console.log(`📱 Injecting Royal Android Mipmaps & Splash Screens into ${resBase}...`);
    for (const m of mipmaps) {
      const targetDir = path.join(resBase, m.dir);
      fs.mkdirSync(targetDir, { recursive: true });

      const resizedLauncher = await sharp(iconBuffer)
        .resize(m.size, m.size, { kernel: sharp.kernel.lanczos3 })
        .sharpen()
        .png({ quality: 100 })
        .toBuffer();

      // Round icon mask for ic_launcher_round.png
      const circleMask = Buffer.from(
        `<svg width="${m.size}" height="${m.size}"><circle cx="${m.size / 2}" cy="${m.size / 2}" r="${m.size / 2}" fill="#fff"/></svg>`
      );
      const resizedRound = await sharp(iconBuffer)
        .resize(m.size, m.size, { kernel: sharp.kernel.lanczos3 })
        .sharpen()
        .composite([{ input: circleMask, blend: 'dest-in' }])
        .png({ quality: 100 })
        .toBuffer();

      // Adaptive foreground (108dp canvas with safe zone center so Android 8+ launchers show a bold, large icon)
      const innerSize = Math.round(m.fgSize * 0.80);
      const innerIcon = await sharp(iconBuffer)
        .resize(innerSize, innerSize, { kernel: sharp.kernel.lanczos3 })
        .sharpen()
        .png()
        .toBuffer();

      const adaptiveForeground = await sharp({
        create: {
          width: m.fgSize,
          height: m.fgSize,
          channels: 4,
          background: splashBg,
        },
      })
        .composite([{ input: innerIcon, gravity: 'centre' }])
        .png({ quality: 100 })
        .toBuffer();

      fs.writeFileSync(path.join(targetDir, 'ic_launcher.png'), resizedLauncher);
      fs.writeFileSync(path.join(targetDir, 'ic_launcher_round.png'), resizedRound);
      fs.writeFileSync(path.join(targetDir, 'ic_launcher_foreground.png'), adaptiveForeground);
      fs.writeFileSync(path.join(targetDir, 'ic_launcher_round_foreground.png'), adaptiveForeground);
      fs.writeFileSync(path.join(targetDir, 'ic_notification.png'), resizedLauncher);
    }

    // Update ic_launcher_background color in values/ic_launcher_background.xml if present
    const valuesDir = path.join(resBase, 'values');
    fs.mkdirSync(valuesDir, { recursive: true });
    const bgHex = isCustomerVariant ? '#040B24' : '#050814';
    fs.writeFileSync(
      path.join(valuesDir, 'ic_launcher_background.xml'),
      `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${bgHex}</color>\n</resources>\n`
    );

    // Generate Royal Splash Screens
    for (const sc of splashConfigs) {
      const targetDir = path.join(resBase, sc.dir);
      fs.mkdirSync(targetDir, { recursive: true });

      const centeredIcon = await sharp(iconBuffer)
        .resize(sc.iconSize, sc.iconSize, { fit: 'contain', kernel: sharp.kernel.lanczos3 })
        .sharpen()
        .png()
        .toBuffer();

      const splashScreen = await sharp({
        create: {
          width: sc.width,
          height: sc.height,
          channels: 4,
          background: splashBg,
        },
      })
        .composite([
          {
            input: centeredIcon,
            gravity: 'centre',
          },
        ])
        .png({ quality: 100 })
        .toBuffer();

      fs.writeFileSync(path.join(targetDir, 'splash.png'), splashScreen);
    }
  }

  // Replace root splash resources
  const rootSplash = await sharp({
    create: {
      width: 1080,
      height: 1920,
      channels: 4,
      background: splashBg,
    },
  })
    .composite([
      {
        input: await sharp(iconBuffer).resize(420, 420, { fit: 'contain' }).sharpen().png().toBuffer(),
        gravity: 'centre',
      },
    ])
    .png({ quality: 100 })
    .toBuffer();

  fs.mkdirSync('assets', { recursive: true });
  fs.mkdirSync('resources', { recursive: true });
  fs.writeFileSync('assets/splash.png', rootSplash);
  fs.writeFileSync('resources/splash.png', rootSplash);
  fs.writeFileSync('public/splash.png', rootSplash);

  // 2. Windows EXE Icon Placement
  const publicIconsDir = 'public/assets/icons';
  fs.mkdirSync(publicIconsDir, { recursive: true });
  fs.mkdirSync('build', { recursive: true });

  try {
    const mod = require('png-to-ico');
    const pngToIco = mod.default || mod;
    const buf256 = await sharp(iconBuffer).resize(256, 256).sharpen().png().toBuffer();
    const buf128 = await sharp(iconBuffer).resize(128, 128).sharpen().png().toBuffer();
    const buf64 = await sharp(iconBuffer).resize(64, 64).sharpen().png().toBuffer();
    const buf48 = await sharp(iconBuffer).resize(48, 48).sharpen().png().toBuffer();
    const buf32 = await sharp(iconBuffer).resize(32, 32).sharpen().png().toBuffer();
    const buf16 = await sharp(iconBuffer).resize(16, 16).sharpen().png().toBuffer();
    const icoBuf = await pngToIco([buf256, buf128, buf64, buf48, buf32, buf16]);

    fs.writeFileSync('public/icon.ico', icoBuf);
    fs.writeFileSync('build/icon.ico', icoBuf);
    if (isCustomerVariant) {
      fs.writeFileSync('public/assets/icons/customer-vip-icon.ico', icoBuf);
    } else {
      fs.writeFileSync('public/assets/icons/merchant-app-icon.ico', icoBuf);
    }
    console.log('✅ Injected multi-resolution Royal Windows ICO icons into public/ and build/');
  } catch (e) {
    if (fs.existsSync('public/assets/icons/merchant-app-icon.ico')) {
      fs.copyFileSync('public/assets/icons/merchant-app-icon.ico', 'public/icon.ico');
      fs.copyFileSync('public/assets/icons/merchant-app-icon.ico', 'build/icon.ico');
    }
  }

  // 3. Web & Dist Asset Brand Isolation for Customer Variant
  if (isCustomerVariant) {
    console.log('👑 Applying Royal Citizen VIP Brand Isolation to dist and public assets...');
    const distIconsDir = 'dist/assets/icons';
    if (fs.existsSync(distIconsDir)) {
      fs.copyFileSync('public/assets/icons/customer-vip-icon.png', path.join(distIconsDir, 'merchant-app-icon.png'));
      fs.copyFileSync('public/assets/icons/customer-vip-icon-1024.png', path.join(distIconsDir, 'merchant-app-icon-1024.png'));
      fs.copyFileSync('public/assets/icons/customer-vip-icon-192.png', path.join(distIconsDir, 'merchant-app-icon-192.png'));
      fs.copyFileSync('public/assets/icons/customer-vip-icon.png', path.join(distIconsDir, 'customer-vip-icon.png'));
    }

    const distHtml = 'dist/index.html';
    if (fs.existsSync(distHtml)) {
      let html = fs.readFileSync(distHtml, 'utf8');
      html = html.replace(/<title>.*?<\/title>/, '<title>Store Pro VIP - تطبيق الزبائن والمواطنين</title>');
      html = html.replace(/merchant-app-icon/g, 'customer-vip-icon');
      fs.writeFileSync(distHtml, html, 'utf8');
    }
  }

  console.log(`✅ Royal icons & Splash Screens successfully deployed for ${variantCode}`);
}

injectFrozenIcons().catch(err => {
  console.error('❌ Failed deploying royal icons:', err);
  process.exit(1);
});

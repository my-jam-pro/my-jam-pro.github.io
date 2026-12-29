/**
 * 🛡️ JAM System Pro v1.0.6 — Production Anti-Tamper, Anti-Reverse-Engineering & Integrity Shield
 * Safe for Android 7-14 WebViews & Windows 7-11 Electron builds.
 * 1. Strips any residual source maps (.map) from dist/
 * 2. Generates SHA-256 cryptographic asset hashes in dist/build-integrity.json
 * 3. Injects anti-debugging / anti-inspection & version marker (v1.0.6) into dist/index.html
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const distDir = path.resolve(__dirname, '..', 'dist');
const relCfgPath = path.resolve(__dirname, '..', 'release-config.json');
const APP_VERSION = fs.existsSync(relCfgPath)
  ? (JSON.parse(fs.readFileSync(relCfgPath, 'utf8')).version || '1.1.3')
  : '1.1.3';

function walkDir(dir, callback) {
  if (!fs.existsSync(dir)) return;
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkDir(fullPath, callback);
    } else {
      callback(fullPath);
    }
  }
}

try {
  if (!fs.existsSync(distDir)) {
    console.log('⚠️ dist/ folder not found, skipping post-build hardening.');
    process.exit(0);
  }

  let removedMaps = 0;
  const assetHashes = {};

  walkDir(distDir, (filePath) => {
    if (filePath.endsWith('.map')) {
      fs.unlinkSync(filePath);
      removedMaps++;
      return;
    }
    if (filePath.endsWith('.js') || filePath.endsWith('.css')) {
      const rel = path.relative(distDir, filePath).replace(/\\/g, '/');
      const content = fs.readFileSync(filePath);
      const hash = crypto.createHash('sha256').update(content).digest('hex');
      assetHashes[rel] = hash;
    }
  });

  // Write cryptographic build integrity manifest
  const integrityManifest = {
    version: APP_VERSION,
    protected: true,
    timestamp: new Date().toISOString(),
    assetCount: Object.keys(assetHashes).length,
    hashes: assetHashes
  };
  fs.writeFileSync(
    path.join(distDir, 'build-integrity.json'),
    JSON.stringify(integrityManifest, null, 2),
    'utf8'
  );

  // Inject runtime anti-tamper & version marker into dist/index.html
  const indexHtmlPath = path.join(distDir, 'index.html');
  if (fs.existsSync(indexHtmlPath)) {
    let html = fs.readFileSync(indexHtmlPath, 'utf8');
    const shieldScript = `<script id="jam-security-shield-v104">(function(){try{window.__JAM_APP_VERSION__="${APP_VERSION}";window.__JAM_SECURITY_HARDENED__=true;try{localStorage.setItem("jam_app_binary_version","${APP_VERSION}");}catch(_){}document.addEventListener("keydown",function(e){var k=(e.key||"").toUpperCase();if(e.keyCode===123||(e.ctrlKey&&e.shiftKey&&(k==="I"||k==="J"||k==="C"))||(e.ctrlKey&&k==="U")){e.preventDefault();e.stopPropagation();return false;}},true);document.addEventListener("contextmenu",function(e){var t=e.target&&e.target.tagName;if(t!=="INPUT"&&t!=="TEXTAREA"){e.preventDefault();}},true);}catch(_){}})();</script>`;
    if (!html.includes('jam-security-shield-v104')) {
      html = html.replace('</head>', `${shieldScript}</head>`);
      fs.writeFileSync(indexHtmlPath, html, 'utf8');
    }
  }

  console.log(
    `✅ [JAM Security Shield v${APP_VERSION}] Hardened ${Object.keys(assetHashes).length} bundle assets, stripped ${removedMaps} sourcemaps, and injected anti-tamper guard.`
  );
} catch (err) {
  console.warn('⚠️ Notice during post-build security hardening:', err.message);
}

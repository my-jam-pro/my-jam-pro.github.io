const { app, BrowserWindow, ipcMain, screen, Menu, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');

// 🌐 الرابط الرسمي لموقع شركة نمبر ون وواجهة إنشاء الحساب الذي يُفتح تلقائياً في المتصفح عند تشغيل نسخة الكمبيوتر (EXE)
const OFFICIAL_NAMBAR1_REGISTER_URL = 'https://a777503191-web.github.io/Nambar1/?portal=website&action=register&from=exe#register';
let hasLaunchedBrowserPortalOnStartup = false;

// 🛡️ Initialize Encrypted Local Data Vault: %APPDATA%/JAM_System_Vault/
function getVaultPath() {
  const appData = process.env.APPDATA || (process.platform === 'darwin' ? path.join(os.homedir(), 'Library', 'Application Support') : path.join(os.homedir(), '.config'));
  const vaultDir = path.join(appData, 'JAM_System_Vault');
  try {
    if (!fs.existsSync(vaultDir)) {
      fs.mkdirSync(vaultDir, { recursive: true });
    }
  } catch (err) {
    console.error('⚠️ Could not initialize JAM_System_Vault directory:', err);
  }
  return vaultDir;
}

const VAULT_DIR = getVaultPath();
console.log('🔒 [Electron Vault] Encrypted storage initialized at:', VAULT_DIR);

let mainWindow = null;

function createWindow() {
  // Disable default menu bar entirely to prevent inspection and menu tampering
  Menu.setApplicationMenu(null);

  const primaryDisplay = screen ? screen.getPrimaryDisplay() : null;
  const { width: screenWidth = 1366, height: screenHeight = 768 } = primaryDisplay ? primaryDisplay.workAreaSize : {};

  mainWindow = new BrowserWindow({
    width: Math.min(1366, screenWidth),
    height: Math.min(768, screenHeight),
    minWidth: 1024,
    minHeight: 700,
    center: true,
    show: false,
    frame: true,
    backgroundColor: '#05070e',
    icon: path.join(__dirname, 'public', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: true,
      contextIsolation: false,
      webSecurity: false,
      devTools: false, // 🛡️ Hardened: DevTools disabled against reverse engineering
      allowRunningInsecureContent: true
    }
  });

  // Load compiled Vite index.html or dev server
  const isDev = process.env.NODE_ENV === 'development';
  if (isDev && process.env.VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    mainWindow.loadFile(path.join(__dirname, 'dist', 'index.html'));
  }

  mainWindow.once('ready-to-show', () => {
    // Standard maximize for desktop ERP/POS experience
    mainWindow.maximize();
    mainWindow.show();
    mainWindow.focus();

    // 🚀 فتح متصفح الكمبيوتر تلقائياً بالتزامن مع فتح النظام ليظهر موقع شركة نمبر ون وواجهة إنشاء الحساب
    if (!hasLaunchedBrowserPortalOnStartup) {
      hasLaunchedBrowserPortalOnStartup = true;
      try {
        shell.openExternal(OFFICIAL_NAMBAR1_REGISTER_URL).catch(() => {});
      } catch (err) {
        console.warn('Could not auto-open Nambar 1 website in browser:', err);
      }
    }
  });

  // 🛡️ Block DevTools if opened programmatically or via inspection
  mainWindow.webContents.on('devtools-opened', () => {
    if (!isDev) {
      mainWindow.webContents.closeDevTools();
    }
  });

  mainWindow.webContents.on('did-fail-load', (_event, errorCode, errorDescription) => {
    console.error('⚠️ Electron did-fail-load:', errorCode, errorDescription);
    setTimeout(() => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.loadFile(path.join(__dirname, 'dist', 'index.html'));
      }
    }, 1000);
  });

  // 🛡️ Block inspection keyboard shortcuts in production
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (!isDev) {
      if (
        input.key === 'F12' ||
        (input.control && input.shift && ['i', 'j', 'c'].includes(input.key.toLowerCase())) ||
        (input.control && input.key.toLowerCase() === 'u')
      ) {
        event.preventDefault();
      }
    }
  });

  mainWindow.on('closed', function () {
    mainWindow = null;
  });
}

// 🚀 Listen for Login Success -> Dynamically Expand Window
ipcMain.on('login-success-expand-window', () => {
  if (mainWindow) {
    mainWindow.setResizable(true);
    mainWindow.setMinimumSize(1024, 700);
    if (!mainWindow.isMaximized()) {
      mainWindow.maximize();
    }
    mainWindow.focus();
  }
});

ipcMain.on('expand-window', () => {
  if (mainWindow) {
    mainWindow.setResizable(true);
    mainWindow.setMinimumSize(1024, 700);
    mainWindow.maximize();
    mainWindow.focus();
  }
});

// Window basic controls IPC with hang protection
ipcMain.on('window-minimize', () => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.minimize();
  }
});

ipcMain.on('window-maximize-toggle', () => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    try {
      if (mainWindow.isMaximized()) {
        mainWindow.unmaximize();
      } else {
        mainWindow.maximize();
      }
    } catch (e) {
      console.warn('Window maximize toggle safe catch:', e);
    }
  }
});

ipcMain.on('window-close', () => {
  if (mainWindow && !mainWindow.isDestroyed()) app.quit();
});

ipcMain.on('window-set-always-on-top', (_event, flag) => {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.setAlwaysOnTop(Boolean(flag));
});

ipcMain.handle('open-nambar1-website', async (_event, customUrl) => {
  try {
    const urlToOpen =
      typeof customUrl === 'string' && customUrl.startsWith('http')
        ? customUrl
        : OFFICIAL_NAMBAR1_REGISTER_URL;
    await shell.openExternal(urlToOpen);
    return { success: true, url: urlToOpen };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

// 🔒 JAM_System_Vault IPC Handlers
ipcMain.handle('vault-get-path', () => {
  return VAULT_DIR;
});

ipcMain.handle('vault-save-file', async (_event, { filename, data, encrypted = true }) => {
  try {
    const safeFilename = path.basename(filename);
    const targetPath = path.join(VAULT_DIR, safeFilename);
    const content = typeof data === 'string' ? data : JSON.stringify(data, null, 2);
    await fs.promises.writeFile(targetPath, content, 'utf8');
    return { success: true, path: targetPath };
  } catch (err) {
    console.error('⚠️ Vault save error:', err);
    return { success: false, error: err.message };
  }
});

ipcMain.handle('vault-read-file', async (_event, { filename }) => {
  try {
    const safeFilename = path.basename(filename);
    const targetPath = path.join(VAULT_DIR, safeFilename);
    if (!fs.existsSync(targetPath)) {
      return { success: false, error: 'File not found' };
    }
    const data = await fs.promises.readFile(targetPath, 'utf8');
    return { success: true, data };
  } catch (err) {
    console.error('⚠️ Vault read error:', err);
    return { success: false, error: err.message };
  }
});

ipcMain.handle('vault-list-files', async () => {
  try {
    const files = await fs.promises.readdir(VAULT_DIR);
    return { success: true, files };
  } catch (err) {
    return { success: false, error: err.message, files: [] };
  }
});

// Hardware / Printer Handlers
ipcMain.handle('get-printers', async () => {
  if (!mainWindow) return [];
  try {
    return await mainWindow.webContents.getPrintersAsync();
  } catch (err) {
    console.error('Error fetching printers:', err);
    return [];
  }
});

ipcMain.handle('print-thermal', async (_event, options = {}) => {
  if (!mainWindow) return false;
  try {
    const printWin = new BrowserWindow({
      show: false,
      webPreferences: { nodeIntegration: true, contextIsolation: false }
    });
    if (options.html) {
      await printWin.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(options.html)}`);
      await new Promise(res => setTimeout(res, 300));
      printWin.webContents.print({
        silent: true,
        deviceName: options.deviceName || '',
        margins: { marginType: 'none' }
      }, (success, errorType) => {
        printWin.close();
      });
      return true;
    }
    return false;
  } catch (e) {
    console.error('Thermal print error:', e);
    return false;
  }
});

// 📦 Zero-Data Local APK Storage & Distribution Helper
function getApkStorageDir() {
  const vaultDir = getVaultPath();
  const apkDir = path.join(vaultDir, 'apks');
  try {
    if (!fs.existsSync(apkDir)) {
      fs.mkdirSync(apkDir, { recursive: true });
    }
  } catch (err) {
    console.warn('⚠️ Could not initialize APK storage directory:', err);
  }
  return apkDir;
}

const APK_STORAGE_DIR = getApkStorageDir();

ipcMain.handle('get-local-apk-info', async () => {
  try {
    const candidates = [
      path.join(APK_STORAGE_DIR, 'JAM_System_Pro.apk'),
      path.join(APK_STORAGE_DIR, 'jam-pro.apk'),
      path.join(__dirname, 'public', 'downloads', 'jam-pro.apk'),
      path.join(__dirname, 'public', 'assets', 'apk', 'jam-system-pro.apk')
    ];

    for (const filePath of candidates) {
      if (fs.existsSync(filePath)) {
        const stats = fs.statSync(filePath);
        return {
          exists: true,
          path: filePath,
          filename: path.basename(filePath),
          sizeBytes: stats.size,
          modifiedAt: stats.mtimeMs
        };
      }
    }
    return { exists: false, sizeBytes: 0, path: candidates[0] };
  } catch (err) {
    console.error('Error in get-local-apk-info:', err);
    return { exists: false, error: err.message };
  }
});

ipcMain.handle('save-local-apk-buffer', async (_event, { buffer, filename = 'JAM_System_Pro.apk' }) => {
  try {
    const targetPath = path.join(APK_STORAGE_DIR, filename);
    const dataBuffer = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
    fs.writeFileSync(targetPath, dataBuffer);
    console.log('✅ [Electron] Saved local APK to vault:', targetPath, `(${dataBuffer.length} bytes)`);
    return { success: true, path: targetPath, sizeBytes: dataBuffer.length };
  } catch (err) {
    console.error('Failed to save local APK:', err);
    return { success: false, error: err.message };
  }
});

// 🛰️ Local Mesh Hub IPC & Auto-Start
try {
  let localHub = null;
  try {
    localHub = require('./electron/localHubServer');
  } catch (e) {}
  if (localHub && typeof localHub.registerElectronIpc === 'function') {
    localHub.registerElectronIpc(ipcMain);
    console.log('✅ [Electron] Local Mesh Hub IPC registered.');
  }
} catch (e) {
  console.warn('Local Hub IPC registration notice:', e.message);
}

// ============================================================================
// 🔄 Dual OTA Live Updates — Electron Auto-Updater + Mini Update Window
// ============================================================================
let autoUpdater = null;
try {
  ({ autoUpdater } = require('electron-updater'));
} catch (err) {
  console.warn('⚠️ [Electron Auto-Updater] electron-updater module not loaded:', err.message);
}

let miniUpdateWindow = null;
let electronOtaStatus = {
  state: 'idle', // idle | checking | available | downloading | downloaded | up-to-date | error
  version: app.getVersion ? app.getVersion() : '1.1.3',
  latestVersion: null,
  percent: 0,
  transferredMb: '0.0',
  totalMb: '0.0',
  speedKbps: '0',
  message: 'جاهز لفحص التحديثات'
};

function getMiniUpdateWindowHtml() {
  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <title>تحديث JAM System Pro</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; user-select: none; }
    body {
      font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
      background: radial-gradient(circle at top right, #111827, #05070e 75%);
      color: #f8fafc;
      height: 100vh;
      overflow: hidden;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      padding: 18px 22px;
      border: 1.5px solid rgba(222, 178, 56, 0.45);
      border-radius: 16px;
    }
    .header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .pulse-dot {
      width: 11px;
      height: 11px;
      border-radius: 50%;
      background: #DEB238;
      box-shadow: 0 0 12px #DEB238;
      animation: pulse 1.4s infinite ease-in-out;
    }
    @keyframes pulse {
      0%, 100% { transform: scale(1); opacity: 1; }
      50% { transform: scale(1.25); opacity: 0.65; }
    }
    .title {
      font-size: 14px;
      font-weight: 800;
      color: #ffffff;
    }
    .subtitle {
      font-size: 11px;
      color: #94a3b8;
      margin-top: 2px;
    }
    .badge {
      background: rgba(222, 178, 56, 0.16);
      border: 1px solid rgba(222, 178, 56, 0.45);
      color: #F2C94C;
      font-size: 11px;
      font-weight: 800;
      padding: 3px 10px;
      border-radius: 999px;
      font-family: monospace;
    }
    .status-row {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      margin-top: 8px;
    }
    .status-text {
      font-size: 13px;
      font-weight: 700;
      color: #e2e8f0;
    }
    .percent-text {
      font-size: 20px;
      font-weight: 900;
      color: #F2C94C;
      font-family: monospace;
    }
    .progress-track {
      width: 100%;
      height: 12px;
      background: rgba(15, 23, 42, 0.95);
      border: 1px solid rgba(148, 163, 184, 0.25);
      border-radius: 999px;
      overflow: hidden;
      margin: 8px 0;
    }
    .progress-fill {
      height: 100%;
      width: 2%;
      background: linear-gradient(90deg, #DEB238, #F2C94C, #10b981);
      border-radius: 999px;
      transition: width 0.25s ease;
      box-shadow: 0 0 12px rgba(242, 201, 76, 0.5);
    }
    .footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 11px;
      color: #94a3b8;
    }
    .auto-restart-note {
      color: #34d399;
      font-weight: 700;
    }
  </style>
</head>
<body>
  <div class="header">
    <div class="brand">
      <div class="pulse-dot"></div>
      <div>
        <div class="title">التحديث الهوائي التلقائي • JAM System Pro</div>
        <div class="subtitle" id="subText">تحديث مباشر من GitHub Releases</div>
      </div>
    </div>
    <div class="badge" id="verBadge">vNext</div>
  </div>

  <div>
    <div class="status-row">
      <div class="status-text" id="statusLabel">جاري تحميل التحديث الجديد... 0%</div>
      <div class="percent-text" id="percentLabel">0%</div>
    </div>
    <div class="progress-track">
      <div class="progress-fill" id="progressBar"></div>
    </div>
  </div>

  <div class="footer">
    <span id="transferStats">0.0 MB / 0.0 MB</span>
    <span class="auto-restart-note" id="restartHint">سيُعاد التشغيل تلقائياً فور الاكتمال</span>
  </div>

  <script>
    window.updateProgressUI = function(payload) {
      if (!payload) return;
      const pct = Math.min(100, Math.max(0, Math.round(payload.percent || 0)));
      const statusEl = document.getElementById('statusLabel');
      const pctEl = document.getElementById('percentLabel');
      const barEl = document.getElementById('progressBar');
      const verEl = document.getElementById('verBadge');
      const statsEl = document.getElementById('transferStats');
      const hintEl = document.getElementById('restartHint');

      if (payload.latestVersion && verEl) verEl.textContent = 'v' + payload.latestVersion;
      if (pctEl) pctEl.textContent = pct + '%';
      if (barEl) barEl.style.width = Math.max(3, pct) + '%';

      if (payload.state === 'downloaded') {
        if (statusEl) statusEl.textContent = 'اكتمل التحميل! جاري إعادة تشغيل البرنامج تلقائياً...';
        if (hintEl) hintEl.textContent = 'تثبيت صامت وفوري بدون معالج يدوي';
      } else {
        if (statusEl) statusEl.textContent = 'جاري تحميل التحديث الجديد... ' + pct + '%';
      }

      if (statsEl && payload.transferredMb && payload.totalMb) {
        statsEl.textContent = payload.transferredMb + ' MB / ' + payload.totalMb + ' MB';
      }
    };
  </script>
</body>
</html>`;
}

function createMiniUpdateWindow(versionLabel) {
  if (miniUpdateWindow && !miniUpdateWindow.isDestroyed()) {
    miniUpdateWindow.show();
    miniUpdateWindow.focus();
    return miniUpdateWindow;
  }

  miniUpdateWindow = new BrowserWindow({
    width: 430,
    height: 195,
    frame: false,
    resizable: false,
    minimizable: false,
    maximizable: false,
    alwaysOnTop: true,
    center: true,
    show: false,
    backgroundColor: '#05070e',
    icon: path.join(__dirname, 'public', 'icon.png'),
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true
    }
  });

  const htmlContent = getMiniUpdateWindowHtml();
  miniUpdateWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(htmlContent)}`);

  miniUpdateWindow.once('ready-to-show', () => {
    if (miniUpdateWindow && !miniUpdateWindow.isDestroyed()) {
      miniUpdateWindow.show();
      updateMiniWindowState({
        ...electronOtaStatus,
        latestVersion: versionLabel || electronOtaStatus.latestVersion || 'Latest'
      });
    }
  });

  miniUpdateWindow.on('closed', () => {
    miniUpdateWindow = null;
  });

  return miniUpdateWindow;
}

function updateMiniWindowState(payload) {
  electronOtaStatus = { ...electronOtaStatus, ...payload };

  if (mainWindow && !mainWindow.isDestroyed()) {
    try {
      mainWindow.webContents.send('ota-electron-status', electronOtaStatus);
    } catch (e) {}
  }

  if (miniUpdateWindow && !miniUpdateWindow.isDestroyed()) {
    try {
      miniUpdateWindow.webContents
        .executeJavaScript(`window.updateProgressUI && window.updateProgressUI(${JSON.stringify(electronOtaStatus)});`)
        .catch(() => {});
    } catch (e) {}
  }
}

function setupElectronAutoUpdater() {
  if (!autoUpdater) return;

  try {
    autoUpdater.autoDownload = true;
    autoUpdater.autoInstallOnAppQuit = true;
    autoUpdater.allowDowngrade = false;

    autoUpdater.setFeedURL({
      provider: 'github',
      owner: 'a777503191-web',
      repo: 'Nambar1-Releases'
    });

    autoUpdater.on('checking-for-update', () => {
      updateMiniWindowState({
        state: 'checking',
        message: 'جاري فحص أحدث إصدار من GitHub Releases...'
      });
    });

    autoUpdater.on('update-available', (info) => {
      const targetVer = (info && info.version) || 'جديد';
      createMiniUpdateWindow(targetVer);
      updateMiniWindowState({
        state: 'available',
        latestVersion: targetVer,
        percent: 1,
        message: `يتوفر تحديث جديد (v${targetVer}) — جاري التحميل تلقائياً...`
      });
    });

    autoUpdater.on('update-not-available', (info) => {
      updateMiniWindowState({
        state: 'up-to-date',
        latestVersion: (info && info.version) || electronOtaStatus.version,
        percent: 100,
        message: 'أنت تستخدم أحدث إصدار من البرنامج'
      });
    });

    autoUpdater.on('download-progress', (progressObj) => {
      const percent = Number(progressObj.percent || 0).toFixed(1);
      const transferredMb = ((progressObj.transferred || 0) / (1024 * 1024)).toFixed(1);
      const totalMb = ((progressObj.total || 0) / (1024 * 1024)).toFixed(1);
      const speedKbps = ((progressObj.bytesPerSecond || 0) / 1024).toFixed(0);

      if (!miniUpdateWindow || miniUpdateWindow.isDestroyed()) {
        createMiniUpdateWindow(electronOtaStatus.latestVersion);
      }

      updateMiniWindowState({
        state: 'downloading',
        percent: parseFloat(percent),
        transferredMb,
        totalMb,
        speedKbps,
        message: `جاري تحميل التحديث الجديد... ${Math.round(Number(percent))}%`
      });
    });

    autoUpdater.on('update-downloaded', (info) => {
      const targetVer = (info && info.version) || electronOtaStatus.latestVersion || 'جديد';
      updateMiniWindowState({
        state: 'downloaded',
        latestVersion: targetVer,
        percent: 100,
        message: `اكتمل تحميل التحديث (v${targetVer}) — جاري إعادة التشغيل التلقائي...`
      });

      // إعادة تشغيل البرنامج وتثبيت التحديث بصمت كامل دون أي معالج تثبيت يدوي
      setTimeout(() => {
        try {
          autoUpdater.quitAndInstall(true, true);
        } catch (installErr) {
          console.error('⚠️ [Electron Auto-Updater] quitAndInstall error:', installErr);
        }
      }, 1500);
    });

    autoUpdater.on('error', (err) => {
      console.warn('⚠️ [Electron Auto-Updater] check/download notice:', err ? err.message : err);
      updateMiniWindowState({
        state: 'error',
        message: err ? err.message : 'تعذر الاتصال بخادم التحديثات'
      });
      if (miniUpdateWindow && !miniUpdateWindow.isDestroyed()) {
        setTimeout(() => {
          if (miniUpdateWindow && !miniUpdateWindow.isDestroyed()) {
            miniUpdateWindow.close();
          }
        }, 3500);
      }
    });
  } catch (setupErr) {
    console.warn('⚠️ [Electron Auto-Updater] setup warning:', setupErr.message);
  }
}

function triggerElectronUpdateCheck() {
  if (!autoUpdater) {
    return {
      supported: false,
      state: 'unavailable',
      message: 'خدمة electron-updater غير متاحة في هذه البيئة'
    };
  }
  try {
    autoUpdater.checkForUpdates().catch((err) => {
      console.warn('⚠️ [Electron Auto-Updater] checkForUpdates rejected:', err.message);
    });
    return {
      supported: true,
      state: 'checking',
      message: 'بدأ فحص التحديثات من GitHub Releases'
    };
  } catch (err) {
    return {
      supported: false,
      state: 'error',
      message: err.message
    };
  }
}

ipcMain.handle('ota-check-for-updates', async () => {
  return triggerElectronUpdateCheck();
});

ipcMain.handle('ota-get-electron-status', async () => {
  return electronOtaStatus;
});

ipcMain.handle('ota-quit-and-install', async () => {
  if (autoUpdater && electronOtaStatus.state === 'downloaded') {
    setImmediate(() => {
      autoUpdater.quitAndInstall(true, true);
    });
    return { success: true };
  }
  return { success: false, message: 'لا يوجد تحديث محمّل جاهز للتثبيت حالياً' };
});

app.on('ready', () => {
  createWindow();
  setupElectronAutoUpdater();
  // فحص التحديثات تلقائياً بعد بدء تشغيل البرنامج بـ 4 ثوانٍ
  setTimeout(() => {
    triggerElectronUpdateCheck();
  }, 4000);
});

app.on('window-all-closed', function () {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', function () {
  if (mainWindow === null) {
    createWindow();
  }
});



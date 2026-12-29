import { initializeApp } from 'firebase/app';
import { getFirestore, doc, setDoc } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: "AIzaSyDwa1Ov1a5tokg99-OwLURJgmUp3WGjxSs",
  authDomain: "gen-lang-client-0254582746.firebaseapp.com",
  projectId: "gen-lang-client-0254582746",
  storageBucket: "gen-lang-client-0254582746.appspot.com",
  messagingSenderId: "1036814343169",
  appId: "1:1036814343169:web:9c97ebc10b7b15d9a9bd65"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app, "ai-studio-46e704b0-7071-4e96-b782-8132930c4d92");

async function pushLiveLoginUpdate() {
  console.log("🚀 Starting OTA Live Push via Firebase Web SDK...");

  const customStyles = `
    /* 📱 OTA Live HotFix: Mobile Login Window Optimization & Enlarged Branding */
    #login-shop-title {
      font-size: 1.75rem !important;
      line-height: 2.25rem !important;
      letter-spacing: 0.025em !important;
      margin-top: 1rem !important;
    }
    #username-field-container, #password-field-container {
      margin-top: 1rem !important;
    }
    #username-field-container input, #password-field-container input {
      padding-top: 0.875rem !important;
      padding-bottom: 0.875rem !important;
    }
    /* Enlarged Logo and Enhanced Cyber Glow for Installed Devices */
    .jam-logo-svg, svg[viewBox="0 0 100 100"] {
      width: 135px !important;
      height: 135px !important;
      transition: transform 0.3s ease !important;
    }
  `;

  const dynamicCode = `
    try {
      console.log('⚡ [OTA Live Engine] Applying Mobile Login Viewport Redesign...');
      const applyLoginAdjustments = () => {
        const titleEl = document.getElementById('login-shop-title');
        if (titleEl) {
          const card = titleEl.closest('div[class*="rounded"]');
          if (card) {
            card.style.maxWidth = '420px';
            card.style.borderRadius = '2.5rem';
            card.style.padding = '1.75rem 1.5rem';
          }
        }
        const svg = document.querySelector('svg[viewBox="0 0 100 100"]');
        if (svg) {
          svg.style.width = '135px';
          svg.style.height = '135px';
        }
      };
      applyLoginAdjustments();
      setTimeout(applyLoginAdjustments, 300);
      setTimeout(applyLoginAdjustments, 1000);
    } catch(err) {
      console.warn('OTA Login adjustments notice:', err);
    }
  `;

  const patchPayload = {
    patchId: "patch-v1.0.5-multi-tenant-isolation-and-ota",
    version: "1.0.5",
    timestamp: new Date().toISOString(),
    title: "تحديث الإصدار 1.0.5 الشامل لعزل المتاجر والدردشات والأذونات",
    description: "عزل الدردشات والموظفين، ربط الحسابات وتحديث كلمات المرور، تفعيل تأكيد الرجوع، وضبط التكبير الشامل والأذونات",
    isMandatory: true,
    active: true,
    customStylesOrNotice: customStyles,
    dynamicBundleCode: dynamicCode,
    ruleModifiers: {
      autoRecoverNetworkErrors: true,
      autoRecoverMathErrors: true,
      allowZeroPriceItems: false
    }
  };

  try {
    await setDoc(doc(db, 'emergency_hotfixes', 'global_patch'), patchPayload, { merge: true });
    await setDoc(doc(db, 'system_settings', 'app_links'), {
      latestVersion: "1.0.8",
      bundleUrl: "https://github.com/a777503191-web/Nambar1-Releases/releases/latest/download/dist.zip",
      apkDownloadUrl: "https://github.com/a777503191-web/Nambar1-Releases/releases/latest/download/Jam-Store.apk",
      customerApkDownloadUrl: "https://github.com/a777503191-web/Nambar1-Releases/releases/latest/download/Store-Pro.apk",
      exeDownloadUrl: "https://github.com/a777503191-web/Nambar1-Releases/releases/latest/download/Jam-Store-Setup.exe",
      updatedAt: new Date().toISOString()
    }, { merge: true });
    console.log("✅ Successfully pushed v1.0.5 live hotfix & OTA release metadata to Firestore!");
    process.exit(0);
  } catch (error: any) {
    console.error("❌ Failed to push live hotfix to Firestore:", error);
    process.exit(1);
  }
}

pushLiveLoginUpdate();

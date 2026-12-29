import { CapacitorConfig } from '@capacitor/cli';

const variantCode = String(process.env.VARIANT_CODE || process.env.VITE_APP_VARIANT || '').toUpperCase();
const isCustomerVariant = variantCode.includes('CUSTOMER') || variantCode.includes('PORTAL') || String(process.env.VARIANT_PACKAGE_ID || '').includes('storepro');
const resolvedAppId = process.env.VARIANT_PACKAGE_ID || (isCustomerVariant ? 'com.jam.storepro' : 'com.jam.store');
const resolvedAppName = process.env.VARIANT_NAME_AR || (isCustomerVariant ? 'Store pro' : 'Jam store');

const config: CapacitorConfig = {
  appId: resolvedAppId,
  appName: resolvedAppName,
  webDir: "dist",
  plugins: {
    SplashScreen: {
      launchShowDuration: 2000,
      launchAutoHide: true,
      backgroundColor: "#05070e",
      androidSplashResourceName: "splash",
      androidScaleType: "CENTER_CROP",
      showSpinner: false,
      splashFullScreen: true,
      splashImmersive: true
    },
    PushNotifications: {
      presentationOptions: ["badge", "sound", "alert"]
    },
    Camera: {
      presentationOptions: ["alert"]
    },
    CapacitorUpdater: {
      autoUpdate: false,
      resetWhenUpdate: false
    }
  },
  android: {
    allowMixedContent: true,
    captureInput: false,
    backgroundColor: "#05070e"
  },
  // Ensure pure Offline-First boot directly from local dist assets
  server: {
    androidScheme: "https",
    hostname: "localhost",
    cleartext: true
  }
};

// Documented hardware & service permissions requested by JAM PRO:
// - FOREGROUND_SERVICE & FOREGROUND_SERVICE_MEDIA_PLAYBACK
// - WAKE_LOCK
// - READ_EXTERNAL_STORAGE / READ_MEDIA_AUDIO / READ_MEDIA_VIDEO
// - BLUETOOTH_CONNECT / BLUETOOTH_SCAN / ACCESS_WIFI_STATE

export default config;


/**
 * Patches Capacitor Android project (strings.xml, variables.gradle, build.gradle,
 * AndroidManifest.xml, MediaPlaybackService.java, and MainActivity.java) during GitHub Actions APK builds.
 */
const fs = require('fs');
const path = require('path');

const appNameAr = process.env.VARIANT_NAME_AR || 'Jam store';
const packageId = process.env.VARIANT_PACKAGE_ID || 'com.jam.store';
const isCustomerAppBuild = packageId.includes('storepro') || String(process.env.VARIANT_CODE || '').includes('CUSTOMER');
const runNum = parseInt(process.env.GITHUB_RUN_NUMBER || '1', 10) || 1;

// 1. Set App Name in strings.xml
const strPath = 'android/app/src/main/res/values/strings.xml';
if (fs.existsSync(strPath)) {
  let str = fs.readFileSync(strPath, 'utf8');
  str = str.replace(/<string name="app_name">.*?<\/string>/, `<string name="app_name">${appNameAr}</string>`);
  fs.writeFileSync(strPath, str, 'utf8');
  console.log('✅ Updated app_name to:', appNameAr);
}

// 2. Set MinSdkVersion to 24 (Android 7.0), CompileSdkVersion to 35 (for AndroidX Work 2.10.5+), and TargetSdkVersion to 34 in variables.gradle
const varPath = 'android/variables.gradle';
if (fs.existsSync(varPath)) {
  let varContent = fs.readFileSync(varPath, 'utf8');
  varContent = varContent.replace(/minSdkVersion\s*=\s*\d+/g, 'minSdkVersion = 24');
  varContent = varContent.replace(/compileSdkVersion\s*=\s*\d+/g, 'compileSdkVersion = 35');
  varContent = varContent.replace(/targetSdkVersion\s*=\s*\d+/g, 'targetSdkVersion = 34');
  fs.writeFileSync(varPath, varContent, 'utf8');
  console.log('✅ Injected minSdkVersion = 24, compileSdkVersion = 35, targetSdkVersion = 34 in variables.gradle');
}

// 2b. Upgrade Android Gradle Plugin to 8.6.0 in android/build.gradle to support compileSdk 35 + Java 21
const rootGradlePath = 'android/build.gradle';
if (fs.existsSync(rootGradlePath)) {
  let rootGradle = fs.readFileSync(rootGradlePath, 'utf8');
  rootGradle = rootGradle.replace(/com\.android\.tools\.build:gradle:[0-9.]+/g, 'com.android.tools.build:gradle:8.6.0');
  fs.writeFileSync(rootGradlePath, rootGradle, 'utf8');
  console.log('✅ Upgraded Android Gradle Plugin to 8.6.0 in android/build.gradle');
}

// 3. Set Incremental VersionCode & VersionName in build.gradle from release-config.json
const relConfig = fs.existsSync('release-config.json')
  ? JSON.parse(fs.readFileSync('release-config.json', 'utf8'))
  : { version: '1.1.3', versionCodeBase: 4300 };
const appVer = relConfig.version || '1.1.3';
const gradlePath = 'android/app/build.gradle';
if (fs.existsSync(gradlePath)) {
  let gradle = fs.readFileSync(gradlePath, 'utf8');
  const newVersionCode = (relConfig.versionCodeBase || 4500) + runNum;
  gradle = gradle.replace(/namespace\s+"[^"]+"/, 'namespace "' + packageId + '"');
  gradle = gradle.replace(/applicationId\s+"[^"]+"/, 'applicationId "' + packageId + '"');
  gradle = gradle.replace(/versionCode \d+/, 'versionCode ' + newVersionCode);
  gradle = gradle.replace(/versionName "[^"]+"/, 'versionName "' + appVer + '"');
  gradle = gradle.replace(/minSdkVersion\s+rootProject\.ext\.minSdkVersion/, 'minSdkVersion 24');
  gradle = gradle.replace(/minSdkVersion\s+\d+/, 'minSdkVersion 24');

  if (!gradle.includes('abiFilters')) {
    gradle = gradle.replace(
      /defaultConfig\s*\{/,
      'defaultConfig {\n        ndk {\n            abiFilters "armeabi-v7a", "arm64-v8a", "x86", "x86_64"\n        }'
    );
  }

  fs.writeFileSync(gradlePath, gradle, 'utf8');
  console.log('✅ Injected packageId:', packageId, 'versionCode:', newVersionCode, 'versionName:', appVer, 'minSdkVersion: 24, all ABIs');
}

// 4. Inject Universal Commercial Permissions, Foreground MediaPlaybackService & Screen Compatibility in AndroidManifest.xml
const manifestPath = 'android/app/src/main/AndroidManifest.xml';
if (fs.existsSync(manifestPath)) {
  let manifest = fs.readFileSync(manifestPath, 'utf8');

  if (!manifest.includes('xmlns:tools=')) {
    manifest = manifest.replace('<manifest', '<manifest xmlns:tools="http://schemas.android.com/tools"');
  }

  manifest = manifest.replace(/android:allowBackup="[^"]*"/g, 'android:allowBackup="true"');
  manifest = manifest.replace(/android:debuggable="[^"]*"/g, '');

  const appAttrs = [
    ['android:usesCleartextTraffic', 'true'],
    ['android:extractNativeLibs', 'true'],
    ['android:largeHeap', 'true'],
    ['android:hardwareAccelerated', 'true'],
    ['android:requestLegacyExternalStorage', 'true'],
    ['android:preserveLegacyExternalStorage', 'true'],
    ['android:resizeableActivity', 'true']
  ];
  for (const [attr, val] of appAttrs) {
    if (!manifest.includes(attr)) {
      manifest = manifest.replace('<application', `<application ${attr}="${val}"`);
    }
  }
  if (!manifest.includes('android:windowSoftInputMode')) {
    manifest = manifest.replace('<activity', '<activity android:windowSoftInputMode="adjustResize"');
  }
  if (!manifest.includes('tools:overrideLibrary="net.zetetic.database"')) {
    manifest = manifest.replace(
      '<application',
      '    <uses-sdk tools:overrideLibrary="net.zetetic.database" />\n    <application'
    );
  }

  let toInject = '';
  if (!manifest.includes('<supports-screens')) {
    toInject +=
      '    <supports-screens android:smallScreens="true" android:normalScreens="true" android:largeScreens="true" android:xlargeScreens="true" android:anyDensity="true" android:resizeable="true" />\n';
  }

  const perms = [
    'android.permission.INTERNET',
    'android.permission.ACCESS_NETWORK_STATE',
    'android.permission.ACCESS_WIFI_STATE',
    'android.permission.CHANGE_WIFI_STATE',
    'android.permission.CHANGE_WIFI_MULTICAST_STATE',
    'android.permission.CHANGE_NETWORK_STATE',
    'android.permission.CAMERA',
    'android.permission.FLASHLIGHT',
    'android.permission.RECORD_AUDIO',
    'android.permission.MODIFY_AUDIO_SETTINGS',
    'android.permission.VIBRATE',
    'android.permission.POST_NOTIFICATIONS',
    'android.permission.RECEIVE_BOOT_COMPLETED',
    'android.permission.WAKE_LOCK',
    'android.permission.FOREGROUND_SERVICE',
    'android.permission.FOREGROUND_SERVICE_DATA_SYNC',
    'android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK',
    'android.permission.SCHEDULE_EXACT_ALARM',
    'android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS',
    'android.permission.SYSTEM_ALERT_WINDOW',
    'android.permission.ACCESS_FINE_LOCATION',
    'android.permission.ACCESS_COARSE_LOCATION',
    'android.permission.READ_MEDIA_IMAGES',
    'android.permission.READ_MEDIA_VIDEO',
    'android.permission.READ_MEDIA_AUDIO',
    'android.permission.READ_CONTACTS',
    'android.permission.WRITE_CONTACTS',
    'android.permission.GET_ACCOUNTS',
    'android.permission.CALL_PHONE',
    'android.permission.READ_PHONE_STATE',
    'android.permission.USE_BIOMETRIC',
    'android.permission.USE_FINGERPRINT',
    'android.permission.BLUETOOTH',
    'android.permission.BLUETOOTH_ADMIN',
    'android.permission.BLUETOOTH_CONNECT',
    'android.permission.BLUETOOTH_SCAN',
    'android.permission.BLUETOOTH_ADVERTISE'
  ];

  for (const p of perms) {
    if (!manifest.includes(`android:name="${p}"`)) {
      toInject += `    <uses-permission android:name="${p}" />\n`;
    }
  }
  if (!manifest.includes('android.permission.READ_EXTERNAL_STORAGE')) {
    toInject += '    <uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" />\n';
  }
  if (!manifest.includes('android.permission.WRITE_EXTERNAL_STORAGE')) {
    toInject += '    <uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" tools:ignore="ScopedStorage" />\n';
  }
  if (!manifest.includes('android.permission.MANAGE_EXTERNAL_STORAGE')) {
    toInject += '    <uses-permission android:name="android.permission.MANAGE_EXTERNAL_STORAGE" tools:ignore="ScopedStorage" />\n';
  }

  const optionalFeatures = [
    'android.hardware.camera',
    'android.hardware.camera.autofocus',
    'android.hardware.camera.flash',
    'android.hardware.microphone',
    'android.hardware.bluetooth',
    'android.hardware.bluetooth_le',
    'android.hardware.usb.host',
    'android.hardware.location',
    'android.hardware.location.gps',
    'android.hardware.telephony',
    'android.hardware.touchscreen'
  ];
  for (const feat of optionalFeatures) {
    if (!manifest.includes(`android:name="${feat}"`)) {
      toInject += `    <uses-feature android:name="${feat}" android:required="false" />\n`;
    }
  }

  if (toInject) {
    manifest = manifest.replace('<application', toInject + '    <application');
  }

  // Register Foreground MediaPlaybackService inside <application> for Notification Shade & Lock Screen controls
  if (!manifest.includes('android:name=".MediaPlaybackService"')) {
    const mediaServiceXml =
      '        <service\n' +
      '            android:name=".MediaPlaybackService"\n' +
      '            android:exported="false"\n' +
      '            android:foregroundServiceType="mediaPlayback" />\n' +
      '    </application>';
    manifest = manifest.replace('</application>', mediaServiceXml);
  }

  fs.writeFileSync(manifestPath, manifest, 'utf8');
  console.log('✅ AndroidManifest.xml cleanly patched with MediaPlaybackService & Full Permissions');
}

const javaRootDir = 'android/app/src/main/java';
const javaPackageDir = path.join(javaRootDir, ...packageId.split('.'));
fs.mkdirSync(javaPackageDir, { recursive: true });

// Remove any stale default com/jam/store/MainActivity.java when building Store pro (com.jam.storepro)
if (isCustomerAppBuild) {
  const staleMerchantAct = path.join(javaRootDir, 'com', 'jam', 'store', 'MainActivity.java');
  if (fs.existsSync(staleMerchantAct) && path.resolve(staleMerchantAct) !== path.resolve(path.join(javaPackageDir, 'MainActivity.java'))) {
    try {
      fs.unlinkSync(staleMerchantAct);
      console.log('🧹 Removed stale merchant MainActivity.java before writing Store pro MainActivity.java');
    } catch {}
  }
}

// 5a. Write Native Android Foreground MediaPlaybackService.java (Notification Shade + Lock Screen MediaSession Controls)
if (fs.existsSync(javaPackageDir)) {
  const servicePath = path.join(javaPackageDir, 'MediaPlaybackService.java');
  const serviceCode = `package ${packageId};

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Build;
import android.os.IBinder;

public class MediaPlaybackService extends Service {
    public static final String CHANNEL_ID = "media_playback_channel";
    public static final int NOTIFICATION_ID = 7701;
    public static final String BROADCAST_MEDIA_ACTION = "${packageId}.MEDIA_CONTROL_ACTION";

    public static final String ACTION_UPDATE = "${packageId}.ACTION_MEDIA_UPDATE";
    public static final String ACTION_PREV = "${packageId}.ACTION_MEDIA_PREV";
    public static final String ACTION_TOGGLE = "${packageId}.ACTION_MEDIA_TOGGLE";
    public static final String ACTION_NEXT = "${packageId}.ACTION_MEDIA_NEXT";
    public static final String ACTION_STOP = "${packageId}.ACTION_MEDIA_STOP";

    private MediaSession mediaSession;
    private String currentTitle = "${appNameAr}";
    private String currentArtist = "مشغل الوسائط المطور";
    private boolean currentIsPlaying = false;

    @Override
    public void onCreate() {
        super.onCreate();
        ensureChannel();
        initMediaSession();
    }

    private void ensureChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            try {
                NotificationManager manager = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
                if (manager == null) return;
                NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID,
                    "مشغل الوسائط والتحكم بالستارة",
                    NotificationManager.IMPORTANCE_LOW
                );
                channel.setDescription("أزرار التحكم بالصوت والفيديو في ستارة الإشعارات وشاشة القفل");
                channel.setShowBadge(false);
                channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
                manager.createNotificationChannel(channel);
            } catch (Exception ignored) {}
        }
    }

    private void initMediaSession() {
        try {
            mediaSession = new MediaSession(this, "JamMediaSession");
            mediaSession.setCallback(new MediaSession.Callback() {
                @Override
                public void onPlay() {
                    currentIsPlaying = true;
                    dispatchActionToWeb("play");
                    updateMediaSessionState();
                    postForegroundNotification();
                }

                @Override
                public void onPause() {
                    currentIsPlaying = false;
                    dispatchActionToWeb("pause");
                    updateMediaSessionState();
                    postForegroundNotification();
                }

                @Override
                public void onSkipToNext() {
                    dispatchActionToWeb("next");
                }

                @Override
                public void onSkipToPrevious() {
                    dispatchActionToWeb("prev");
                }

                @Override
                public void onStop() {
                    currentIsPlaying = false;
                    dispatchActionToWeb("stop");
                    stopForegroundSafely();
                    stopSelf();
                }
            });
            mediaSession.setActive(true);
        } catch (Exception ignored) {}
    }

    private void dispatchActionToWeb(String action) {
        try {
            Intent broadcast = new Intent(BROADCAST_MEDIA_ACTION);
            broadcast.setPackage(getPackageName());
            broadcast.putExtra("action", action);
            sendBroadcast(broadcast);
        } catch (Exception ignored) {}
    }

    private void updateMediaSessionState() {
        if (mediaSession == null) return;
        try {
            MediaMetadata metadata = new MediaMetadata.Builder()
                .putString(MediaMetadata.METADATA_KEY_TITLE, currentTitle)
                .putString(MediaMetadata.METADATA_KEY_ARTIST, currentArtist)
                .build();
            mediaSession.setMetadata(metadata);

            long actions = PlaybackState.ACTION_PLAY
                | PlaybackState.ACTION_PAUSE
                | PlaybackState.ACTION_PLAY_PAUSE
                | PlaybackState.ACTION_SKIP_TO_NEXT
                | PlaybackState.ACTION_SKIP_TO_PREVIOUS
                | PlaybackState.ACTION_STOP;

            PlaybackState state = new PlaybackState.Builder()
                .setActions(actions)
                .setState(
                    currentIsPlaying ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED,
                    PlaybackState.PLAYBACK_POSITION_UNKNOWN,
                    currentIsPlaying ? 1.0f : 0.0f
                )
                .build();
            mediaSession.setPlaybackState(state);
        } catch (Exception ignored) {}
    }

    private PendingIntent buildActionIntent(String action, int reqCode) {
        Intent intent = new Intent(this, MediaPlaybackService.class);
        intent.setAction(action);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        return PendingIntent.getService(this, reqCode, intent, flags);
    }

    private void postForegroundNotification() {
        try {
            ensureChannel();
            Intent openAppIntent = new Intent(this, MainActivity.class);
            openAppIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            int contentFlags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                contentFlags |= PendingIntent.FLAG_IMMUTABLE;
            }
            PendingIntent contentPendingIntent = PendingIntent.getActivity(this, 7700, openAppIntent, contentFlags);

            Notification.Builder builder;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                builder = new Notification.Builder(this, CHANNEL_ID);
            } else {
                builder = new Notification.Builder(this);
            }

            Notification.Action prevAction = new Notification.Action.Builder(
                android.R.drawable.ic_media_previous,
                "السابق",
                buildActionIntent(ACTION_PREV, 7711)
            ).build();

            Notification.Action playPauseAction = new Notification.Action.Builder(
                currentIsPlaying ? android.R.drawable.ic_media_pause : android.R.drawable.ic_media_play,
                currentIsPlaying ? "إيقاف مؤقت" : "تشغيل",
                buildActionIntent(ACTION_TOGGLE, 7712)
            ).build();

            Notification.Action nextAction = new Notification.Action.Builder(
                android.R.drawable.ic_media_next,
                "التالي",
                buildActionIntent(ACTION_NEXT, 7713)
            ).build();

            Notification.Action stopAction = new Notification.Action.Builder(
                android.R.drawable.ic_menu_close_clear_cancel,
                "إغلاق",
                buildActionIntent(ACTION_STOP, 7714)
            ).build();

            Notification.MediaStyle style = new Notification.MediaStyle()
                .setShowActionsInCompactView(0, 1, 2);
            if (mediaSession != null) {
                style.setMediaSession(mediaSession.getSessionToken());
            }

            int smallIconRes = getApplicationInfo().icon;
            if (smallIconRes == 0) {
                smallIconRes = android.R.drawable.ic_media_play;
            }

            builder
                .setSmallIcon(smallIconRes)
                .setContentTitle(currentTitle)
                .setContentText(currentArtist)
                .setContentIntent(contentPendingIntent)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setOngoing(currentIsPlaying)
                .setOnlyAlertOnce(true)
                .setShowWhen(false)
                .addAction(prevAction)
                .addAction(playPauseAction)
                .addAction(nextAction)
                .addAction(stopAction)
                .setStyle(style);

            Notification notification = builder.build();
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                try {
                    startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
                } catch (Exception fallbackErr) {
                    startForeground(NOTIFICATION_ID, notification);
                }
            } else {
                startForeground(NOTIFICATION_ID, notification);
            }
            try {
                NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
                if (nm != null) {
                    nm.notify(NOTIFICATION_ID, notification);
                }
            } catch (Exception ignored) {}
        } catch (Exception ignored) {}
    }

    private void stopForegroundSafely() {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                stopForeground(STOP_FOREGROUND_REMOVE);
            } else {
                stopForeground(true);
            }
        } catch (Exception ignored) {}
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null) {
            return START_NOT_STICKY;
        }
        String action = intent.getAction();
        if (ACTION_STOP.equals(action)) {
            currentIsPlaying = false;
            dispatchActionToWeb("stop");
            stopForegroundSafely();
            stopSelf();
            return START_NOT_STICKY;
        }
        if (ACTION_PREV.equals(action)) {
            dispatchActionToWeb("prev");
            return START_STICKY;
        }
        if (ACTION_NEXT.equals(action)) {
            dispatchActionToWeb("next");
            return START_STICKY;
        }
        if (ACTION_TOGGLE.equals(action)) {
            currentIsPlaying = !currentIsPlaying;
            dispatchActionToWeb("toggle");
            updateMediaSessionState();
            postForegroundNotification();
            return START_STICKY;
        }

        // Default or ACTION_UPDATE
        String t = intent.getStringExtra("title");
        String a = intent.getStringExtra("artist");
        if (t != null && !t.trim().isEmpty()) {
            currentTitle = t.trim();
        }
        if (a != null && !a.trim().isEmpty()) {
            currentArtist = a.trim();
        }
        currentIsPlaying = intent.getBooleanExtra("isPlaying", false);
        updateMediaSessionState();
        postForegroundNotification();
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        stopForegroundSafely();
        if (mediaSession != null) {
            try {
                mediaSession.setActive(false);
                mediaSession.release();
            } catch (Exception ignored) {}
            mediaSession = null;
        }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
`;
  fs.writeFileSync(servicePath, serviceCode, 'utf8');
  console.log('✅ Created native Android MediaPlaybackService.java for Notification Shade & Lock Screen controls');
}

// 5b. Patch MainActivity.java with Real OS Permission Bridge, MediaPlaybackService Bridge, Fullscreen, System Settings Intents & Back Guard
const mainActPath = path.join(javaPackageDir, 'MainActivity.java');
{
  const javaCode = `package ${packageId};

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationChannelGroup;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.PowerManager;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.provider.ContactsContract;
import android.provider.MediaStore;
import android.provider.Settings;
import android.speech.tts.TextToSpeech;
import android.speech.tts.Voice;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.annotation.NonNull;
import androidx.core.app.ActivityCompat;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;
import java.io.BufferedReader;
import java.io.File;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.URLDecoder;
import java.net.URLEncoder;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import org.json.JSONArray;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {
    private static final int PERMISSION_REQUEST_CODE = 1001;
    private static final int SPECIFIC_PERM_REQUEST_CODE = 1002;
    private static final String PREFS_NAME = "jam_perm_prefs";

    private static final String VOUCHER_PREFS_NAME = "jam_voucher_deeplink_prefs";
    private BroadcastReceiver mediaActionReceiver;
    private String pendingVoucherId = "";
    private String pendingVoucherType = "";
    private String pendingVoucherChannel = "";

    private TextToSpeech arabicTts;
    private volatile boolean arabicTtsReady = false;
    private ServerSocket localMediaServerSocket;
    private volatile int localMediaServerPort = 0;
    private volatile boolean localMediaServerRunning = false;
    private final String localMediaAuthToken = UUID.randomUUID().toString().replace("-", "");
    private AudioManager systemAudioManager;
    private AudioFocusRequest activeAudioFocusRequest;
    private final AudioManager.OnAudioFocusChangeListener appAudioFocusChangeListener = new AudioManager.OnAudioFocusChangeListener() {
        @Override
        public void onAudioFocusChange(int focusChange) {
            if (focusChange == AudioManager.AUDIOFOCUS_LOSS
                || focusChange == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT
                || focusChange == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK) {
                dispatchAudioFocusLostToWeb(focusChange);
                try {
                    Intent stopIntent = new Intent(MainActivity.this, MediaPlaybackService.class);
                    stopService(stopIntent);
                } catch (Exception ignored) {}
            }
        }
    };

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        registerAllNotificationChannels();
        requestAllSystemPermissions();
        configureWebViewCapabilities();
        registerMediaActionReceiver();
        initArabicTts();
        restorePendingVoucherFromPrefs();
        extractVoucherIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        extractVoucherIntent(intent);
        dispatchPendingVoucherToWeb();
    }

    @Override
    public void onResume() {
        super.onResume();
        registerAllNotificationChannels();
        notifyWebPermissionsChanged();
        restorePendingVoucherFromPrefs();
        if (pendingVoucherId != null && !pendingVoucherId.isEmpty()) {
            dispatchPendingVoucherToWeb();
        }
    }

    private void restorePendingVoucherFromPrefs() {
        if (pendingVoucherId != null && !pendingVoucherId.isEmpty()) return;
        try {
            SharedPreferences vp = getSharedPreferences(VOUCHER_PREFS_NAME, MODE_PRIVATE);
            String savedId = vp.getString("voucher_id", "");
            long savedAt = vp.getLong("captured_at_ms", 0L);
            if (savedId != null && !savedId.isEmpty() && (System.currentTimeMillis() - savedAt) < 15 * 60 * 1000L) {
                pendingVoucherId = savedId;
                pendingVoucherType = vp.getString("voucher_type", "");
                pendingVoucherChannel = vp.getString("voucher_channel", "");
            } else if (savedId != null && !savedId.isEmpty()) {
                clearPendingVoucherPrefs();
            }
        } catch (Exception ignored) {}
    }

    private void savePendingVoucherToPrefs(String id, String type, String channel) {
        try {
            getSharedPreferences(VOUCHER_PREFS_NAME, MODE_PRIVATE)
                .edit()
                .putString("voucher_id", id != null ? id : "")
                .putString("voucher_type", type != null ? type : "")
                .putString("voucher_channel", channel != null ? channel : "")
                .putLong("captured_at_ms", System.currentTimeMillis())
                .apply();
        } catch (Exception ignored) {}
    }

    private void clearPendingVoucherPrefs() {
        try {
            getSharedPreferences(VOUCHER_PREFS_NAME, MODE_PRIVATE).edit().clear().apply();
        } catch (Exception ignored) {}
    }

    private void extractVoucherIntent(Intent intent) {
        if (intent == null) return;
        try {
            String vid = intent.getStringExtra("extra_voucher_id");
            if (vid != null && !vid.trim().isEmpty()) {
                pendingVoucherId = vid.trim();
                String vtype = intent.getStringExtra("extra_voucher_type");
                if (vtype == null || vtype.trim().isEmpty()) {
                    vtype = intent.getStringExtra("extra_voucher_kind");
                }
                String vch = intent.getStringExtra("extra_voucher_channel");
                pendingVoucherType = vtype != null ? vtype.trim() : "";
                pendingVoucherChannel = vch != null ? vch.trim() : "";
                savePendingVoucherToPrefs(pendingVoucherId, pendingVoucherType, pendingVoucherChannel);
                intent.removeExtra("extra_voucher_id");
            }
        } catch (Exception ignored) {}
    }

    private void dispatchPendingVoucherToWeb() {
        if (pendingVoucherId == null || pendingVoucherId.isEmpty()) return;
        try {
            if (getBridge() != null && getBridge().getWebView() != null) {
                final WebView webView = getBridge().getWebView();
                final String safeId = pendingVoucherId.replace("'", "").replace("\\"", "");
                final String safeType = (pendingVoucherType != null ? pendingVoucherType : "").replace("'", "").replace("\\"", "");
                final String safeCh = (pendingVoucherChannel != null ? pendingVoucherChannel : "").replace("'", "").replace("\\"", "");
                webView.postDelayed(new Runnable() {
                    @Override
                    public void run() {
                        webView.evaluateJavascript(
                            "window.dispatchEvent(new CustomEvent('jam-open-electronic-voucher', { detail: { voucherId: '" + safeId + "', voucherType: '" + safeType + "', voucherKind: '" + safeType + "', channelId: '" + safeCh + "' } }));",
                            null
                        );
                    }
                }, 350);
            }
        } catch (Exception ignored) {}
    }

    private void initArabicTts() {
        try {
            arabicTts = new TextToSpeech(getApplicationContext(), new TextToSpeech.OnInitListener() {
                @Override
                public void onInit(int status) {
                    if (status == TextToSpeech.SUCCESS && arabicTts != null) {
                        try {
                            Locale arLocale = new Locale("ar", "SA");
                            int res = arabicTts.setLanguage(arLocale);
                            if (res == TextToSpeech.LANG_MISSING_DATA || res == TextToSpeech.LANG_NOT_SUPPORTED) {
                                arabicTts.setLanguage(new Locale("ar"));
                            }
                            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                                Set<Voice> voices = arabicTts.getVoices();
                                if (voices != null) {
                                    Voice best = null;
                                    for (Voice v : voices) {
                                        if (v != null && v.getLocale() != null && "ar".equalsIgnoreCase(v.getLocale().getLanguage())) {
                                            if (best == null || v.getQuality() > best.getQuality()) {
                                                best = v;
                                            }
                                        }
                                    }
                                    if (best != null) {
                                        arabicTts.setVoice(best);
                                    }
                                }
                            }
                            arabicTts.setSpeechRate(0.92f);
                            arabicTts.setPitch(1.0f);
                            arabicTtsReady = true;
                        } catch (Exception ignored) {}
                    }
                }
            });
        } catch (Exception ignored) {}
    }

    private synchronized int ensureLocalMediaServerStarted() {
        if (localMediaServerRunning && localMediaServerPort > 0) {
            return localMediaServerPort;
        }
        try {
            localMediaServerSocket = new ServerSocket(0, 16, InetAddress.getByName("127.0.0.1"));
            localMediaServerPort = localMediaServerSocket.getLocalPort();
            localMediaServerRunning = true;
            Thread serverThread = new Thread(new Runnable() {
                @Override
                public void run() {
                    while (localMediaServerRunning && localMediaServerSocket != null && !localMediaServerSocket.isClosed()) {
                        try {
                            final Socket client = localMediaServerSocket.accept();
                            Thread worker = new Thread(new Runnable() {
                                @Override
                                public void run() {
                                    handleLocalMediaHttpClient(client);
                                }
                            });
                            worker.setDaemon(true);
                            worker.start();
                        } catch (Exception ignored) {
                            if (!localMediaServerRunning) break;
                        }
                    }
                }
            });
            serverThread.setDaemon(true);
            serverThread.start();
            return localMediaServerPort;
        } catch (Exception ignored) {
            return 0;
        }
    }

    private void handleLocalMediaHttpClient(Socket client) {
        InputStream mediaStream = null;
        try {
            client.setSoTimeout(15000);
            BufferedReader reader = new BufferedReader(new InputStreamReader(client.getInputStream(), "UTF-8"));
            String requestLine = reader.readLine();
            if (requestLine == null || requestLine.isEmpty()) return;

            String rangeHeader = null;
            String headerLine;
            while ((headerLine = reader.readLine()) != null && !headerLine.isEmpty()) {
                if (headerLine.toLowerCase(Locale.US).startsWith("range:")) {
                    rangeHeader = headerLine.substring(6).trim();
                }
            }

            OutputStream out = client.getOutputStream();
            String[] parts = requestLine.split(" ");
            if (parts.length < 2 || !parts[1].startsWith("/stream?")) {
                out.write("HTTP/1.1 404 Not Found\\r\\nContent-Length: 0\\r\\nConnection: close\\r\\n\\r\\n".getBytes("UTF-8"));
                out.flush();
                return;
            }

            String query = parts[1].substring("/stream?".length());
            String tokenParam = "";
            String uriParam = "";
            String mimeParam = "application/octet-stream";
            for (String kv : query.split("&")) {
                int eq = kv.indexOf('=');
                if (eq <= 0) continue;
                String k = kv.substring(0, eq);
                String v = URLDecoder.decode(kv.substring(eq + 1), "UTF-8");
                if ("token".equals(k)) tokenParam = v;
                else if ("uri".equals(k)) uriParam = v;
                else if ("mime".equals(k)) mimeParam = v;
            }

            // Security check: validate per-session random token & strictly allow content://media/ URIs only
            if (!localMediaAuthToken.equals(tokenParam) || !uriParam.startsWith("content://media/")) {
                out.write("HTTP/1.1 403 Forbidden\\r\\nContent-Length: 0\\r\\nConnection: close\\r\\n\\r\\n".getBytes("UTF-8"));
                out.flush();
                return;
            }

            Uri parsedUri = Uri.parse(uriParam);
            String resolvedMime = getContentResolver().getType(parsedUri);
            if (resolvedMime == null || resolvedMime.isEmpty()) {
                resolvedMime = mimeParam;
            }

            long totalLength = -1;
            try {
                android.content.res.AssetFileDescriptor afd = getContentResolver().openAssetFileDescriptor(parsedUri, "r");
                if (afd != null) {
                    totalLength = afd.getLength();
                    afd.close();
                }
            } catch (Exception ignored) {}

            mediaStream = getContentResolver().openInputStream(parsedUri);
            if (mediaStream == null) {
                out.write("HTTP/1.1 404 Not Found\\r\\nContent-Length: 0\\r\\nConnection: close\\r\\n\\r\\n".getBytes("UTF-8"));
                out.flush();
                return;
            }

            long start = 0;
            long end = totalLength > 0 ? totalLength - 1 : -1;
            boolean isPartial = false;

            if (rangeHeader != null && rangeHeader.startsWith("bytes=") && totalLength > 0) {
                String rangeSpec = rangeHeader.substring(6).split(",")[0].trim();
                String[] bounds = rangeSpec.split("-");
                if (bounds.length >= 1 && !bounds[0].isEmpty()) {
                    start = Long.parseLong(bounds[0]);
                }
                if (bounds.length >= 2 && !bounds[1].isEmpty()) {
                    end = Long.parseLong(bounds[1]);
                }
                if (start < 0) start = 0;
                if (end >= totalLength || end < start) end = totalLength - 1;
                isPartial = true;
            }

            StringBuilder headers = new StringBuilder();
            if (isPartial && totalLength > 0) {
                long contentLen = (end - start) + 1;
                headers.append("HTTP/1.1 206 Partial Content\\r\\n");
                headers.append("Content-Range: bytes ").append(start).append("-").append(end).append("/").append(totalLength).append("\\r\\n");
                headers.append("Content-Length: ").append(contentLen).append("\\r\\n");
            } else {
                headers.append("HTTP/1.1 200 OK\\r\\n");
                if (totalLength > 0) {
                    headers.append("Content-Length: ").append(totalLength).append("\\r\\n");
                }
            }
            headers.append("Content-Type: ").append(resolvedMime).append("\\r\\n");
            headers.append("Accept-Ranges: bytes\\r\\n");
            headers.append("Access-Control-Allow-Origin: *\\r\\n");
            headers.append("Connection: close\\r\\n\\r\\n");
            out.write(headers.toString().getBytes("UTF-8"));

            if (start > 0) {
                long skipped = 0;
                while (skipped < start) {
                    long s = mediaStream.skip(start - skipped);
                    if (s <= 0) break;
                    skipped += s;
                }
            }

            byte[] buf = new byte[32768];
            long remaining = (isPartial && totalLength > 0) ? ((end - start) + 1) : Long.MAX_VALUE;
            int read;
            while (remaining > 0 && (read = mediaStream.read(buf, 0, (int) Math.min(buf.length, remaining))) != -1) {
                out.write(buf, 0, read);
                if (remaining != Long.MAX_VALUE) remaining -= read;
            }
            out.flush();
        } catch (Exception ignored) {
        } finally {
            if (mediaStream != null) {
                try { mediaStream.close(); } catch (Exception ignored) {}
            }
            try { client.close(); } catch (Exception ignored) {}
        }
    }

    private String extractFolderFromPath(String bucketName, String dataPath, String fallbackName) {
        if (bucketName != null && !bucketName.trim().isEmpty()) {
            return bucketName.trim();
        }
        if (dataPath != null && !dataPath.trim().isEmpty()) {
            try {
                File parent = new File(dataPath).getParentFile();
                if (parent != null && parent.getName() != null && !parent.getName().isEmpty()) {
                    return parent.getName();
                }
            } catch (Exception ignored) {}
        }
        return fallbackName;
    }

    @Override
    public void onDestroy() {
        localMediaServerRunning = false;
        if (localMediaServerSocket != null) {
            try { localMediaServerSocket.close(); } catch (Exception ignored) {}
            localMediaServerSocket = null;
        }
        if (arabicTts != null) {
            try {
                arabicTts.stop();
                arabicTts.shutdown();
            } catch (Exception ignored) {}
            arabicTts = null;
            arabicTtsReady = false;
        }
        abandonAppAudioFocus();
        if (mediaActionReceiver != null) {
            try {
                unregisterReceiver(mediaActionReceiver);
            } catch (Exception ignored) {}
            mediaActionReceiver = null;
        }
        super.onDestroy();
    }

    private boolean requestAppAudioFocus() {
        try {
            if (systemAudioManager == null) {
                systemAudioManager = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
            }
            if (systemAudioManager == null) return false;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                AudioAttributes attrs = new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                    .build();
                activeAudioFocusRequest = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                    .setAudioAttributes(attrs)
                    .setAcceptsDelayedFocusGain(false)
                    .setWillPauseWhenDucked(true)
                    .setOnAudioFocusChangeListener(appAudioFocusChangeListener)
                    .build();
                int res = systemAudioManager.requestAudioFocus(activeAudioFocusRequest);
                return res == AudioManager.AUDIOFOCUS_REQUEST_GRANTED;
            } else {
                int res = systemAudioManager.requestAudioFocus(
                    appAudioFocusChangeListener,
                    AudioManager.STREAM_MUSIC,
                    AudioManager.AUDIOFOCUS_GAIN
                );
                return res == AudioManager.AUDIOFOCUS_REQUEST_GRANTED;
            }
        } catch (Exception ignored) {
            return false;
        }
    }

    private void abandonAppAudioFocus() {
        try {
            if (systemAudioManager == null) return;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && activeAudioFocusRequest != null) {
                systemAudioManager.abandonAudioFocusRequest(activeAudioFocusRequest);
                activeAudioFocusRequest = null;
            } else {
                systemAudioManager.abandonAudioFocus(appAudioFocusChangeListener);
            }
        } catch (Exception ignored) {}
    }

    private void dispatchAudioFocusLostToWeb(final int focusChange) {
        try {
            if (getBridge() != null && getBridge().getWebView() != null) {
                final WebView webView = getBridge().getWebView();
                webView.post(new Runnable() {
                    @Override
                    public void run() {
                        webView.evaluateJavascript(
                            "window.dispatchEvent(new CustomEvent('jam-audio-focus-lost', { detail: { focusChange: " + focusChange + " } }));",
                            null
                        );
                    }
                });
            }
        } catch (Exception ignored) {}
    }

    private void registerMediaActionReceiver() {
        try {
            mediaActionReceiver = new BroadcastReceiver() {
                @Override
                public void onReceive(Context context, Intent intent) {
                    if (intent == null) return;
                    final String action = intent.getStringExtra("action");
                    if (action == null || action.isEmpty()) return;
                    dispatchMediaActionToWeb(action);
                }
            };
            IntentFilter filter = new IntentFilter(MediaPlaybackService.BROADCAST_MEDIA_ACTION);
            if (Build.VERSION.SDK_INT >= 33) {
                registerReceiver(mediaActionReceiver, filter, Context.RECEIVER_NOT_EXPORTED);
            } else {
                registerReceiver(mediaActionReceiver, filter);
            }
        } catch (Exception ignored) {}
    }

    private void dispatchMediaActionToWeb(final String action) {
        try {
            if (getBridge() != null && getBridge().getWebView() != null) {
                final WebView webView = getBridge().getWebView();
                final String safeAction = action.replace("'", "");
                webView.post(new Runnable() {
                    @Override
                    public void run() {
                        webView.evaluateJavascript(
                            "window.dispatchEvent(new CustomEvent('jam-media-native-action', { detail: { action: '" + safeAction + "' } }));",
                            null
                        );
                    }
                });
            }
        } catch (Exception ignored) {}
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, @NonNull String[] permissions, @NonNull int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        notifyWebPermissionsChanged();
    }

    private void notifyWebPermissionsChanged() {
        try {
            if (getBridge() != null && getBridge().getWebView() != null) {
                final WebView webView = getBridge().getWebView();
                webView.post(new Runnable() {
                    @Override
                    public void run() {
                        webView.evaluateJavascript(
                            "window.dispatchEvent(new CustomEvent('jam-native-permissions-changed'));",
                            null
                        );
                    }
                });
            }
        } catch (Exception ignored) {}
    }

    private static final boolean IS_CUSTOMER_APP = ${isCustomerAppBuild ? 'true' : 'false'};

    private void registerAllNotificationChannels() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            try {
                NotificationManager manager = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
                if (manager == null) return;

                // Create organized Notification Channel Groups for Android OS Settings
                manager.createNotificationChannelGroup(new NotificationChannelGroup("grp_shared", "إشعارات عامة للجميع"));
                if (IS_CUSTOMER_APP) {
                    manager.createNotificationChannelGroup(new NotificationChannelGroup("grp_customer", "إشعارات الزبائن والخدمات"));
                } else {
                    manager.createNotificationChannelGroup(new NotificationChannelGroup("grp_merchant", "إشعارات التجار والموظفين والإدارة"));
                    manager.createNotificationChannelGroup(new NotificationChannelGroup("grp_customer", "إشعارات حساب العميل (آخر تسجيل دخول)"));
                }

                List<NotificationChannel> channels = new ArrayList<>();

                // 1. Shared Channels (Both Jam store & Store pro)
                String[][] sharedSpecs = new String[][]{
                    {"ch_updates", "التحديثات والإصدارات", "تنبيهات توفر تحديث هوائي جديد أو إصدار كامل للتطبيق", "grp_shared", "high"},
                    {"ch_ads_offers", "الإعلانات والعروض العامة", "الإعلانات الرسمية والعروض العامة داخل التطبيق", "grp_shared", "default"},
                    {"ch_prayer_times", "مواقيت الصلاة والأذان", "تنبيهات أوقات الصلاة اليومية القابلة للتخصيص أو الإيقاف", "grp_shared", "high"}
                };

                // 2. Customer Channels (Registered in Android OS Settings for Store pro)
                String[][] customerSpecs = new String[][]{
                    {"ch_customer_sales_vouchers", "الفواتير والمبيعات والسندات", "إشعارات الفواتير الإلكترونية وسندات الشراء والبيع المرسلة لحسابك", "grp_customer", "high"},
                    {"ch_customer_maintenance", "إشعارات الصيانة والأجهزة", "استلام جهاز، جاهزية الفحص، جاهزية التسليم، التسليم، وتنبيه تأخر الجهاز", "grp_customer", "high"},
                    {"ch_customer_debt_payment", "الديون والسداد والمدفوعات", "تسجيل دين أو دفعة سداد أو تسوية — موجهة لآخر تطبيق سجل منه العميل", "grp_customer", "high"},
                    {"ch_customer_orders_delivery", "الطلبات والمرتجع والتوصيل", "حالة الطلب، جاهزية التسوية، وصول الطلب، طلبات التوصيل، والمرتجع", "grp_customer", "high"},
                    {"ch_customer_haraj_products", "منتجات جديدة والحراج العام", "نشر منتجات جديدة في الحراج العام أو متجر المحل المرتبط به العميل", "grp_customer", "default"},
                    {"ch_customer_linkages", "الارتباطات بالمتاجر", "طلبات الارتباط أو قبول الارتباط مع محل أو تاجر", "grp_customer", "high"},
                    {"ch_customer_islamic_dhikr", "الأذكار والتذكيرات الصوتية", "تذكيرات الاستغفار والحوقلة وأذكار الصباح والمساء بالصوت الهادئ", "grp_customer", "default"},
                    {"ch_customer_private_chat", "الدردشة المشفرة مع جهات الاتصال", "رسائل فورية مشفرة ومعزولة بين جهات اتصالك المسجلين في تطبيق Store pro", "grp_customer", "high"}
                };

                // 3. Merchant & Staff Channels (ONLY registered in Jam store — NEVER in Store pro)
                String[][] merchantSpecs = new String[][]{
                    {"ch_merchant_subscriptions", "اشتراكات النظام والتجديد", "إشعارات حالة الاشتراك وتنبيهات الصلاحية والتجديد", "grp_merchant", "high"},
                    {"ch_merchant_linkages", "طلبات الارتباط التجاري", "طلبات الارتباط الواردة من التجار أو العملاء وقبولها", "grp_merchant", "high"},
                    {"ch_merchant_chats", "الدردشات والمراسلات", "الرسائل والمراسلات الفورية مع الموظفين والتجار والعملاء", "grp_merchant", "high"},
                    {"ch_merchant_currencies", "أسعار الصرف والعملات", "تنبيهات تحديث أو تغيير أسعار الصرف والعملات", "grp_merchant", "high"},
                    {"ch_merchant_prep_orders", "طلبات التجهيز والتنفيذ", "الطلبات الموجهة لعمال التجهيز والمستودع والتنفيذ", "grp_merchant", "high"},
                    {"ch_merchant_attendance", "حضور وغياب الموظفين", "تنبيهات حضور وتأخر وانصراف وغياب الموظفين", "grp_merchant", "default"},
                    {"ch_merchant_daily_closing", "الكشف التفصيلي لإغلاق اليومية", "إشعار المالك بالكشف التفصيلي عند إغلاق اليومية لكل موظف", "grp_merchant", "high"},
                    {"ch_merchant_security", "الأمان والحماية ومكافحة الاختراق", "محاولات الاختراق أو الالتفاف أو أي نشاط غير مصرح به", "grp_merchant", "high"},
                    {"ch_merchant_supplier_prices", "أسعار المزودين المرتبطين", "ارتفاع أو انخفاض أسعار المنتجات لدى المزودين المرتبطين", "grp_merchant", "high"}
                };

                List<String[]> activeSpecs = new ArrayList<>();
                for (String[] s : sharedSpecs) activeSpecs.add(s);
                if (IS_CUSTOMER_APP) {
                    for (String[] s : customerSpecs) activeSpecs.add(s);
                } else {
                    for (String[] s : merchantSpecs) activeSpecs.add(s);
                    // Allow debt/payment channel on Jam store when user last logged in via Jam store
                    activeSpecs.add(customerSpecs[2]);
                }

                for (String[] spec : activeSpecs) {
                    int importance = "default".equals(spec[4])
                        ? NotificationManager.IMPORTANCE_DEFAULT
                        : NotificationManager.IMPORTANCE_HIGH;
                    NotificationChannel ch = new NotificationChannel(spec[0], spec[1], importance);
                    ch.setDescription(spec[2]);
                    ch.setGroup(spec[3]);
                    ch.setShowBadge(true);
                    ch.enableLights(true);
                    ch.enableVibration(true);
                    ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
                    channels.add(ch);
                }

                // 4. Shared Media Playback Foreground Channel (Silent low-priority ongoing controls)
                NotificationChannel mediaChannel = new NotificationChannel(
                    MediaPlaybackService.CHANNEL_ID,
                    "مشغل الوسائط والتحكم بالستارة",
                    NotificationManager.IMPORTANCE_LOW
                );
                mediaChannel.setDescription("حالة التشغيل في الخلفية وأزرار التحكم من ستارة الإشعارات وشاشة القفل");
                mediaChannel.setGroup("grp_shared");
                mediaChannel.setShowBadge(false);
                mediaChannel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
                channels.add(mediaChannel);

                manager.createNotificationChannels(channels);
            } catch (Exception ignored) {}
        }
    }

    private void requestAllSystemPermissions() {
        List<String> needed = new ArrayList<>();
        String[] basePerms = new String[]{
            Manifest.permission.CAMERA,
            Manifest.permission.RECORD_AUDIO,
            Manifest.permission.ACCESS_FINE_LOCATION,
            Manifest.permission.ACCESS_COARSE_LOCATION,
            Manifest.permission.READ_CONTACTS,
            Manifest.permission.WRITE_CONTACTS,
            Manifest.permission.CALL_PHONE,
            Manifest.permission.READ_PHONE_STATE,
            Manifest.permission.READ_EXTERNAL_STORAGE,
            Manifest.permission.WRITE_EXTERNAL_STORAGE
        };
        for (String perm : basePerms) {
            if (ContextCompat.checkSelfPermission(this, perm) != PackageManager.PERMISSION_GRANTED) {
                needed.add(perm);
            }
        }
        if (Build.VERSION.SDK_INT >= 31) {
            if (ContextCompat.checkSelfPermission(this, "android.permission.BLUETOOTH_CONNECT") != PackageManager.PERMISSION_GRANTED) {
                needed.add("android.permission.BLUETOOTH_CONNECT");
            }
            if (ContextCompat.checkSelfPermission(this, "android.permission.BLUETOOTH_SCAN") != PackageManager.PERMISSION_GRANTED) {
                needed.add("android.permission.BLUETOOTH_SCAN");
            }
            if (ContextCompat.checkSelfPermission(this, "android.permission.BLUETOOTH_ADVERTISE") != PackageManager.PERMISSION_GRANTED) {
                needed.add("android.permission.BLUETOOTH_ADVERTISE");
            }
        }
        if (Build.VERSION.SDK_INT >= 33) {
            if (ContextCompat.checkSelfPermission(this, "android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED) {
                needed.add("android.permission.POST_NOTIFICATIONS");
            }
            if (ContextCompat.checkSelfPermission(this, "android.permission.READ_MEDIA_IMAGES") != PackageManager.PERMISSION_GRANTED) {
                needed.add("android.permission.READ_MEDIA_IMAGES");
            }
            if (ContextCompat.checkSelfPermission(this, "android.permission.READ_MEDIA_AUDIO") != PackageManager.PERMISSION_GRANTED) {
                needed.add("android.permission.READ_MEDIA_AUDIO");
            }
            if (ContextCompat.checkSelfPermission(this, "android.permission.READ_MEDIA_VIDEO") != PackageManager.PERMISSION_GRANTED) {
                needed.add("android.permission.READ_MEDIA_VIDEO");
            }
        }
        if (!needed.isEmpty()) {
            ActivityCompat.requestPermissions(this, needed.toArray(new String[0]), PERMISSION_REQUEST_CODE);
        }
    }

    private String[] getAndroidPermissionsForType(String permType) {
        if (permType == null) return new String[0];
        String t = permType.toLowerCase();
        if (t.equals("camera")) {
            return new String[]{ Manifest.permission.CAMERA };
        }
        if (t.equals("microphone")) {
            return new String[]{ Manifest.permission.RECORD_AUDIO };
        }
        if (t.equals("contacts")) {
            return new String[]{ Manifest.permission.READ_CONTACTS, Manifest.permission.WRITE_CONTACTS };
        }
        if (t.equals("wifi") || t.equals("location")) {
            return new String[]{ Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION };
        }
        if (t.equals("bluetooth")) {
            if (Build.VERSION.SDK_INT >= 31) {
                return new String[]{
                    "android.permission.BLUETOOTH_CONNECT",
                    "android.permission.BLUETOOTH_SCAN",
                    "android.permission.BLUETOOTH_ADVERTISE"
                };
            }
            return new String[]{ Manifest.permission.ACCESS_FINE_LOCATION };
        }
        if (t.equals("media_audio")) {
            if (Build.VERSION.SDK_INT >= 33) {
                return new String[]{
                    "android.permission.READ_MEDIA_AUDIO",
                    "android.permission.READ_MEDIA_VIDEO"
                };
            }
            return new String[]{ Manifest.permission.READ_EXTERNAL_STORAGE };
        }
        if (t.equals("files") || t.equals("storage")) {
            if (Build.VERSION.SDK_INT >= 33) {
                return new String[]{
                    "android.permission.READ_MEDIA_IMAGES",
                    "android.permission.READ_MEDIA_VIDEO",
                    "android.permission.READ_MEDIA_AUDIO"
                };
            }
            return new String[]{
                Manifest.permission.READ_EXTERNAL_STORAGE,
                Manifest.permission.WRITE_EXTERNAL_STORAGE
            };
        }
        if (t.equals("notifications") || t.equals("lock_screen")) {
            if (Build.VERSION.SDK_INT >= 33) {
                return new String[]{ "android.permission.POST_NOTIFICATIONS" };
            }
            return new String[0];
        }
        return new String[0];
    }

    private String evaluatePermissionStatus(String permType) {
        try {
            if (permType == null) return "denied";
            String t = permType.toLowerCase();
            if (t.equals("notifications") || t.equals("lock_screen")) {
                boolean enabled = NotificationManagerCompat.from(this).areNotificationsEnabled();
                if (Build.VERSION.SDK_INT >= 33) {
                    boolean permOk = ContextCompat.checkSelfPermission(this, "android.permission.POST_NOTIFICATIONS") == PackageManager.PERMISSION_GRANTED;
                    return (enabled && permOk) ? "granted" : "denied";
                }
                return enabled ? "granted" : "denied";
            }
            if (t.equals("overlay")) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    return Settings.canDrawOverlays(this) ? "granted" : "denied";
                }
                return "granted";
            }
            if (t.equals("battery") || t.equals("background_play")) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
                    if (pm != null) {
                        return pm.isIgnoringBatteryOptimizations(getPackageName()) ? "granted" : "denied";
                    }
                }
                return "granted";
            }
            if (t.equals("media_audio")) {
                if (Build.VERSION.SDK_INT >= 33) {
                    boolean audioOk = ContextCompat.checkSelfPermission(this, "android.permission.READ_MEDIA_AUDIO") == PackageManager.PERMISSION_GRANTED;
                    return audioOk ? "granted" : "denied";
                }
                boolean legacyOk = ContextCompat.checkSelfPermission(this, Manifest.permission.READ_EXTERNAL_STORAGE) == PackageManager.PERMISSION_GRANTED;
                return legacyOk ? "granted" : "denied";
            }
            if (t.equals("files") || t.equals("storage")) {
                if (Build.VERSION.SDK_INT >= 30 && Environment.isExternalStorageManager()) {
                    return "granted";
                }
            }
            String[] perms = getAndroidPermissionsForType(t);
            if (perms.length == 0) return "granted";
            for (String p : perms) {
                if (ContextCompat.checkSelfPermission(this, p) == PackageManager.PERMISSION_GRANTED) {
                    return "granted";
                }
            }
            return "denied";
        } catch (Exception e) {
            return "denied";
        }
    }

    private void launchAppDetailsSettings() {
        try {
            Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
            intent.setData(Uri.fromParts("package", getPackageName(), null));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(intent);
        } catch (Exception ignored) {}
    }

    private void launchAppNotificationSettings() {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                Intent intent = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
                intent.putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName());
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(intent);
                return;
            }
        } catch (Exception ignored) {}
        launchAppDetailsSettings();
    }

    private void applyImmersiveFullscreen(boolean enabled) {
        try {
            if (enabled) {
                getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    WindowInsetsController controller = getWindow().getInsetsController();
                    if (controller != null) {
                        controller.hide(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
                        controller.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                    }
                } else {
                    View decor = getWindow().getDecorView();
                    decor.setSystemUiVisibility(
                        View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                            | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                            | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                            | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                            | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                            | View.SYSTEM_UI_FLAG_FULLSCREEN
                    );
                }
            } else {
                getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    WindowInsetsController controller = getWindow().getInsetsController();
                    if (controller != null) {
                        controller.show(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
                    }
                } else {
                    View decor = getWindow().getDecorView();
                    decor.setSystemUiVisibility(View.SYSTEM_UI_FLAG_VISIBLE);
                }
            }
        } catch (Exception ignored) {}
    }

    @Override
    public void onBackPressed() {
        try {
            if (getBridge() != null && getBridge().getWebView() != null) {
                final WebView webView = getBridge().getWebView();
                webView.post(new Runnable() {
                    @Override
                    public void run() {
                        webView.evaluateJavascript(
                            "window.dispatchEvent(new CustomEvent('jam-hardware-back-button'));",
                            null
                        );
                    }
                });
                return;
            }
        } catch (Exception ignored) {}
        super.onBackPressed();
    }

    private void configureWebViewCapabilities() {
        try {
            if (getBridge() != null && getBridge().getWebView() != null) {
                final WebView webView = getBridge().getWebView();
                WebSettings settings = webView.getSettings();
                settings.setJavaScriptEnabled(true);
                settings.setDomStorageEnabled(true);
                settings.setDatabaseEnabled(true);
                settings.setAllowFileAccess(true);
                settings.setAllowContentAccess(true);
                settings.setMediaPlaybackRequiresUserGesture(false);
                settings.setJavaScriptCanOpenWindowsAutomatically(true);
                webView.addJavascriptInterface(new AndroidPrintBridge(), "AndroidNativeBridge");
            }
        } catch (Exception ignored) {}
    }

    public class AndroidPrintBridge {
        @JavascriptInterface
        public void exitAppNow() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        stopService(new Intent(MainActivity.this, MediaPlaybackService.class));
                    } catch (Exception ignored) {}
                    finishAffinity();
                }
            });
        }

        @JavascriptInterface
        public void minimizeToBackground() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        moveTaskToBack(true);
                    } catch (Exception ignored) {}
                }
            });
        }

        @JavascriptInterface
        public void setFullscreen(final boolean enabled) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    applyImmersiveFullscreen(enabled);
                }
            });
        }

        @JavascriptInterface
        public boolean requestAudioFocus() {
            return requestAppAudioFocus();
        }

        @JavascriptInterface
        public void abandonAudioFocus() {
            abandonAppAudioFocus();
        }

        @JavascriptInterface
        public boolean isMediaNotificationFocusSafe() {
            return true;
        }

        @JavascriptInterface
        public void updateMediaPlaybackNotification(final String title, final String artist, final boolean isPlaying) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        // Do NOT call requestAppAudioFocus() here — Chromium WebView manages AudioFocus
                        // natively for HTML5 <audio>/<video>; calling it here steals focus and pauses media.
                        Intent intent = new Intent(MainActivity.this, MediaPlaybackService.class);
                        intent.setAction(MediaPlaybackService.ACTION_UPDATE);
                        intent.putExtra("title", title != null ? title : "${appNameAr}");
                        intent.putExtra("artist", artist != null ? artist : "مشغل الوسائط المطور");
                        intent.putExtra("isPlaying", isPlaying);
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                            startForegroundService(intent);
                        } else {
                            startService(intent);
                        }
                    } catch (Exception ignored) {}
                }
            });
        }

        @JavascriptInterface
        public void stopMediaPlaybackNotification() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        abandonAppAudioFocus();
                        Intent intent = new Intent(MainActivity.this, MediaPlaybackService.class);
                        stopService(intent);
                    } catch (Exception ignored) {}
                }
            });
        }

        @JavascriptInterface
        public String checkPermissionStatus(final String permType) {
            return evaluatePermissionStatus(permType);
        }

        @JavascriptInterface
        public void openAppSettings() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    launchAppDetailsSettings();
                }
            });
        }

        @JavascriptInterface
        public void openNotificationSettings() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    launchAppNotificationSettings();
                }
            });
        }

        @JavascriptInterface
        public void registerNotificationChannelsNow() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    registerAllNotificationChannels();
                }
            });
        }

        @JavascriptInterface
        public void requestSpecificPermission(final String permType) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        String t = permType != null ? permType.toLowerCase() : "";
                        // NEVER kick the user out to Android System App Settings automatically.
                        // Only show in-app runtime permission dialogs when a permission is NOT yet granted.
                        if ("granted".equals(evaluatePermissionStatus(t))) {
                            if (t.equals("notifications") || t.equals("lock_screen")) {
                                registerAllNotificationChannels();
                            }
                            notifyWebPermissionsChanged();
                            return;
                        }

                        if (t.equals("overlay")) {
                            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !Settings.canDrawOverlays(MainActivity.this)) {
                                Intent intent = new Intent(
                                    Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                                    Uri.parse("package:" + getPackageName())
                                );
                                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                                startActivity(intent);
                            }
                            return;
                        }

                        if (t.equals("battery") || t.equals("background_play")) {
                            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                                PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
                                if (pm != null && !pm.isIgnoringBatteryOptimizations(getPackageName())) {
                                    try {
                                        Intent intent = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS);
                                        intent.setData(Uri.parse("package:" + getPackageName()));
                                        startActivity(intent);
                                    } catch (Exception ignored) {}
                                }
                            }
                            notifyWebPermissionsChanged();
                            return;
                        }

                        if (t.equals("notifications") || t.equals("lock_screen")) {
                            registerAllNotificationChannels();
                            if (Build.VERSION.SDK_INT >= 33) {
                                boolean granted = ContextCompat.checkSelfPermission(MainActivity.this, "android.permission.POST_NOTIFICATIONS") == PackageManager.PERMISSION_GRANTED;
                                if (!granted) {
                                    SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
                                    prefs.edit().putBoolean("req_notifications", true).apply();
                                    ActivityCompat.requestPermissions(MainActivity.this, new String[]{ "android.permission.POST_NOTIFICATIONS" }, SPECIFIC_PERM_REQUEST_CODE);
                                }
                            }
                            notifyWebPermissionsChanged();
                            return;
                        }

                        String[] perms = getAndroidPermissionsForType(t);
                        if (perms.length == 0) {
                            notifyWebPermissionsChanged();
                            return;
                        }

                        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
                        prefs.edit().putBoolean("req_" + t, true).apply();
                        ActivityCompat.requestPermissions(MainActivity.this, perms, SPECIFIC_PERM_REQUEST_CODE);
                    } catch (Exception ignored) {
                        notifyWebPermissionsChanged();
                    }
                }
            });
        }

        @JavascriptInterface
        public void requestPermissionsNow() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    registerAllNotificationChannels();
                    requestAllSystemPermissions();
                }
            });
        }

        @JavascriptInterface
        public void openChannelSettings(final String channelId) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && channelId != null && !channelId.isEmpty()) {
                            registerAllNotificationChannels();
                            Intent intent = new Intent(Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS);
                            intent.putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName());
                            intent.putExtra(Settings.EXTRA_CHANNEL_ID, channelId);
                            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                            startActivity(intent);
                            return;
                        }
                    } catch (Exception ignored) {}
                    launchAppNotificationSettings();
                }
            });
        }

        @JavascriptInterface
        public String peekPendingVoucherDeepLink() {
            restorePendingVoucherFromPrefs();
            String vid = pendingVoucherId != null ? pendingVoucherId : "";
            String vtype = pendingVoucherType != null ? pendingVoucherType : "";
            String vch = pendingVoucherChannel != null ? pendingVoucherChannel : "";
            if (vid.isEmpty()) return "";
            String safeId = vid.replace("\\"", "");
            String safeType = vtype.replace("\\"", "");
            String safeCh = vch.replace("\\"", "");
            return "{\\"voucherId\\":\\"" + safeId + "\\",\\"voucherType\\":\\"" + safeType + "\\",\\"voucherKind\\":\\"" + safeType + "\\",\\"channelId\\":\\"" + safeCh + "\\"}";
        }

        @JavascriptInterface
        public String consumePendingVoucherDeepLink() {
            String json = peekPendingVoucherDeepLink();
            pendingVoucherId = "";
            pendingVoucherType = "";
            pendingVoucherChannel = "";
            clearPendingVoucherPrefs();
            return json;
        }

        @JavascriptInterface
        public void postNotification(final String channelId, final String title, final String body) {
            postNotificationWithVoucher(channelId, title, body, "", "");
        }

        @JavascriptInterface
        public void postNotificationWithVoucher(final String channelId, final String title, final String body, final String voucherId, final String voucherKind) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        // Strict isolation: NEVER post merchant-only notifications in Store pro
                        String targetChannel = (channelId != null && !channelId.isEmpty())
                            ? channelId
                            : (IS_CUSTOMER_APP ? "ch_customer_orders_delivery" : "ch_merchant_chats");
                        if (IS_CUSTOMER_APP && targetChannel.startsWith("ch_merchant_")) {
                            return;
                        }
                        // Respect real Android OS Notification Permission
                        if (!NotificationManagerCompat.from(MainActivity.this).areNotificationsEnabled()) {
                            return;
                        }
                        if (Build.VERSION.SDK_INT >= 33 &&
                            ContextCompat.checkSelfPermission(MainActivity.this, "android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED) {
                            return;
                        }

                        registerAllNotificationChannels();
                        NotificationManager manager = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
                        if (manager == null) return;

                        int notifId = (int) (System.currentTimeMillis() & 0xfffffff);
                        Intent openAppIntent = new Intent(MainActivity.this, MainActivity.class);
                        openAppIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
                        if (voucherId != null && !voucherId.trim().isEmpty()) {
                            openAppIntent.putExtra("extra_voucher_id", voucherId.trim());
                            openAppIntent.putExtra("extra_voucher_type", voucherKind != null ? voucherKind.trim() : "");
                            openAppIntent.putExtra("extra_voucher_kind", voucherKind != null ? voucherKind.trim() : "");
                            openAppIntent.putExtra("extra_voucher_channel", targetChannel);
                        }
                        int pendingFlags = PendingIntent.FLAG_UPDATE_CURRENT;
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                            pendingFlags |= PendingIntent.FLAG_IMMUTABLE;
                        }
                        PendingIntent contentPendingIntent = PendingIntent.getActivity(MainActivity.this, notifId, openAppIntent, pendingFlags);

                        NotificationCompat.Builder builder = new NotificationCompat.Builder(MainActivity.this, targetChannel)
                            .setSmallIcon(getApplicationInfo().icon)
                            .setContentTitle(title != null ? title : "")
                            .setContentText(body != null ? body : "")
                            .setStyle(new NotificationCompat.BigTextStyle().bigText(body != null ? body : ""))
                            .setContentIntent(contentPendingIntent)
                            .setPriority(NotificationCompat.PRIORITY_HIGH)
                            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                            .setAutoCancel(true)
                            .setNumber(1);
                        manager.notify(notifId, builder.build());
                    } catch (Exception ignored) {}
                }
            });
        }

        @JavascriptInterface
        public String getDeviceContactsJson() {
            JSONArray out = new JSONArray();
            if (ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.READ_CONTACTS) != PackageManager.PERMISSION_GRANTED) {
                return "[]";
            }
            Cursor cursor = null;
            try {
                String[] projection = new String[]{
                    ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME,
                    ContactsContract.CommonDataKinds.Phone.NUMBER
                };
                cursor = getContentResolver().query(
                    ContactsContract.CommonDataKinds.Phone.CONTENT_URI,
                    projection,
                    null,
                    null,
                    ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME + " ASC"
                );
                if (cursor != null) {
                    int nameIdx = cursor.getColumnIndex(ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME);
                    int numIdx = cursor.getColumnIndex(ContactsContract.CommonDataKinds.Phone.NUMBER);
                    Set<String> seen = new HashSet<>();
                    while (cursor.moveToNext() && out.length() < 1500) {
                        String rawName = nameIdx >= 0 ? cursor.getString(nameIdx) : "";
                        String rawNum = numIdx >= 0 ? cursor.getString(numIdx) : "";
                        if (rawNum == null) continue;
                        String cleanNum = rawNum.replaceAll("[^0-9+]", "");
                        if (cleanNum.length() < 6 || seen.contains(cleanNum)) continue;
                        seen.add(cleanNum);
                        JSONObject item = new JSONObject();
                        item.put("name", (rawName != null && !rawName.trim().isEmpty()) ? rawName.trim() : cleanNum);
                        item.put("phone", cleanNum);
                        out.put(item);
                    }
                }
            } catch (Exception ignored) {
                return "[]";
            } finally {
                if (cursor != null) {
                    try { cursor.close(); } catch (Exception ignored) {}
                }
            }
            return out.toString();
        }

        @JavascriptInterface
        public boolean speakArabicNative(final String text) {
            if (text == null || text.trim().isEmpty() || arabicTts == null || !arabicTtsReady) {
                return false;
            }
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                    arabicTts.speak(text.trim(), TextToSpeech.QUEUE_FLUSH, null, "jam_dhikr_" + System.currentTimeMillis());
                } else {
                    arabicTts.speak(text.trim(), TextToSpeech.QUEUE_FLUSH, null);
                }
                return true;
            } catch (Exception ignored) {
                return false;
            }
        }

        @JavascriptInterface
        public void stopArabicSpeechNative() {
            try {
                if (arabicTts != null) {
                    arabicTts.stop();
                }
            } catch (Exception ignored) {}
        }

        @JavascriptInterface
        public String scanDeviceMediaJson(final String category) {
            JSONArray out = new JSONArray();
            String cat = category != null ? category.toLowerCase(Locale.US) : "all";
            boolean hasAudioPerm = Build.VERSION.SDK_INT >= 33
                ? ContextCompat.checkSelfPermission(MainActivity.this, "android.permission.READ_MEDIA_AUDIO") == PackageManager.PERMISSION_GRANTED
                : ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.READ_EXTERNAL_STORAGE) == PackageManager.PERMISSION_GRANTED;
            boolean hasVideoPerm = Build.VERSION.SDK_INT >= 33
                ? ContextCompat.checkSelfPermission(MainActivity.this, "android.permission.READ_MEDIA_VIDEO") == PackageManager.PERMISSION_GRANTED
                : ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.READ_EXTERNAL_STORAGE) == PackageManager.PERMISSION_GRANTED;
            boolean hasAnyStorage = hasAudioPerm || hasVideoPerm;
            if (!hasAnyStorage) {
                return "[]";
            }

            int port = ensureLocalMediaServerStarted();
            if (port <= 0) {
                return "[]";
            }

            // 1. Scan ALL Audio Files (Music, Quran, Voice Notes, Downloads) organized by Folder & Album
            if (("all".equals(cat) || "audio".equals(cat)) && hasAudioPerm) {
                Cursor c = null;
                try {
                    String[] proj = new String[]{
                        MediaStore.Audio.Media._ID,
                        MediaStore.Audio.Media.TITLE,
                        MediaStore.Audio.Media.DISPLAY_NAME,
                        MediaStore.Audio.Media.ARTIST,
                        MediaStore.Audio.Media.ALBUM,
                        MediaStore.Audio.Media.DURATION,
                        MediaStore.Audio.Media.SIZE,
                        MediaStore.Audio.Media.MIME_TYPE,
                        MediaStore.Audio.Media.DATA
                    };
                    c = getContentResolver().query(
                        MediaStore.Audio.Media.EXTERNAL_CONTENT_URI,
                        proj,
                        MediaStore.Audio.Media.SIZE + " > 4096",
                        null,
                        MediaStore.Audio.Media.DATE_ADDED + " DESC"
                    );
                    if (c != null) {
                        int idIdx = c.getColumnIndex(MediaStore.Audio.Media._ID);
                        int titleIdx = c.getColumnIndex(MediaStore.Audio.Media.TITLE);
                        int nameIdx = c.getColumnIndex(MediaStore.Audio.Media.DISPLAY_NAME);
                        int artistIdx = c.getColumnIndex(MediaStore.Audio.Media.ARTIST);
                        int albumIdx = c.getColumnIndex(MediaStore.Audio.Media.ALBUM);
                        int durIdx = c.getColumnIndex(MediaStore.Audio.Media.DURATION);
                        int sizeIdx = c.getColumnIndex(MediaStore.Audio.Media.SIZE);
                        int mimeIdx = c.getColumnIndex(MediaStore.Audio.Media.MIME_TYPE);
                        int dataIdx = c.getColumnIndex(MediaStore.Audio.Media.DATA);
                        int count = 0;
                        while (c.moveToNext() && count < 600) {
                            long id = idIdx >= 0 ? c.getLong(idIdx) : 0;
                            if (id <= 0) continue;
                            String contentUri = Uri.withAppendedPath(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, String.valueOf(id)).toString();
                            String displayName = nameIdx >= 0 ? c.getString(nameIdx) : "";
                            String title = titleIdx >= 0 ? c.getString(titleIdx) : displayName;
                            String artist = artistIdx >= 0 ? c.getString(artistIdx) : "";
                            String album = albumIdx >= 0 ? c.getString(albumIdx) : "";
                            long dur = durIdx >= 0 ? c.getLong(durIdx) : 0;
                            long size = sizeIdx >= 0 ? c.getLong(sizeIdx) : 0;
                            String mime = mimeIdx >= 0 ? c.getString(mimeIdx) : "audio/mpeg";
                            String dataPath = dataIdx >= 0 ? c.getString(dataIdx) : "";
                            if (mime == null || mime.isEmpty()) mime = "audio/mpeg";
                            String folder = extractFolderFromPath(null, dataPath, "الصوتيات");
                            String streamUrl = "http://127.0.0.1:" + port + "/stream?token=" + localMediaAuthToken
                                + "&uri=" + URLEncoder.encode(contentUri, "UTF-8")
                                + "&mime=" + URLEncoder.encode(mime, "UTF-8");

                            JSONObject obj = new JSONObject();
                            obj.put("id", "aud_" + id);
                            obj.put("title", (title != null && !title.trim().isEmpty()) ? title.trim() : (displayName != null ? displayName : "ملف صوتي"));
                            obj.put("fileName", displayName != null ? displayName : "");
                            obj.put("artist", (artist != null && !"<unknown>".equals(artist)) ? artist : "غير معروف");
                            obj.put("album", (album != null && !"<unknown>".equals(album) && !album.trim().isEmpty()) ? album : folder);
                            obj.put("folder", folder);
                            obj.put("durationMs", dur);
                            obj.put("sizeBytes", size);
                            obj.put("mimeType", mime);
                            obj.put("kind", "audio");
                            obj.put("streamUrl", streamUrl);
                            obj.put("contentUri", contentUri);
                            out.put(obj);
                            count++;
                        }
                    }
                } catch (Exception ignored) {
                } finally {
                    if (c != null) { try { c.close(); } catch (Exception ignored) {} }
                }
            }

            // 2. Scan ALL Video Files organized by Folder / Bucket
            if (("all".equals(cat) || "video".equals(cat)) && hasVideoPerm) {
                Cursor c = null;
                try {
                    String[] proj = new String[]{
                        MediaStore.Video.Media._ID,
                        MediaStore.Video.Media.TITLE,
                        MediaStore.Video.Media.DISPLAY_NAME,
                        MediaStore.Video.Media.BUCKET_DISPLAY_NAME,
                        MediaStore.Video.Media.DURATION,
                        MediaStore.Video.Media.SIZE,
                        MediaStore.Video.Media.MIME_TYPE,
                        MediaStore.Video.Media.DATA
                    };
                    c = getContentResolver().query(
                        MediaStore.Video.Media.EXTERNAL_CONTENT_URI,
                        proj,
                        MediaStore.Video.Media.SIZE + " > 4096",
                        null,
                        MediaStore.Video.Media.DATE_ADDED + " DESC"
                    );
                    if (c != null) {
                        int idIdx = c.getColumnIndex(MediaStore.Video.Media._ID);
                        int titleIdx = c.getColumnIndex(MediaStore.Video.Media.TITLE);
                        int nameIdx = c.getColumnIndex(MediaStore.Video.Media.DISPLAY_NAME);
                        int bucketIdx = c.getColumnIndex(MediaStore.Video.Media.BUCKET_DISPLAY_NAME);
                        int durIdx = c.getColumnIndex(MediaStore.Video.Media.DURATION);
                        int sizeIdx = c.getColumnIndex(MediaStore.Video.Media.SIZE);
                        int mimeIdx = c.getColumnIndex(MediaStore.Video.Media.MIME_TYPE);
                        int dataIdx = c.getColumnIndex(MediaStore.Video.Media.DATA);
                        int count = 0;
                        while (c.moveToNext() && count < 300) {
                            long id = idIdx >= 0 ? c.getLong(idIdx) : 0;
                            if (id <= 0) continue;
                            String contentUri = Uri.withAppendedPath(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, String.valueOf(id)).toString();
                            String displayName = nameIdx >= 0 ? c.getString(nameIdx) : "";
                            String title = titleIdx >= 0 ? c.getString(titleIdx) : displayName;
                            String bucket = bucketIdx >= 0 ? c.getString(bucketIdx) : "";
                            long dur = durIdx >= 0 ? c.getLong(durIdx) : 0;
                            long size = sizeIdx >= 0 ? c.getLong(sizeIdx) : 0;
                            String mime = mimeIdx >= 0 ? c.getString(mimeIdx) : "video/mp4";
                            String dataPath = dataIdx >= 0 ? c.getString(dataIdx) : "";
                            if (mime == null || mime.isEmpty()) mime = "video/mp4";
                            String folder = extractFolderFromPath(bucket, dataPath, "الفيديوهات");
                            String streamUrl = "http://127.0.0.1:" + port + "/stream?token=" + localMediaAuthToken
                                + "&uri=" + URLEncoder.encode(contentUri, "UTF-8")
                                + "&mime=" + URLEncoder.encode(mime, "UTF-8");

                            JSONObject obj = new JSONObject();
                            obj.put("id", "vid_" + id);
                            obj.put("title", (title != null && !title.trim().isEmpty()) ? title.trim() : (displayName != null ? displayName : "فيديو"));
                            obj.put("fileName", displayName != null ? displayName : "");
                            obj.put("artist", folder);
                            obj.put("album", folder);
                            obj.put("folder", folder);
                            obj.put("durationMs", dur);
                            obj.put("sizeBytes", size);
                            obj.put("mimeType", mime);
                            obj.put("kind", "video");
                            obj.put("streamUrl", streamUrl);
                            obj.put("contentUri", contentUri);
                            out.put(obj);
                            count++;
                        }
                    }
                } catch (Exception ignored) {
                } finally {
                    if (c != null) { try { c.close(); } catch (Exception ignored) {} }
                }
            }

            // 3. Scan Local Documents & Files (PDF, Word, Excel, PowerPoint, Text, Archives)
            if (("all".equals(cat) || "documents".equals(cat)) && hasAnyStorage) {
                Cursor c = null;
                try {
                    Uri filesUri = MediaStore.Files.getContentUri("external");
                    String[] proj = new String[]{
                        MediaStore.Files.FileColumns._ID,
                        MediaStore.Files.FileColumns.TITLE,
                        MediaStore.Files.FileColumns.DISPLAY_NAME,
                        MediaStore.Files.FileColumns.SIZE,
                        MediaStore.Files.FileColumns.MIME_TYPE,
                        MediaStore.Files.FileColumns.DATA
                    };
                    String selection = MediaStore.Files.FileColumns.MEDIA_TYPE + " = " + MediaStore.Files.FileColumns.MEDIA_TYPE_NONE
                        + " AND " + MediaStore.Files.FileColumns.SIZE + " > 0";
                    c = getContentResolver().query(
                        filesUri,
                        proj,
                        selection,
                        null,
                        MediaStore.Files.FileColumns.DATE_ADDED + " DESC"
                    );
                    if (c != null) {
                        int idIdx = c.getColumnIndex(MediaStore.Files.FileColumns._ID);
                        int titleIdx = c.getColumnIndex(MediaStore.Files.FileColumns.TITLE);
                        int nameIdx = c.getColumnIndex(MediaStore.Files.FileColumns.DISPLAY_NAME);
                        int sizeIdx = c.getColumnIndex(MediaStore.Files.FileColumns.SIZE);
                        int mimeIdx = c.getColumnIndex(MediaStore.Files.FileColumns.MIME_TYPE);
                        int dataIdx = c.getColumnIndex(MediaStore.Files.FileColumns.DATA);
                        int count = 0;
                        String[] docExts = new String[]{".pdf", ".doc", ".docx", ".xls", ".xlsx", ".ppt", ".pptx", ".txt", ".csv", ".zip", ".rar", ".epub"};
                        while (c.moveToNext() && count < 300) {
                            String displayName = nameIdx >= 0 ? c.getString(nameIdx) : "";
                            String dataPath = dataIdx >= 0 ? c.getString(dataIdx) : "";
                            String checkName = (displayName != null && !displayName.isEmpty()) ? displayName.toLowerCase(Locale.US) : (dataPath != null ? dataPath.toLowerCase(Locale.US) : "");
                            boolean isDoc = false;
                            for (String ext : docExts) {
                                if (checkName.endsWith(ext)) {
                                    isDoc = true;
                                    break;
                                }
                            }
                            if (!isDoc) continue;
                            long id = idIdx >= 0 ? c.getLong(idIdx) : 0;
                            if (id <= 0) continue;
                            String contentUri = Uri.withAppendedPath(filesUri, String.valueOf(id)).toString();
                            String title = titleIdx >= 0 ? c.getString(titleIdx) : displayName;
                            long size = sizeIdx >= 0 ? c.getLong(sizeIdx) : 0;
                            String mime = mimeIdx >= 0 ? c.getString(mimeIdx) : "application/octet-stream";
                            if (mime == null || mime.isEmpty()) {
                                mime = checkName.endsWith(".pdf") ? "application/pdf" : "application/octet-stream";
                            }
                            String folder = extractFolderFromPath(null, dataPath, "المستندات");

                            JSONObject obj = new JSONObject();
                            obj.put("id", "doc_" + id);
                            obj.put("title", (displayName != null && !displayName.trim().isEmpty()) ? displayName.trim() : (title != null ? title : "مستند"));
                            obj.put("fileName", displayName != null ? displayName : "");
                            obj.put("artist", folder);
                            obj.put("album", folder);
                            obj.put("folder", folder);
                            obj.put("durationMs", 0);
                            obj.put("sizeBytes", size);
                            obj.put("mimeType", mime);
                            obj.put("kind", "document");
                            obj.put("streamUrl", "");
                            obj.put("contentUri", contentUri);
                            out.put(obj);
                            count++;
                        }
                    }
                } catch (Exception ignored) {
                } finally {
                    if (c != null) { try { c.close(); } catch (Exception ignored) {} }
                }
            }

            return out.toString();
        }

        @JavascriptInterface
        public boolean openLocalDocument(final String contentUri, final String mimeType) {
            if (contentUri == null || !contentUri.startsWith("content://media/")) {
                return false;
            }
            try {
                Intent intent = new Intent(Intent.ACTION_VIEW);
                intent.setDataAndType(Uri.parse(contentUri), (mimeType != null && !mimeType.isEmpty()) ? mimeType : "*/*");
                intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(Intent.createChooser(intent, "فتح المستند"));
                return true;
            } catch (Exception ignored) {
                return false;
            }
        }

        @JavascriptInterface
        public void printHtml(final String htmlContent, final String jobName) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        WebView printWebView = new WebView(MainActivity.this);
                        printWebView.getSettings().setJavaScriptEnabled(false);
                        printWebView.setWebViewClient(new WebViewClient() {
                            @Override
                            public void onPageFinished(WebView view, String url) {
                                PrintManager printManager = (PrintManager) getSystemService(Context.PRINT_SERVICE);
                                if (printManager != null) {
                                    String safeJob = (jobName != null && !jobName.isEmpty()) ? jobName : "JAM_Invoice";
                                    PrintDocumentAdapter adapter = view.createPrintDocumentAdapter(safeJob);
                                    printManager.print(safeJob, adapter, new PrintAttributes.Builder().build());
                                }
                            }
                        });
                        printWebView.loadDataWithBaseURL(null, htmlContent, "text/html", "UTF-8", null);
                    } catch (Exception ignored) {}
                }
            });
        }
    }
}
`;
  fs.writeFileSync(mainActPath, javaCode, 'utf8');
  if (!fs.existsSync(mainActPath)) {
    console.error(`❌ CRITICAL: Failed to write MainActivity.java at ${mainActPath}`);
    process.exit(1);
  }
  console.log(
    `✅ Patched MainActivity.java (${packageId}, isCustomerApp=${isCustomerAppBuild}) with Android Notification Channels, Safe In-App Permissions, MediaPlaybackService Bridge & Back Guard`
  );
}

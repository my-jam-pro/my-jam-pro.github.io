/**
 * 🎵 Global Persistent Audio/Media Engine for JAM SYSTEM PRO
 * Singleton engine maintaining a continuous, uninterrupted playback lifecycle
 * completely immune to React route transitions, component unmounts, or UI layout switches.
 * Supports background notification control on mobile / Android APK via MediaSession.
 */

import { unifiedNotificationService, detectCurrentAppTarget } from './UnifiedNotificationService';
import { DevicePermissionsService } from './DevicePermissionsService';

export interface PlaylistItem {
  id: string;
  name: string;
  file?: File;
  url: string;
  isVideo: boolean;
  type: string;
  size?: string;
}

export interface GlobalAudioState {
  hasMedia: boolean;
  fileName: string;
  fileType: string;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  playbackRate: number;
  allowBackground: boolean;
  allowNotificationShade: boolean;
  allowLockScreen: boolean;
  keepPlayingOnExit: boolean;
  isVideo: boolean;
  rotationAngle: number;
  playlist: PlaylistItem[];
  currentIndex: number;
  repeatMode: 'off' | 'all' | 'one';
  isShuffle: boolean;
  sourceKind: 'media' | 'quran';
  quranSurahNum: number | null;
  quranArtist: string;
  quranIsOffline: boolean;
}

type AudioListener = (state: GlobalAudioState) => void;

class GlobalAudioEngineService {
  private static instance: GlobalAudioEngineService | null = null;

  private audioEl: HTMLAudioElement | null = null;
  private videoEl: HTMLVideoElement | null = null;
  private activeMediaEl: HTMLMediaElement | null = null;
  private mediaUrl: string | null = null;
  private isVideo: boolean = false;
  private listeners: Set<AudioListener> = new Set();

  private wakeLock: any = null;
  private pausedByExternalAudioFocus: boolean = false;
  private isInternalPause: boolean = false;
  private lastPlayInitiatedAt: number = 0;
  private boundVideoElements: WeakSet<HTMLVideoElement> = new WeakSet();
  private pendingVideoAutoPlay: boolean = false;

  private state: GlobalAudioState = {
    hasMedia: false,
    fileName: '',
    fileType: '',
    isPlaying: false,
    currentTime: 0,
    duration: 0,
    volume: 0.85,
    isMuted: false,
    playbackRate: 1,
    allowBackground: typeof window !== 'undefined' ? localStorage.getItem('jam_bg_play') === 'true' : false,
    allowNotificationShade: typeof window !== 'undefined' ? localStorage.getItem('jam_media_notification_shade') !== 'false' : true,
    allowLockScreen: typeof window !== 'undefined' ? localStorage.getItem('jam_media_lock_screen') !== 'false' : true,
    keepPlayingOnExit: typeof window !== 'undefined' ? localStorage.getItem('jam_media_keep_on_exit') === 'true' : false,
    isVideo: false,
    rotationAngle: 0,
    playlist: [],
    currentIndex: -1,
    repeatMode: 'all',
    isShuffle: false,
    sourceKind: 'media',
    quranSurahNum: null,
    quranArtist: '',
    quranIsOffline: false,
  };

  private constructor() {
    if (typeof window !== 'undefined') {
      this.initMediaElements();
      this.initVisibilityListener();
      this.initNativeMediaActionListener();
      this.initAudioFocusAndInterruptionListeners();
    }
  }

  private initNativeMediaActionListener() {
    if (typeof window === 'undefined') return;
    window.addEventListener('jam-media-native-action', (evt: Event) => {
      const action = String((evt as CustomEvent)?.detail?.action || '').toLowerCase();
      if (!this.state.hasMedia) return;
      if (action === 'play') this.play();
      else if (action === 'pause') this.pause();
      else if (action === 'toggle') this.togglePlay();
      else if (action === 'next') this.nextTrack();
      else if (action === 'prev' || action === 'previous') this.prevTrack();
      else if (action === 'stop') this.stopAllMediaPlayback();
    });
  }

  public syncExternalMediaNotification(title: string, artist: string, isPlaying: boolean) {
    try {
      const bridge = typeof window !== 'undefined' ? (window as any).AndroidNativeBridge : null;
      if (!this.state.allowNotificationShade) {
        this.stopNativeMediaNotification();
        return;
      }
      if (bridge && typeof bridge.updateMediaPlaybackNotification === 'function') {
        const safeTitle = (title || this.state.fileName || 'مشغل الوسائط').trim();
        const safeArtist = (artist || 'JAM System Pro').trim();
        if (isPlaying) {
          this.lastPlayInitiatedAt = Date.now();
        }
        bridge.updateMediaPlaybackNotification(safeTitle, safeArtist, Boolean(isPlaying));

        // On legacy APKs (v1.2.3) that don't expose isMediaNotificationFocusSafe(),
        // updateMediaPlaybackNotification(..., true) also called requestAppAudioFocus() on the UI thread.
        // Release that duplicate focus right after starting MediaPlaybackService (without stopping the notification)
        // and keep HTML5 <audio>/<video> playing seamlessly!
        const isFocusSafeNative =
          typeof bridge.isMediaNotificationFocusSafe === 'function' &&
          Boolean(bridge.isMediaNotificationFocusSafe());
        if (isPlaying && !isFocusSafeNative) {
          const releaseAndEnsurePlayback = () => {
            try {
              if (typeof bridge.abandonAudioFocus === 'function') {
                bridge.abandonAudioFocus();
              }
            } catch {}
            if (this.state.isPlaying && this.activeMediaEl && this.activeMediaEl.paused && !this.isInternalPause) {
              this.lastPlayInitiatedAt = Date.now();
              this.activeMediaEl.play().catch(() => {});
            }
          };
          setTimeout(releaseAndEnsurePlayback, 160);
          setTimeout(releaseAndEnsurePlayback, 420);
        }
      }
    } catch (_) {}
  }

  public stopNativeMediaNotification() {
    try {
      const bridge = typeof window !== 'undefined' ? (window as any).AndroidNativeBridge : null;
      if (bridge && typeof bridge.stopMediaPlaybackNotification === 'function') {
        bridge.stopMediaPlaybackNotification();
      }
    } catch (_) {}
  }

  public static getInstance(): GlobalAudioEngineService {
    if (!GlobalAudioEngineService.instance) {
      GlobalAudioEngineService.instance = new GlobalAudioEngineService();
    }
    return GlobalAudioEngineService.instance;
  }

  private initMediaElements() {
    try {
      // 1. Permanent background audio element attached to document root
      this.audioEl = document.createElement('audio');
      this.audioEl.id = 'jam-persistent-audio-engine';
      this.audioEl.style.display = 'none';
      this.audioEl.preload = 'auto';
      this.audioEl.setAttribute('playsinline', 'true');
      this.audioEl.setAttribute('webkit-playsinline', 'true');

      this.audioEl.addEventListener('play', () => {
        this.pausedByExternalAudioFocus = false;
        this.onPlayStateChange(true);
      });
      this.audioEl.addEventListener('pause', () => {
        // If pause came from Android OS / another audio app / headset disconnect (not our own pause() call)
        if (!this.isInternalPause && this.state.isPlaying) {
          this.pausedByExternalAudioFocus = true;
          this.stopAudioKeepAlive();
        }
        this.onPlayStateChange(false);
      });
      this.audioEl.addEventListener('timeupdate', () => this.onTimeUpdate());
      this.audioEl.addEventListener('loadedmetadata', () => this.onMetadataLoaded());
      this.audioEl.addEventListener('ended', () => this.onEnded());
      this.audioEl.addEventListener('error', (e) => console.warn('Audio engine error:', e));

      document.body.appendChild(this.audioEl);
      this.activeMediaEl = this.audioEl;
    } catch (e) {
      console.warn('Failed to append global audio element:', e);
    }
  }

  private initAudioFocusAndInterruptionListeners() {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    // 1. Native Android AudioFocus loss: ignore self-triggered focus loss fired right after play()
    // when Chromium WebView claims AudioFocus for its own <audio>/<video> element
    window.addEventListener('jam-audio-focus-lost', () => {
      if (Date.now() - this.lastPlayInitiatedAt < 4000) {
        return;
      }
      this.pausedByExternalAudioFocus = true;
      this.pause(true);
      this.stopAllOtherDomMedia(null);
    });

    // 2. Global explicit stop event
    window.addEventListener('jam-stop-quran-and-media', () => {
      this.stopAllMediaPlayback();
    });

    // 3. Competing internal <audio>/<video> element listener (capture phase):
    // If another audio/video (e.g. reels, adhan, voice message) starts playing, pause this engine immediately so audio never overlaps
    document.addEventListener(
      'play',
      (evt) => {
        const target = evt.target as HTMLMediaElement | null;
        if (!target) return;
        const tag = target.tagName?.toLowerCase();
        if (tag !== 'audio' && tag !== 'video') return;
        if (target === this.audioEl || target === this.videoEl || target === this.activeMediaEl) return;
        if (this.state.isPlaying) {
          this.pausedByExternalAudioFocus = true;
          this.pause(true);
        }
      },
      true
    );
  }

  private stopAllOtherDomMedia(exceptEl: HTMLMediaElement | null) {
    if (typeof document === 'undefined') return;
    try {
      const mediaElements = Array.from(document.querySelectorAll('audio, video')) as HTMLMediaElement[];
      for (const el of mediaElements) {
        if (el !== exceptEl && !el.paused) {
          try {
            el.pause();
          } catch {}
        }
      }
    } catch {}
  }

  private requestNativeAudioFocus() {
    // Intentionally no-op: Chromium WebView manages Android AudioFocus natively for HTML5 <audio>/<video>.
    // Calling AndroidNativeBridge.requestAudioFocus() from MainActivity creates a second AudioFocus
    // listener that conflicts with WebView and causes Android to immediately pause playback.
  }

  private abandonNativeAudioFocus() {
    try {
      const bridge = typeof window !== 'undefined' ? (window as any).AndroidNativeBridge : null;
      if (bridge && typeof bridge.abandonAudioFocus === 'function') {
        bridge.abandonAudioFocus();
      }
    } catch {}
  }

  private initVisibilityListener() {
    if (typeof document === 'undefined') return;
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        if (
          this.state.isPlaying &&
          this.state.allowBackground &&
          !this.pausedByExternalAudioFocus &&
          this.activeMediaEl
        ) {
          if (this.activeMediaEl.paused) {
            this.activeMediaEl.play().catch((err) => console.warn('Background resume:', err));
          }
        }
      } else if (document.visibilityState === 'visible') {
        if (this.state.isPlaying) {
          this.requestWakeLock();
        }
      }
    });
  }

  private startAudioKeepAlive() {
    // No-op: running an extra silent WebAudio oscillator competes with <audio>/<video> on Android WebView.
  }

  private stopAudioKeepAlive() {
    // No-op
  }

  private async requestWakeLock() {
    if (typeof navigator !== 'undefined' && 'wakeLock' in navigator && this.state.allowBackground) {
      try {
        if (!this.wakeLock) {
          this.wakeLock = await (navigator as any).wakeLock.request('screen');
        }
      } catch (err) {
        console.warn('WakeLock skipped:', err);
      }
    }
  }

  private releaseWakeLock() {
    try {
      if (this.wakeLock) {
        this.wakeLock.release();
        this.wakeLock = null;
      }
    } catch (err) {
      console.warn('WakeLock release error:', err);
    }
  }

  private updateMediaSession() {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;

    try {
      const isCustomer = typeof window !== 'undefined' && (
        localStorage.getItem('JAM_APP_VARIANT')?.includes('CUSTOMER') ||
        localStorage.getItem('JAM_APP_VARIANT') === 'store_pro'
      );
      const rawIconPath = isCustomer
        ? '/assets/icons/customer-vip-icon.png'
        : '/app_icon_master_source/jam_app_icon_512.png';
      const iconPath =
        typeof window !== 'undefined' && window.location?.origin
          ? new URL(rawIconPath, window.location.origin).href
          : rawIconPath;

      const playlistCount = this.state.playlist.length;
      const albumTitle = playlistCount > 1 
        ? `قائمة تشغيل (${this.state.currentIndex + 1}/${playlistCount}) 🟢`
        : (this.state.allowBackground ? 'تشغيل مستمر بالخلفية 🟢' : 'مشغل الوسائط');

      if (this.state.allowNotificationShade || this.state.allowLockScreen) {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: this.state.fileName || 'مشغل الصوتيات والميديا',
          artist: isCustomer ? 'تطبيق Store pro - مشغل الميديا' : 'منظومة JAM SYSTEM PRO',
          album: albumTitle,
          artwork: [
            { src: iconPath, sizes: '512x512', type: 'image/png' },
            { src: iconPath, sizes: '256x256', type: 'image/png' },
            { src: iconPath, sizes: '192x192', type: 'image/png' },
            { src: iconPath, sizes: '96x96', type: 'image/png' }
          ]
        });

        navigator.mediaSession.setActionHandler('play', () => this.play());
        navigator.mediaSession.setActionHandler('pause', () => this.pause());
        navigator.mediaSession.setActionHandler('seekbackward', () => this.seekBy(-10));
        navigator.mediaSession.setActionHandler('seekforward', () => this.seekBy(10));
        navigator.mediaSession.setActionHandler('previoustrack', () => this.prevTrack());
        navigator.mediaSession.setActionHandler('nexttrack', () => this.nextTrack());
        navigator.mediaSession.setActionHandler('stop', () => this.stopAndClose());

        try {
          navigator.mediaSession.setActionHandler('seekto', (details) => {
            if (details.seekTime !== undefined && details.seekTime !== null) {
              this.seek(details.seekTime);
            }
          });
        } catch {
          // seekto not supported on older browsers
        }

        this.updatePositionState();
      } else {
        navigator.mediaSession.metadata = null;
      }
    } catch (e) {
      console.warn('MediaSession config error:', e);
    }
  }

  private updatePositionState() {
    if (typeof navigator !== 'undefined' && 'mediaSession' in navigator && 'setPositionState' in navigator.mediaSession) {
      try {
        if (this.state.duration && !isNaN(this.state.duration) && this.state.duration > 0) {
          navigator.mediaSession.setPositionState({
            duration: this.state.duration,
            playbackRate: this.state.playbackRate || 1,
            position: Math.max(0, Math.min(this.state.currentTime, this.state.duration))
          });
        }
      } catch (err) {
        // Invalid state ignore
      }
    }
  }

  private onPlayStateChange(playing: boolean) {
    this.state.isPlaying = playing;
    if (playing) {
      this.startAudioKeepAlive();
      this.requestWakeLock();
    } else {
      this.releaseWakeLock();
    }
    if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
      navigator.mediaSession.playbackState = playing ? 'playing' : 'paused';
    }
    const isCustomer =
      typeof window !== 'undefined' &&
      (localStorage.getItem('JAM_APP_VARIANT')?.includes('CUSTOMER') ||
        localStorage.getItem('JAM_APP_VARIANT') === 'store_pro');
    if (this.state.hasMedia) {
      const artistLabel =
        this.state.sourceKind === 'quran'
          ? (this.state.quranArtist || 'القرآن الكريم - تلاوة')
          : (isCustomer ? 'تطبيق Store pro' : 'JAM System Pro');
      this.syncExternalMediaNotification(
        this.state.fileName || 'مشغل الوسائط',
        artistLabel,
        playing
      );
    }
    this.updatePositionState();
    this.notify();
  }

  private onTimeUpdate() {
    if (this.activeMediaEl) {
      this.state.currentTime = this.activeMediaEl.currentTime;
      this.updatePositionState();
      this.notify();
    }
  }

  private onMetadataLoaded() {
    if (this.activeMediaEl) {
      this.state.duration = this.activeMediaEl.duration || 0;
      this.updatePositionState();
      this.notify();
    }
  }

  private onEnded() {
    if (this.state.repeatMode === 'one') {
      this.seek(0);
      this.play();
      return;
    }

    if (this.state.playlist.length > 1) {
      const nextIdx = this.state.currentIndex + 1;
      if (nextIdx < this.state.playlist.length) {
        this.playTrackAtIndex(nextIdx);
      } else if (this.state.repeatMode === 'all') {
        this.playTrackAtIndex(0);
      } else {
        this.state.isPlaying = false;
        this.notify();
      }
    } else if (this.state.repeatMode === 'all') {
      this.seek(0);
      this.play();
    } else {
      this.state.isPlaying = false;
      this.notify();
    }
  }

  private notify() {
    const cloned = { ...this.state, playlist: [...this.state.playlist] };
    this.listeners.forEach((cb) => cb(cloned));
  }

  // --- Public API Controls ---

  public subscribe(listener: AudioListener): () => void {
    this.listeners.add(listener);
    listener({ ...this.state, playlist: [...this.state.playlist] });
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getState(): GlobalAudioState {
    return { ...this.state, playlist: [...this.state.playlist] };
  }

  private formatFileSize(bytes: number): string {
    if (!bytes || bytes <= 0) return '0 KB';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  }

  /**
   * Load a list of files as a new playlist and start playing the first file
   */
  public loadFiles(files: File[]) {
    if (!files || files.length === 0) return;

    // Clean old URLs
    this.state.playlist.forEach(item => {
      if (item.url && item.url.startsWith('blob:')) {
        URL.revokeObjectURL(item.url);
      }
    });

    const newPlaylist: PlaylistItem[] = files.map((file, idx) => {
      const isVid = file.type.startsWith('video') || /\.(mp4|mkv|webm|avi|mov|wmv|3gp|ts)$/i.test(file.name);
      return {
        id: `track-${Date.now()}-${idx}-${Math.random().toString(36).substr(2, 5)}`,
        name: file.name,
        file: file,
        url: URL.createObjectURL(file),
        isVideo: isVid,
        type: file.type || (isVid ? 'video/mp4' : 'audio/mp3'),
        size: this.formatFileSize(file.size)
      };
    });

    this.state.playlist = newPlaylist;
    this.playTrackAtIndex(0);
  }

  /**
   * Add files to current playlist without interrupting if already playing
   */
  public addFilesToPlaylist(files: File[]) {
    if (!files || files.length === 0) return;

    const addedItems: PlaylistItem[] = files.map((file, idx) => {
      const isVid = file.type.startsWith('video') || /\.(mp4|mkv|webm|avi|mov|wmv|3gp|ts)$/i.test(file.name);
      return {
        id: `track-${Date.now()}-${idx}-${Math.random().toString(36).substr(2, 5)}`,
        name: file.name,
        file: file,
        url: URL.createObjectURL(file),
        isVideo: isVid,
        type: file.type || (isVid ? 'video/mp4' : 'audio/mp3'),
        size: this.formatFileSize(file.size)
      };
    });

    this.state.playlist = [...this.state.playlist, ...addedItems];

    // If nothing was playing, start the first newly added item
    if (!this.state.hasMedia || this.state.currentIndex === -1) {
      this.playTrackAtIndex(0);
    } else {
      this.updateMediaSession();
      this.notify();
    }
  }

  public loadFile(file: File) {
    this.loadFiles([file]);
  }

  public playTrackAtIndex(index: number) {
    if (index < 0 || index >= this.state.playlist.length) return;

    const track = this.state.playlist[index];
    this.state.currentIndex = index;
    this.mediaUrl = track.url;
    this.isVideo = track.isVideo;

    this.state.hasMedia = true;
    this.state.fileName = track.name;
    this.state.fileType = track.type;
    this.state.isVideo = track.isVideo;
    this.state.sourceKind = 'media';
    this.state.quranSurahNum = null;
    this.state.quranArtist = '';
    this.state.quranIsOffline = false;
    this.state.currentTime = 0;
    this.state.duration = 0;
    this.state.rotationAngle = 0;

    this.isInternalPause = true;
    try {
      if (this.audioEl && !this.audioEl.paused) {
        this.audioEl.pause();
      }
      if (this.videoEl && !this.videoEl.paused) {
        this.videoEl.pause();
      }
    } catch {} finally {
      this.isInternalPause = false;
    }

    if (this.isVideo) {
      if (this.videoEl) {
        this.pendingVideoAutoPlay = true;
        this.bindVideoElement(this.videoEl);
        this.updateMediaSession();
        this.notify();
        this.play();
      } else {
        // Wait for <video ref={videoRef} /> to mount, then bindVideoElement will immediately start playback
        this.pendingVideoAutoPlay = true;
        this.activeMediaEl = null;
        this.updateMediaSession();
        this.notify();
      }
      return;
    }

    this.pendingVideoAutoPlay = false;
    if (this.audioEl) {
      this.audioEl.removeAttribute('crossorigin');
      this.audioEl.src = this.mediaUrl;
      this.audioEl.volume = this.state.volume;
      this.audioEl.muted = this.state.isMuted;
      this.audioEl.playbackRate = this.state.playbackRate;
      this.audioEl.load();
      this.activeMediaEl = this.audioEl;
    }

    this.updateMediaSession();
    this.notify();
    this.play();
  }

  /**
   * Play a persistent remote/offline audio track (such as Quran recitation) through the singleton engine.
   * Survives tab switches and React component unmounts, supports Android AudioFocus & background exit prompts.
   */
  public async playExternalUrl(options: {
    url: string;
    title: string;
    artist?: string;
    sourceKind?: 'quran' | 'media';
    quranSurahNum?: number | null;
    isOffline?: boolean;
  }): Promise<boolean> {
    if (!this.audioEl || !options.url) return false;
    try {
      this.isInternalPause = true;
      if (this.videoEl && !this.videoEl.paused) {
        try {
          this.videoEl.pause();
        } catch {}
      }
      this.stopAllOtherDomMedia(this.audioEl);
      this.audioEl.pause();
      this.isInternalPause = false;

      if (this.mediaUrl && this.mediaUrl.startsWith('blob:') && this.mediaUrl !== options.url) {
        try {
          URL.revokeObjectURL(this.mediaUrl);
        } catch {}
      }

      this.mediaUrl = options.url;
      this.isVideo = false;
      this.pausedByExternalAudioFocus = false;

      this.state.hasMedia = true;
      this.state.fileName = options.title;
      this.state.fileType = 'audio/mpeg';
      this.state.isVideo = false;
      this.state.sourceKind = options.sourceKind || 'quran';
      this.state.quranSurahNum = options.quranSurahNum ?? null;
      this.state.quranArtist = options.artist || 'القرآن الكريم';
      this.state.quranIsOffline = Boolean(options.isOffline);
      this.state.currentTime = 0;
      this.state.duration = 0;
      this.state.playlist = [
        {
          id: `ext-${options.sourceKind || 'quran'}-${options.quranSurahNum || Date.now()}`,
          name: options.title,
          url: options.url,
          isVideo: false,
          type: 'audio/mpeg',
        },
      ];
      this.state.currentIndex = 0;

      this.audioEl.crossOrigin = 'anonymous';
      this.audioEl.src = options.url;
      this.audioEl.volume = this.state.volume;
      this.audioEl.playbackRate = 1;
      this.activeMediaEl = this.audioEl;

      this.updateMediaSession();
      this.notify();

      this.requestNativeAudioFocus();
      this.startAudioKeepAlive();
      await this.audioEl.play();
      this.state.isPlaying = true;
      this.requestWakeLock();
      this.notify();
      return true;
    } catch (err) {
      console.warn('External audio playback error:', err);
      this.state.isPlaying = false;
      this.notify();
      return false;
    }
  }

  public nextTrack() {
    if (this.state.playlist.length <= 1) {
      this.seek(0);
      this.play();
      return;
    }

    if (this.state.isShuffle) {
      let randIdx = Math.floor(Math.random() * this.state.playlist.length);
      if (randIdx === this.state.currentIndex && this.state.playlist.length > 1) {
        randIdx = (randIdx + 1) % this.state.playlist.length;
      }
      this.playTrackAtIndex(randIdx);
      return;
    }

    const nextIdx = (this.state.currentIndex + 1) % this.state.playlist.length;
    this.playTrackAtIndex(nextIdx);
  }

  public prevTrack() {
    if (this.state.playlist.length <= 1) {
      this.seek(0);
      this.play();
      return;
    }

    if (this.state.currentTime > 3) {
      this.seek(0);
      return;
    }

    const prevIdx = (this.state.currentIndex - 1 + this.state.playlist.length) % this.state.playlist.length;
    this.playTrackAtIndex(prevIdx);
  }

  public removeFromPlaylist(id: string) {
    const itemToRemove = this.state.playlist.find(i => i.id === id);
    if (itemToRemove && itemToRemove.url.startsWith('blob:')) {
      URL.revokeObjectURL(itemToRemove.url);
    }

    const itemIdx = this.state.playlist.findIndex(i => i.id === id);
    const newPlaylist = this.state.playlist.filter(i => i.id !== id);
    this.state.playlist = newPlaylist;

    if (newPlaylist.length === 0) {
      this.stopAndClose();
      return;
    }

    if (itemIdx === this.state.currentIndex) {
      const nextIdx = Math.min(itemIdx, newPlaylist.length - 1);
      this.playTrackAtIndex(nextIdx);
    } else if (itemIdx < this.state.currentIndex) {
      this.state.currentIndex = this.state.currentIndex - 1;
      this.notify();
    } else {
      this.notify();
    }
  }

  public clearPlaylist() {
    this.state.playlist.forEach(item => {
      if (item.url && item.url.startsWith('blob:')) {
        URL.revokeObjectURL(item.url);
      }
    });
    this.stopAndClose();
  }

  public toggleRepeat() {
    const modes: Array<'off' | 'all' | 'one'> = ['off', 'all', 'one'];
    const nextMode = modes[(modes.indexOf(this.state.repeatMode) + 1) % modes.length];
    this.state.repeatMode = nextMode;
    this.notify();
  }

  public toggleShuffle() {
    this.state.isShuffle = !this.state.isShuffle;
    this.notify();
  }

  public bindVideoElement(videoEl: HTMLVideoElement | null) {
    this.videoEl = videoEl;
    if (!this.isVideo || !videoEl || !this.mediaUrl) return;

    // Attach media lifecycle listeners ONCE per mounted <video> element
    if (!this.boundVideoElements.has(videoEl)) {
      this.boundVideoElements.add(videoEl);
      videoEl.addEventListener('play', () => {
        if (this.activeMediaEl === videoEl) {
          this.pausedByExternalAudioFocus = false;
          this.onPlayStateChange(true);
        }
      });
      videoEl.addEventListener('pause', () => {
        if (this.activeMediaEl === videoEl) {
          if (!this.isInternalPause && this.state.isPlaying) {
            this.pausedByExternalAudioFocus = true;
          }
          this.onPlayStateChange(false);
        }
      });
      videoEl.addEventListener('timeupdate', () => {
        if (this.activeMediaEl === videoEl) {
          this.onTimeUpdate();
        }
      });
      videoEl.addEventListener('loadedmetadata', () => {
        if (this.activeMediaEl === videoEl) {
          this.onMetadataLoaded();
        }
      });
      videoEl.addEventListener('ended', () => {
        if (this.activeMediaEl === videoEl) {
          this.onEnded();
        }
      });
      videoEl.addEventListener('error', (e) => {
        console.warn('Video engine error:', e);
      });
    }

    // Pause background audio element silently without flipping isPlaying to false
    if (this.audioEl && !this.audioEl.paused) {
      this.isInternalPause = true;
      try {
        this.audioEl.pause();
      } catch {} finally {
        this.isInternalPause = false;
      }
    }

    const shouldAutoPlay = this.state.isPlaying || this.pendingVideoAutoPlay;
    const prevBoundSrc = videoEl.getAttribute('data-jam-src');
    this.activeMediaEl = videoEl;

    if (prevBoundSrc !== this.mediaUrl) {
      const currentPos = this.state.currentTime || 0;
      videoEl.setAttribute('data-jam-src', this.mediaUrl);
      videoEl.src = this.mediaUrl;
      videoEl.volume = this.state.volume;
      videoEl.muted = this.state.isMuted;
      videoEl.playbackRate = this.state.playbackRate;
      videoEl.load();
      if (currentPos > 0) {
        try {
          videoEl.currentTime = currentPos;
        } catch {}
      }
    } else {
      videoEl.volume = this.state.volume;
      videoEl.muted = this.state.isMuted;
      videoEl.playbackRate = this.state.playbackRate;
    }

    if (shouldAutoPlay) {
      this.pendingVideoAutoPlay = false;
      this.play();
    }
  }

  public async play() {
    if (!this.activeMediaEl) {
      if (this.isVideo && this.videoEl) {
        this.bindVideoElement(this.videoEl);
      } else if (!this.isVideo && this.audioEl) {
        this.activeMediaEl = this.audioEl;
      }
    }
    if (!this.activeMediaEl) return;

    try {
      this.lastPlayInitiatedAt = Date.now();
      this.pausedByExternalAudioFocus = false;
      this.stopAllOtherDomMedia(this.activeMediaEl);
      this.activeMediaEl.volume = this.state.volume;
      this.activeMediaEl.muted = this.state.isMuted;
      this.activeMediaEl.playbackRate = this.state.playbackRate;
      await this.activeMediaEl.play();
      this.state.isPlaying = true;
      this.requestWakeLock();
      this.updateMediaSession();
      const isCustomer =
        typeof window !== 'undefined' &&
        (localStorage.getItem('JAM_APP_VARIANT')?.includes('CUSTOMER') ||
          localStorage.getItem('JAM_APP_VARIANT') === 'store_pro');
      const artistLabel =
        this.state.sourceKind === 'quran'
          ? (this.state.quranArtist || 'القرآن الكريم - تلاوة')
          : (isCustomer ? 'تطبيق Store pro' : 'JAM System Pro');
      this.syncExternalMediaNotification(
        this.state.fileName || 'مشغل الوسائط',
        artistLabel,
        true
      );
      this.notify();
    } catch (err) {
      console.warn('Playback start error:', err);
      this.state.isPlaying = false;
      this.notify();
    }
  }

  public pause(fromExternalFocus = false) {
    if (!this.activeMediaEl) return;
    this.isInternalPause = true;
    try {
      this.activeMediaEl.pause();
    } finally {
      this.isInternalPause = false;
    }
    this.state.isPlaying = false;
    this.stopAudioKeepAlive();
    this.releaseWakeLock();
    if (!fromExternalFocus) {
      this.abandonNativeAudioFocus();
    }
    this.notify();
  }

  public togglePlay() {
    if (this.state.isPlaying) {
      this.pause();
    } else {
      this.play();
    }
  }

  public seek(seconds: number) {
    if (!this.activeMediaEl) return;
    const target = Math.max(0, Math.min(seconds, this.state.duration || 99999));
    this.activeMediaEl.currentTime = target;
    this.state.currentTime = target;
    this.updatePositionState();
    this.notify();
  }

  public seekBy(deltaSeconds: number) {
    if (!this.activeMediaEl) return;
    const target = Math.max(0, Math.min(this.activeMediaEl.currentTime + deltaSeconds, this.state.duration || 99999));
    this.activeMediaEl.currentTime = target;
    this.state.currentTime = target;
    this.updatePositionState();
    this.notify();
  }

  public setVolume(vol: number) {
    const clamped = Math.max(0, Math.min(1, vol));
    this.state.volume = clamped;
    if (this.activeMediaEl) {
      this.activeMediaEl.volume = clamped;
    }
    if (clamped > 0 && this.state.isMuted) {
      this.state.isMuted = false;
    }
    this.notify();
  }

  public toggleMute() {
    const nextMute = !this.state.isMuted;
    this.state.isMuted = nextMute;
    if (this.activeMediaEl) {
      this.activeMediaEl.muted = nextMute;
    }
    this.notify();
  }

  public setPlaybackRate(rate: number) {
    this.state.playbackRate = rate;
    if (this.activeMediaEl) {
      this.activeMediaEl.playbackRate = rate;
    }
    this.notify();
  }

  public cycleSpeed() {
    const speeds = [1, 1.25, 1.5, 2, 0.5, 0.75];
    const nextIdx = (speeds.indexOf(this.state.playbackRate) + 1) % speeds.length;
    this.setPlaybackRate(speeds[nextIdx]);
  }

  public rotateVideo() {
    this.state.rotationAngle = (this.state.rotationAngle + 90) % 360;
    this.notify();
  }

  public setAllowBackground(allow: boolean) {
    this.state.allowBackground = allow;
    localStorage.setItem('jam_bg_play', allow ? 'true' : 'false');
    localStorage.setItem('jam_perm_granted_background_play', allow ? 'true' : 'false');
    if (allow) {
      this.startAudioKeepAlive();
      this.requestWakeLock();
    } else {
      this.stopAudioKeepAlive();
      this.releaseWakeLock();
    }
    this.updateMediaSession();
    this.notify();
  }

  public async setAllowNotificationShade(allow: boolean): Promise<boolean> {
    if (allow && typeof window !== 'undefined' && 'Notification' in window) {
      try {
        if (Notification.permission === 'default') {
          await Notification.requestPermission();
        }
      } catch {}
    }
    this.state.allowNotificationShade = allow;
    localStorage.setItem('jam_media_notification_shade', allow ? 'true' : 'false');
    localStorage.setItem('jam_perm_granted_notifications', allow ? 'true' : 'false');
    this.updateMediaSession();
    this.notify();
    return allow;
  }

  public setAllowLockScreen(allow: boolean) {
    this.state.allowLockScreen = allow;
    localStorage.setItem('jam_media_lock_screen', allow ? 'true' : 'false');
    if (allow) {
      this.requestWakeLock();
    }
    this.updateMediaSession();
    this.notify();
  }

  public setKeepPlayingOnExit(allow: boolean) {
    this.state.keepPlayingOnExit = allow;
    localStorage.setItem('jam_media_keep_on_exit', allow ? 'true' : 'false');
    this.notify();
  }

  public async requestAndActivateAllMediaPermissions(): Promise<{
    background: boolean;
    notificationShade: boolean;
    lockScreen: boolean;
  }> {
    this.setAllowBackground(true);
    await this.setAllowNotificationShade(true);
    this.setAllowLockScreen(true);
    this.setKeepPlayingOnExit(true);
    return {
      background: this.state.allowBackground,
      notificationShade: this.state.allowNotificationShade,
      lockScreen: this.state.allowLockScreen,
    };
  }

  /**
   * Checks whether globalAudioEngine OR any <audio>/<video> element in the DOM is genuinely actively playing right now.
   */
  public isAnyMediaCurrentlyPlaying(): boolean {
    if (
      this.state.isPlaying &&
      this.state.hasMedia &&
      this.activeMediaEl &&
      !this.activeMediaEl.paused &&
      !this.activeMediaEl.ended
    ) {
      return true;
    }
    if (typeof document !== 'undefined') {
      const mediaElements = Array.from(document.querySelectorAll('audio, video')) as HTMLMediaElement[];
      for (const el of mediaElements) {
        if (!el.paused && !el.ended && el.readyState >= 2 && el.currentTime >= 0) {
          return true;
        }
      }
    }
    return false;
  }

  public getActiveMediaTrackTitle(): string {
    if (this.state.isPlaying && this.state.fileName) {
      return this.state.fileName;
    }
    return this.state.fileName || 'مقطع وسائط قيد التشغيل';
  }

  /**
   * Stops playback across globalAudioEngine and any active DOM <audio>/<video> elements.
   */
  public stopAllMediaPlayback(): void {
    this.pause();
    this.stopAudioKeepAlive();
    this.releaseWakeLock();
    this.stopNativeMediaNotification();
    if (typeof document !== 'undefined') {
      const mediaElements = Array.from(document.querySelectorAll('audio, video')) as HTMLMediaElement[];
      for (const el of mediaElements) {
        try {
          el.pause();
        } catch {}
      }
    }
    window.dispatchEvent(new CustomEvent('jam-force-stop-all-media'));
  }

  /**
   * Ensures background playback & lock screen/notification shade controls remain active on exit.
   */
  public async enableBackgroundPlaybackForExit(): Promise<void> {
    this.setAllowBackground(true);
    this.setAllowLockScreen(true);
    this.setKeepPlayingOnExit(true);
    this.startAudioKeepAlive();
    await this.requestWakeLock();
    if (this.activeMediaEl && this.state.hasMedia) {
      if (this.activeMediaEl.paused) {
        try {
          await this.activeMediaEl.play();
        } catch {}
      }
      const isCustomer =
        typeof window !== 'undefined' &&
        (localStorage.getItem('JAM_APP_VARIANT')?.includes('CUSTOMER') ||
          localStorage.getItem('JAM_APP_VARIANT') === 'store_pro');
      this.syncExternalMediaNotification(
        this.state.fileName || 'مشغل الوسائط',
        isCustomer ? 'تطبيق Store pro' : 'JAM System Pro',
        true
      );
    }
  }

  public stopAndClose() {
    if (this.activeMediaEl) {
      this.activeMediaEl.pause();
      this.activeMediaEl.currentTime = 0;
    }
    if (this.mediaUrl && this.mediaUrl.startsWith('blob:')) {
      URL.revokeObjectURL(this.mediaUrl);
      this.mediaUrl = null;
    }
    this.stopAudioKeepAlive();
    this.releaseWakeLock();
    this.stopNativeMediaNotification();

    this.state.hasMedia = false;
    this.state.fileName = '';
    this.state.isPlaying = false;
    this.state.currentTime = 0;
    this.state.duration = 0;
    this.state.playlist = [];
    this.state.currentIndex = -1;
    this.state.sourceKind = 'media';
    this.state.quranSurahNum = null;
    this.state.quranArtist = '';
    this.state.quranIsOffline = false;
    this.abandonNativeAudioFocus();
    this.notify();

    window.dispatchEvent(new CustomEvent('jam-media-player-closed'));
  }

  public getMediaUrl(): string | null {
    return this.mediaUrl;
  }
}

export const globalAudioEngine = GlobalAudioEngineService.getInstance();

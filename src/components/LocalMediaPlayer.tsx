import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { DevicePermissionsService } from '../services/DevicePermissionsService';
import { backgroundMediaService } from '../services/BackgroundMediaService';
import { 
  Play, 
  Pause, 
  SkipForward, 
  SkipBack, 
  Music, 
  Video, 
  Trash2, 
  Upload, 
  Volume2, 
  VolumeX,
  Tv, 
  Maximize, 
  Minimize2,
  FolderOpen, 
  Minus,
  Maximize2,
  CheckSquare,
  Square,
  ListChecks,
  PlayCircle,
  Settings,
  Plus,
  X,
  FileText,
  Disc3,
  Folder,
  Search,
  RefreshCw,
  ShieldCheck,
  ChevronRight,
  ExternalLink
} from 'lucide-react';
import { MediaPlayerSettingsModal } from './MediaPlayerSettingsAndExitModal';
import { globalAudioEngine } from '../services/GlobalAudioEngine';

interface LocalTrack {
  id: string;
  name: string;
  type: string; // 'audio/*', 'video/*', or document mime
  url: string;
  size: string;
  artist?: string;
  album?: string;
  folder?: string;
  durationMs?: number;
  kind?: 'audio' | 'video' | 'document';
  contentUri?: string;
}

const DOC_EXTENSIONS = ['.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.txt', '.csv', '.zip', '.rar', '.epub'];
const VIDEO_EXTENSIONS = ['.mp4', '.webm', '.mov', '.avi', '.mkv', '.3gp', '.m4v'];
const AUDIO_EXTENSIONS = ['.mp3', '.wav', '.ogg', '.m4a', '.flac', '.aac', '.opus', '.amr'];

function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return 'محلي';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDurationMs(ms?: number): string {
  if (!ms || ms <= 0) return '';
  const totalSecs = Math.floor(ms / 1000);
  const mins = Math.floor(totalSecs / 60);
  const secs = totalSecs % 60;
  return `${mins < 10 ? '0' : ''}${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

function inferDocumentMime(fileName: string): string {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.doc')) return 'application/msword';
  if (lower.endsWith('.docx')) return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  if (lower.endsWith('.xls')) return 'application/vnd.ms-excel';
  if (lower.endsWith('.xlsx')) return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  if (lower.endsWith('.ppt')) return 'application/vnd.ms-powerpoint';
  if (lower.endsWith('.pptx')) return 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
  if (lower.endsWith('.txt')) return 'text/plain';
  if (lower.endsWith('.csv')) return 'text/csv';
  if (lower.endsWith('.zip')) return 'application/zip';
  if (lower.endsWith('.epub')) return 'application/epub+zip';
  return 'application/octet-stream';
}

export const LocalMediaPlayer: React.FC = () => {
  const [tracks, setTracks] = useState<LocalTrack[]>([]);
  const [currentTrackIndex, setCurrentTrackIndex] = useState<number>(-1);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(0);
  const [volume, setVolume] = useState<number>(() => {
    const cached = localStorage.getItem('jam_media_volume');
    return cached ? parseFloat(cached) : 0.8;
  });
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [preMuteVolume, setPreMuteVolume] = useState<number>(0.8);
  const [isVideoMode, setIsVideoMode] = useState<boolean>(false);
  const [isMinimized, setIsMinimized] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [realBgPermStatus, setRealBgPermStatus] = useState<'granted' | 'denied' | 'prompt'>('prompt');
  
  // Multi-selection & Organized Library state
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [isSelectMode, setIsSelectMode] = useState<boolean>(false);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState<boolean>(false);
  const [documents, setDocuments] = useState<LocalTrack[]>([]);
  const [libraryView, setLibraryView] = useState<'folders' | 'albums' | 'audio' | 'video' | 'documents'>('folders');
  const [selectedGroup, setSelectedGroup] = useState<string | null>(null);
  const [mediaSearch, setMediaSearch] = useState<string>('');
  const [mediaPermStatus, setMediaPermStatus] = useState<'granted' | 'denied' | 'prompt'>('prompt');
  const [isScanningLibrary, setIsScanningLibrary] = useState<boolean>(false);
  const [libraryNotice, setLibraryNotice] = useState<string | null>(null);
  const blobUrlsRef = useRef<Set<string>>(new Set());
  const hasAutoScannedRef = useRef<boolean>(false);

  const safeRevokeBlobUrl = (url?: string) => {
    if (!url || !url.startsWith('blob:')) return;
    try {
      URL.revokeObjectURL(url);
      blobUrlsRef.current.delete(url);
    } catch (_) {}
  };

  const refreshRealBgStatus = async () => {
    try {
      const [bgSt, audioPerm, filesPerm] = await Promise.all([
        DevicePermissionsService.checkRealPermissionStatus('background_play'),
        DevicePermissionsService.checkRealPermissionStatus('media_audio'),
        DevicePermissionsService.checkRealPermissionStatus('files'),
      ]);
      setRealBgPermStatus(bgSt);
      const effectiveMediaPerm =
        audioPerm === 'granted' || filesPerm === 'granted'
          ? 'granted'
          : audioPerm === 'denied' && filesPerm === 'denied'
          ? 'denied'
          : 'prompt';
      setMediaPermStatus(effectiveMediaPerm);
    } catch (_) {}
  };

  useEffect(() => {
    refreshRealBgStatus();
    const onPermRefresh = () => {
      refreshRealBgStatus();
    };
    window.addEventListener('focus', onPermRefresh);
    window.addEventListener('jam-native-permissions-changed', onPermRefresh);
    return () => {
      window.removeEventListener('focus', onPermRefresh);
      window.removeEventListener('jam-native-permissions-changed', onPermRefresh);
    };
  }, []);

  useEffect(() => {
    const handleForceStop = () => {
      setIsPlaying(false);
      if (audioRef.current) audioRef.current.pause();
      if (videoRef.current) videoRef.current.pause();
      globalAudioEngine.stopNativeMediaNotification();
    };
    window.addEventListener('jam-force-stop-all-media', handleForceStop);
    return () => window.removeEventListener('jam-force-stop-all-media', handleForceStop);
  }, []);

  // References
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animationRef = useRef<number | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const playerContainerRef = useRef<HTMLDivElement | null>(null);

  const activeTrack = currentTrackIndex >= 0 ? tracks[currentTrackIndex] : null;

  const isNative = Capacitor.isNativePlatform();

  // Synchronize with background service, native Android notification shade, lock screen & MediaSession
  useEffect(() => {
    if (typeof window !== 'undefined' && 'mediaSession' in navigator) {
      if (activeTrack) {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: activeTrack.name,
          artist: 'JAM System Pro - مشغل الوسائط',
          album: activeTrack.type.startsWith('video/') ? 'فيديو' : 'صوتيات',
          artwork: [
            {
              src: '/app_icon_master_source/jam_app_icon_512.png',
              sizes: '512x512',
              type: 'image/png'
            }
          ]
        });
        navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';

        try {
          navigator.mediaSession.setActionHandler('play', () => {
            setIsPlaying(true);
          });
          navigator.mediaSession.setActionHandler('pause', () => {
            setIsPlaying(false);
          });
          navigator.mediaSession.setActionHandler('previoustrack', () => {
            handleSkip('backward');
          });
          navigator.mediaSession.setActionHandler('nexttrack', () => {
            handleSkip('forward');
          });
          navigator.mediaSession.setActionHandler('seekbackward', () => {
            const el = isVideoMode ? videoRef.current : audioRef.current;
            if (el) el.currentTime = Math.max(0, el.currentTime - 10);
          });
          navigator.mediaSession.setActionHandler('seekforward', () => {
            const el = isVideoMode ? videoRef.current : audioRef.current;
            if (el) el.currentTime = Math.min(el.duration || 0, el.currentTime + 10);
          });
          navigator.mediaSession.setActionHandler('stop', () => {
            setIsPlaying(false);
            globalAudioEngine.stopNativeMediaNotification();
          });
        } catch (e) {
          console.warn('MediaSession handler error:', e);
        }
      } else {
        navigator.mediaSession.playbackState = 'none';
      }
    }

    if (activeTrack) {
      globalAudioEngine.syncExternalMediaNotification(
        activeTrack.name,
        activeTrack.type.startsWith('video/') ? 'فيديو • JAM Media' : 'صوتيات • JAM Media',
        isPlaying
      );
    } else {
      globalAudioEngine.stopNativeMediaNotification();
    }
  }, [activeTrack, isPlaying, isVideoMode]);

  // Listen for native Android notification shade / lock screen button presses
  useEffect(() => {
    const onNativeMediaAction = (evt: Event) => {
      if (!activeTrack) return;
      const action = String((evt as CustomEvent)?.detail?.action || '').toLowerCase();
      if (action === 'play') setIsPlaying(true);
      else if (action === 'pause') setIsPlaying(false);
      else if (action === 'toggle') setIsPlaying((prev) => !prev);
      else if (action === 'next') handleSkip('forward');
      else if (action === 'prev' || action === 'previous') handleSkip('backward');
      else if (action === 'stop') {
        setIsPlaying(false);
        globalAudioEngine.stopNativeMediaNotification();
      }
    };
    window.addEventListener('jam-media-native-action', onNativeMediaAction);
    return () => window.removeEventListener('jam-media-native-action', onNativeMediaAction);
  }, [activeTrack, tracks, currentTrackIndex, selectedIds]);

  // Request native storage & media player permissions safely prior to querying MediaStore or Directories
  const requestNativePermissions = async (): Promise<boolean> => {
    try {
      const granted = await DevicePermissionsService.requestMediaPlayerPermissions();
      if (granted) {
        setMediaPermStatus('granted');
        return true;
      }
    } catch {}
    if (!isNative) return true;
    try {
      const status = await Filesystem.checkPermissions();
      if (status.publicStorage === 'granted') {
        setMediaPermStatus('granted');
        return true;
      }
      const reqStatus = await Filesystem.requestPermissions();
      const ok = reqStatus.publicStorage === 'granted';
      setMediaPermStatus(ok ? 'granted' : 'denied');
      return ok;
    } catch (e) {
      console.error('Failed to resolve / request public storage permission:', e);
      return false;
    }
  };

  // Fallback Capacitor Filesystem directory scan (when AndroidNativeBridge MediaStore is unavailable)
  const scanMediaDirectory = async (directory: Directory, path: string = ''): Promise<{ media: LocalTrack[]; docs: LocalTrack[] }> => {
    try {
      const result = await Filesystem.readdir({
        directory,
        path
      });
      
      let media: LocalTrack[] = [];
      let docs: LocalTrack[] = [];
      const folderName = path ? path.split('/').filter(Boolean).pop() || 'المستندات' : 'المستندات';

      for (const file of result.files) {
        if (file.type === 'directory') {
          const sub = await scanMediaDirectory(directory, path ? `${path}/${file.name}` : file.name);
          media = [...media, ...sub.media];
          docs = [...docs, ...sub.docs];
        } else {
          const lower = file.name.toLowerCase();
          const pathSuffix = path ? `${path}/${file.name}` : file.name;
          const isVideo = VIDEO_EXTENSIONS.some(ext => lower.endsWith(ext));
          const isAudio = AUDIO_EXTENSIONS.some(ext => lower.endsWith(ext));
          const isDoc = DOC_EXTENSIONS.some(ext => lower.endsWith(ext));

          if (isVideo || isAudio || isDoc) {
            let srcUrl = '';
            let rawUri = '';
            try {
              const uriResult = await Filesystem.getUri({
                directory,
                path: pathSuffix
              });
              rawUri = uriResult.uri;
              srcUrl = Capacitor.convertFileSrc(uriResult.uri);
            } catch (err) {
              console.warn('Error fetching URI for track:', pathSuffix, err);
            }

            if (srcUrl) {
              const entry: LocalTrack = {
                id: `fs_${pathSuffix}`,
                name: file.name,
                type: isVideo ? 'video/mp4' : isAudio ? 'audio/mpeg' : inferDocumentMime(file.name),
                url: srcUrl,
                size: 'محلي',
                folder: folderName,
                album: isAudio ? folderName : undefined,
                artist: isAudio ? 'مكتبة الجهاز' : undefined,
                kind: isVideo ? 'video' : isAudio ? 'audio' : 'document',
                contentUri: rawUri,
              };
              if (isDoc) docs.push(entry);
              else media.push(entry);
            }
          }
        }
      }
      return { media, docs };
    } catch (e) {
      console.warn(`Local directory auto-scan bypassed for path ${path}:`, e);
      return { media: [], docs: [] };
    }
  };

  // Unified Automatic Native MediaStore Scanner (Audio + Video + Documents organized by Folders & Albums)
  const loadNativeMediaLibrary = async (requestIfNeeded: boolean): Promise<void> => {
    if (!isNative) return;
    setIsScanningLibrary(true);
    setLibraryNotice(null);
    try {
      const audioPerm = await DevicePermissionsService.checkRealPermissionStatus('media_audio');
      const filesPerm = await DevicePermissionsService.checkRealPermissionStatus('files');
      const alreadyGranted = audioPerm === 'granted' || filesPerm === 'granted';

      if (!alreadyGranted && !requestIfNeeded) {
        setMediaPermStatus(audioPerm === 'denied' && filesPerm === 'denied' ? 'denied' : 'prompt');
        return;
      }

      const scanRes = await DevicePermissionsService.scanDeviceMediaLibrary('all');

      if (scanRes.status === 'granted') {
        setMediaPermStatus('granted');
        hasAutoScannedRef.current = true;

        const scannedMedia: LocalTrack[] = [];
        const scannedDocs: LocalTrack[] = [];

        scanRes.items.forEach((item) => {
          const isVideo = item.kind === 'video' || String(item.mimeType || '').startsWith('video/');
          const isDoc = item.kind === 'document';
          const track: LocalTrack = {
            id: item.id,
            name: item.title || item.fileName || 'ملف محلي',
            type: item.mimeType || (isVideo ? 'video/mp4' : isDoc ? inferDocumentMime(item.fileName || item.title || '') : 'audio/mpeg'),
            url: item.streamUrl || '',
            size: formatFileSize(item.sizeBytes),
            artist: item.artist || undefined,
            album: item.album || (isVideo ? undefined : item.folder || 'ألبوم عام'),
            folder: item.folder || (isDoc ? 'المستندات' : isVideo ? 'الفيديو' : 'الصوتيات'),
            durationMs: item.durationMs || 0,
            kind: isDoc ? 'document' : isVideo ? 'video' : 'audio',
            contentUri: item.contentUri || '',
          };
          if (isDoc) {
            scannedDocs.push(track);
          } else if (track.url) {
            scannedMedia.push(track);
          }
        });

        setTracks((prev) => {
          const manualBlobs = prev.filter((t) => t.url.startsWith('blob:'));
          const seen = new Set<string>();
          const merged: LocalTrack[] = [];
          [...scannedMedia, ...manualBlobs].forEach((t) => {
            if (!seen.has(t.id)) {
              seen.add(t.id);
              merged.push(t);
            }
          });
          return merged;
        });
        setDocuments(scannedDocs);

        if (scannedMedia.length === 0 && scannedDocs.length === 0) {
          setLibraryNotice('تم تفعيل الصلاحية بنجاح — لم يتم العثور على ملفات صوتية أو فيديو أو مستندات حالياً على ذاكرة الجهاز.');
        } else {
          setLibraryNotice(`تم تحميل المكتبة تلقائياً: ${scannedMedia.filter((m) => m.kind === 'audio').length} صوتية • ${scannedMedia.filter((m) => m.kind === 'video').length} فيديو • ${scannedDocs.length} مستند`);
        }
        return;
      }

      if (scanRes.status === 'unsupported') {
        // Fallback for older native builds without MediaStore bridge
        const granted = alreadyGranted || (requestIfNeeded ? await requestNativePermissions() : false);
        if (granted) {
          hasAutoScannedRef.current = true;
          const fallback = await scanMediaDirectory(Directory.Documents);
          if (fallback.media.length > 0) {
            setTracks((prev) => {
              const merged = [...prev];
              fallback.media.forEach((nt) => {
                if (!merged.some((t) => t.id === nt.id || t.name === nt.name)) merged.push(nt);
              });
              return merged;
            });
          }
          if (fallback.docs.length > 0) {
            setDocuments(fallback.docs);
          }
        }
        return;
      }

      // Denied
      setMediaPermStatus('denied');
      setLibraryNotice(scanRes.message || 'يرجى منح صلاحية الوسائط والملفات لعرض المكتبة المحلية تلقائياً.');
    } catch (err: any) {
      console.warn('Native library scan warning:', err);
      setLibraryNotice('تعذر فحص مكتبة الجهاز حالياً — يرجى المحاولة مجدداً.');
    } finally {
      setIsScanningLibrary(false);
    }
  };

  // Auto-scan immediately on mount if permission is already granted (no unwanted prompt popup)
  useEffect(() => {
    if (isNative) {
      loadNativeMediaLibrary(false);
    }
  }, [isNative]);

  // Auto-refresh library the moment media permission transitions to granted from System Settings or Permission Dialog
  useEffect(() => {
    if (isNative && mediaPermStatus === 'granted' && !hasAutoScannedRef.current && !isScanningLibrary) {
      loadNativeMediaLibrary(false);
    }
  }, [isNative, mediaPermStatus]);

  // Cleanup ONLY created blob: ObjectURLs strictly on component unmount (never revoke on tracks state update!)
  useEffect(() => {
    return () => {
      blobUrlsRef.current.forEach((blobUrl) => {
        try {
          URL.revokeObjectURL(blobUrl);
        } catch (_) {}
      });
      blobUrlsRef.current.clear();
    };
  }, []);

  // Handle single/multiple file selection (supports audio, video, and local documents)
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files) return;
    const filesArray = Array.from(e.target.files);
    
    const newMedia: LocalTrack[] = [];
    const newDocs: LocalTrack[] = [];

    filesArray.forEach(file => {
      const lower = file.name.toLowerCase();
      const isDoc = DOC_EXTENSIONS.some(ext => lower.endsWith(ext));
      const isVideo = file.type.startsWith('video/') || VIDEO_EXTENSIONS.some(ext => lower.endsWith(ext));
      const url = URL.createObjectURL(file);
      blobUrlsRef.current.add(url);
      const sizeStr = formatFileSize(file.size);
      const relPath = (file as any).webkitRelativePath || '';
      const folderParts = relPath ? relPath.split('/').filter(Boolean) : [];
      const folderName = folderParts.length >= 2 ? folderParts[folderParts.length - 2] : (isDoc ? 'المستندات' : isVideo ? 'فيديو مضاف' : 'صوتيات مضافة');

      const entry: LocalTrack = {
        id: `local_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        name: file.name,
        type: file.type || (isVideo ? 'video/mp4' : isDoc ? inferDocumentMime(file.name) : 'audio/mpeg'),
        url,
        size: sizeStr,
        folder: folderName,
        album: !isVideo && !isDoc ? folderName : undefined,
        artist: !isVideo && !isDoc ? 'ملفات محلية' : undefined,
        kind: isDoc ? 'document' : isVideo ? 'video' : 'audio',
      };

      if (isDoc) newDocs.push(entry);
      else newMedia.push(entry);
    });

    if (newMedia.length > 0) {
      setTracks(prev => {
        const updated = [...prev, ...newMedia];
        if (prev.length === 0 && updated.length > 0) {
          setCurrentTrackIndex(0);
          setIsPlaying(true);
        }
        return updated;
      });
    }
    if (newDocs.length > 0) {
      setDocuments(prev => [...prev, ...newDocs]);
    }

    e.target.value = '';
  };

  // Handle directory/folder selection (Recursively organizes Audio, Video, and Documents into folders)
  const handleFolderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files) return;
    const filesArray = Array.from(e.target.files);
    
    const newMedia: LocalTrack[] = [];
    const newDocs: LocalTrack[] = [];

    filesArray.forEach(file => {
      const lower = file.name.toLowerCase();
      const isVideo = file.type.startsWith('video/') || VIDEO_EXTENSIONS.some(ext => lower.endsWith(ext));
      const isAudio = file.type.startsWith('audio/') || AUDIO_EXTENSIONS.some(ext => lower.endsWith(ext));
      const isDoc = DOC_EXTENSIONS.some(ext => lower.endsWith(ext));
      if (!isVideo && !isAudio && !isDoc) return;

      const url = URL.createObjectURL(file);
      blobUrlsRef.current.add(url);
      const relPath = (file as any).webkitRelativePath || '';
      const folderParts = relPath ? relPath.split('/').filter(Boolean) : [];
      const folderName = folderParts.length >= 2 ? folderParts[folderParts.length - 2] : 'مجلد محلي';

      const entry: LocalTrack = {
        id: `dir_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        name: file.name,
        type: file.type || (isVideo ? 'video/mp4' : isDoc ? inferDocumentMime(file.name) : 'audio/mpeg'),
        url,
        size: formatFileSize(file.size),
        folder: folderName,
        album: isAudio ? folderName : undefined,
        artist: isAudio ? 'مجلد محلي' : undefined,
        kind: isDoc ? 'document' : isVideo ? 'video' : 'audio',
      };

      if (isDoc) newDocs.push(entry);
      else newMedia.push(entry);
    });

    if (newMedia.length > 0) {
      setTracks(prev => {
        const updated = [...prev, ...newMedia];
        if (prev.length === 0 && updated.length > 0) {
          setCurrentTrackIndex(0);
          setIsPlaying(true);
        }
        return updated;
      });
    }
    if (newDocs.length > 0) {
      setDocuments(prev => [...prev, ...newDocs]);
    }

    e.target.value = '';
  };

  const handleOpenDocument = (docItem: LocalTrack) => {
    if (isNative && docItem.contentUri) {
      const opened = DevicePermissionsService.openLocalDocument(docItem.contentUri, docItem.type);
      if (!opened) {
        setLibraryNotice('لم يتم العثور على تطبيق عارض مناسب لفتح هذا المستند على جهازك.');
      }
      return;
    }
    if (docItem.url) {
      const a = document.createElement('a');
      a.href = docItem.url;
      a.download = docItem.name;
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }
  };

  // Multi-selection management helpers
  const toggleSelectTrack = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleSelectAll = () => {
    if (selectedIds.size === tracks.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(tracks.map(t => t.id)));
    }
  };

  const handleDeleteSelected = () => {
    if (selectedIds.size === 0) return;
    const remaining = tracks.filter(t => !selectedIds.has(t.id));
    tracks.forEach(t => {
      if (selectedIds.has(t.id)) {
        safeRevokeBlobUrl(t.url);
      }
    });
    setTracks(remaining);
    setSelectedIds(new Set());
    if (remaining.length === 0) {
      setCurrentTrackIndex(-1);
      setIsPlaying(false);
    } else {
      setCurrentTrackIndex(0);
    }
  };

  const handlePlaySelectedQueue = () => {
    if (selectedIds.size === 0) return;
    const firstSelectedIdx = tracks.findIndex(t => selectedIds.has(t.id));
    if (firstSelectedIdx !== -1) {
      setCurrentTrackIndex(firstSelectedIdx);
      setIsPlaying(true);
    }
  };

  // Toggle play / pause
  const togglePlay = () => {
    if (!activeTrack) return;
    setIsPlaying(prev => !prev);
  };

  // Skip tracks forward or backward
  const handleSkip = (direction: 'forward' | 'backward') => {
    if (tracks.length === 0) return;
    
    // If selective queue is active
    if (selectedIds.size > 0) {
      const selectedIndices = tracks
        .map((t, idx) => (selectedIds.has(t.id) ? idx : -1))
        .filter(idx => idx !== -1);
      
      const currentPos = selectedIndices.indexOf(currentTrackIndex);
      if (direction === 'forward') {
        const nextPos = (currentPos + 1) % selectedIndices.length;
        setCurrentTrackIndex(selectedIndices[nextPos]);
      } else {
        const prevPos = (currentPos - 1 + selectedIndices.length) % selectedIndices.length;
        setCurrentTrackIndex(selectedIndices[prevPos]);
      }
      setIsPlaying(true);
      return;
    }

    let nextIndex = currentTrackIndex;
    if (direction === 'forward') {
      nextIndex = (currentTrackIndex + 1) % tracks.length;
    } else {
      nextIndex = (currentTrackIndex - 1 + tracks.length) % tracks.length;
    }
    setCurrentTrackIndex(nextIndex);
    setIsPlaying(true);
  };

  // Delete single track safely
  const handleDeleteTrack = (id: string, index: number, e: React.MouseEvent) => {
    e.stopPropagation();
    safeRevokeBlobUrl(tracks[index]?.url);

    setTracks(prev => {
      const filtered = prev.filter(t => t.id !== id);
      if (filtered.length === 0) {
        setCurrentTrackIndex(-1);
        setIsPlaying(false);
      } else if (index === currentTrackIndex) {
        setCurrentTrackIndex(0);
        setIsPlaying(isPlaying);
      } else if (index < currentTrackIndex) {
        setCurrentTrackIndex(currentTrackIndex - 1);
      }
      return filtered;
    });

    setSelectedIds(prev => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  };

  // Enter / Exit Fullscreen (Native Android Immersive + HTML5 Fullscreen + Safe Overlay Fallback)
  const enterFullscreen = async () => {
    setIsFullscreen(true);
    try {
      (window as any).AndroidNativeBridge?.setFullscreen?.(true);
    } catch (_) {}
    const el = playerContainerRef.current;
    if (el && !document.fullscreenElement && typeof el.requestFullscreen === 'function') {
      try {
        await el.requestFullscreen();
      } catch (_) {}
    }
  };

  const exitFullscreen = async () => {
    setIsFullscreen(false);
    try {
      (window as any).AndroidNativeBridge?.setFullscreen?.(false);
    } catch (_) {}
    if (document.fullscreenElement && typeof document.exitFullscreen === 'function') {
      try {
        await document.exitFullscreen();
      } catch (_) {}
    }
  };

  const toggleFullscreen = () => {
    if (isFullscreen || document.fullscreenElement) {
      exitFullscreen();
    } else {
      enterFullscreen();
    }
  };

  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement && isFullscreen) {
        // Keep overlay state in sync when browser native fullscreen exits via Escape
        setIsFullscreen(false);
        try {
          (window as any).AndroidNativeBridge?.setFullscreen?.(false);
        } catch (_) {}
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isFullscreen) {
        exitFullscreen();
      }
    };
    const onHardwareBack = (e: Event) => {
      if (isFullscreen) {
        e.stopImmediatePropagation();
        exitFullscreen();
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    window.addEventListener('keydown', onEsc);
    window.addEventListener('jam-hardware-back-button', onHardwareBack, true);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      window.removeEventListener('keydown', onEsc);
      window.removeEventListener('jam-hardware-back-button', onHardwareBack, true);
    };
  }, [isFullscreen]);

  // Keyboard binding listener hook
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const targetTag = (e.target as HTMLElement).tagName;
      if (targetTag === 'INPUT' || targetTag === 'TEXTAREA' || targetTag === 'SELECT') {
        return;
      }

      const activeMedia = isVideoMode ? videoRef.current : audioRef.current;
      if (!activeMedia) return;

      if (e.code === 'Space') {
        e.preventDefault();
        if (activeMedia.paused) {
          activeMedia.play().then(() => setIsPlaying(true)).catch(() => {});
        } else {
          activeMedia.pause();
          setIsPlaying(false);
        }
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        activeMedia.currentTime = Math.min(activeMedia.currentTime + 10, activeMedia.duration || 0);
        setCurrentTime(activeMedia.currentTime);
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        activeMedia.currentTime = Math.max(activeMedia.currentTime - 10, 0);
        setCurrentTime(activeMedia.currentTime);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isVideoMode]);

  // Audio Playback & element controllers
  useEffect(() => {
    const audio = audioRef.current;
    const video = videoRef.current;

    if (!activeTrack) {
      if (audio) audio.pause();
      if (video) video.pause();
      return;
    }

    const isVideo = activeTrack.type.startsWith('video/');
    setIsVideoMode(isVideo);

    const activeVolume = isMuted ? 0 : volume;

    if (isVideo) {
      if (audio) {
        audio.pause();
        audio.src = '';
      }
      if (video) {
        if (video.src !== activeTrack.url) {
          video.src = activeTrack.url;
          video.load();
        }
        if (isPlaying) {
          video.play().catch(() => setIsPlaying(false));
        } else {
          video.pause();
        }
        video.volume = activeVolume;
      }
    } else {
      if (video) {
        video.pause();
        video.src = '';
      }
      if (audio) {
        if (audio.src !== activeTrack.url) {
          audio.src = activeTrack.url;
          audio.load();
        }
        if (isPlaying) {
          audio.play().catch(() => setIsPlaying(false));
          setupVisualizer();
        } else {
          audio.pause();
        }
        audio.volume = activeVolume;
      }
    }
  }, [currentTrackIndex, isPlaying, activeTrack]);

  // Sync volume state across audio and video elements
  useEffect(() => {
    const activeVolume = isMuted ? 0 : volume;
    if (audioRef.current) audioRef.current.volume = activeVolume;
    if (videoRef.current) videoRef.current.volume = activeVolume;
    localStorage.setItem('jam_media_volume', volume.toString());
  }, [volume, isMuted]);

  // Element event callbacks
  const handleTimeUpdate = (e: React.SyntheticEvent<HTMLAudioElement | HTMLVideoElement>) => {
    setCurrentTime(e.currentTarget.currentTime);
  };

  const handleLoadedMetadata = (e: React.SyntheticEvent<HTMLAudioElement | HTMLVideoElement>) => {
    setDuration(e.currentTarget.duration || 0);
  };

  const handleMediaEnded = () => {
    if (tracks.length > 1) {
      handleSkip('forward');
    } else {
      setIsPlaying(false);
      setCurrentTime(0);
    }
  };

  // Live scrubbing bar
  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    setCurrentTime(val);
    if (isVideoMode) {
      if (videoRef.current) videoRef.current.currentTime = val;
    } else {
      if (audioRef.current) audioRef.current.currentTime = val;
    }
  };

  // Toggle Mute / Unmute state
  const toggleMute = () => {
    if (isMuted) {
      setIsMuted(false);
      setVolume(preMuteVolume);
    } else {
      setPreMuteVolume(volume);
      setIsMuted(true);
    }
  };

  // Web Audio Context visualizer
  const setupVisualizer = () => {
    if (!audioRef.current || isVideoMode) return;
    try {
      if (!audioContextRef.current) {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (!AudioCtx) return;
        
        const ctx = new AudioCtx();
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 64;
        
        const source = ctx.createMediaElementSource(audioRef.current);
        source.connect(analyser);
        analyser.connect(ctx.destination);
        
        audioContextRef.current = ctx;
        analyserRef.current = analyser;
      }

      if (audioContextRef.current && audioContextRef.current.state === 'suspended') {
        audioContextRef.current.resume();
      }
      drawVisualizer();
    } catch (e) {
      console.warn('Web Audio node already established or unsupported:', e);
    }
  };

  const drawVisualizer = () => {
    const canvas = canvasRef.current;
    const analyser = analyserRef.current;
    if (!canvas || !analyser || isVideoMode) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const length = analyser.frequencyBinCount;
    const array = new Uint8Array(length);

    const draw = () => {
      if (!isPlaying || isVideoMode) return;
      animationRef.current = requestAnimationFrame(draw);

      analyser.getByteFrequencyData(array);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const width = (canvas.width / length) * 1.5;
      let x = 0;

      for (let i = 0; i < length; i++) {
        const height = array[i] / 2.5;
        ctx.fillStyle = `rgba(212, 175, 55, ${height / 100 + 0.15})`;
        ctx.fillRect(x, canvas.height - height, width - 1, height);
        x += width;
      }
    };
    draw();
  };

  useEffect(() => {
    if (isPlaying && !isVideoMode) {
      drawVisualizer();
    } else if (animationRef.current) {
      cancelAnimationFrame(animationRef.current);
    }
    return () => {
      if (animationRef.current) cancelAnimationFrame(animationRef.current);
    };
  }, [isPlaying, isVideoMode]);

  const formatSecs = (val: number) => {
    if (isNaN(val)) return '00:00';
    const mins = Math.floor(val / 60);
    const secs = Math.floor(val % 60);
    return `${mins < 10 ? '0' : ''}${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  // Organized library derived views (Folders, Albums, Audio, Video, Documents)
  const normalizedSearch = mediaSearch.trim().toLowerCase();
  const audioTracks = tracks.filter((t) => !t.type.startsWith('video/') && t.kind !== 'video');
  const videoTracks = tracks.filter((t) => t.type.startsWith('video/') || t.kind === 'video');

  const matchesSearch = (item: LocalTrack) => {
    if (!normalizedSearch) return true;
    return (
      item.name.toLowerCase().includes(normalizedSearch) ||
      (item.folder || '').toLowerCase().includes(normalizedSearch) ||
      (item.album || '').toLowerCase().includes(normalizedSearch) ||
      (item.artist || '').toLowerCase().includes(normalizedSearch)
    );
  };

  const filteredAudio = audioTracks.filter(matchesSearch);
  const filteredVideo = videoTracks.filter(matchesSearch);
  const filteredDocuments = documents.filter(matchesSearch);

  const folderGroups = (() => {
    const map = new Map<string, { name: string; audioCount: number; videoCount: number; docCount: number; items: LocalTrack[] }>();
    const add = (item: LocalTrack) => {
      if (!matchesSearch(item)) return;
      const folderName = item.folder || (item.kind === 'document' ? 'المستندات' : item.type.startsWith('video/') ? 'الفيديو' : 'الصوتيات');
      if (!map.has(folderName)) {
        map.set(folderName, { name: folderName, audioCount: 0, videoCount: 0, docCount: 0, items: [] });
      }
      const grp = map.get(folderName)!;
      grp.items.push(item);
      if (item.kind === 'document') grp.docCount += 1;
      else if (item.type.startsWith('video/') || item.kind === 'video') grp.videoCount += 1;
      else grp.audioCount += 1;
    };
    tracks.forEach(add);
    documents.forEach(add);
    return Array.from(map.values()).sort((a, b) => b.items.length - a.items.length);
  })();

  const albumGroups = (() => {
    const map = new Map<string, { name: string; artist: string; items: LocalTrack[] }>();
    filteredAudio.forEach((item) => {
      const albumName = item.album || item.folder || 'ألبوم عام';
      if (!map.has(albumName)) {
        map.set(albumName, { name: albumName, artist: item.artist || 'غير معروف', items: [] });
      }
      map.get(albumName)!.items.push(item);
    });
    return Array.from(map.values()).sort((a, b) => b.items.length - a.items.length);
  })();

  const playTrackById = (trackId: string) => {
    const realIdx = tracks.findIndex((t) => t.id === trackId);
    if (realIdx !== -1) {
      setCurrentTrackIndex(realIdx);
      setIsPlaying(true);
    }
  };

  return (
    <div
      id="jam_integrated_media_module"
      ref={playerContainerRef}
      className={
        isFullscreen
          ? 'fixed inset-0 z-[10000050] bg-[#020612] flex flex-col justify-between p-3 sm:p-6 overflow-y-auto'
          : 'relative z-20 w-full min-w-0 overflow-hidden'
      }
      dir="rtl"
    >
      {/* Hidden Native Audio Element */}
      <audio 
        ref={audioRef} 
        onTimeUpdate={handleTimeUpdate}
        onLoadedMetadata={handleLoadedMetadata}
        onEnded={handleMediaEnded}
        preload="auto"
      />

      {/* Fullscreen Direct Exit Bar */}
      {isFullscreen && (
        <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-white/15 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="p-2 rounded-xl bg-royal-gold/15 text-royal-gold shrink-0">
              {isVideoMode ? <Video size={16} /> : <Music size={16} />}
            </span>
            <span className="text-xs sm:text-sm font-black text-white truncate">
              {activeTrack ? activeTrack.name : 'مشغل الوسائط — وضع ملء الشاشة'}
            </span>
          </div>
          <button
            type="button"
            onClick={exitFullscreen}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 active:scale-95 text-white text-xs font-black shadow-lg shrink-0 cursor-pointer border border-rose-400/40"
          >
            <Minimize2 size={14} />
            <span>إغلاق ملء الشاشة / العودة للتطبيق</span>
          </button>
        </div>
      )}

      <AnimatePresence mode="wait">
        {isMinimized && !isFullscreen ? (
          /* MINIMIZED AUDIO PILOT COLLAPSIBLE MODE */
          <motion.div
            id="media_player_minimized_pill"
            initial={{ opacity: 0, scale: 0.8, y: 50 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.8, y: 50 }}
            className="fixed bottom-24 left-4 z-[99999] bg-[#001122]/95 backdrop-blur-3xl border-2 border-royal-gold/40 px-4 py-2.5 rounded-full flex items-center gap-3 shadow-[0_15px_40px_rgba(0,0,0,0.6)] text-right max-w-[calc(100vw-2rem)]"
            dir="rtl"
          >
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                id="minimized_play"
                onClick={togglePlay}
                disabled={!activeTrack}
                className="w-8 h-8 rounded-full bg-royal-gold text-deep-navy flex items-center justify-center cursor-pointer hover:scale-105 active:scale-95 transition-all text-sm font-bold disabled:opacity-40"
              >
                {isPlaying ? <Pause size={12} /> : <Play size={12} className="translate-x-[-0.5px]" />}
              </button>
              <button
                onClick={() => handleSkip('forward')}
                disabled={tracks.length < 2}
                className="w-7 h-7 rounded-full bg-white/5 border border-white/10 text-white flex items-center justify-center cursor-pointer hover:bg-white/10 disabled:opacity-40"
              >
                <SkipForward size={10} />
              </button>
            </div>

            <div className="max-w-[120px] overflow-hidden truncate">
              <p className="text-[10px] font-black text-white truncate leading-tight">
                {activeTrack ? activeTrack.name : 'لا يوجد ملف'}
              </p>
              <span className="text-[8px] text-royal-gold font-bold">
                {activeTrack ? formatSecs(currentTime) : 'مشغل الوسائط ميني'}
              </span>
            </div>

            <button
              id="minimized_restore"
              onClick={() => setIsMinimized(false)}
              className="w-7 h-7 rounded-full bg-royal-gold/10 hover:bg-royal-gold/25 border border-royal-gold/30 text-royal-gold flex items-center justify-center cursor-pointer transition-all ml-1"
              title="تكبير مشغل الوسائط"
            >
              <Maximize2 size={10} />
            </button>
          </motion.div>
        ) : (
          /* MASTER FULL MEDIA SUITE CONTROLLER */
          <motion.div
            id="media_player_premium_deck"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            className={`${
              isFullscreen
                ? 'flex-1 flex flex-col justify-between gap-4 w-full max-w-5xl mx-auto'
                : 'bg-[#001122]/95 border-2 border-royal-gold/20 rounded-3xl sm:rounded-[2.5rem] p-3.5 sm:p-6 text-right space-y-4 sm:space-y-5 shadow-[0_20px_50px_rgba(0,0,0,0.5)] w-full min-w-0 overflow-hidden'
            }`}
            dir="rtl"
          >
            {/* Responsive Header section (Zero Clipping on Mobile) */}
            {!isFullscreen && (
              <div className="flex flex-col gap-3 border-b border-white/10 pb-3.5 min-w-0">
                <div className="flex items-start justify-between gap-2 min-w-0">
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <div className="bg-royal-gold/10 p-2 rounded-xl text-royal-gold shrink-0">
                      <Tv size={18} className="animate-pulse" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="text-xs sm:text-sm font-black text-white leading-snug">
                        مشغل الوسائط الرقمي المطور (Media Player)
                      </h3>
                      <p className="text-[10px] text-gray-400 font-bold leading-snug mt-0.5">
                        تشغيل الصوت والفيديو مع ملء الشاشة وأزرار ستارة الإشعارات
                      </p>
                    </div>
                  </div>

                  {/* Minimize button */}
                  <button
                    type="button"
                    onClick={() => setIsMinimized(true)}
                    className="p-2 bg-white/5 hover:bg-white/10 rounded-xl text-gray-300 cursor-pointer shrink-0 border border-white/10"
                    title="تصغير المشغل"
                  >
                    <Minus size={14} />
                  </button>
                </div>

                {/* Action Buttons Hub — Fully Wrapped, Never Clipped */}
                <div className="flex flex-wrap items-center gap-2 w-full min-w-0">
                  {/* Native Auto-Scan Library Button (Primary on Android — zero manual add needed!) */}
                  {isNative ? (
                    <button
                      type="button"
                      disabled={isScanningLibrary}
                      onClick={() => loadNativeMediaLibrary(true)}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-gradient-to-r from-[#d4af37] to-amber-400 hover:brightness-110 active:scale-95 text-slate-950 rounded-xl text-[11px] font-black cursor-pointer transition-all shadow-md shrink-0 disabled:opacity-60"
                      title="عرض جميع الصوتيات والفيديو والمستندات تلقائياً من ذاكرة الهاتف"
                    >
                      <RefreshCw size={13} className={isScanningLibrary ? 'animate-spin' : ''} />
                      <span>{isScanningLibrary ? 'جاري فحص الجهاز...' : 'تحديث المكتبة المحلية'}</span>
                    </button>
                  ) : (
                    <label className="inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-gradient-to-r from-[#d4af37] to-amber-400 hover:brightness-110 active:scale-95 text-slate-950 rounded-xl text-[11px] font-black cursor-pointer transition-all shadow-md shrink-0">
                      <FolderOpen size={14} strokeWidth={2.5} />
                      <span>فتح مجلد كامل</span>
                      <input
                        type="file"
                        multiple
                        {...({ webkitdirectory: "", directory: "" } as any)}
                        accept="video/*,audio/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip,.epub"
                        className="hidden"
                        onChange={handleFolderChange}
                        ref={folderInputRef}
                      />
                    </label>
                  )}

                  {/* Secondary Manual File Picker (optional) */}
                  <label
                    onClick={async (e) => {
                      const granted = await DevicePermissionsService.requestOnDemand('files');
                      if (!granted && isNative) {
                        e.preventDefault();
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/35 rounded-xl text-[11px] font-black text-cyan-300 cursor-pointer transition-all shrink-0"
                    title="إضافة ملفات صوت أو فيديو أو مستندات يدوياً"
                  >
                    <Plus size={13} strokeWidth={2.5} />
                    <span>إضافة يدوياً</span>
                    <input
                      type="file"
                      multiple
                      accept="video/*,audio/*,.mp3,.mp4,.m4a,.wav,.ogg,.webm,.mkv,.flac,.aac,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip,.epub"
                      className="hidden"
                      onChange={handleFileChange}
                    />
                  </label>

                  {/* Media Player Settings Modal Trigger (Lives INSIDE player only) */}
                  <button
                    type="button"
                    onClick={() => setIsSettingsModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-[11px] font-black border bg-amber-500/15 text-royal-gold border-royal-gold/40 hover:bg-amber-500/25 transition-all cursor-pointer shrink-0"
                    title="إعدادات وأذونات المشغل الحقيقية"
                  >
                    <Settings size={13} />
                    <span>إعدادات المشغل</span>
                  </button>

                  {/* Real Background Permission Status Chip (Opens Real Permission Request / Settings) */}
                  <button
                    type="button"
                    onClick={() => setIsSettingsModalOpen(true)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-[11px] font-black border transition-all cursor-pointer shrink-0 ${
                      realBgPermStatus === 'granted'
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                        : 'bg-white/5 text-gray-300 border-white/15 hover:bg-white/10'
                    }`}
                    title="حالة إذن التشغيل بالخلفية الفعلية من نظام الهاتف"
                  >
                    <Music size={12} />
                    <span>
                      {realBgPermStatus === 'granted' ? 'الخلفية مفعلة ✓' : 'تفعيل الخلفية'}
                    </span>
                  </button>

                  {/* Fullscreen Trigger */}
                  <button
                    type="button"
                    onClick={toggleFullscreen}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-[11px] font-black border bg-indigo-500/15 text-indigo-300 border-indigo-400/35 hover:bg-indigo-500/25 transition-all cursor-pointer shrink-0"
                    title="عرض بملء الشاشة"
                  >
                    <Maximize size={13} />
                    <span>ملء الشاشة</span>
                  </button>
                </div>
              </div>
            )}

            {/* Immersive Responsive Media Screen / Virtualizer Zone */}
            <div
              className={`relative bg-black/70 rounded-2xl sm:rounded-[1.8rem] overflow-hidden border border-white/10 flex items-center justify-center ${
                isFullscreen ? 'flex-1 min-h-[260px] w-full' : 'aspect-video w-full'
              }`}
            >
              {isVideoMode && activeTrack ? (
                <video
                  ref={videoRef}
                  className="w-full h-full object-contain"
                  onTimeUpdate={handleTimeUpdate}
                  onLoadedMetadata={handleLoadedMetadata}
                  onEnded={handleMediaEnded}
                  playsInline
                  controls={false}
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-5 space-y-3 relative">
                  <div className="relative flex items-center justify-center z-10">
                    <div className="absolute inset-0 bg-royal-gold/10 rounded-full blur-xl animate-pulse scale-110" />
                    <div className="w-14 h-14 sm:w-16 sm:h-16 bg-royal-gold/10 border-2 border-royal-gold/20 rounded-full flex items-center justify-center text-royal-gold">
                      <Music size={26} className={isPlaying ? "rotate-12 transition-transform duration-500" : ""} />
                    </div>
                  </div>
                  <div className="text-center max-w-[90%] space-y-1 z-10">
                    <p className="text-xs font-black text-white truncate px-2">
                      {activeTrack
                        ? activeTrack.name
                        : isNative
                        ? 'امنح صلاحية الوسائط لتظهر جميع ملفاتك منظمة تلقائياً'
                        : 'اختر مجلداً أو ملفات من جهازك للبدء'}
                    </p>
                    <p className="text-[10px] text-gray-400 font-bold">
                      {activeTrack
                        ? `${activeTrack.artist ? `${activeTrack.artist} • ` : ''}${activeTrack.folder ? `${activeTrack.folder} • ` : ''}${activeTrack.size}`
                        : 'يعرض الصوتيات في مجلدات وألبومات والفيديو والمستندات مع التحكم من الستارة'}
                    </p>
                  </div>
                  <canvas 
                    ref={canvasRef} 
                    className="absolute bottom-0 inset-x-0 h-16 w-full opacity-60 pointer-events-none"
                    width={400}
                    height={64}
                  />
                </div>
              )}

              {/* Screen Badges & Fullscreen / Exit Fullscreen Toggle */}
              <div className="absolute top-2.5 right-2.5 left-2.5 flex items-center justify-between gap-2 z-20 pointer-events-none">
                {activeTrack ? (
                  <div className="px-2.5 py-1 bg-black/70 backdrop-blur-md rounded-lg border border-white/15 text-[10px] font-black text-royal-gold flex items-center gap-1 pointer-events-auto">
                    {isVideoMode ? <Video size={11} /> : <Music size={11} />}
                    <span>{isVideoMode ? 'فيديو' : 'مسموع'}</span>
                  </div>
                ) : (
                  <div />
                )}

                <button
                  type="button"
                  onClick={toggleFullscreen}
                  className="pointer-events-auto px-2.5 py-1.5 bg-black/75 hover:bg-black/95 text-white border border-white/20 rounded-xl text-[10px] font-black flex items-center gap-1.5 shadow-lg cursor-pointer"
                  title={isFullscreen ? 'إغلاق ملء الشاشة' : 'ملء الشاشة'}
                >
                  {isFullscreen ? (
                    <>
                      <X size={12} className="text-rose-400" />
                      <span>إغلاق ملء الشاشة</span>
                    </>
                  ) : (
                    <>
                      <Maximize size={11} />
                      <span>ملء الشاشة</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Media details, timelines, scrubbing bar */}
            {activeTrack && (
              <div className="space-y-4">
                {/* Touch interactive timeline */}
                <div className="flex items-center justify-between gap-3 text-xs text-gray-400 font-mono">
                  <span className="tabular-nums">{formatSecs(currentTime)}</span>
                  <input 
                    type="range"
                    min={0}
                    max={duration || 100}
                    step={0.1}
                    value={currentTime}
                    onChange={handleSeek}
                    className="flex-1 accent-royal-gold bg-white/10 h-2 rounded-lg cursor-pointer outline-none hover:h-2.5 transition-all"
                    title="تتبع الشريط"
                  />
                  <span className="tabular-nums">{formatSecs(duration)}</span>
                </div>

                {/* Primary navigation controllers */}
                <div className="flex items-center justify-between bg-black/20 p-3 rounded-2xl border border-white/5 gap-4">
                  {/* Left segment: Skip, Play/Pause, Step triggers */}
                  <div className="flex items-center gap-2.5">
                    <button 
                      onClick={() => handleSkip('backward')}
                      className="p-2.5 bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl text-white cursor-pointer active:scale-95 transition-all"
                      title="الملف السابق"
                    >
                      <SkipBack size={16} />
                    </button>

                    <button 
                      id="fullmedia_play"
                      onClick={togglePlay}
                      className="p-3.5 bg-royal-gold text-deep-navy rounded-xl shadow-lg shadow-royal-gold/15 cursor-pointer active:scale-95 transition-all flex items-center justify-center font-bold"
                      title={isPlaying ? "إيقاف مؤقت" : "تشغيل"}
                    >
                      {isPlaying ? <Pause size={18} /> : <Play size={18} className="translate-x-[-1px]" />}
                    </button>

                    <button 
                      onClick={() => handleSkip('forward')}
                      className="p-2.5 bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl text-white cursor-pointer active:scale-95 transition-all"
                      title="الملف التالي"
                    >
                      <SkipForward size={16} />
                    </button>
                  </div>

                  {/* Right Segment: Mute driver and tactile volume slider */}
                  <div className="flex items-center gap-2 max-w-[140px] mb-0 ml-0 mr-auto">
                    <button
                      onClick={toggleMute}
                      className="p-1.5 bg-white/5 hover:bg-white/10 rounded-lg text-gray-400 cursor-pointer"
                      title={isMuted ? "إلغاء الكتم" : "كتم الصوت"}
                    >
                      {isMuted || volume === 0 ? <VolumeX size={14} className="text-red-400 animate-pulse" /> : <Volume2 size={14} />}
                    </button>
                    <input 
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={isMuted ? 0 : volume}
                      onChange={(e) => {
                        setVolume(parseFloat(e.target.value));
                        if (isMuted) setIsMuted(false);
                      }}
                      className="w-16 accent-royal-gold bg-white/10 h-1.5 rounded-lg cursor-pointer outline-none"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* One-Tap Native Media Permission Card (Android APK — zero manual add required!) */}
            {isNative && mediaPermStatus !== 'granted' && (
              <div className="rounded-2xl border border-amber-400/35 bg-gradient-to-l from-amber-500/15 via-slate-900/90 to-slate-900/90 p-3.5 sm:p-4 space-y-2.5">
                <div className="flex items-start gap-2.5">
                  <div className="p-2 rounded-xl bg-amber-500/20 text-amber-300 shrink-0">
                    <ShieldCheck size={18} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-black text-amber-200 leading-snug">
                      تفعيل العرض التلقائي لجميع الصوتيات والفيديو والمستندات
                    </p>
                    <p className="text-[11px] text-slate-300 font-bold leading-relaxed mt-0.5">
                      بمجرد منح صلاحية الوصول للوسائط والملفات، سيتم عرض كافة الموسيقى منظمة في مجلدات وألبومات وكافة مقاطع الفيديو والمستندات المحلية تلقائياً دون الحاجة لإضافتها يدوياً.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={isScanningLibrary}
                    onClick={() => loadNativeMediaLibrary(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black shadow-md active:scale-95 transition-all cursor-pointer disabled:opacity-60"
                  >
                    <ShieldCheck size={14} />
                    <span>{isScanningLibrary ? 'جاري التحميل...' : 'منح الصلاحية وعرض كل الملفات تلقائياً'}</span>
                  </button>
                  {mediaPermStatus === 'denied' && (
                    <button
                      type="button"
                      onClick={() => DevicePermissionsService.openSystemAppSettings('app')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-slate-200 text-[11px] font-bold cursor-pointer"
                    >
                      <Settings size={13} />
                      <span>فتح إعدادات التطبيق</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Live Library Status Notice */}
            {libraryNotice && (
              <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-[11px] font-bold text-slate-300">
                <span className="leading-snug">{libraryNotice}</span>
                <button
                  type="button"
                  onClick={() => setLibraryNotice(null)}
                  className="text-slate-400 hover:text-white shrink-0"
                >
                  <X size={13} />
                </button>
              </div>
            )}

            {/* Organized Local Media, Video & Documents Library */}
            {(tracks.length > 0 || documents.length > 0 || (isNative && mediaPermStatus === 'granted')) && (
              <div className="space-y-3 border-t border-white/10 pt-3.5">
                {/* Search Bar + Multi-select / Clear toolbar */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2">
                  <div className="relative flex-1 min-w-0">
                    <Search size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                    <input
                      type="text"
                      value={mediaSearch}
                      onChange={(e) => setMediaSearch(e.target.value)}
                      placeholder="ابحث في الصوتيات أو الفيديو أو المستندات أو المجلدات..."
                      className="w-full bg-white/5 border border-white/10 rounded-xl pr-9 pl-3 py-2 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-royal-gold/50"
                    />
                  </div>

                  {tracks.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setIsSelectMode(!isSelectMode)}
                        className={`text-[10px] font-bold px-2.5 py-1.5 rounded-lg border transition-all cursor-pointer ${
                          isSelectMode
                            ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                            : 'bg-white/5 text-gray-300 border-white/10 hover:text-white'
                        }`}
                      >
                        <ListChecks size={12} className="inline ml-1" />
                        تحديد متعدد
                      </button>

                      {isSelectMode && (
                        <>
                          <button
                            type="button"
                            onClick={handleSelectAll}
                            className="text-[10px] font-bold text-gray-300 hover:text-white underline px-1 cursor-pointer"
                          >
                            {selectedIds.size === tracks.length ? 'إلغاء' : 'الكل'}
                          </button>
                          {selectedIds.size > 0 && (
                            <>
                              <button
                                type="button"
                                onClick={handlePlaySelectedQueue}
                                className="text-[10px] font-bold text-emerald-400 hover:underline flex items-center gap-1 cursor-pointer"
                              >
                                <PlayCircle size={12} />
                                تشغيل ({selectedIds.size})
                              </button>
                              <button
                                type="button"
                                onClick={handleDeleteSelected}
                                className="text-[10px] text-red-400 font-bold hover:underline flex items-center gap-1 cursor-pointer"
                              >
                                <Trash2 size={12} />
                                حذف
                              </button>
                            </>
                          )}
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          tracks.forEach((t) => safeRevokeBlobUrl(t.url));
                          documents.forEach((d) => safeRevokeBlobUrl(d.url));
                          setTracks([]);
                          setDocuments([]);
                          setSelectedIds(new Set());
                          setSelectedGroup(null);
                          setCurrentTrackIndex(-1);
                          setIsPlaying(false);
                        }}
                        className="text-[10px] text-red-400/80 font-bold hover:text-red-400 hover:underline px-1 cursor-pointer"
                      >
                        تفريغ القائمة
                      </button>
                    </div>
                  )}
                </div>

                {/* 5 Organized Library Tabs: Folders, Albums, Audio, Video, Documents */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    { id: 'folders' as const, label: 'المجلدات', count: folderGroups.length, icon: Folder },
                    { id: 'albums' as const, label: 'الألبومات', count: albumGroups.length, icon: Disc3 },
                    { id: 'audio' as const, label: 'الصوتيات', count: filteredAudio.length, icon: Music },
                    { id: 'video' as const, label: 'الفيديو', count: filteredVideo.length, icon: Video },
                    { id: 'documents' as const, label: 'المستندات', count: filteredDocuments.length, icon: FileText },
                  ].map((tab) => {
                    const Icon = tab.icon;
                    const active = libraryView === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => {
                          setLibraryView(tab.id);
                          setSelectedGroup(null);
                        }}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-black border transition-all cursor-pointer ${
                          active
                            ? 'bg-royal-gold/20 text-royal-gold border-royal-gold/50 shadow-sm'
                            : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                        }`}
                      >
                        <Icon size={12} />
                        <span>{tab.label}</span>
                        <span className={`text-[10px] px-1.5 py-0.2 rounded-md ${active ? 'bg-royal-gold/25 text-royal-gold' : 'bg-white/10 text-slate-400'}`}>
                          {tab.count}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* TAB 1: FOLDERS */}
                {libraryView === 'folders' && (
                  selectedGroup ? (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2 px-1">
                        <button
                          type="button"
                          onClick={() => setSelectedGroup(null)}
                          className="inline-flex items-center gap-1 text-xs font-black text-royal-gold hover:underline cursor-pointer"
                        >
                          <ChevronRight size={14} />
                          <span>رجوع لجميع المجلدات</span>
                        </button>
                        <span className="text-[11px] font-black text-slate-300 truncate">
                          مجلد: {selectedGroup}
                        </span>
                      </div>
                      <div className="max-h-[240px] overflow-y-auto space-y-1.5 pr-1">
                        {(folderGroups.find((g) => g.name === selectedGroup)?.items || []).map((item) => {
                          const isDoc = item.kind === 'document';
                          const isVideo = !isDoc && (item.type.startsWith('video/') || item.kind === 'video');
                          const realIdx = isDoc ? -1 : tracks.findIndex((t) => t.id === item.id);
                          const isActive = !isDoc && realIdx === currentTrackIndex;
                          return (
                            <div
                              key={item.id}
                              onClick={() => {
                                if (isDoc) {
                                  handleOpenDocument(item);
                                } else if (isSelectMode) {
                                  toggleSelectTrack(item.id, { stopPropagation: () => {} } as any);
                                } else {
                                  playTrackById(item.id);
                                }
                              }}
                              className={`flex items-center justify-between gap-2 p-2.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                                isActive
                                  ? 'bg-royal-gold/15 border-royal-gold/40 text-royal-gold'
                                  : 'bg-white/5 border-white/5 text-slate-200 hover:bg-white/10'
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0 flex-1">
                                {isDoc ? (
                                  <FileText size={14} className="shrink-0 text-sky-400" />
                                ) : isVideo ? (
                                  <Video size={14} className="shrink-0 text-amber-400" />
                                ) : (
                                  <Music size={14} className="shrink-0 text-emerald-400" />
                                )}
                                <div className="min-w-0 flex-1">
                                  <p className="truncate leading-tight">{item.name}</p>
                                  <p className="text-[10px] text-slate-400 truncate mt-0.5">
                                    {item.size}
                                    {item.durationMs ? ` • ${formatDurationMs(item.durationMs)}` : ''}
                                    {item.artist ? ` • ${item.artist}` : ''}
                                  </p>
                                </div>
                              </div>
                              {isDoc ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-500/20 text-sky-300 border border-sky-500/30 text-[10px] font-black shrink-0">
                                  <ExternalLink size={11} />
                                  فتح
                                </span>
                              ) : (
                                <span className="text-[10px] font-black text-slate-400 shrink-0">
                                  {isActive && isPlaying ? 'يعمل الآن' : 'تشغيل'}
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[240px] overflow-y-auto pr-1">
                      {folderGroups.length === 0 ? (
                        <div className="col-span-full text-center py-6 text-xs text-slate-400 font-bold">
                          لا توجد مجلدات محملة بعد — اضغط "تحديث المكتبة المحلية" أو أضف ملفات.
                        </div>
                      ) : (
                        folderGroups.map((folder) => (
                          <button
                            key={folder.name}
                            type="button"
                            onClick={() => setSelectedGroup(folder.name)}
                            className="flex items-center justify-between gap-2.5 p-3 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 text-right transition-all cursor-pointer"
                          >
                            <div className="flex items-center gap-2.5 min-w-0 flex-1">
                              <div className="p-2 rounded-xl bg-amber-500/15 text-amber-300 shrink-0">
                                <Folder size={16} />
                              </div>
                              <div className="min-w-0 flex-1">
                                <p className="text-xs font-black text-white truncate">{folder.name}</p>
                                <p className="text-[10px] text-slate-400 font-bold mt-0.5 truncate">
                                  {folder.audioCount > 0 ? `${folder.audioCount} صوت` : ''}
                                  {folder.audioCount > 0 && (folder.videoCount > 0 || folder.docCount > 0) ? ' • ' : ''}
                                  {folder.videoCount > 0 ? `${folder.videoCount} فيديو` : ''}
                                  {folder.videoCount > 0 && folder.docCount > 0 ? ' • ' : ''}
                                  {folder.docCount > 0 ? `${folder.docCount} مستند` : ''}
                                </p>
                              </div>
                            </div>
                            <span className="text-[10px] font-black px-2 py-0.5 rounded-lg bg-white/10 text-slate-300 shrink-0">
                              {folder.items.length}
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  )
                )}

                {/* TAB 2: ALBUMS */}
                {libraryView === 'albums' && (
                  selectedGroup ? (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2 px-1">
                        <button
                          type="button"
                          onClick={() => setSelectedGroup(null)}
                          className="inline-flex items-center gap-1 text-xs font-black text-royal-gold hover:underline cursor-pointer"
                        >
                          <ChevronRight size={14} />
                          <span>رجوع لجميع الألبومات</span>
                        </button>
                        <span className="text-[11px] font-black text-slate-300 truncate">
                          ألبوم: {selectedGroup}
                        </span>
                      </div>
                      <div className="max-h-[240px] overflow-y-auto space-y-1.5 pr-1">
                        {(albumGroups.find((g) => g.name === selectedGroup)?.items || []).map((track) => {
                          const realIdx = tracks.findIndex((t) => t.id === track.id);
                          const isActive = realIdx === currentTrackIndex;
                          return (
                            <div
                              key={track.id}
                              onClick={() => playTrackById(track.id)}
                              className={`flex items-center justify-between gap-2 p-2.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                                isActive
                                  ? 'bg-royal-gold/15 border-royal-gold/40 text-royal-gold'
                                  : 'bg-white/5 border-white/5 text-slate-200 hover:bg-white/10'
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0 flex-1">
                                <Music size={13} className="shrink-0 text-emerald-400" />
                                <div className="min-w-0 flex-1">
                                  <p className="truncate">{track.name}</p>
                                  <p className="text-[10px] text-slate-400 truncate">
                                    {track.artist || 'غير معروف'}
                                    {track.durationMs ? ` • ${formatDurationMs(track.durationMs)}` : ''}
                                  </p>
                                </div>
                              </div>
                              <span className="text-[10px] font-black text-slate-400 shrink-0">
                                {isActive && isPlaying ? 'يعمل الآن' : 'تشغيل'}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[240px] overflow-y-auto pr-1">
                      {albumGroups.length === 0 ? (
                        <div className="col-span-full text-center py-6 text-xs text-slate-400 font-bold">
                          لا توجد ألبومات صوتية حالياً.
                        </div>
                      ) : (
                        albumGroups.map((alb) => (
                          <button
                            key={alb.name}
                            type="button"
                            onClick={() => setSelectedGroup(alb.name)}
                            className="flex items-center justify-between gap-2.5 p-3 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 text-right transition-all cursor-pointer"
                          >
                            <div className="flex items-center gap-2.5 min-w-0 flex-1">
                              <div className="p-2 rounded-xl bg-emerald-500/15 text-emerald-300 shrink-0">
                                <Disc3 size={16} />
                              </div>
                              <div className="min-w-0 flex-1">
                                <p className="text-xs font-black text-white truncate">{alb.name}</p>
                                <p className="text-[10px] text-slate-400 font-bold truncate mt-0.5">{alb.artist}</p>
                              </div>
                            </div>
                            <span className="text-[10px] font-black px-2 py-0.5 rounded-lg bg-white/10 text-slate-300 shrink-0">
                              {alb.items.length}
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  )
                )}

                {/* TAB 3 & 4: AUDIO / VIDEO LIST */}
                {(libraryView === 'audio' || libraryView === 'video') && (
                  <div className="max-h-[240px] overflow-y-auto space-y-1.5 scrollbar-thin scrollbar-thumb-white/10 pr-1">
                    {(libraryView === 'audio' ? filteredAudio : filteredVideo).length === 0 ? (
                      <div className="text-center py-6 text-xs text-slate-400 font-bold">
                        {libraryView === 'audio' ? 'لا توجد ملفات صوتية مطابقة.' : 'لا توجد مقاطع فيديو مطابقة.'}
                      </div>
                    ) : (
                      <AnimatePresence mode="popLayout">
                        {(libraryView === 'audio' ? filteredAudio : filteredVideo).map((track, idx) => {
                          const realIdx = tracks.findIndex((t) => t.id === track.id);
                          const isActive = realIdx === currentTrackIndex;
                          const isSelected = selectedIds.has(track.id);
                          const isVid = track.type.startsWith('video/') || track.kind === 'video';
                          return (
                            <motion.div
                              key={track.id}
                              initial={{ opacity: 0, y: 6 }}
                              animate={{ opacity: 1, y: 0 }}
                              exit={{ opacity: 0, x: -20 }}
                              onClick={() => {
                                if (isSelectMode) {
                                  toggleSelectTrack(track.id, { stopPropagation: () => {} } as any);
                                } else {
                                  playTrackById(track.id);
                                }
                              }}
                              className={`flex items-center justify-between p-2.5 rounded-2xl text-xs font-bold border transition-all cursor-pointer ${
                                isActive
                                  ? 'bg-royal-gold/15 border-royal-gold/35 text-royal-gold shadow-md'
                                  : isSelected
                                  ? 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                                  : 'bg-white/5 border-transparent text-gray-200 hover:bg-white/10'
                              }`}
                            >
                              <div className="flex items-center gap-2.5 text-right min-w-0 flex-1">
                                {isSelectMode && (
                                  <button
                                    type="button"
                                    onClick={(e) => toggleSelectTrack(track.id, e)}
                                    className="text-amber-400 hover:scale-110 transition-transform shrink-0"
                                  >
                                    {isSelected ? <CheckSquare size={14} /> : <Square size={14} className="text-gray-500" />}
                                  </button>
                                )}
                                <span className="text-[10px] text-gray-500 font-mono shrink-0">{idx + 1}</span>
                                {isVid ? (
                                  <Video size={13} className="shrink-0 text-amber-400" />
                                ) : (
                                  <Music size={13} className="shrink-0 text-emerald-400" />
                                )}
                                <div className="min-w-0 flex-1">
                                  <p className="truncate leading-tight">{track.name}</p>
                                  <p className="text-[10px] text-slate-400 truncate mt-0.5">
                                    {track.folder ? `${track.folder} • ` : ''}
                                    {track.size}
                                    {track.durationMs ? ` • ${formatDurationMs(track.durationMs)}` : ''}
                                  </p>
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={(e) => handleDeleteTrack(track.id, realIdx, e)}
                                className="p-1.5 hover:bg-red-500/10 text-gray-500 hover:text-red-400 rounded-lg transition-all shrink-0"
                                title="إزالة من القائمة"
                              >
                                <Trash2 size={12} />
                              </button>
                            </motion.div>
                          );
                        })}
                      </AnimatePresence>
                    )}
                  </div>
                )}

                {/* TAB 5: LOCAL DOCUMENTS (PDF, Word, Excel, PowerPoint, TXT, ZIP, EPUB) */}
                {libraryView === 'documents' && (
                  <div className="max-h-[240px] overflow-y-auto space-y-1.5 pr-1">
                    {filteredDocuments.length === 0 ? (
                      <div className="text-center py-6 text-xs text-slate-400 font-bold">
                        لا توجد مستندات محلية (PDF / Word / Excel / TXT) مطابقة حالياً.
                      </div>
                    ) : (
                      filteredDocuments.map((docItem) => (
                        <div
                          key={docItem.id}
                          onClick={() => handleOpenDocument(docItem)}
                          className="flex items-center justify-between gap-2.5 p-2.5 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-slate-200 transition-all cursor-pointer"
                        >
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            <div className="p-2 rounded-xl bg-sky-500/15 text-sky-300 shrink-0">
                              <FileText size={15} />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="truncate leading-tight">{docItem.name}</p>
                              <p className="text-[10px] text-slate-400 font-bold truncate mt-0.5">
                                {docItem.folder || 'المستندات'} • {docItem.size}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenDocument(docItem);
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-500/35 text-sky-200 text-[10px] font-black shrink-0 cursor-pointer"
                          >
                            <ExternalLink size={11} />
                            <span>فتح</span>
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <MediaPlayerSettingsModal
        isOpen={isSettingsModalOpen}
        onClose={() => setIsSettingsModalOpen(false)}
      />
    </div>
  );
};


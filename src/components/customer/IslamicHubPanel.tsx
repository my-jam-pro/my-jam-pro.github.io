import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignJustify,
  BookOpen,
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  ChevronRight,
  Copy,
  Download,
  List,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Square,
  Sun,
  Moon,
  Trash2,
  Volume2,
  Clock,
  ScrollText,
  Compass,
  Minus,
  Check,
} from 'lucide-react';
import {
  ADHKAR_LIST,
  ALL_SURAHS_META,
  AUTHENTIC_HADITHS,
  AuthenticHadith,
  QuranAyah,
  toArabicDigits,
} from '../../data/islamicContent';
import {
  islamicRemindersService,
  QURAN_RECITERS,
  QuranReaderPrefs,
  QuranReadingBookmark,
  VoiceDhikrSettings,
} from '../../services/islamicRemindersService';
import {
  calculatePrayerTimesForDate,
  PRAYER_CITY_PRESETS,
  PRAYER_LABELS_AR,
  PrayerNameKey,
  unifiedNotificationService,
} from '../../services/UnifiedNotificationService';
import {
  AVAILABLE_RINGTONES,
  notificationAudioEngine,
  REAL_HUMAN_ADHAN_URLS,
  RingtoneId,
} from '../../services/notificationAudioEngine';
import { globalAudioEngine } from '../../services/GlobalAudioEngine';

type IslamicSectionTab = 'quran' | 'hadith' | 'adhkar' | 'reminders_adhan';
type AdhkarSubTab = 'morning' | 'evening' | 'post_prayer' | 'sleep';

interface IslamicHubPanelProps {
  onOpenNotificationSettings?: () => void;
}

const ADHAN_TONES = AVAILABLE_RINGTONES.filter((r) =>
  ['adhan_yemeni', 'adhan_makkah', 'adhan_madinah', 'adhan_aqsa', 'adhan_fajr', 'adhan_short', 'silent'].includes(r.id)
);

function formatSeconds(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

const HADITH_CATEGORIES: Array<'الكل' | AuthenticHadith['category']> = [
  'الكل',
  'الأمانة والتجارة',
  'فضل القرآن',
  'الذكر والدعاء',
  'الأخلاق',
  'بر الوالدين',
  'الصبر والرزق',
];

export const IslamicHubPanel: React.FC<IslamicHubPanelProps> = ({ onOpenNotificationSettings }) => {
  const [activeTab, setActiveTab] = useState<IslamicSectionTab>('quran');

  // --- Quran Reader State ---
  const [selectedSurah, setSelectedSurah] = useState<number | null>(null);
  const [surahSearch, setSurahSearch] = useState('');
  const [ayahs, setAyahs] = useState<QuranAyah[]>([]);
  const [loadingSurah, setLoadingSurah] = useState(false);
  const [surahError, setSurahError] = useState<string | null>(null);
  const [surahSourceLabel, setSurahSourceLabel] = useState<string>('');
  const [bookmark, setBookmark] = useState<QuranReadingBookmark | null>(() =>
    islamicRemindersService.getReadingBookmark()
  );
  const [savedBookmarks, setSavedBookmarks] = useState<QuranReadingBookmark[]>(() =>
    islamicRemindersService.getSavedBookmarks()
  );
  const [completedSurahs, setCompletedSurahs] = useState<number[]>(() =>
    islamicRemindersService.getCompletedSurahs()
  );
  const [readerPrefs, setReaderPrefs] = useState<QuranReaderPrefs>(() =>
    islamicRemindersService.getReaderPrefs()
  );
  const [highlightAyah, setHighlightAyah] = useState<number | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Recitation Audio + Offline Downloads + Cross-Store Sync (routed via persistent GlobalAudioEngine)
  const [isPlayingRecitation, setIsPlayingRecitation] = useState(() => {
    const s = globalAudioEngine.getState();
    return s.sourceKind === 'quran' && s.isPlaying;
  });
  const [playingSurahNum, setPlayingSurahNum] = useState<number | null>(() => {
    const s = globalAudioEngine.getState();
    return s.sourceKind === 'quran' ? s.quranSurahNum : null;
  });
  const [playingIsOffline, setPlayingIsOffline] = useState(() => {
    const s = globalAudioEngine.getState();
    return s.sourceKind === 'quran' ? s.quranIsOffline : false;
  });
  const [audioCurrentTime, setAudioCurrentTime] = useState(() => {
    const s = globalAudioEngine.getState();
    return s.sourceKind === 'quran' ? s.currentTime : 0;
  });
  const [audioDuration, setAudioDuration] = useState(() => {
    const s = globalAudioEngine.getState();
    return s.sourceKind === 'quran' ? s.duration : 0;
  });
  const [selectedMushafAyah, setSelectedMushafAyah] = useState<QuranAyah | null>(null);

  const [cachedTextSurahs, setCachedTextSurahs] = useState<number[]>([]);
  const [cachedAudioSurahs, setCachedAudioSurahs] = useState<number[]>([]);
  const [fullQuranProgress, setFullQuranProgress] = useState<{ done: number; total: number } | null>(null);
  const [juzAmmaProgress, setJuzAmmaProgress] = useState<{ done: number; total: number } | null>(null);
  const [surahAudioDownloadPct, setSurahAudioDownloadPct] = useState<number | null>(null);
  const [isCloudSynced, setIsCloudSynced] = useState(() => islamicRemindersService.isCloudSynced());
  const [isPlayingAdhan, setIsPlayingAdhan] = useState(() => notificationAudioEngine.isAdhanPlaying());
  const [isAdhanOfflineCached, setIsAdhanOfflineCached] = useState(false);
  const [adhanOfflinePct, setAdhanOfflinePct] = useState<number | null>(null);

  // --- Hadith State ---
  const [hadithSearch, setHadithSearch] = useState('');
  const [hadithCategory, setHadithCategory] = useState<'الكل' | AuthenticHadith['category']>('الكل');
  const [hadithBookmarks, setHadithBookmarks] = useState<string[]>(() =>
    islamicRemindersService.getHadithBookmarks()
  );
  const [onlySavedHadiths, setOnlySavedHadiths] = useState(false);

  // --- Adhkar State ---
  const [adhkarSubTab, setAdhkarSubTab] = useState<AdhkarSubTab>(() => {
    const h = new Date().getHours();
    return h >= 4 && h < 15 ? 'morning' : 'evening';
  });
  const [adhkarCounts, setAdhkarCounts] = useState<Record<string, number>>(() => {
    try {
      const todayKey = new Date().toISOString().slice(0, 10);
      const raw = localStorage.getItem(`storepro_adhkar_counts_${todayKey}`);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });

  // --- Voice Dhikr Reminders & Yemen Adhan State ---
  const [voiceSettings, setVoiceSettings] = useState<VoiceDhikrSettings>(() =>
    islamicRemindersService.getVoiceDhikrSettings()
  );
  const [customPhraseText, setCustomPhraseText] = useState('');
  const [notifPrefs, setNotifPrefs] = useState(() => unifiedNotificationService.getPrefs());

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 3000);
  };

  const refreshOfflineInventory = async (reciter = readerPrefs.reciterId) => {
    try {
      const [txtNums, audNums] = await Promise.all([
        islamicRemindersService.getOfflineCachedSurahNumbers(),
        islamicRemindersService.getCachedAudioSurahNumbers(reciter),
      ]);
      setCachedTextSurahs(txtNums);
      setCachedAudioSurahs(audNums);
    } catch {}
  };

  useEffect(() => {
    refreshOfflineInventory(readerPrefs.reciterId);
  }, [readerPrefs.reciterId]);

  useEffect(() => {
    const tone = (notifPrefs.prayer.adhanTone || 'adhan_yemeni') as RingtoneId;
    notificationAudioEngine.isAdhanCachedOffline(tone).then(setIsAdhanOfflineCached).catch(() => {});
  }, [notifPrefs.prayer.adhanTone]);

  useEffect(() => {
    const unsubIslamic = islamicRemindersService.subscribe(() => {
      setBookmark(islamicRemindersService.getReadingBookmark());
      setSavedBookmarks(islamicRemindersService.getSavedBookmarks());
      setCompletedSurahs(islamicRemindersService.getCompletedSurahs());
      const nextPrefs = islamicRemindersService.getReaderPrefs();
      setReaderPrefs(nextPrefs);
      setHadithBookmarks(islamicRemindersService.getHadithBookmarks());
      setVoiceSettings(islamicRemindersService.getVoiceDhikrSettings());
      setIsCloudSynced(islamicRemindersService.isCloudSynced());
      refreshOfflineInventory(nextPrefs.reciterId);
    });
    const unsubAudio = globalAudioEngine.subscribe((audioState) => {
      if (audioState.sourceKind === 'quran' && audioState.hasMedia) {
        setIsPlayingRecitation(audioState.isPlaying);
        setPlayingSurahNum(audioState.quranSurahNum);
        setPlayingIsOffline(audioState.quranIsOffline);
        setAudioCurrentTime(audioState.currentTime || 0);
        setAudioDuration(audioState.duration || 0);
      } else {
        setIsPlayingRecitation(false);
        setPlayingSurahNum(null);
      }
    });
    const onNotifPrefs = () => setNotifPrefs(unifiedNotificationService.getPrefs());
    const onAdhanPlayback = () => setIsPlayingAdhan(notificationAudioEngine.isAdhanPlaying());
    window.addEventListener('jam-notification-prefs-updated', onNotifPrefs);
    window.addEventListener('jam-audio-playback-changed', onAdhanPlayback);
    return () => {
      unsubIslamic();
      unsubAudio();
      window.removeEventListener('jam-notification-prefs-updated', onNotifPrefs);
      window.removeEventListener('jam-audio-playback-changed', onAdhanPlayback);
      // Intentionally DO NOT pause globalAudioEngine on unmount so Quran continues playing when user chooses to continue across pages
    };
  }, []);

  // Load selected Surah
  const openSurah = async (surahNumber: number, scrollToAyah?: number) => {
    setSelectedSurah(surahNumber);
    setLoadingSurah(true);
    setSurahError(null);
    setHighlightAyah(scrollToAyah || null);
    try {
      const res = await islamicRemindersService.loadSurahAyahs(surahNumber);
      setAyahs(res.ayahs);
      setSurahSourceLabel(
        res.source === 'verified_api'
          ? 'النص العثماني الموثق — تم الحفظ للقراءة دون نت'
          : res.source === 'cache'
          ? 'النص العثماني الموثق (محفوظ دون نت)'
          : 'النص العثماني الموثق (نسخة مدمجة دون نت)'
      );
      if (scrollToAyah) {
        window.setTimeout(() => {
          const el = document.getElementById(`ayah-row-${surahNumber}-${scrollToAyah}`);
          if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 180);
      }
    } catch (err: any) {
      setAyahs([]);
      setSurahError(err?.message || 'تعذر تحميل السورة، يرجى التحقق من اتصال الإنترنت.');
    } finally {
      setLoadingSurah(false);
    }
  };

  const handleSetReadingMark = (surahNum: number, ayah: QuranAyah) => {
    islamicRemindersService.setReadingBookmark(surahNum, ayah.numberInSurah, ayah.text);
    setHighlightAyah(ayah.numberInSurah);
    const meta = islamicRemindersService.getSurahMeta(surahNum);
    showToast(`تم حفظ علامة الوقف: سورة ${meta.name} — الآية ${toArabicDigits(ayah.numberInSurah)}`);
  };

  const handleToggleRecitation = async (surahNum: number) => {
    const currentAudio = globalAudioEngine.getState();
    if (
      currentAudio.sourceKind === 'quran' &&
      currentAudio.hasMedia &&
      currentAudio.quranSurahNum === surahNum
    ) {
      if (currentAudio.isPlaying) {
        globalAudioEngine.pause();
      } else {
        await globalAudioEngine.play();
      }
      return;
    }

    const playable = await islamicRemindersService.getPlayableSurahAudioUrl(
      surahNum,
      readerPrefs.reciterId
    );
    const meta = islamicRemindersService.getSurahMeta(surahNum);
    const reciterInfo = QURAN_RECITERS.find((r) => r.id === readerPrefs.reciterId);
    const started = await globalAudioEngine.playExternalUrl({
      url: playable.url,
      title: `سورة ${meta.name}`,
      artist: reciterInfo ? `القرآن الكريم • ${reciterInfo.nameAr}` : 'القرآن الكريم',
      sourceKind: 'quran',
      quranSurahNum: surahNum,
      isOffline: playable.offline,
    });
    if (!started) {
      showToast('تعذر تشغيل التلاوة — نزّل السورة مرة واحدة بالإنترنت للاستماع أوفلاين.');
    }
  };

  const handleDownloadCurrentSurahAudio = async (surahNum: number) => {
    setSurahAudioDownloadPct(1);
    const res = await islamicRemindersService.downloadSurahAudioOffline(
      surahNum,
      readerPrefs.reciterId,
      (pct) => setSurahAudioDownloadPct(pct)
    );
    setSurahAudioDownloadPct(null);
    if (res.ok) {
      await refreshOfflineInventory(readerPrefs.reciterId);
      showToast('تم حفظ تلاوة السورة في الجهاز — يمكنك سماعها الآن بدون إنترنت!');
    } else {
      showToast(res.error || 'تعذر تنزيل السورة حالياً، يرجى التأكد من الاتصال بالإنترنت.');
    }
  };

  const handleDownloadFullQuranText = async () => {
    if (fullQuranProgress) return;
    setFullQuranProgress({ done: cachedTextSurahs.length, total: 114 });
    const res = await islamicRemindersService.downloadFullQuranTextOffline((done, total) => {
      setFullQuranProgress({ done, total });
    });
    setFullQuranProgress(null);
    await refreshOfflineInventory(readerPrefs.reciterId);
    showToast(
      res.failed === 0
        ? 'تم حفظ المصحف الشريف كاملاً (114 سورة) للقراءة بدون إنترنت!'
        : `تم حفظ ${toArabicDigits(res.downloaded)} سورة للقراءة بدون إنترنت.`
    );
  };

  const handleDownloadJuzAmmaAudio = async () => {
    if (juzAmmaProgress) return;
    setJuzAmmaProgress({ done: 0, total: 38 });
    const res = await islamicRemindersService.downloadJuzAmmaAudioOffline(
      readerPrefs.reciterId,
      (done, total) => setJuzAmmaProgress({ done, total })
    );
    setJuzAmmaProgress(null);
    await refreshOfflineInventory(readerPrefs.reciterId);
    showToast(`تم تنزيل ${toArabicDigits(res.done)} سورة صوتياً للاستماع بدون إنترنت!`);
  };

  const filteredSurahs = useMemo(() => {
    const q = surahSearch.trim().toLowerCase();
    if (!q) return ALL_SURAHS_META;
    return ALL_SURAHS_META.filter(
      (s) =>
        s.name.includes(q) ||
        s.englishName.toLowerCase().includes(q) ||
        String(s.number) === q
    );
  }, [surahSearch]);

  const filteredHadiths = useMemo(() => {
    const q = hadithSearch.trim();
    return AUTHENTIC_HADITHS.filter((h) => {
      if (onlySavedHadiths && !hadithBookmarks.includes(h.id)) return false;
      if (hadithCategory !== 'الكل' && h.category !== hadithCategory) return false;
      if (!q) return true;
      return h.title.includes(q) || h.text.includes(q) || h.narrator.includes(q) || h.source.includes(q);
    });
  }, [hadithSearch, hadithCategory, onlySavedHadiths, hadithBookmarks]);

  const visibleAdhkar = useMemo(
    () => ADHKAR_LIST.filter((d) => d.category === adhkarSubTab),
    [adhkarSubTab]
  );

  const persistAdhkarCounts = (next: Record<string, number>) => {
    setAdhkarCounts(next);
    try {
      const todayKey = new Date().toISOString().slice(0, 10);
      localStorage.setItem(`storepro_adhkar_counts_${todayKey}`, JSON.stringify(next));
    } catch {}
  };

  const handleTapDhikr = (id: string, target: number) => {
    const current = adhkarCounts[id] || 0;
    if (current >= target) return;
    const nextVal = current + 1;
    persistAdhkarCounts({ ...adhkarCounts, [id]: nextVal });
    try {
      if (navigator.vibrate) navigator.vibrate(nextVal === target ? [45, 35, 45] : 18);
    } catch {}
  };

  const handleResetAdhkarTab = () => {
    const next = { ...adhkarCounts };
    visibleAdhkar.forEach((d) => {
      delete next[d.id];
    });
    persistAdhkarCounts(next);
    showToast('تم تصفير عدّاد الأذكار لهذا القسم');
  };

  const prayerTimes = useMemo(
    () =>
      calculatePrayerTimesForDate(
        new Date(),
        notifPrefs.prayer.cityId,
        notifPrefs.prayer.minuteOffset
      ),
    [notifPrefs.prayer.cityId, notifPrefs.prayer.minuteOffset]
  );

  const yemenCities = useMemo(
    () => PRAYER_CITY_PRESETS.filter((c) => c.region === 'yemen'),
    []
  );
  const arabCities = useMemo(
    () => PRAYER_CITY_PRESETS.filter((c) => c.region === 'arab'),
    []
  );

  const currentSurahMeta = selectedSurah
    ? islamicRemindersService.getSurahMeta(selectedSurah)
    : null;

  const khatmahPct = Math.round((completedSurahs.length / 114) * 100);

  return (
    <div dir="rtl" className="space-y-4 pb-24">
      {/* Floating confirmation toast */}
      {toastMsg && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 bg-emerald-600 text-white px-4 py-2.5 rounded-2xl shadow-2xl border border-emerald-400/40 text-xs font-bold flex items-center gap-2 max-w-[92vw]">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Header Banner */}
      <div className="rounded-3xl bg-gradient-to-br from-[#0d2420] via-[#0b1929] to-[#0f172a] border border-emerald-500/25 p-5 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center text-emerald-300 shrink-0">
              <BookOpen className="w-6 h-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-black text-white">القرآن الكريم والأذكار والأذان</h2>
                {isCloudSynced && (
                  <span className="text-[10px] font-bold text-emerald-300 bg-emerald-500/15 border border-emerald-400/35 px-2.5 py-0.5 rounded-full flex items-center gap-1">
                    <RefreshCw className="w-3 h-3" />
                    <span>متزامن عبر جميع متاجرك المرتبطة</span>
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-300 mt-0.5">
                مصحف القراءة الذاتية والاستماع أوفلاين • الأحاديث الصحيحة • أذكار الصباح والمساء • أذان بصوت إنسان حقيقي
              </p>
            </div>
          </div>

          {bookmark && (
            <button
              type="button"
              onClick={() => {
                setActiveTab('quran');
                openSurah(bookmark.surahNumber, bookmark.ayahNumber);
              }}
              className="min-h-[44px] px-4 py-2 rounded-2xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-amber-200 text-xs font-bold flex items-center gap-2 transition active:scale-95"
            >
              <BookmarkCheck className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                متابعة القراءة: سورة {bookmark.surahName} — آية {toArabicDigits(bookmark.ayahNumber)}
              </span>
            </button>
          )}
        </div>

        {/* Section Tabs */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-4">
          {[
            { id: 'quran' as IslamicSectionTab, label: 'المصحف الشريف', icon: BookOpen },
            { id: 'hadith' as IslamicSectionTab, label: 'الأحاديث الصحيحة', icon: ScrollText },
            { id: 'adhkar' as IslamicSectionTab, label: 'أذكار الصباح والمساء', icon: Sun },
            { id: 'reminders_adhan' as IslamicSectionTab, label: 'التذكيرات والأذان', icon: Volume2 },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[44px] px-3 py-2.5 rounded-2xl text-xs font-bold flex items-center justify-center gap-2 border transition active:scale-95 ${
                  active
                    ? 'bg-emerald-500 text-slate-950 border-emerald-400 shadow-lg shadow-emerald-500/20'
                    : 'bg-slate-900/70 text-slate-200 border-slate-700/70 hover:border-emerald-500/40'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ================================================================= */}
      {/* TAB 1: HOLY QURAN READER (المصحف الشريف مع علامة الوقف)            */}
      {/* ================================================================= */}
      {activeTab === 'quran' && (
        <div className="space-y-4">
          {selectedSurah === null ? (
            <>
              {/* Resume Reading + Khatmah Progress Card */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="rounded-2xl bg-slate-900/90 border border-amber-500/30 p-4 flex flex-col justify-between gap-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-bold text-amber-300">علامة الوقف (أين وصلت في القراءة)</p>
                      {bookmark ? (
                        <>
                          <h3 className="text-base font-black text-white mt-1">
                            سورة {bookmark.surahName} — الآية {toArabicDigits(bookmark.ayahNumber)}
                          </h3>
                          <p className="text-xs text-slate-300 mt-1 line-clamp-2 leading-relaxed">
                            «{bookmark.ayahTextPreview}»
                          </p>
                        </>
                      ) : (
                        <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
                          لم تضع علامة وقف بعد. افتح أي سورة واضغط على أي آية لحفظ موضع قراءتك والعودة إليه فوراً.
                        </p>
                      )}
                    </div>
                    <Bookmark className="w-6 h-6 text-amber-400 shrink-0" />
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      bookmark
                        ? openSurah(bookmark.surahNumber, bookmark.ayahNumber)
                        : openSurah(1, 1)
                    }
                    className="min-h-[44px] w-full rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs transition active:scale-95"
                  >
                    {bookmark ? 'إكمال القراءة من علامة الوقف' : 'ابدأ القراءة من سورة الفاتحة'}
                  </button>
                </div>

                <div className="rounded-2xl bg-slate-900/90 border border-emerald-500/25 p-4 flex flex-col justify-between gap-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-[11px] font-bold text-emerald-300">متابعة الختمة القرآنية</p>
                      <h3 className="text-base font-black text-white mt-1">
                        {toArabicDigits(completedSurahs.length)} من {toArabicDigits(114)} سورة مكتملة
                      </h3>
                    </div>
                    <span className="text-xl font-black text-emerald-400">{toArabicDigits(khatmahPct)}%</span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-l from-emerald-400 to-teal-500 transition-all duration-500"
                      style={{ width: `${khatmahPct}%` }}
                    />
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handleDownloadFullQuranText}
                      disabled={Boolean(fullQuranProgress)}
                      className="flex-1 min-h-[42px] px-3 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 text-emerald-200 text-[11px] font-black flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-60"
                    >
                      <Download className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {fullQuranProgress
                          ? `جاري حفظ المصحف (${toArabicDigits(fullQuranProgress.done)}/${toArabicDigits(fullQuranProgress.total)})`
                          : cachedTextSurahs.length >= 114
                          ? 'المصحف كاملاً جاهز للقراءة أوفلاين ✓'
                          : `تحميل المصحف كاملاً للقراءة أوفلاين (${toArabicDigits(cachedTextSurahs.length)}/١١٤)`}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={handleDownloadJuzAmmaAudio}
                      disabled={Boolean(juzAmmaProgress)}
                      className="min-h-[42px] px-3 py-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/40 text-cyan-200 text-[11px] font-black flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-60"
                    >
                      <Volume2 className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {juzAmmaProgress
                          ? `تحميل الصوت (${toArabicDigits(juzAmmaProgress.done)}/${toArabicDigits(juzAmmaProgress.total)})`
                          : `تحميل جزء عمّ صوتياً أوفلاين (${toArabicDigits(cachedAudioSurahs.length)})`}
                      </span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Saved Extra Bookmarks */}
              {savedBookmarks.length > 0 && (
                <div className="rounded-2xl bg-slate-900/80 border border-slate-800 p-4">
                  <p className="text-xs font-bold text-slate-200 mb-2.5">الآيات المحفوظة في المفضلة</p>
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {savedBookmarks.slice(0, 8).map((b) => (
                      <button
                        key={`${b.surahNumber}-${b.ayahNumber}`}
                        type="button"
                        onClick={() => openSurah(b.surahNumber, b.ayahNumber)}
                        className="shrink-0 min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-800/90 hover:bg-slate-800 border border-slate-700 text-right transition"
                      >
                        <div className="text-xs font-bold text-amber-300">
                          سورة {b.surahName} ({toArabicDigits(b.ayahNumber)})
                        </div>
                        <div className="text-[10px] text-slate-400 max-w-[180px] truncate mt-0.5">
                          {b.ayahTextPreview}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Search Surahs */}
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={surahSearch}
                  onChange={(e) => setSurahSearch(e.target.value)}
                  placeholder="ابحث باسم السورة أو رقمها (مثلاً: الكهف، يس، البقرة، 18)..."
                  className="w-full min-h-[48px] pr-10 pl-4 rounded-2xl bg-slate-900 border border-slate-700/80 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-emerald-400"
                />
              </div>

              {/* All 114 Surahs Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {filteredSurahs.map((surah) => {
                  const isMarked = bookmark?.surahNumber === surah.number;
                  const isDone = completedSurahs.includes(surah.number);
                  const cachedText =
                    cachedTextSurahs.includes(surah.number) ||
                    islamicRemindersService.isSurahCachedOffline(surah.number);
                  const cachedAudio = cachedAudioSurahs.includes(surah.number);
                  return (
                    <button
                      key={surah.number}
                      type="button"
                      onClick={() => openSurah(surah.number, isMarked ? bookmark?.ayahNumber : undefined)}
                      className={`min-h-[64px] p-3.5 rounded-2xl border text-right flex items-center justify-between gap-3 transition active:scale-[0.98] ${
                        isMarked
                          ? 'bg-amber-500/10 border-amber-400/50'
                          : isDone
                          ? 'bg-emerald-950/35 border-emerald-500/35'
                          : 'bg-slate-900/85 border-slate-800 hover:border-emerald-500/40'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center text-xs font-black text-emerald-300 shrink-0">
                          {toArabicDigits(surah.number)}
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-black text-white flex items-center gap-1.5">
                            <span>سورة {surah.name}</span>
                            {isMarked && <BookmarkCheck className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                            {isDone && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                          </div>
                          <div className="text-[11px] text-slate-400 mt-0.5">
                            {surah.revelationType} • {toArabicDigits(surah.ayahCount)} آية • الجزء {toArabicDigits(surah.juzStart)}
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <span className="text-[10px] font-bold text-slate-400">
                          {cachedText ? 'نص أوفلاين ✓' : 'فتح'}
                        </span>
                        {cachedAudio && (
                          <span className="text-[9px] font-bold text-cyan-300">صوت أوفلاين ✓</span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            /* Surah Mushaf Reader View */
            <div className="space-y-3">
              {/* Reader Toolbar */}
              <div className="rounded-2xl bg-slate-900/95 border border-slate-700/80 p-3.5 flex flex-wrap items-center justify-between gap-3 sticky top-2 z-20 shadow-xl">
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedSurah(null);
                    }}
                    className="min-h-[44px] min-w-[44px] px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold flex items-center gap-1.5"
                  >
                    <ChevronRight className="w-4 h-4" />
                    <span>الفهرس</span>
                  </button>
                  <div>
                    <h3 className="text-sm font-black text-white">
                      سورة {currentSurahMeta?.name}
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      {currentSurahMeta?.revelationType} • {toArabicDigits(currentSurahMeta?.ayahCount || 0)} آية
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {/* Play / Pause Recitation */}
                  <button
                    type="button"
                    onClick={() => handleToggleRecitation(selectedSurah)}
                    className="min-h-[44px] px-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 transition"
                  >
                    {isPlayingRecitation && playingSurahNum === selectedSurah ? (
                      <>
                        <Pause className="w-4 h-4" />
                        <span>إيقاف التلاوة</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-4 h-4" />
                        <span>استماع</span>
                      </>
                    )}
                  </button>

                  {/* Download Surah Audio for Offline Listening */}
                  <button
                    type="button"
                    onClick={() => handleDownloadCurrentSurahAudio(selectedSurah)}
                    disabled={surahAudioDownloadPct !== null}
                    className={`min-h-[44px] px-3 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                      cachedAudioSurahs.includes(selectedSurah)
                        ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
                        : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                    }`}
                  >
                    {cachedAudioSurahs.includes(selectedSurah) ? (
                      <CheckCircle2 className="w-4 h-4" />
                    ) : (
                      <Download className="w-4 h-4" />
                    )}
                    <span>
                      {surahAudioDownloadPct !== null
                        ? `${surahAudioDownloadPct}%`
                        : cachedAudioSurahs.includes(selectedSurah)
                        ? 'صوت أوفلاين ✓'
                        : 'تحميل صوت أوفلاين'}
                    </span>
                  </button>

                  {/* Continuous Mushaf Self-Reading vs Verse-by-Verse Toggle */}
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedMushafAyah(null);
                      islamicRemindersService.saveReaderPrefs({
                        readingMode:
                          readerPrefs.readingMode === 'mushaf_page'
                            ? 'verse_by_verse'
                            : 'mushaf_page',
                      });
                    }}
                    className="min-h-[44px] px-3 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-xs font-bold text-amber-200 flex items-center gap-1.5 cursor-pointer"
                  >
                    {readerPrefs.readingMode === 'mushaf_page' ? (
                      <>
                        <List className="w-4 h-4" />
                        <span>وضع آية بآية</span>
                      </>
                    ) : (
                      <>
                        <AlignJustify className="w-4 h-4" />
                        <span>صفحة المصحف</span>
                      </>
                    )}
                  </button>

                  {/* Font Size Controls */}
                  <div className="flex items-center bg-slate-800 rounded-xl border border-slate-700">
                    <button
                      type="button"
                      aria-label="تصغير الخط"
                      onClick={() =>
                        islamicRemindersService.saveReaderPrefs({
                          fontSize: Math.max(18, readerPrefs.fontSize - 2),
                        })
                      }
                      className="min-h-[44px] min-w-[40px] flex items-center justify-center text-slate-200 hover:text-white"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="text-[11px] font-bold text-slate-300 px-1.5">
                      {toArabicDigits(readerPrefs.fontSize)}
                    </span>
                    <button
                      type="button"
                      aria-label="تكبير الخط"
                      onClick={() =>
                        islamicRemindersService.saveReaderPrefs({
                          fontSize: Math.min(34, readerPrefs.fontSize + 2),
                        })
                      }
                      className="min-h-[44px] min-w-[40px] flex items-center justify-center text-slate-200 hover:text-white"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Mushaf Paper Theme Toggle */}
                  <button
                    type="button"
                    onClick={() =>
                      islamicRemindersService.saveReaderPrefs({
                        theme: readerPrefs.theme === 'mushaf_dark' ? 'mushaf_cream' : 'mushaf_dark',
                      })
                    }
                    className="min-h-[44px] px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-slate-200 flex items-center gap-1.5"
                  >
                    {readerPrefs.theme === 'mushaf_dark' ? (
                      <>
                        <Sun className="w-4 h-4 text-amber-300" />
                        <span>ورقي</span>
                      </>
                    ) : (
                      <>
                        <Moon className="w-4 h-4 text-sky-300" />
                        <span>ليلي</span>
                      </>
                    )}
                  </button>

                  {/* Mark Surah Complete */}
                  <button
                    type="button"
                    onClick={() => {
                      islamicRemindersService.toggleSurahCompleted(selectedSurah);
                      showToast(
                        completedSurahs.includes(selectedSurah)
                          ? 'تم إلغاء تحديد إتمام السورة'
                          : `تم تسجيل إتمام سورة ${currentSurahMeta?.name} في الختمة`
                      );
                    }}
                    className={`min-h-[44px] px-3 rounded-xl border text-xs font-bold flex items-center gap-1.5 ${
                      completedSurahs.includes(selectedSurah)
                        ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                        : 'bg-slate-800 border-slate-700 text-slate-200'
                    }`}
                  >
                    <Check className="w-4 h-4" />
                    <span>{completedSurahs.includes(selectedSurah) ? 'مكتملة' : 'تحديد كمكتملة'}</span>
                  </button>
                </div>

                {/* Live Seekable Audio Bar when playing or loaded */}
                {playingSurahNum === selectedSurah && audioDuration > 0 && (
                  <div className="w-full pt-2 mt-1 border-t border-slate-800 flex items-center gap-3">
                    <span className="text-[11px] font-mono text-emerald-300 tabular-nums">
                      {formatSeconds(audioCurrentTime)}
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={Math.floor(audioDuration)}
                      value={Math.floor(audioCurrentTime)}
                      onChange={(e) => {
                        const sec = Number(e.target.value);
                        globalAudioEngine.seek(sec);
                        setAudioCurrentTime(sec);
                      }}
                      className="flex-1 accent-emerald-400 cursor-pointer"
                    />
                    <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                      {formatSeconds(audioDuration)}
                    </span>
                    <span className="text-[10px] font-bold text-cyan-300 shrink-0">
                      {playingIsOffline ? 'تشغيل أوفلاين ✓' : 'بث + حفظ تلقائي'}
                    </span>
                  </div>
                )}
              </div>

              {/* Reciter Selector & Verification Notice */}
              <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-slate-400">
                <span>{surahSourceLabel || 'اضغط على أي آية لوضع علامة الوقف (أين وصلت في القراءة)'}</span>
                <select
                  value={readerPrefs.reciterId}
                  onChange={(e) => {
                    if (globalAudioEngine.getState().sourceKind === 'quran') {
                      globalAudioEngine.stopAndClose();
                    }
                    setIsPlayingRecitation(false);
                    setPlayingSurahNum(null);
                    islamicRemindersService.saveReaderPrefs({
                      reciterId: e.target.value as QuranReaderPrefs['reciterId'],
                    });
                  }}
                  className="min-h-[38px] px-3 rounded-xl bg-slate-900 border border-slate-700 text-slate-200 text-xs"
                >
                  {QURAN_RECITERS.map((r) => (
                    <option key={r.id} value={r.id}>
                      القارئ: {r.nameAr}
                    </option>
                  ))}
                </select>
              </div>

              {/* Mushaf Surface */}
              <div
                className={`rounded-3xl border p-5 sm:p-7 shadow-2xl transition-colors ${
                  readerPrefs.theme === 'mushaf_cream'
                    ? 'bg-[#fbf6e9] border-[#e2d5b5] text-[#1f1a11]'
                    : 'bg-[#0b1322] border-emerald-500/20 text-[#f4f1e6]'
                }`}
              >
                {/* Decorative Surah Header */}
                <div
                  className={`text-center pb-5 mb-5 border-b ${
                    readerPrefs.theme === 'mushaf_cream' ? 'border-[#dfd0ad]' : 'border-slate-800'
                  }`}
                >
                  <h2
                    className={`text-2xl font-black ${
                      readerPrefs.theme === 'mushaf_cream' ? 'text-[#1b4332]' : 'text-amber-300'
                    }`}
                  >
                    سورة {currentSurahMeta?.name}
                  </h2>
                  {selectedSurah !== 1 && selectedSurah !== 9 && (
                    <p
                      className={`mt-3 text-xl font-bold ${
                        readerPrefs.theme === 'mushaf_cream' ? 'text-[#2c2416]' : 'text-emerald-200'
                      }`}
                    >
                      بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ
                    </p>
                  )}
                </div>

                {loadingSurah ? (
                  <div className="py-16 text-center space-y-3">
                    <div className="w-10 h-10 border-4 border-emerald-400 border-t-transparent rounded-full animate-spin mx-auto" />
                    <p className="text-sm font-bold opacity-80">جاري تحميل النص العثماني الموثق...</p>
                  </div>
                ) : surahError ? (
                  <div className="py-12 text-center space-y-3">
                    <p className="text-sm font-bold text-rose-400">{surahError}</p>
                    <button
                      type="button"
                      onClick={() => openSurah(selectedSurah)}
                      className="min-h-[44px] px-5 rounded-xl bg-emerald-500 text-slate-950 font-bold text-xs"
                    >
                      إعادة المحاولة
                    </button>
                  </div>
                ) : readerPrefs.readingMode === 'mushaf_page' ? (
                  <div className="space-y-4">
                    {/* Selected Ayah Quick Action Bar in Mushaf Self-Reading Mode */}
                    {selectedMushafAyah && (
                      <div
                        className={`p-3 rounded-2xl border flex flex-wrap items-center justify-between gap-2 ${
                          readerPrefs.theme === 'mushaf_cream'
                            ? 'bg-[#f4e7c3] border-[#c89f3c] text-[#1f1a11]'
                            : 'bg-amber-500/15 border-amber-400/45 text-amber-100'
                        }`}
                      >
                        <span className="text-xs font-black">
                          الآية المحددة: ﴿{toArabicDigits(selectedMushafAyah.numberInSurah)}﴾
                        </span>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleSetReadingMark(selectedSurah, selectedMushafAyah)}
                            className="min-h-[36px] px-3 rounded-xl bg-amber-500 text-slate-950 text-xs font-black flex items-center gap-1"
                          >
                            <BookmarkCheck className="w-3.5 h-3.5" />
                            <span>ضع علامة الوقف هنا</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              islamicRemindersService.toggleSavedBookmark(
                                selectedSurah,
                                selectedMushafAyah.numberInSurah,
                                selectedMushafAyah.text
                              );
                              showToast('تم تحديث الآيات المفضلة');
                            }}
                            className="min-h-[36px] px-3 rounded-xl bg-emerald-600 text-white text-xs font-bold flex items-center gap-1"
                          >
                            <Bookmark className="w-3.5 h-3.5" />
                            <span>مفضلة</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(
                                `${selectedMushafAyah.text} [سورة ${currentSurahMeta?.name}: ${selectedMushafAyah.numberInSurah}]`
                              );
                              showToast('تم نسخ الآية الكريمة');
                            }}
                            className="min-h-[36px] px-3 rounded-xl bg-slate-800 text-white text-xs font-bold flex items-center gap-1"
                          >
                            <Copy className="w-3.5 h-3.5" />
                            <span>نسخ</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Continuous Authentic Mushaf Text for Comfortable Self-Reading */}
                    <div
                      style={{ fontSize: `${readerPrefs.fontSize}px`, lineHeight: 2.35 }}
                      className="font-serif text-justify leading-loose select-text px-1 sm:px-3"
                    >
                      {ayahs.map((ayah) => {
                        const isCurrentMark =
                          bookmark?.surahNumber === selectedSurah &&
                          bookmark?.ayahNumber === ayah.numberInSurah;
                        const isSelected =
                          selectedMushafAyah?.numberInSurah === ayah.numberInSurah ||
                          highlightAyah === ayah.numberInSurah;

                        return (
                          <span
                            key={ayah.numberInSurah}
                            id={`ayah-row-${selectedSurah}-${ayah.numberInSurah}`}
                            onClick={() => setSelectedMushafAyah(ayah)}
                            className={`cursor-pointer rounded-lg px-1 transition ${
                              isCurrentMark || isSelected
                                ? readerPrefs.theme === 'mushaf_cream'
                                  ? 'bg-[#f1dfaa]'
                                  : 'bg-amber-500/25'
                                : readerPrefs.theme === 'mushaf_cream'
                                ? 'hover:bg-[#f4ebd0]'
                                : 'hover:bg-emerald-500/15'
                            }`}
                          >
                            {ayah.text}{' '}
                            <span
                              className={`inline-flex items-center justify-center px-1.5 py-0.5 mx-0.5 rounded-full text-[0.62em] font-sans font-black align-middle ${
                                isCurrentMark
                                  ? 'bg-amber-500 text-slate-950'
                                  : readerPrefs.theme === 'mushaf_cream'
                                  ? 'bg-[#e7d7ae] text-[#1b4332]'
                                  : 'bg-emerald-500/20 text-emerald-300'
                              }`}
                            >
                              ﴿{toArabicDigits(ayah.numberInSurah)}﴾
                            </span>{' '}
                          </span>
                        );
                      })}
                    </div>
                    <p className="text-[11px] opacity-65 text-center pt-2">
                      اضغط على أي آية أثناء القراءة لحفظ علامة الوقف (تتزامن تلقائياً عبر جميع متاجرك المرتبطة)
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {ayahs.map((ayah) => {
                      const isCurrentMark =
                        bookmark?.surahNumber === selectedSurah &&
                        bookmark?.ayahNumber === ayah.numberInSurah;
                      const isFavorited = savedBookmarks.some(
                        (b) =>
                          b.surahNumber === selectedSurah && b.ayahNumber === ayah.numberInSurah
                      );
                      const isHighlighted = highlightAyah === ayah.numberInSurah;

                      return (
                        <div
                          key={ayah.numberInSurah}
                          id={`ayah-row-${selectedSurah}-${ayah.numberInSurah}`}
                          className={`rounded-2xl p-3.5 sm:p-4 border transition ${
                            isCurrentMark || isHighlighted
                              ? readerPrefs.theme === 'mushaf_cream'
                                ? 'bg-[#f4e7c3] border-[#c89f3c]'
                                : 'bg-amber-500/12 border-amber-400/50'
                              : readerPrefs.theme === 'mushaf_cream'
                              ? 'bg-[#fffdf7] border-[#ece2c8] hover:border-[#d3bf8e]'
                              : 'bg-slate-900/55 border-slate-800/80 hover:border-emerald-500/35'
                          }`}
                        >
                          <p
                            style={{ fontSize: `${readerPrefs.fontSize}px`, lineHeight: 2.1 }}
                            className="font-serif text-right select-text"
                          >
                            {ayah.text}{' '}
                            <span
                              className={`inline-flex items-center justify-center px-2 py-0.5 mx-1 rounded-full text-sm font-sans font-bold ${
                                readerPrefs.theme === 'mushaf_cream'
                                  ? 'bg-[#e7d7ae] text-[#1b4332]'
                                  : 'bg-emerald-500/15 text-emerald-300'
                              }`}
                            >
                              ﴿{toArabicDigits(ayah.numberInSurah)}﴾
                            </span>
                          </p>

                          <div className="flex flex-wrap items-center justify-end gap-2 mt-2.5 pt-2 border-t border-current/10">
                            <button
                              type="button"
                              onClick={() => handleSetReadingMark(selectedSurah, ayah)}
                              className={`min-h-[38px] px-3 rounded-xl text-[11px] font-bold flex items-center gap-1.5 transition ${
                                isCurrentMark
                                  ? 'bg-amber-500 text-slate-950'
                                  : readerPrefs.theme === 'mushaf_cream'
                                  ? 'bg-[#ece1c5] text-[#3a2e16] hover:bg-[#e1d1aa]'
                                  : 'bg-slate-800 text-amber-300 hover:bg-slate-700'
                              }`}
                            >
                              <BookmarkCheck className="w-3.5 h-3.5" />
                              <span>{isCurrentMark ? 'علامة الوقف الحالية' : 'ضع علامة الوقف هنا'}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                islamicRemindersService.toggleSavedBookmark(
                                  selectedSurah,
                                  ayah.numberInSurah,
                                  ayah.text
                                );
                                showToast(
                                  isFavorited ? 'تمت الإزالة من الآيات المحفوظة' : 'تم حفظ الآية في المفضلة'
                                );
                              }}
                              className={`min-h-[38px] px-3 rounded-xl text-[11px] font-bold flex items-center gap-1.5 transition ${
                                isFavorited
                                  ? 'bg-emerald-500 text-slate-950'
                                  : readerPrefs.theme === 'mushaf_cream'
                                  ? 'bg-[#ece1c5] text-[#2c2416]'
                                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                              }`}
                            >
                              <Bookmark className="w-3.5 h-3.5" />
                              <span>{isFavorited ? 'محفوظة' : 'مفضلة'}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard?.writeText(
                                  `${ayah.text} [سورة ${currentSurahMeta?.name}: ${ayah.numberInSurah}]`
                                );
                                showToast('تم نسخ الآية الكريمة');
                              }}
                              className={`min-h-[38px] px-2.5 rounded-xl text-[11px] font-bold flex items-center gap-1 ${
                                readerPrefs.theme === 'mushaf_cream'
                                  ? 'bg-[#ece1c5] text-[#2c2416]'
                                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                              }`}
                            >
                              <Copy className="w-3.5 h-3.5" />
                              <span>نسخ</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Next / Previous Surah Footer */}
                <div className="flex items-center justify-between gap-3 mt-6 pt-5 border-t border-current/15">
                  <button
                    type="button"
                    disabled={selectedSurah <= 1}
                    onClick={() => openSurah(selectedSurah - 1)}
                    className="min-h-[44px] px-4 rounded-xl bg-emerald-600/20 border border-emerald-500/40 text-xs font-bold disabled:opacity-35"
                  >
                    السورة السابقة
                  </button>
                  <button
                    type="button"
                    disabled={selectedSurah >= 114}
                    onClick={() => openSurah(selectedSurah + 1)}
                    className="min-h-[44px] px-4 rounded-xl bg-emerald-600 text-white text-xs font-bold disabled:opacity-35"
                  >
                    السورة التالية
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: AUTHENTIC HADITHS (الأحاديث النبوية الصحيحة)                */}
      {/* ================================================================= */}
      {activeTab === 'hadith' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={hadithSearch}
                onChange={(e) => setHadithSearch(e.target.value)}
                placeholder="ابحث في الأحاديث الصحيحة أو الراوي أو المصدر..."
                className="w-full min-h-[46px] pr-10 pl-4 rounded-2xl bg-slate-900 border border-slate-700/80 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-emerald-400"
              />
            </div>
            <button
              type="button"
              onClick={() => setOnlySavedHadiths((v) => !v)}
              className={`min-h-[46px] px-4 rounded-2xl border text-xs font-bold flex items-center justify-center gap-2 transition ${
                onlySavedHadiths
                  ? 'bg-amber-500 text-slate-950 border-amber-400'
                  : 'bg-slate-900 text-slate-200 border-slate-700'
              }`}
            >
              <BookmarkCheck className="w-4 h-4" />
              <span>المحفوظة ({toArabicDigits(hadithBookmarks.length)})</span>
            </button>
          </div>

          <div className="flex gap-2 overflow-x-auto pb-1">
            {HADITH_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setHadithCategory(cat)}
                className={`shrink-0 min-h-[40px] px-3.5 rounded-xl text-xs font-bold border transition ${
                  hadithCategory === cat
                    ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                    : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-600'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="space-y-3">
            {filteredHadiths.map((hadith) => {
              const saved = hadithBookmarks.includes(hadith.id);
              return (
                <div
                  key={hadith.id}
                  className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4 sm:p-5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="text-[11px] font-bold text-emerald-400">{hadith.category}</span>
                      <h3 className="text-base font-black text-white mt-0.5">{hadith.title}</h3>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          islamicRemindersService.toggleHadithBookmark(hadith.id);
                          showToast(saved ? 'تمت الإزالة من المفضلة' : 'تم حفظ الحديث في المفضلة');
                        }}
                        className={`min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center border ${
                          saved
                            ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                            : 'bg-slate-800 border-slate-700 text-slate-300'
                        }`}
                      >
                        <Bookmark className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(
                            `${hadith.text}\nالراوي: ${hadith.narrator}\nالمصدر: ${hadith.source}`
                          );
                          showToast('تم نسخ الحديث الشريف');
                        }}
                        className="min-h-[40px] min-w-[40px] rounded-xl bg-slate-800 border border-slate-700 text-slate-300 flex items-center justify-center"
                      >
                        <Copy className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <p className="text-base leading-loose text-amber-50 font-serif bg-slate-950/60 border border-slate-800/80 rounded-2xl p-4">
                    «{hadith.text}»
                  </p>

                  <div className="text-xs text-slate-300 space-y-1">
                    <div>
                      <span className="text-slate-400">الراوي: </span>
                      <span className="font-bold text-white">{hadith.narrator}</span>
                      <span className="mx-2 text-slate-600">•</span>
                      <span className="text-slate-400">المصدر: </span>
                      <span className="font-bold text-emerald-300">{hadith.source}</span>
                    </div>
                    <p className="text-[11px] text-slate-400 pt-1">الفائدة: {hadith.benefit}</p>
                  </div>
                </div>
              );
            })}

            {filteredHadiths.length === 0 && (
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-8 text-center text-sm text-slate-400">
                لا توجد أحاديث مطابقة لخيارات البحث الحالية.
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 3: MORNING / EVENING / POST-PRAYER / SLEEP ADHKAR             */}
      {/* ================================================================= */}
      {activeTab === 'adhkar' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 flex-1">
              {[
                { id: 'morning' as AdhkarSubTab, label: 'أذكار الصباح', icon: Sun },
                { id: 'evening' as AdhkarSubTab, label: 'أذكار المساء', icon: Moon },
                { id: 'post_prayer' as AdhkarSubTab, label: 'بعد الصلاة', icon: Sparkles },
                { id: 'sleep' as AdhkarSubTab, label: 'أذكار النوم', icon: Clock },
              ].map((t) => {
                const Icon = t.icon;
                const active = adhkarSubTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setAdhkarSubTab(t.id)}
                    className={`min-h-[44px] px-3 rounded-2xl text-xs font-bold border flex items-center justify-center gap-1.5 transition ${
                      active
                        ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                        : 'bg-slate-900 text-slate-200 border-slate-800'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={handleResetAdhkarTab}
              className="min-h-[44px] px-3.5 rounded-2xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-slate-200 flex items-center gap-1.5"
            >
              <RotateCcw className="w-4 h-4" />
              <span>تصفير</span>
            </button>
          </div>

          <div className="space-y-3">
            {visibleAdhkar.map((item) => {
              const count = adhkarCounts[item.id] || 0;
              const done = count >= item.repeat;
              const pct = Math.min(100, Math.round((count / item.repeat) * 100));

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleTapDhikr(item.id, item.repeat)}
                  className={`w-full text-right rounded-2xl border p-4 sm:p-5 transition active:scale-[0.99] space-y-3 ${
                    done
                      ? 'bg-emerald-950/35 border-emerald-500/50'
                      : 'bg-slate-900/90 border-slate-800 hover:border-emerald-500/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-black text-amber-300">{item.title}</h3>
                    <span
                      className={`px-3 py-1 rounded-xl text-xs font-black ${
                        done
                          ? 'bg-emerald-500 text-slate-950'
                          : 'bg-slate-800 text-white border border-slate-700'
                      }`}
                    >
                      {done
                        ? 'تم بحمد الله ✓'
                        : `${toArabicDigits(count)} / ${toArabicDigits(item.repeat)}`}
                    </span>
                  </div>

                  <p className="text-base leading-loose text-white font-serif">{item.text}</p>

                  <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-emerald-400 transition-all duration-200"
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                    <span>{item.virtue}</span>
                    <span className="text-emerald-400 font-bold">{item.source}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 4: VOICE DHIKR REMINDERS + YEMEN 22 GOVERNORATES ADHAN        */}
      {/* ================================================================= */}
      {activeTab === 'reminders_adhan' && (
        <div className="space-y-4">
          {/* Voice Dhikr Reminders Card */}
          <div className="rounded-3xl bg-slate-900/95 border border-teal-500/30 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-black text-white flex items-center gap-2">
                  <Volume2 className="w-5 h-5 text-teal-400" />
                  <span>التذكيرات الصوتية الدورية للأذكار</span>
                </h3>
                <p className="text-xs text-slate-300 mt-1">
                  نطق صوتي هادئ دوري مثل «أستغفر الله العظيم» و«لا حول ولا قوة إلا بالله» لتعطير يومك بذكر الله.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  islamicRemindersService.saveVoiceDhikrSettings({
                    enabled: !voiceSettings.enabled,
                  })
                }
                className={`min-h-[44px] px-5 rounded-2xl text-xs font-black transition ${
                  voiceSettings.enabled
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-slate-800 text-slate-300 border border-slate-700'
                }`}
              >
                {voiceSettings.enabled ? 'التذكير الصوتي مفعّل' : 'التذكير الصوتي متوقف'}
              </button>
            </div>

            {/* Interval + Voice/Chime Toggles + Quiet Hours */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-2xl bg-slate-950/70 border border-slate-800 p-3.5 space-y-2">
                <label className="text-xs font-bold text-slate-300 block">التكرار التلقائي</label>
                <select
                  value={voiceSettings.intervalMinutes}
                  onChange={(e) =>
                    islamicRemindersService.saveVoiceDhikrSettings({
                      intervalMinutes: Number(e.target.value) as VoiceDhikrSettings['intervalMinutes'],
                    })
                  }
                  className="w-full min-h-[44px] px-3 rounded-xl bg-slate-900 border border-slate-700 text-xs font-bold text-white"
                >
                  <option value={15}>كل 15 دقيقة</option>
                  <option value={30}>كل 30 دقيقة</option>
                  <option value={60}>كل ساعة</option>
                  <option value={120}>كل ساعتين</option>
                </select>
              </div>

              <div className="rounded-2xl bg-slate-950/70 border border-slate-800 p-3.5 space-y-2">
                <span className="text-xs font-bold text-slate-300 block">أسلوب التذكير الصوتي</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      islamicRemindersService.saveVoiceDhikrSettings({
                        voiceEnabled: !voiceSettings.voiceEnabled,
                      })
                    }
                    className={`flex-1 min-h-[44px] rounded-xl text-xs font-bold border ${
                      voiceSettings.voiceEnabled
                        ? 'bg-teal-500/20 border-teal-400/50 text-teal-200'
                        : 'bg-slate-900 border-slate-700 text-slate-400'
                    }`}
                  >
                    نطق صوتي
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      islamicRemindersService.saveVoiceDhikrSettings({
                        chimeEnabled: !voiceSettings.chimeEnabled,
                      })
                    }
                    className={`flex-1 min-h-[44px] rounded-xl text-xs font-bold border ${
                      voiceSettings.chimeEnabled
                        ? 'bg-teal-500/20 border-teal-400/50 text-teal-200'
                        : 'bg-slate-900 border-slate-700 text-slate-400'
                    }`}
                  >
                    نغمة هادئة
                  </button>
                </div>
              </div>

              <div className="rounded-2xl bg-slate-950/70 border border-slate-800 p-3.5 space-y-2">
                <span className="text-xs font-bold text-slate-300 block">ساعات الهدوء الليلية</span>
                <div className="flex items-center gap-2 text-xs text-slate-200">
                  <span>من</span>
                  <input
                    type="number"
                    min={0}
                    max={23}
                    value={voiceSettings.quietStartHour}
                    onChange={(e) =>
                      islamicRemindersService.saveVoiceDhikrSettings({
                        quietStartHour: Math.max(0, Math.min(23, Number(e.target.value) || 0)),
                      })
                    }
                    className="w-16 min-h-[40px] text-center rounded-xl bg-slate-900 border border-slate-700 text-white font-bold"
                  />
                  <span>إلى</span>
                  <input
                    type="number"
                    min={0}
                    max={23}
                    value={voiceSettings.quietEndHour}
                    onChange={(e) =>
                      islamicRemindersService.saveVoiceDhikrSettings({
                        quietEndHour: Math.max(0, Math.min(23, Number(e.target.value) || 0)),
                      })
                    }
                    className="w-16 min-h-[40px] text-center rounded-xl bg-slate-900 border border-slate-700 text-white font-bold"
                  />
                </div>
              </div>
            </div>

            {/* Active Voice Dhikr Phrases */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-200">عبارات التذكير الصوتي المجدول</span>
                <span className="text-[11px] font-bold text-slate-400">
                  يعمل التذكير الصوتي تلقائياً حسب الفاصل الزمني المحدد
                </span>
              </div>

              <div className="space-y-2">
                {voiceSettings.phrases.map((phrase) => (
                  <div
                    key={phrase.id}
                    className="rounded-2xl bg-slate-950/75 border border-slate-800 p-3 flex flex-wrap items-center justify-between gap-2"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        const updated = voiceSettings.phrases.map((p) =>
                          p.id === phrase.id ? { ...p, enabled: !p.enabled } : p
                        );
                        islamicRemindersService.saveVoiceDhikrSettings({ phrases: updated });
                      }}
                      className="flex items-center gap-2.5 text-right flex-1 min-w-[200px] min-h-[40px]"
                    >
                      <span
                        className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                          phrase.enabled
                            ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                            : 'bg-slate-900 border-slate-600'
                        }`}
                      >
                        {phrase.enabled && <Check className="w-3.5 h-3.5" />}
                      </span>
                      <span className={`text-xs font-bold ${phrase.enabled ? 'text-white' : 'text-slate-500 line-through'}`}>
                        {phrase.text}
                      </span>
                    </button>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => islamicRemindersService.playDhikrAudioOnly(phrase.text)}
                        className="min-h-[38px] px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-teal-300 text-[11px] font-bold flex items-center gap-1"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>سماع</span>
                      </button>
                      {phrase.id.startsWith('vd_custom_') && (
                        <button
                          type="button"
                          onClick={() => islamicRemindersService.removeVoiceDhikr(phrase.id)}
                          className="min-h-[38px] min-w-[38px] rounded-xl bg-rose-500/15 text-rose-300 flex items-center justify-center"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* Add Custom Dhikr Phrase */}
              <div className="flex gap-2 pt-1">
                <input
                  type="text"
                  value={customPhraseText}
                  onChange={(e) => setCustomPhraseText(e.target.value)}
                  placeholder="أضف ذكراً مخصصاً للتذكير الصوتي (مثلاً: اللهم بارك لنا في رزقنا)..."
                  className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white placeholder:text-slate-500"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!customPhraseText.trim()) return;
                    islamicRemindersService.addCustomVoiceDhikr(customPhraseText);
                    setCustomPhraseText('');
                    showToast('تمت إضافة الذكر الصوتي بنجاح');
                  }}
                  className="min-h-[44px] px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black flex items-center gap-1.5 shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  <span>إضافة</span>
                </button>
              </div>
            </div>
          </div>

          {/* Yemen 22 Governorates Adhan & Prayer Timing Card */}
          <div className="rounded-3xl bg-slate-900/95 border border-emerald-500/30 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-black text-white flex items-center gap-2">
                  <Compass className="w-5 h-5 text-emerald-400" />
                  <span>مواقيت الصلاة والأذان — المحافظات اليمنية</span>
                </h3>
                <p className="text-xs text-slate-300 mt-1">
                  دقيق ومضبوط حسب إحداثيات جميع المحافظات اليمنية (22 محافظة) مع اختيار نغمة الأذان وتجربتها مباشرة.
                </p>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {isPlayingAdhan ? (
                  <button
                    type="button"
                    onClick={() => notificationAudioEngine.stopCurrentAudio()}
                    className="min-h-[44px] px-4 rounded-2xl bg-rose-500 hover:bg-rose-400 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
                  >
                    <Square className="w-3.5 h-3.5" />
                    <span>إيقاف الأذان</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => unifiedNotificationService.previewAdhan()}
                    className="min-h-[44px] px-4 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black flex items-center gap-1.5 cursor-pointer"
                  >
                    <Volume2 className="w-4 h-4" />
                    <span>تشغيل الأذان الحقيقي</span>
                  </button>
                )}

                {REAL_HUMAN_ADHAN_URLS[(notifPrefs.prayer.adhanTone || 'adhan_yemeni') as RingtoneId] && (
                  <button
                    type="button"
                    onClick={async () => {
                      const tone = (notifPrefs.prayer.adhanTone || 'adhan_yemeni') as RingtoneId;
                      setAdhanOfflinePct(1);
                      const res = await notificationAudioEngine.downloadAdhanForOffline(tone, (pct) =>
                        setAdhanOfflinePct(pct)
                      );
                      setAdhanOfflinePct(null);
                      if (res.ok) {
                        setIsAdhanOfflineCached(true);
                        showToast('تم حفظ صوت الأذان الحقيقي للعمل بدون إنترنت!');
                      } else {
                        showToast(res.error || 'تعذر حفظ الأذان حالياً.');
                      }
                    }}
                    disabled={adhanOfflinePct !== null}
                    className={`min-h-[44px] px-3.5 rounded-2xl border text-xs font-black flex items-center gap-1.5 cursor-pointer ${
                      isAdhanOfflineCached
                        ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                        : 'bg-cyan-500/15 hover:bg-cyan-500/25 border-cyan-400/40 text-cyan-200'
                    }`}
                  >
                    {isAdhanOfflineCached ? (
                      <CheckCircle2 className="w-4 h-4" />
                    ) : (
                      <Download className="w-4 h-4" />
                    )}
                    <span>
                      {adhanOfflinePct !== null
                        ? `جاري الحفظ ${adhanOfflinePct}%`
                        : isAdhanOfflineCached
                        ? 'محفوظ أوفلاين ✓'
                        : 'حفظ الأذان أوفلاين'}
                    </span>
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-300">المحافظة اليمنية / المدينة</label>
                <select
                  value={notifPrefs.prayer.cityId}
                  onChange={(e) => {
                    unifiedNotificationService.updatePrayerConfig({ cityId: e.target.value });
                    showToast('تم ضبط توقيت الأذان حسب المحافظة المختارة');
                  }}
                  className="w-full min-h-[46px] px-3.5 rounded-xl bg-slate-950 border border-slate-700 text-xs font-bold text-white"
                >
                  <optgroup label="المحافظات اليمنية (22 محافظة)">
                    {yemenCities.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nameAr}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="مدن عربية إضافية">
                    {arabCities.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nameAr}
                      </option>
                    ))}
                  </optgroup>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-300">نغمة الأذان المختارة</label>
                <select
                  value={notifPrefs.prayer.adhanTone || 'adhan_yemeni'}
                  onChange={(e) =>
                    unifiedNotificationService.updatePrayerConfig({
                      adhanTone: e.target.value as RingtoneId,
                    })
                  }
                  className="w-full min-h-[46px] px-3.5 rounded-xl bg-slate-950 border border-slate-700 text-xs font-bold text-white"
                >
                  {ADHAN_TONES.map((tone) => (
                    <option key={tone.id} value={tone.id}>
                      {tone.arabicName}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Today's 5 Prayers Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {(['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as PrayerNameKey[]).map((key) => {
                const enabled = notifPrefs.prayer.prayers[key];
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() =>
                      unifiedNotificationService.updatePrayerConfig({
                        prayers: {
                          ...notifPrefs.prayer.prayers,
                          [key]: !enabled,
                        },
                      })
                    }
                    className={`min-h-[76px] p-3 rounded-2xl border text-center transition ${
                      enabled
                        ? 'bg-emerald-500/12 border-emerald-400/45 text-white'
                        : 'bg-slate-950/70 border-slate-800 text-slate-500'
                    }`}
                  >
                    <div className="text-xs font-bold">{PRAYER_LABELS_AR[key]}</div>
                    <div className="text-lg font-black text-amber-300 mt-1 font-mono">
                      {prayerTimes[key]}
                    </div>
                    <div className="text-[10px] mt-0.5">{enabled ? 'الأذان مفعّل' : 'موقوف'}</div>
                  </button>
                );
              })}
            </div>

            {onOpenNotificationSettings && (
              <button
                type="button"
                onClick={onOpenNotificationSettings}
                className="min-h-[44px] w-full rounded-2xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-slate-200 transition"
              >
                فتح إعدادات جميع الإشعارات وتخصيص نغمات كل قسم داخل التطبيق
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

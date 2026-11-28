import React, { useCallback, useEffect, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Bell,
  Bookmark,
  BookOpen,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Download,
  Edit3,
  ExternalLink,
  EyeOff,
  FileText,
  FileUp,
  Film,
  Image as ImageIcon,
  Languages,
  ListPlus,
  Lock,
  Megaphone,
  Mic,
  MicOff,
  MonitorOff,
  Music2,
  Palette,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Save,
  Search,
  Send,
  Sliders,
  Smartphone,
  Sparkles,
  Square,
  Star,
  Trash2,
  Tv2,
  Unlock,
  Upload,
  VolumeX,
  Wand2,
  X,
} from 'lucide-react';
import { api } from '@/src/services/api';
import { useWorshipStore } from '@/src/stores/useWorshipStore';
import { SlideCanvas } from '@/src/components/SlideCanvas';
import { DEFAULT_TYPOGRAPHY, generateSlidesFromLyrics } from '@/src/utils/dynamicLyrics';
import { BIBLE_BOOKS } from '@/src/utils/bibleEngine';
import { formatBytes } from '@/src/lib/utils';
import { Button } from '@/src/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, Slider, Switch } from '@/src/components/ui/controls';
import { Input, Textarea } from '@/src/components/ui/input';
import type {
  BibleBookmark,
  BibleImportValidationReport,
  BibleVerse,
  BibleVersion,
  LyricsDisplayMode,
  MediaCategory,
  MediaItem,
  PlaylistItem,
  RemoteDevice,
  SlideTransition,
  Song,
  TypographyConfig,
  VoiceSearchResult,
  WorshipService,
} from '@/src/types';

type ResourceTab = 'songs' | 'bible' | 'media' | 'themes' | 'ai' | 'stage_remote';
type AiQuickTool = 'sermon' | 'backdrop' | 'announcement';

const SONG_CATEGORIES = ['Semua', 'Pujian & Penyembahan', 'Penyembahan', 'Pujian Pembuka', 'Hymn', 'Sekolah Minggu'];
const MEDIA_CATEGORIES: Array<'Semua' | MediaCategory> = [
  'Semua',
  'Worship Backgrounds',
  'Videos',
  'Audio',
  'Generated AI Media',
  'Imported Media',
];

const THEME_PRESETS: Array<{ name: string; desc: string; patch: Partial<TypographyConfig> }> = [
  {
    name: 'Sanctuary Classic',
    desc: 'Single line besar, tengah, kontras tinggi',
    patch: {
      ...DEFAULT_TYPOGRAPHY,
      displayMode: 'single_line',
      fontFamily: 'Plus Jakarta Sans',
      maxFontSize: 108,
      textAlign: 'center',
      verticalAlign: 'middle',
      backgroundOverlayOpacity: 0.42,
      textShadow: true,
      textOutline: true,
    },
  },
  {
    name: 'Double Line / Bilingual',
    desc: '2 baris ideal untuk lirik ID + EN',
    patch: {
      ...DEFAULT_TYPOGRAPHY,
      displayMode: 'double_line',
      fontFamily: 'Plus Jakarta Sans',
      maxFontSize: 82,
      textAlign: 'center',
      verticalAlign: 'middle',
      backgroundOverlayOpacity: 0.48,
      textShadow: true,
      textOutline: true,
    },
  },
  {
    name: 'Lower-Third Livestream',
    desc: 'Teks di bagian bawah untuk kamera gereja',
    patch: {
      ...DEFAULT_TYPOGRAPHY,
      displayMode: 'double_line',
      fontFamily: 'DM Sans',
      maxFontSize: 64,
      textAlign: 'center',
      verticalAlign: 'bottom',
      safeAreaPaddingPct: 6,
      backgroundOverlayOpacity: 0.25,
      textShadow: true,
      textOutline: true,
    },
  },
  {
    name: 'Ayat Emas (Klasik)',
    desc: 'Teks emas lembut & rata tengah untuk Alkitab',
    patch: {
      ...DEFAULT_TYPOGRAPHY,
      displayMode: 'paragraph',
      fontFamily: 'Georgia',
      maxFontSize: 74,
      textColor: '#FEF3C7',
      textAlign: 'center',
      verticalAlign: 'middle',
      backgroundOverlayOpacity: 0.52,
      textShadow: true,
      textOutline: false,
    },
  },
];

export function EasyWorshipConsole() {
  const {
    editorState,
    setEditorState,
    previewState,
    setPreviewState,
    sendPlaylistItemToPreview,
    liveState,
    takePreviewToLive,
    sendItemDirectlyToLive,
    nextScheduleItemToLive,
    prevScheduleItemToLive,
    updateLive,
    nextLiveSlide,
    prevLiveSlide,
    stageState,
    updateStage,
    playlist,
    setPlaylistAndSync,
    addToPlaylist,
    settings,
    fadeOutLiveAudio,
    notify,
  } = useWorshipStore();

  const getSectionLabelColor = (sectionType?: string) => {
    switch (sectionType) {
      case 'chorus':
        return 'text-emerald-600 dark:text-emerald-400';
      case 'bridge':
        return 'text-amber-600 dark:text-amber-400';
      case 'pre-chorus':
        return 'text-violet-600 dark:text-violet-400';
      case 'scripture':
        return 'text-cyan-600 dark:text-cyan-400';
      case 'announcement':
      case 'sermon':
        return 'text-rose-600 dark:text-rose-400';
      default:
        return 'text-sky-600 dark:text-sky-400';
    }
  };

  const [activeTab, setActiveTab] = useState<ResourceTab>('songs');
  const [inlineEditMode, setInlineEditMode] = useState(false);

  // EasyWorship Live Alert Lower-Third Bar
  const [alertBarOpen, setAlertBarOpen] = useState(false);
  const [alertDraft, setAlertDraft] = useState(liveState.alertMessage || '');

  // Schedule & Planner State
  const [services, setServices] = useState<WorshipService[]>([]);
  const [selectedServiceId, setSelectedServiceId] = useState('');
  const [quickItemModalOpen, setQuickItemModalOpen] = useState(false);
  const [quickItemForm, setQuickItemForm] = useState({
    type: 'announcement' as 'announcement' | 'sermon' | 'countdown',
    title: 'Warta Jemaat Minggu Ini',
    content: 'Doa Malam Rabu pukul 19.00 WIB\nIbadah Pemuda Sabtu pukul 17.00 WIB',
  });
  const [aiLiturgyOpen, setAiLiturgyOpen] = useState(false);
  const [aiLiturgyTopic, setAiLiturgyTopic] = useState('Pengharapan di Tengah Badai');
  const [aiLiturgyTitle, setAiLiturgyTitle] = useState('Ibadah Raya Minggu');
  const [aiLiturgyBusy, setAiLiturgyBusy] = useState(false);

  // Songs State
  const [songs, setSongs] = useState<Song[]>([]);
  const [songQuery, setSongQuery] = useState('');
  const [songCategory, setSongCategory] = useState('Semua');
  const [selectedSong, setSelectedSong] = useState<Song | null>(null);
  const [songModalOpen, setSongModalOpen] = useState(false);
  const [songForm, setSongForm] = useState({
    id: '',
    title: '',
    artist: '',
    category: 'Pujian & Penyembahan',
    theme: '',
    notes: '',
    rawLyrics: '',
  });
  const [aiSongTip, setAiSongTip] = useState<string | null>(null);
  const [aiSongBusy, setAiSongBusy] = useState(false);

  // Bible & Voice State
  const [versions, setVersions] = useState<BibleVersion[]>([]);
  const [selectedVersionId, setSelectedVersionId] = useState('tb-id');
  const [selectedBook, setSelectedBook] = useState('Yohanes');
  const [selectedChapter, setSelectedChapter] = useState(3);
  const [verses, setVerses] = useState<BibleVerse[]>([]);
  const [bibleLoading, setBibleLoading] = useState(false);
  const [syncingBook, setSyncingBook] = useState(false);
  const [bibleSearchQuery, setBibleSearchQuery] = useState('');
  const [bibleSearchResults, setBibleSearchResults] = useState<BibleVerse[] | null>(null);
  const [aiBibleSummary, setAiBibleSummary] = useState<string | null>(null);
  const [aiBibleBusy, setAiBibleBusy] = useState(false);
  const [compareVerses, setCompareVerses] = useState<Array<BibleVerse & { versionName: string }>>([]);
  const [bookmarks, setBookmarks] = useState<BibleBookmark[]>([]);
  const [voiceResult, setVoiceResult] = useState<VoiceSearchResult | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [bibleImportOpen, setBibleImportOpen] = useState(false);
  const [importFilename, setImportFilename] = useState('');
  const [importContent, setImportContent] = useState('');
  const [importReport, setImportReport] = useState<BibleImportValidationReport | null>(null);
  const [importMeta, setImportMeta] = useState({
    code: '',
    name: '',
    language: 'Indonesia',
    copyright: '',
    sourceInfo: '',
  });
  const recognitionRef = useRef<{ stop?: () => void } | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);

  // Media Library & Quick Deck Player
  const [mediaItems, setMediaItems] = useState<MediaItem[]>([]);
  const [mediaCat, setMediaCat] = useState<'Semua' | MediaCategory>('Semua');
  const [mediaQuery, setMediaQuery] = useState('');
  const [selectedAvMedia, setSelectedAvMedia] = useState<MediaItem | null>(null);
  const [uploadingMedia, setUploadingMedia] = useState(false);

  // Free Google AI Quick Dock State (gemini-4-hydrogen)
  const [aiTool, setAiTool] = useState<AiQuickTool>('sermon');
  const [aiBusy, setAiBusy] = useState(false);
  const [sermonTitle, setSermonTitle] = useState('Kasih yang Memulihkan');
  const [sermonNotes, setSermonNotes] = useState(
    'Poin 1: Kasih Tuhan tidak pernah berubah walau keadaan berubah (Yohanes 3:16).\nPoin 2: Tuhan adalah gembala yang menuntun ke air yang tenang (Mazmur 23:1-3).\nAplikasi: Mari melangkah dalam iman dan pengharapan minggu ini.'
  );
  const [sermonResult, setSermonResult] = useState<Awaited<ReturnType<typeof api.buildSermonSlides>> | null>(null);
  const [backdropPrompt, setBackdropPrompt] = useState('Cahaya keemasan lembut menembus langit biru malam yang tenang');
  const [backdropMood, setBackdropMood] = useState<'worship' | 'praise' | 'scripture' | 'sermon' | 'communion'>('worship');
  const [backdropResult, setBackdropResult] = useState<Awaited<ReturnType<typeof api.generateFreeBackdrop>> | null>(null);
  const [annRawText, setAnnRawText] = useState(
    'Warta Jemaat:\n1. Ibadah Doa Malam hari Rabu pukul 19.00 WIB di Ruang Utama.\n2. Persekutuan Pemuda hari Sabtu pukul 17.00 WIB.\n3. Bagi jemaat yang membawa kendaraan mohon parkir rapi di area belakang.'
  );
  const [annResult, setAnnResult] = useState<Awaited<ReturnType<typeof api.buildAnnouncementSlides>> | null>(null);

  // Stage & Remote LAN State
  const [stageMsgDraft, setStageMsgDraft] = useState(stageState.stageMessage || '');
  const [remoteInfo, setRemoteInfo] = useState<{ pairingCode: string; lanIps: string[]; port: number }>({
    pairingCode: '------',
    lanIps: ['127.0.0.1'],
    port: 3000,
  });
  const [remoteDevices, setRemoteDevices] = useState<RemoteDevice[]>([]);

  const loadSongs = useCallback(async () => {
    try {
      const list = await api.getSongs(songQuery, songCategory);
      setSongs(list);
      setSelectedSong((prev) => list.find((s) => s.id === prev?.id) ?? list[0] ?? null);
    } catch {
      // ignore transient
    }
  }, [songCategory, songQuery]);

  const loadMedia = useCallback(async () => {
    try {
      const list = await api.getMedia(mediaCat === 'Semua' ? '' : mediaCat, mediaQuery, 'newest');
      setMediaItems(list);
    } catch {
      // ignore
    }
  }, [mediaCat, mediaQuery]);

  const loadInitialData = useCallback(async () => {
    try {
      const [srvs, vers, bms, rInfo, rDevs] = await Promise.all([
        api.getServices(),
        api.getBibleVersions(),
        api.getBibleBookmarks(),
        api.getRemoteInfo(),
        api.getRemoteDevices(),
      ]);
      setServices(srvs);
      if (srvs.length > 0) setSelectedServiceId((prev) => prev || srvs[0].id);
      setVersions(vers);
      const defVer = vers.find((v) => v.isDefault) ?? vers[0];
      if (defVer) setSelectedVersionId(defVer.id);
      setBookmarks(bms);
      setRemoteInfo({ pairingCode: rInfo.pairingCode, lanIps: rInfo.lanIps, port: rInfo.port });
      setRemoteDevices(rDevs);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void loadInitialData();
  }, [loadInitialData]);

  useEffect(() => {
    const t = window.setTimeout(() => void loadSongs(), 150);
    return () => window.clearTimeout(t);
  }, [loadSongs]);

  useEffect(() => {
    const t = window.setTimeout(() => void loadMedia(), 150);
    return () => window.clearTimeout(t);
  }, [loadMedia]);

  useEffect(() => {
    let active = true;
    setBibleLoading(true);
    api
      .getBibleVerses(selectedVersionId, selectedBook, selectedChapter)
      .then((rows) => {
        if (active) setVerses(rows);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setBibleLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedVersionId, selectedBook, selectedChapter]);

  // --- Core EasyWorship Helpers ---
  // Strip per-slide backgroundUrl so item-level background changes always take effect cleanly
  const songToPlaylistItem = (song: Song): PlaylistItem => {
    const baseSlides =
      song.slides?.length > 0
        ? song.slides.map((s) => ({ ...s, backgroundUrl: undefined, backgroundType: undefined }))
        : generateSlidesFromLyrics(
            song.rawLyrics,
            previewState.typography.displayMode,
            previewState.typography.longTextPolicy
          );

    return {
      id: `pl-${song.id}-${Date.now()}`,
      type: 'song',
      sourceId: song.id,
      title: song.title,
      subtitle: song.artist,
      rawLyrics: song.rawLyrics,
      slides: baseSlides,
      backgroundUrl:
        previewState.item?.backgroundUrl || '/src/assets/images/bg_worship_light_rays_1795844114752.jpg',
      backgroundType: previewState.item?.backgroundType || 'image',
      operatorNotes: song.notes,
    };
  };

  // Authentic EasyWorship Bible projection: load all visible verses (chapter or range) as slides starting at clicked verse
  const versesToPlaylistItem = (list: BibleVerse[], startVerseId?: number): { item: PlaylistItem; startIndex: number } => {
    const safeList = list.length > 0 ? list : [];
    const first = safeList[0];
    const last = safeList[safeList.length - 1];
    const startIndex = startVerseId ? Math.max(0, safeList.findIndex((x) => x.id === startVerseId)) : 0;

    const rangeLabel =
      first && last && first.bookName === last.bookName && first.chapter === last.chapter && first.verse !== last.verse
        ? `${first.bookName} ${first.chapter}:${first.verse}-${last.verse}`
        : first
        ? `${first.bookName} ${first.chapter}:${first.verse}`
        : 'Alkitab';

    const item: PlaylistItem = {
      id: `bible-${first?.versionId || 'tb'}-${first?.bookNumber || 0}-${first?.chapter || 0}-${Date.now()}`,
      type: 'bible',
      title: `${rangeLabel} (${first?.versionCode || 'TB'})`,
      subtitle: first?.bookName || 'Alkitab',
      backgroundUrl: '/src/assets/images/bg_worship_ocean_calm_1795844116168.jpg',
      backgroundType: 'image',
      slides: safeList.map((v) => {
        const ref = `${v.bookName} ${v.chapter}:${v.verse}`;
        return {
          id: `slide-${v.versionId}-${v.id}`,
          label: ref,
          sectionType: 'scripture',
          text: settings.bible.showVerseNumbers ? `${v.verse}. ${v.text}` : v.text,
          lines: [v.text],
          reference: ref,
          bibleVersion: settings.bible.showVersionOnProjector ? v.versionCode || 'TB' : undefined,
        };
      }),
    };
    return { item, startIndex };
  };

  const applyBackground = (url: string, bgType: 'image' | 'video', target: 'preview' | 'live' | 'all') => {
    const clearSlideBg = (item: PlaylistItem): PlaylistItem => ({
      ...item,
      backgroundUrl: url,
      backgroundType: bgType,
      slides: item.slides.map((s) => ({ ...s, backgroundUrl: undefined, backgroundType: undefined })),
    });

    if (target === 'preview') {
      setPreviewState((prev) => (prev.item ? { ...prev, item: clearSlideBg(prev.item) } : prev));
      notify('Latar belakang diterapkan ke Preview.');
    } else if (target === 'live' && liveState.item) {
      void updateLive({
        item: clearSlideBg(liveState.item),
        activeMediaUrl: null,
        activeMediaType: null,
        isBlackScreen: false,
      });
      notify('Latar belakang diterapkan ke Live Proyektor.');
    } else if (target === 'all') {
      const updatedPlaylist = playlist.map(clearSlideBg);
      void setPlaylistAndSync(updatedPlaylist);
      setPreviewState((prev) => (prev.item ? { ...prev, item: clearSlideBg(prev.item) } : prev));
      if (liveState.item) {
        void updateLive({ item: clearSlideBg(liveState.item) });
      }
      notify(`Latar belakang diterapkan ke seluruh ${updatedPlaylist.length} item Schedule.`);
    }
  };

  // --- Schedule Controls ---
  const loadServiceIntoSchedule = async (srvId: string) => {
    const srv = services.find((s) => s.id === srvId);
    if (!srv) return;
    const allSongs = await api.getSongs();
    const mapped: PlaylistItem[] = [];
    for (const it of srv.items) {
      if (it.songId) {
        const s = allSongs.find((x) => x.id === it.songId);
        if (s) {
          mapped.push(songToPlaylistItem(s));
          continue;
        }
      }
      const mode: LyricsDisplayMode = previewState.typography.displayMode || 'single_line';
      const content = it.contentText || it.title;
      mapped.push({
        id: `srv-item-${it.id}-${Date.now()}`,
        type: it.bibleRef ? 'bible' : it.orderType === 'countdown' ? 'countdown' : it.orderType === 'sermon' ? 'sermon' : 'announcement',
        title: it.title,
        subtitle: it.bibleRef || srv.title,
        rawLyrics: content,
        backgroundUrl: it.bibleRef
          ? '/src/assets/images/bg_worship_ocean_calm_1795844116168.jpg'
          : '/src/assets/images/bg_worship_golden_sky_1795844115592.jpg',
        backgroundType: 'image',
        operatorNotes: it.notes,
        slides: generateSlidesFromLyrics(content, mode, previewState.typography.longTextPolicy),
      });
    }
    await setPlaylistAndSync(mapped);
    if (mapped[0]) sendPlaylistItemToPreview(mapped[0], 0);
    notify(`Jadwal "${srv.title}" dimuat ke Schedule (${mapped.length} item).`);
  };

  const movePlaylistItem = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= playlist.length) return;
    const copy = [...playlist];
    const [moved] = copy.splice(idx, 1);
    copy.splice(target, 0, moved);
    void setPlaylistAndSync(copy);
  };

  const removePlaylistItem = (idx: number) => {
    const copy = playlist.filter((_, i) => i !== idx);
    void setPlaylistAndSync(copy);
  };

  const handleSaveScheduleToService = async () => {
    if (playlist.length === 0) {
      notify('Schedule masih kosong untuk disimpan.');
      return;
    }
    const items = playlist.map((pl, idx) => ({
      id: `srv-saved-${idx + 1}`,
      orderType: (pl.type === 'song' ? 'worship' : pl.type === 'bible' ? 'bible' : pl.type === 'sermon' ? 'sermon' : 'announcement') as
        | 'worship'
        | 'bible'
        | 'sermon'
        | 'announcement',
      title: pl.title,
      durationMin: 5,
      songId: pl.sourceId,
      bibleRef: pl.type === 'bible' ? pl.subtitle : undefined,
      contentText: pl.rawLyrics || pl.slides.map((s) => `[${s.label}]\n${s.text}`).join('\n\n'),
      notes: pl.operatorNotes,
      backgroundUrl: pl.backgroundUrl,
    }));
    const created = await api.createService({
      title: `Schedule Ibadah (${new Date().toLocaleDateString('id-ID')})`,
      theme: playlist[0]?.title || 'Ibadah Raya',
      serviceDate: new Date().toISOString().slice(0, 10),
      isTemplate: false,
      items,
    });
    const refreshed = await api.getServices();
    setServices(refreshed);
    setSelectedServiceId(created.id);
    notify('Schedule tersimpan ke Jadwal Ibadah.');
  };

  const handleBuildAiLiturgy = async (e: React.FormEvent) => {
    e.preventDefault();
    setAiLiturgyBusy(true);
    try {
      const res = await api.buildAiLiturgy(aiLiturgyTopic, aiLiturgyTitle);
      const created = await api.createService({
        title: res.serviceTitle,
        theme: res.theme,
        serviceDate: new Date().toISOString().slice(0, 10),
        isTemplate: false,
        notes: 'Disusun dengan Google AI gratis + koleksi lagu & ayat lokal.',
        items: res.items,
      });
      const updatedSrvs = await api.getServices();
      setServices(updatedSrvs);
      setSelectedServiceId(created.id);

      const allSongs = await api.getSongs();
      const mapped: PlaylistItem[] = res.items.map((it) => {
        const s = it.songId ? allSongs.find((x) => x.id === it.songId) : undefined;
        if (s) return songToPlaylistItem(s);
        const content = it.contentText || it.title;
        return {
          id: `ai-pl-${it.id}-${Date.now()}`,
          type: it.bibleRef ? 'bible' : it.orderType === 'sermon' ? 'sermon' : 'announcement',
          title: it.title,
          subtitle: it.bibleRef || res.theme,
          rawLyrics: content,
          backgroundUrl: it.bibleRef
            ? '/src/assets/images/bg_worship_ocean_calm_1795844116168.jpg'
            : '/src/assets/images/bg_worship_light_rays_1795844114752.jpg',
          backgroundType: 'image',
          operatorNotes: it.notes,
          slides: generateSlidesFromLyrics(content, previewState.typography.displayMode),
        };
      });
      await setPlaylistAndSync(mapped);
      if (mapped[0]) sendPlaylistItemToPreview(mapped[0], 0);
      setAiLiturgyOpen(false);
      notify(`Liturgi "${res.serviceTitle}" dibuat & dimuat ke Schedule!`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menyusun liturgi AI');
    } finally {
      setAiLiturgyBusy(false);
    }
  };

  // --- Inline Preview Edit + AI Format / Bilingual ---
  const handleOpenInlineEdit = () => {
    if (!previewState.item) return;
    const raw =
      previewState.item.rawLyrics ||
      previewState.item.slides.map((s) => `[${s.label}]\n${s.text}`).join('\n\n') ||
      '';
    setEditorState((prev) => ({
      ...prev,
      songId: previewState.item?.sourceId ?? null,
      title: previewState.item?.title || 'Slide Preview',
      artist: previewState.item?.subtitle || '',
      rawLyrics: raw,
      slides: previewState.item?.slides ?? [],
    }));
    setInlineEditMode((v) => !v);
  };

  const handleApplyInlineEditToPreview = async (saveToDb: boolean) => {
    const slides = generateSlidesFromLyrics(
      editorState.rawLyrics,
      previewState.typography.displayMode,
      previewState.typography.longTextPolicy
    );
    const updatedItem: PlaylistItem = previewState.item
      ? { ...previewState.item, title: editorState.title, rawLyrics: editorState.rawLyrics, slides }
      : {
          id: `preview-${Date.now()}`,
          type: 'song',
          title: editorState.title,
          rawLyrics: editorState.rawLyrics,
          slides,
        };

    setPreviewState((prev) => ({
      ...prev,
      item: updatedItem,
      slideIndex: 0,
    }));

    // Also update matching item in Schedule so Schedule stays in sync with Preview edits
    if (playlist.some((pl) => pl.id === updatedItem.id)) {
      await setPlaylistAndSync(playlist.map((pl) => (pl.id === updatedItem.id ? updatedItem : pl)));
    }

    if (saveToDb && editorState.songId) {
      await api.updateSong(editorState.songId, {
        title: editorState.title,
        artist: editorState.artist,
        rawLyrics: editorState.rawLyrics,
        slides,
      });
      await loadSongs();
      notify('Lirik disimpan ke database & Preview (Live tetap aman hingga Go Live).');
    } else {
      notify('Perubahan diterapkan ke Preview (Live tetap aman hingga Go Live).');
    }
    setInlineEditMode(false);
  };

  const handleAiLyricsTransform = async (target: 'inline' | 'modal', mode: 'format' | 'translate') => {
    const raw = target === 'inline' ? editorState.rawLyrics : songForm.rawLyrics;
    if (!raw.trim()) {
      notify('Masukkan lirik terlebih dahulu.');
      return;
    }
    setAiSongBusy(true);
    try {
      const res = await api.runAiLyricsAssist({ mode, rawLyrics: raw });
      if (target === 'inline') {
        setEditorState((prev) => ({
          ...prev,
          rawLyrics: res.formattedLyrics || prev.rawLyrics,
          title: prev.title || res.suggestedTitle || 'Lagu Baru',
        }));
      } else {
        setSongForm((prev) => ({
          ...prev,
          title: prev.title || res.suggestedTitle || '',
          theme: prev.theme || res.suggestedTheme || '',
          category: res.suggestedCategory || prev.category,
          notes: prev.notes || res.suggestedNotes || '',
          rawLyrics: res.formattedLyrics || prev.rawLyrics,
        }));
      }
      if (mode === 'translate') {
        // Automatically switch preview display mode to double_line for bilingual singing
        setPreviewState((p) => ({ ...p, typography: { ...p.typography, displayMode: 'double_line' } }));
        notify(
          res.offlineFallback
            ? 'Mode offline: terjemahan otomatis memerlukan Google AI aktif.'
            : 'Lirik Bilingual (ID + EN) siap! Mode Double Line diaktifkan.'
        );
      } else {
        notify(res.offlineFallback ? 'Lirik dirapikan dengan formatter lokal.' : 'Lirik dirapikan & chord dibersihkan oleh Google AI!');
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal memproses lirik AI');
    } finally {
      setAiSongBusy(false);
    }
  };

  const handleAiSongSearch = async () => {
    if (!songQuery.trim()) {
      notify('Ketik tema atau kata kunci di kotak pencarian lagu.');
      return;
    }
    setAiSongBusy(true);
    try {
      const res = await api.runAiLyricsAssist({ mode: 'semantic_search', query: songQuery });
      if (res.matches?.length) {
        setAiSongTip(res.matches.map((m) => `${m.title} — ${m.reason}`).join(' • '));
        const firstMatch = songs.find((s) => s.id === res.matches?.[0]?.songId);
        if (firstMatch) setSelectedSong(firstMatch);
      } else {
        setAiSongTip('Belum ada kecocokan tema di koleksi lagu lokal.');
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menjalankan AI Pencari Lagu');
    } finally {
      setAiSongBusy(false);
    }
  };

  // --- Bible Search & Voice ---
  const handleSearchBible = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setAiBibleSummary(null);
    if (!bibleSearchQuery.trim()) {
      setBibleSearchResults(null);
      return;
    }
    const res = await api.searchBible(bibleSearchQuery, selectedVersionId);
    setBibleSearchResults(res);
  };

  const handleAiBibleSearch = async () => {
    if (!bibleSearchQuery.trim()) {
      notify('Ketik topik ayat (mis. "penghiburan saat berduka") terlebih dahulu.');
      return;
    }
    setAiBibleBusy(true);
    try {
      const res = await api.runAiBibleAssist(bibleSearchQuery, selectedVersionId);
      setBibleSearchResults(res.verses);
      setAiBibleSummary(res.pastoralSummary);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menjalankan AI Bible Assist');
    } finally {
      setAiBibleBusy(false);
    }
  };

  const runVoiceSearch = async (transcript: string, engineLabel?: string) => {
    if (!transcript.trim()) return;
    const res = await api.voiceSearch(transcript, selectedVersionId, engineLabel || 'Parser Alkitab Indonesia + FTS5');
    setVoiceResult(res);
    if (res.verses.length > 0) {
      setBibleSearchResults(res.verses);
      setAiBibleSummary(`Suara (${res.intent}): "${transcript}"`);
    } else {
      setAiBibleSummary(`Tidak ditemukan ayat lokal untuk "${transcript}".`);
    }
  };

  const toggleVoiceMic = async () => {
    if (isListening) {
      recognitionRef.current?.stop?.();
      recorderRef.current?.stop();
      setIsListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
    };

    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (SpeechRec) {
      const rec = new SpeechRec();
      rec.lang = settings.voice.speechLanguage || 'id-ID';
      rec.interimResults = false;
      rec.onresult = (ev) => {
        const text = ev.results?.[0]?.[0]?.transcript || '';
        if (text) void runVoiceSearch(text, 'Web Speech + Parser Alkitab');
      };
      rec.onerror = () => setIsListening(false);
      rec.onend = () => setIsListening(false);
      recognitionRef.current = rec;
      setIsListening(true);
      rec.start();
      notify('Mendengarkan suara (ucap misal: "Yohanes tiga ayat enam belas")...');
      return;
    }

    if (navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined') {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const recorder = new MediaRecorder(stream);
        const chunks: Blob[] = [];
        recorder.ondataavailable = (e) => {
          if (e.data.size > 0) chunks.push(e.data);
        };
        recorder.onstop = async () => {
          stream.getTracks().forEach((t) => t.stop());
          const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
          const reader = new FileReader();
          reader.onload = async () => {
            const b64 = String(reader.result || '').replace(/^data:[^;]+;base64,/, '');
            try {
              const tr = await api.transcribeAudioCloud(b64, blob.type);
              if (tr.transcript) await runVoiceSearch(tr.transcript, 'Google AI Transcribe Gratis');
            } catch (err) {
              notify(err instanceof Error ? err.message : 'Ketik referensi ayat di kotak pencarian.');
            }
          };
          reader.readAsDataURL(blob);
        };
        recorderRef.current = recorder;
        recorder.start();
        setIsListening(true);
        notify('Merekam suara (klik lagi untuk berhenti & mencari ayat)...');
      } catch {
        notify('Akses mikrofon tidak tersedia. Ketik referensi ayat di kotak pencarian.');
      }
    } else {
      notify('Ketik referensi ayat (mis. "Mazmur 23:1-6") di kotak pencarian.');
    }
  };

  // --- Media Upload (always persists to server so Projector window can load it cleanly) ---
  const handleMediaUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingMedia(true);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const mType: 'image' | 'video' | 'audio' = file.type.startsWith('video')
          ? 'video'
          : file.type.startsWith('audio')
          ? 'audio'
          : 'image';
        const cat: MediaCategory =
          mType === 'video' ? 'Videos' : mType === 'audio' ? 'Audio' : 'Worship Backgrounds';
        await api.uploadMedia({
          filename: file.name,
          title: file.name.replace(/\.[^.]+$/, ''),
          category: cat,
          mediaType: mType,
          mimeType: file.type || 'application/octet-stream',
          dataBase64: String(reader.result || ''),
          folder: 'Impor Lokal',
        });
        notify(`Media "${file.name}" siap dipakai di Operator & Proyektor.`);
        await loadMedia();
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Gagal mengunggah media');
      } finally {
        setUploadingMedia(false);
      }
    };
    reader.readAsDataURL(file);
  };

  // --- Free Google AI Dock Actions ---
  const handleGenerateSermonSlides = async () => {
    if (!sermonNotes.trim()) return;
    setAiBusy(true);
    try {
      const res = await api.buildSermonSlides(sermonNotes, sermonTitle);
      setSermonResult(res);
      notify(`Slide khotbah "${res.title}" (${res.slides.length} slide) siap!`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal membuat slide khotbah');
    } finally {
      setAiBusy(false);
    }
  };

  const handleGenerateFreeBackdrop = async () => {
    if (!backdropPrompt.trim()) return;
    setAiBusy(true);
    try {
      const res = await api.generateFreeBackdrop({ prompt: backdropPrompt, mood: backdropMood });
      setBackdropResult(res);
      await loadMedia();
      applyBackground(res.url, 'image', 'preview');
      notify(`Latar "${res.title}" dibuat gratis oleh Google AI & dipasang di Preview!`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal membuat latar gratis');
    } finally {
      setAiBusy(false);
    }
  };

  const handleGenerateAnnouncementSlides = async () => {
    if (!annRawText.trim()) return;
    setAiBusy(true);
    try {
      const res = await api.buildAnnouncementSlides(annRawText);
      setAnnResult(res);
      notify(`Warta Jemaat (${res.slides.length} slide) + teks Live Alert siap!`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal memformat warta jemaat');
    } finally {
      setAiBusy(false);
    }
  };

  // --- Reflow Display Mode FIX (always uses previewState.item.rawLyrics, never stale editorState) ---
  const handleChangeDisplayMode = (mode: LyricsDisplayMode) => {
    const nextTyp = { ...previewState.typography, displayMode: mode };
    setPreviewState((p) => {
      if (!p.item || p.item.type === 'bible') {
        return { ...p, typography: nextTyp };
      }
      const sourceText =
        p.item.rawLyrics || p.item.slides.map((s) => `[${s.label}]\n${s.text}`).join('\n\n');
      const reflowed = generateSlidesFromLyrics(sourceText, mode, nextTyp.longTextPolicy);
      return {
        ...p,
        typography: nextTyp,
        item: { ...p.item, rawLyrics: sourceText, slides: reflowed },
        slideIndex: 0,
      };
    });
  };

  const handleApplyThemePreset = (preset: (typeof THEME_PRESETS)[number]) => {
    const nextTyp: TypographyConfig = { ...previewState.typography, ...preset.patch };
    setPreviewState((p) => {
      if (!p.item || p.item.type === 'bible') {
        return { ...p, typography: nextTyp };
      }
      const sourceText =
        p.item.rawLyrics || p.item.slides.map((s) => `[${s.label}]\n${s.text}`).join('\n\n');
      const reflowed = generateSlidesFromLyrics(sourceText, nextTyp.displayMode, nextTyp.longTextPolicy);
      return {
        ...p,
        typography: nextTyp,
        item: { ...p.item, rawLyrics: sourceText, slides: reflowed },
        slideIndex: 0,
      };
    });
    notify(`Preset "${preset.name}" diterapkan ke Preview.`);
  };

  const previewSlide = previewState.item?.slides?.[previewState.slideIndex] ?? null;
  const liveSlide = liveState.item?.slides?.[liveState.slideIndex] ?? null;
  const currentBookMeta = BIBLE_BOOKS.find((b) => b.nameId === selectedBook) ?? BIBLE_BOOKS[42];
  const visibleVerses = bibleSearchResults ?? verses;
  const primaryLanUrl = `http://${remoteInfo.lanIps[0] || '127.0.0.1'}:${remoteInfo.port}/?view=remote`;

  return (
    <div className="flex flex-col gap-2.5 min-h-[calc(100vh-4.25rem)]">
      {/* 1. EASYWORSHIP PRODUCTION RIBBON */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111420] px-3 py-2 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <Button size="sm" variant="live" onClick={() => void takePreviewToLive()}>
              <Send className="h-3.5 w-3.5" /> Go Live (F5)
            </Button>
            <Button
              size="sm"
              variant={liveState.isLogoScreen ? 'default' : 'secondary'}
              onClick={() => void updateLive({ isLogoScreen: !liveState.isLogoScreen, isBlackScreen: false })}
              title="Layar Logo Gereja (Pintasan: G)"
            >
              <Sparkles className="h-3.5 w-3.5" /> Logo (G)
            </Button>
            <Button
              size="sm"
              variant={liveState.isBlackScreen ? 'destructive' : 'secondary'}
              onClick={() => void updateLive({ isBlackScreen: !liveState.isBlackScreen })}
              title="Layar Hitam Total (Pintasan: B)"
            >
              <MonitorOff className="h-3.5 w-3.5" /> Black (B)
            </Button>
            <Button
              size="sm"
              variant={liveState.isClearScreen ? 'destructive' : 'secondary'}
              onClick={() => void updateLive({ isClearScreen: !liveState.isClearScreen })}
              title="Bersihkan Teks Saja, Latar Tetap Tampil (Pintasan: C)"
            >
              <EyeOff className="h-3.5 w-3.5" /> Clear (C)
            </Button>
            <Button
              size="sm"
              variant={liveState.alertVisible || alertBarOpen ? 'default' : 'secondary'}
              onClick={() => {
                setAlertDraft(liveState.alertMessage || alertDraft);
                setAlertBarOpen((v) => !v);
              }}
              title="Pesan Lower-Third (mis. Panggilan Parkir / Orang Tua Sekolah Minggu)"
            >
              <Bell className="h-3.5 w-3.5" /> Alert {liveState.alertVisible ? 'ON' : ''}
            </Button>
            <Button
              size="sm"
              variant={liveState.isLiveLocked ? 'destructive' : 'outline'}
              onClick={() => void updateLive({ isLiveLocked: !liveState.isLiveLocked })}
              title="Kunci Live agar tidak berubah tak sengaja (Pintasan: L)"
            >
              {liveState.isLiveLocked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
              {liveState.isLiveLocked ? 'Locked' : 'Lock (L)'}
            </Button>
          </div>

          {/* Active Live Media Strip + Output Popups */}
          <div className="flex flex-wrap items-center gap-2">
            {liveState.activeMediaUrl && (
              <div className="flex items-center gap-1.5 rounded-lg border border-cyan-500/30 bg-cyan-50 dark:bg-cyan-950/30 px-2.5 py-1 text-xs">
                <button
                  type="button"
                  onClick={() => void updateLive({ mediaIsPlaying: !liveState.mediaIsPlaying })}
                  className="text-cyan-700 dark:text-cyan-300 hover:opacity-80"
                  title={liveState.mediaIsPlaying ? 'Jeda Media Proyektor' : 'Putar Media Proyektor'}
                >
                  {liveState.mediaIsPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                </button>
                <span className="text-[11px] font-mono tabular-nums text-cyan-800 dark:text-cyan-200">
                  Vol {Math.round((liveState.mediaVolume ?? 1) * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => fadeOutLiveAudio()}
                  className="rounded bg-amber-500/15 border border-amber-500/40 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-200 hover:bg-amber-500/25"
                >
                  Fade Audio
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void updateLive({ activeMediaUrl: null, activeMediaType: null, mediaIsPlaying: false, mediaVolume: 1 })
                  }
                  className="text-slate-500 hover:text-rose-500"
                  title="Hentikan Media Proyektor"
                >
                  <Square className="h-3 w-3" />
                </button>
              </div>
            )}

            <a
              href="/?view=projector"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              Proyektor <ExternalLink className="h-3 w-3" />
            </a>
            <a
              href="/?view=stage"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              Stage <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>

        {/* Inline EasyWorship Lower-Third Live Alert Bar */}
        {alertBarOpen && (
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-400 whitespace-nowrap">
              Live Alert Proyektor:
            </span>
            <Input
              value={alertDraft}
              onChange={(e) => setAlertDraft(e.target.value)}
              placeholder='Contoh: "Pemilik kendaraan B 1234 ABC mohon memindahkan mobil" atau "Orang tua dari Ananda Budi harap ke Ruang Sekolah Minggu"'
              className="h-8 flex-1 min-w-[240px] text-xs"
            />
            <Button
              size="sm"
              variant="live"
              className="h-8 text-xs"
              disabled={!alertDraft.trim()}
              onClick={() => {
                void updateLive({ alertMessage: alertDraft.trim(), alertVisible: true });
                notify('Live Alert ditampilkan di bagian bawah proyektor.');
              }}
            >
              Tampilkan Alert
            </Button>
            {liveState.alertVisible && (
              <Button
                size="sm"
                variant="destructive"
                className="h-8 text-xs"
                onClick={() => {
                  void updateLive({ alertVisible: false });
                  notify('Live Alert dimatikan.');
                }}
              >
                Matikan Alert
              </Button>
            )}
            <button
              type="button"
              onClick={() => setAlertBarOpen(false)}
              className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
              aria-label="Tutup panel alert"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>

      {/* 2. UPPER TRIPLE-VIEW DECK: SCHEDULE | PREVIEW | LIVE */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-2.5">
        {/* LEFT COLUMN: SCHEDULE (URUTAN IBADAH) */}
        <div className="xl:col-span-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111420] flex flex-col h-[395px]">
          <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <CalendarDays className="h-4 w-4 text-violet-500 dark:text-violet-400 shrink-0" />
              <span className="font-display font-semibold text-xs uppercase tracking-wider text-slate-800 dark:text-slate-100 tabular-nums">
                Schedule ({playlist.length})
              </span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => void handleSaveScheduleToService()}
                className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                title="Simpan Schedule ke Jadwal Ibadah"
              >
                <Save className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" />
              </button>
              <button
                type="button"
                onClick={() => setAiLiturgyOpen(true)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium bg-violet-600/15 text-violet-700 dark:text-violet-300 border border-violet-500/30 hover:bg-violet-600/25"
                title="Susun Urutan Ibadah Otomatis dengan Google AI Gratis"
              >
                <Sparkles className="h-3 w-3" /> AI Liturgi
              </button>
              <button
                type="button"
                onClick={() => setQuickItemModalOpen(true)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Plus className="h-3 w-3" /> Item
              </button>
              {playlist.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    void setPlaylistAndSync([]);
                    notify('Schedule dibersihkan.');
                  }}
                  className="p-1 rounded-md border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-500"
                  title="Kosongkan Schedule"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              )}
            </div>
          </div>

          {/* Load Saved Worship Planner Service */}
          <div className="px-2.5 py-2 border-b border-slate-200 dark:border-slate-800/70 flex gap-1.5">
            <select
              value={selectedServiceId}
              onChange={(e) => setSelectedServiceId(e.target.value)}
              className="flex-1 min-w-0 h-7 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0D14] text-slate-900 dark:text-slate-100 px-2 text-xs"
            >
              {services.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.isTemplate ? `[Template] ${s.title}` : s.title}
                </option>
              ))}
            </select>
            <Button
              size="sm"
              variant="secondary"
              className="h-7 px-2.5 text-[11px]"
              onClick={() => void loadServiceIntoSchedule(selectedServiceId)}
            >
              Muat
            </Button>
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
            {playlist.map((item, idx) => {
              const isPreview = previewState.item?.id === item.id;
              const isLive = liveState.item?.id === item.id;
              return (
                <div
                  key={item.id}
                  onClick={() => sendPlaylistItemToPreview(item, 0)}
                  onDoubleClick={() => void sendItemDirectlyToLive(item, 0)}
                  className={`group rounded-lg px-2.5 py-2 border cursor-pointer transition-colors flex items-center justify-between gap-2 ${
                    isLive
                      ? 'border-cyan-500/70 bg-cyan-50 dark:bg-cyan-950/30'
                      : isPreview
                      ? 'border-violet-500/70 bg-violet-50 dark:bg-violet-950/30'
                      : 'border-slate-200 dark:border-slate-800/80 hover:border-slate-400 dark:hover:border-slate-600'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-mono tabular-nums text-slate-500">{idx + 1}.</span>
                      <span className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                        {item.title}
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-500 truncate pl-4 tabular-nums">
                      {item.type.toUpperCase()} · {item.slides.length} slide
                      {isLive ? ' · LIVE' : isPreview ? ' · PREVIEW' : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0 opacity-80 group-hover:opacity-100">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void sendItemDirectlyToLive(item, 0);
                      }}
                      className="p-1 rounded hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400"
                      title="Tayangkan Langsung (Double-click)"
                    >
                      <Play className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        movePlaylistItem(idx, -1);
                      }}
                      className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400"
                      title="Naikkan urutan"
                    >
                      <ArrowUp className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        movePlaylistItem(idx, 1);
                      }}
                      className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400"
                      title="Turunkan urutan"
                    >
                      <ArrowDown className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        removePlaylistItem(idx);
                      }}
                      className="p-1 rounded hover:bg-rose-500/15 text-rose-500 dark:text-rose-400"
                      title="Hapus dari Schedule"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              );
            })}
            {playlist.length === 0 && (
              <p className="text-xs text-slate-500 text-center py-8 px-3">
                Schedule kosong. Pilih lagu atau ayat di panel bawah lalu klik &quot;+ Schedule&quot; atau muat jadwal ibadah di atas.
              </p>
            )}
          </div>
        </div>

        {/* CENTER COLUMN: PREVIEW (ISOLATED FROM LIVE) */}
        <div className="xl:col-span-4 rounded-xl border border-violet-500/35 bg-white dark:bg-[#111420] flex flex-col h-[395px]">
          <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-[10px] font-bold uppercase tracking-wider text-violet-600 dark:text-violet-400 shrink-0">
                PREVIEW
              </span>
              <span className="text-xs font-medium text-slate-900 dark:text-white truncate">
                {previewState.item?.title || 'Belum Dipilih'}
              </span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() =>
                  setPreviewState((p) => ({ ...p, slideIndex: Math.max(0, p.slideIndex - 1) }))
                }
                className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                title="Slide Preview Sebelumnya"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {(previewState.item?.slides.length ?? 0) > 0
                  ? `${previewState.slideIndex + 1}/${previewState.item?.slides.length}`
                  : '0/0'}
              </span>
              <button
                type="button"
                onClick={() =>
                  setPreviewState((p) => ({
                    ...p,
                    slideIndex: Math.min((p.item?.slides.length ?? 1) - 1, p.slideIndex + 1),
                  }))
                }
                className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                title="Slide Preview Berikutnya"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={handleOpenInlineEdit}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium border ${
                  inlineEditMode
                    ? 'border-violet-500 bg-violet-600/20 text-violet-700 dark:text-violet-200'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
                title="Edit Lirik Cepat (Aman, tidak mengubah Live)"
              >
                <Edit3 className="h-3 w-3" /> Edit
              </button>
              <Button size="sm" variant="live" className="h-7 px-2.5 text-[11px]" onClick={() => void takePreviewToLive()}>
                Go Live
              </Button>
            </div>
          </div>

          {inlineEditMode ? (
            <div className="flex-1 p-2.5 flex flex-col gap-2 overflow-y-auto">
              <div className="flex items-center gap-1.5">
                <Input
                  value={editorState.title}
                  onChange={(e) => setEditorState((p) => ({ ...p, title: e.target.value }))}
                  placeholder="Judul Lagu / Slide"
                  className="h-8 text-xs flex-1"
                />
                <Button
                  size="sm"
                  variant="secondary"
                  className="h-8 text-[11px] shrink-0"
                  disabled={aiSongBusy}
                  onClick={() => void handleAiLyricsTransform('inline', 'format')}
                  title="Rapikan bait & hapus kunci gitar otomatis"
                >
                  <Sparkles className="h-3 w-3 text-violet-500" /> AI Rapikan
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 text-[11px] shrink-0"
                  disabled={aiSongBusy}
                  onClick={() => void handleAiLyricsTransform('inline', 'translate')}
                  title="Buat versi Bilingual Indonesia + Inggris"
                >
                  <Languages className="h-3 w-3 text-cyan-500" /> Bilingual
                </Button>
              </div>
              <Textarea
                value={editorState.rawLyrics}
                onChange={(e) => setEditorState((p) => ({ ...p, rawLyrics: e.target.value }))}
                className="flex-1 font-mono text-xs resize-none min-h-[180px]"
                placeholder="[Bait 1]&#10;Baris pertama&#10;Baris kedua"
              />
              <div className="flex items-center justify-end gap-1.5">
                <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setInlineEditMode(false)}>
                  Batal
                </Button>
                <Button size="sm" variant="secondary" className="h-7 text-xs" onClick={() => void handleApplyInlineEditToPreview(false)}>
                  Terapkan Preview
                </Button>
                {editorState.songId && (
                  <Button size="sm" className="h-7 text-xs" onClick={() => void handleApplyInlineEditToPreview(true)}>
                    <Save className="h-3 w-3" /> Simpan Lagu
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col min-h-0 p-2.5 gap-2">
              <div className="w-full aspect-video max-h-[195px] mx-auto rounded-lg overflow-hidden border border-slate-200 dark:border-slate-800 bg-black">
                <SlideCanvas
                  slide={previewSlide}
                  fallbackBackgroundUrl={previewState.item?.backgroundUrl}
                  fallbackBackgroundType={previewState.item?.backgroundType}
                  typography={previewState.typography}
                  churchName={settings.general.churchName}
                  scale={0.21}
                />
              </div>

              <div className="flex-1 overflow-y-auto grid grid-cols-2 gap-1.5 content-start pr-0.5">
                {(previewState.item?.slides ?? []).map((sl, idx) => (
                  <button
                    key={sl.id}
                    type="button"
                    onClick={() => setPreviewState((p) => ({ ...p, slideIndex: idx }))}
                    onDoubleClick={() => {
                      if (previewState.item) void sendItemDirectlyToLive(previewState.item, idx);
                    }}
                    className={`text-left rounded-lg border px-2 py-1.5 transition-colors ${
                      previewState.slideIndex === idx
                        ? 'border-violet-500 bg-violet-50 dark:bg-violet-950/35'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0D14] hover:border-slate-400 dark:hover:border-slate-600'
                    }`}
                  >
                    <p className={`text-[10px] font-semibold uppercase tracking-wide truncate ${getSectionLabelColor(sl.sectionType)}`}>
                      {idx + 1}. {sl.label}
                    </p>
                    <p className="text-[11px] text-slate-700 dark:text-slate-200 line-clamp-2 leading-snug mt-0.5">
                      {sl.text}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: LIVE (ON-AIR PROJECTOR OUTPUT) */}
        <div className="xl:col-span-5 rounded-xl border border-cyan-500/40 bg-white dark:bg-[#111420] flex flex-col h-[395px]">
          <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-600 dark:text-cyan-400 shrink-0">
                LIVE OUTPUT
              </span>
              <span className="text-xs font-medium text-slate-900 dark:text-white truncate">
                {liveState.item?.title || 'Siap Tayang'}
              </span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => void prevLiveSlide()} title="Slide Sebelumnya (← / ↑)">
                <ChevronLeft className="h-3.5 w-3.5" />
              </Button>
              <span className="text-[11px] font-mono tabular-nums text-cyan-700 dark:text-cyan-300 px-1">
                {(liveState.item?.slides.length ?? 0) > 0
                  ? `${liveState.slideIndex + 1}/${liveState.item?.slides.length}`
                  : '0/0'}
              </span>
              <Button size="sm" variant="live" className="h-7 px-2.5 text-xs" onClick={() => void nextLiveSlide()} title="Slide Berikutnya (→ / ↓ / Spasi)">
                Next <ChevronRight className="h-3.5 w-3.5" />
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="h-7 px-2 text-[11px]"
                onClick={() => void prevScheduleItemToLive()}
                title="Item Schedule Sebelumnya (PageUp)"
              >
                <ChevronLeft className="h-3 w-3" /> Item
              </Button>
              <Button
                size="sm"
                variant="secondary"
                className="h-7 px-2 text-[11px]"
                onClick={() => void nextScheduleItemToLive()}
                title="Lanjut ke Item Schedule Berikutnya (PageDown)"
              >
                Item <ChevronRight className="h-3 w-3" />
              </Button>
            </div>
          </div>

          <div className="flex-1 flex flex-col min-h-0 p-2.5 gap-2">
            <div className="w-full aspect-video max-h-[205px] mx-auto rounded-lg overflow-hidden border border-slate-200 dark:border-slate-800 bg-black">
              <SlideCanvas
                slide={liveSlide}
                fallbackBackgroundUrl={liveState.item?.backgroundUrl}
                fallbackBackgroundType={liveState.item?.backgroundType}
                typography={liveState.typography}
                isBlackScreen={liveState.isBlackScreen}
                isClearScreen={liveState.isClearScreen}
                isLogoScreen={liveState.isLogoScreen}
                churchName={settings.general.churchName}
                isEmergencyScreen={liveState.isEmergencyScreen}
                emergencyMessage={liveState.emergencyMessage}
                alertMessage={liveState.alertMessage}
                alertVisible={liveState.alertVisible}
                activeMediaUrl={liveState.activeMediaUrl}
                activeMediaType={liveState.activeMediaType}
                mediaIsPlaying={liveState.mediaIsPlaying}
                mediaVolume={0}
                scale={0.23}
              />
            </div>

            <div className="flex-1 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 gap-1.5 content-start pr-0.5">
              {(liveState.item?.slides ?? []).map((sl, idx) => (
                <button
                  key={sl.id}
                  type="button"
                  onClick={() =>
                    void updateLive({
                      slideIndex: idx,
                      isBlackScreen: false,
                      isClearScreen: false,
                      isLogoScreen: false,
                    })
                  }
                  className={`text-left rounded-lg border px-2 py-1.5 transition-colors ${
                    liveState.slideIndex === idx
                      ? 'border-cyan-500 bg-cyan-50 dark:bg-cyan-950/35'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0D14] hover:border-slate-400 dark:hover:border-slate-600'
                  }`}
                >
                  <p className={`text-[10px] font-semibold uppercase tracking-wide truncate ${getSectionLabelColor(sl.sectionType)}`}>
                    {idx + 1}. {sl.label}
                  </p>
                  <p className="text-[11px] text-slate-700 dark:text-slate-200 line-clamp-2 leading-snug mt-0.5">
                    {sl.text}
                  </p>
                </button>
              ))}
              {(!liveState.item || liveState.item.slides.length === 0) && (
                <p className="col-span-full text-xs text-slate-500 text-center py-4">
                  Klik &quot;Go Live (F5)&quot; atau klik ganda lagu/ayat untuk menayangkan ke proyektor.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 3. LOWER UNIFIED EASYWORSHIP RESOURCE DOCK (6 FOCUSED TABS) */}
      <div className="flex-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111420] flex flex-col min-h-[285px]">
        <div className="px-2.5 pt-2 border-b border-slate-200 dark:border-slate-800 flex items-center gap-1 overflow-x-auto">
          {(
            [
              ['songs', 'Lagu', Music2],
              ['bible', 'Alkitab', BookOpen],
              ['media', 'Media', Film],
              ['themes', 'Tema & Teks', Palette],
              ['ai', 'Google AI (Gratis)', Sparkles],
              ['stage_remote', 'Stage & Remote', Tv2],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border-b-2 whitespace-nowrap transition-colors ${
                activeTab === id
                  ? 'border-violet-500 text-violet-700 dark:text-white bg-violet-500/10 rounded-t-lg'
                  : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {/* TAB 1: SONGS LIBRARY */}
        {activeTab === 'songs' && (
          <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-3 p-3">
            <div className="lg:col-span-5 flex flex-col gap-2">
              <div className="flex items-center gap-1.5">
                <div className="relative flex-1">
                  <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                  <Input
                    value={songQuery}
                    onChange={(e) => setSongQuery(e.target.value)}
                    placeholder="Cari judul, lirik, atau tema lagu..."
                    className="pl-8 h-8 text-xs"
                  />
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  className="h-8 text-xs shrink-0"
                  disabled={aiSongBusy}
                  onClick={() => void handleAiSongSearch()}
                  title="Cari lagu lokal berdasarkan tema atau perasaan dengan Google AI"
                >
                  <Sparkles className="h-3.5 w-3.5 text-violet-500" /> AI Tema
                </Button>
                <label
                  className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                  title="Impor file lirik .txt"
                >
                  <FileUp className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" /> .txt
                  <input
                    type="file"
                    accept=".txt"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const reader = new FileReader();
                      reader.onload = async () => {
                        const raw = String(reader.result || '').trim();
                        if (!raw) return;
                        const title = f.name.replace(/\.txt$/i, '');
                        await api.createSong({
                          title,
                          artist: 'Impor TXT',
                          category: 'Pujian & Penyembahan',
                          rawLyrics: raw,
                          slides: generateSlidesFromLyrics(raw, previewState.typography.displayMode),
                        });
                        await loadSongs();
                        notify(`Lagu "${title}" diimpor dari .txt.`);
                      };
                      reader.readAsText(f);
                    }}
                  />
                </label>
                <Button
                  size="sm"
                  className="h-8 text-xs shrink-0"
                  onClick={() => {
                    setSongForm({
                      id: '',
                      title: '',
                      artist: '',
                      category: 'Pujian & Penyembahan',
                      theme: '',
                      notes: '',
                      rawLyrics: '[Bait 1]\n\n[Chorus]\n',
                    });
                    setSongModalOpen(true);
                  }}
                >
                  <Plus className="h-3.5 w-3.5" /> Lagu
                </Button>
              </div>

              <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                {SONG_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSongCategory(cat)}
                    className={`px-2 py-0.5 rounded-md text-[11px] whitespace-nowrap ${
                      songCategory === cat
                        ? 'bg-violet-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              {aiSongTip && (
                <div className="rounded-lg border border-violet-500/30 bg-violet-50 dark:bg-violet-950/30 px-2.5 py-1.5 text-[11px] text-violet-800 dark:text-violet-200 flex items-center justify-between gap-2">
                  <span>{aiSongTip}</span>
                  <button type="button" onClick={() => setAiSongTip(null)} className="text-slate-400 hover:text-slate-900 dark:hover:text-white shrink-0">
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              <div className="max-h-[185px] overflow-y-auto space-y-1 pr-1">
                {songs.map((song) => (
                  <div
                    key={song.id}
                    onClick={() => setSelectedSong(song)}
                    onDoubleClick={() => sendPlaylistItemToPreview(songToPlaylistItem(song), 0)}
                    className={`rounded-lg px-2.5 py-1.5 border cursor-pointer flex items-center justify-between gap-2 ${
                      selectedSong?.id === song.id
                        ? 'border-violet-500 bg-violet-50 dark:bg-violet-950/30'
                        : 'border-slate-200 dark:border-slate-800/80 hover:border-slate-400 dark:hover:border-slate-600'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">{song.title}</p>
                      <p className="text-[10px] text-slate-500 truncate">
                        {song.artist || 'Jemaat'} · {song.category}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void addToPlaylist(songToPlaylistItem(song));
                        }}
                        className="p-1 rounded hover:bg-violet-500/15 text-violet-600 dark:text-violet-300"
                        title="Tambah ke Schedule"
                      >
                        <ListPlus className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void sendItemDirectlyToLive(songToPlaylistItem(song), 0);
                        }}
                        className="p-1 rounded hover:bg-cyan-500/15 text-cyan-600 dark:text-cyan-300"
                        title="Tayangkan Langsung"
                      >
                        <Play className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Selected Song Preview & Actions */}
            <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0D14] p-3 flex flex-col gap-2">
              {selectedSong ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 dark:text-white truncate">{selectedSong.title}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {selectedSong.artist || 'Tim Pujian'} · {selectedSong.category}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-xs"
                        onClick={() => sendPlaylistItemToPreview(songToPlaylistItem(selectedSong), 0)}
                      >
                        Preview
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        className="h-7 text-xs"
                        onClick={() => void addToPlaylist(songToPlaylistItem(selectedSong))}
                      >
                        <ListPlus className="h-3.5 w-3.5" /> + Schedule
                      </Button>
                      <Button
                        size="sm"
                        variant="live"
                        className="h-7 text-xs"
                        onClick={() => void sendItemDirectlyToLive(songToPlaylistItem(selectedSong), 0)}
                      >
                        <Send className="h-3 w-3" /> Live
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2 text-xs"
                        onClick={() => {
                          setSongForm({
                            id: selectedSong.id,
                            title: selectedSong.title,
                            artist: selectedSong.artist,
                            category: selectedSong.category,
                            theme: selectedSong.theme,
                            notes: selectedSong.notes,
                            rawLyrics: selectedSong.rawLyrics,
                          });
                          setSongModalOpen(true);
                        }}
                        title="Edit Lagu"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2 text-xs text-rose-500 hover:text-rose-600"
                        onClick={async () => {
                          await api.deleteSong(selectedSong.id);
                          await loadSongs();
                          notify(`Lagu "${selectedSong.title}" dihapus.`);
                        }}
                        title="Hapus Lagu"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 max-h-[165px] overflow-y-auto pr-1">
                    {generateSlidesFromLyrics(selectedSong.rawLyrics, previewState.typography.displayMode).map((sl, i) => (
                      <button
                        key={sl.id}
                        type="button"
                        onClick={() => sendPlaylistItemToPreview(songToPlaylistItem(selectedSong), i)}
                        onDoubleClick={() => void sendItemDirectlyToLive(songToPlaylistItem(selectedSong), i)}
                        className="text-left rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111420] p-2 hover:border-violet-500 transition-colors"
                      >
                        <p className={`text-[10px] font-semibold uppercase ${getSectionLabelColor(sl.sectionType)}`}>
                          {i + 1}. {sl.label}
                        </p>
                        <p className="text-[11px] text-slate-700 dark:text-slate-200 line-clamp-2 mt-0.5">{sl.text}</p>
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <p className="text-xs text-slate-500 m-auto">Pilih lagu di daftar kiri.</p>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: BIBLE & VOICE SEARCH (Multi-Verse EasyWorship Flow) */}
        {activeTab === 'bible' && (
          <div className="p-3 space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedVersionId}
                onChange={(e) => setSelectedVersionId(e.target.value)}
                className="h-8 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0D14] text-slate-900 dark:text-slate-100 px-2 text-xs"
              >
                {versions.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.code} — {v.name}
                  </option>
                ))}
              </select>
              <select
                value={selectedBook}
                onChange={(e) => {
                  setSelectedBook(e.target.value);
                  setSelectedChapter(1);
                  setBibleSearchResults(null);
                }}
                className="h-8 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0D14] text-slate-900 dark:text-slate-100 px-2 text-xs"
              >
                {BIBLE_BOOKS.map((b) => (
                  <option key={b.number} value={b.nameId}>
                    {b.nameId}
                  </option>
                ))}
              </select>
              <select
                value={selectedChapter}
                onChange={(e) => {
                  setSelectedChapter(Number(e.target.value));
                  setBibleSearchResults(null);
                }}
                className="h-8 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0D14] text-slate-900 dark:text-slate-100 px-2 text-xs w-24"
              >
                {Array.from({ length: currentBookMeta.chapters }, (_, i) => i + 1).map((ch) => (
                  <option key={ch} value={ch}>
                    Pasal {ch}
                  </option>
                ))}
              </select>

              <form onSubmit={(e) => void handleSearchBible(e)} className="flex-1 min-w-[210px] flex gap-1.5">
                <Input
                  value={bibleSearchQuery}
                  onChange={(e) => setBibleSearchQuery(e.target.value)}
                  placeholder='Ketik "Mazmur 23:1-6", "Yohanes 3:16", atau topik...'
                  className="h-8 text-xs"
                />
                <Button type="submit" size="sm" variant="secondary" className="h-8 text-xs">
                  Cari
                </Button>
                <Button
                  type="button"
                  size="sm"
                  className="h-8 text-xs whitespace-nowrap"
                  disabled={aiBibleBusy}
                  onClick={() => void handleAiBibleSearch()}
                >
                  <Sparkles className="h-3.5 w-3.5" /> AI Ayat
                </Button>
              </form>

              <Button
                size="sm"
                variant={isListening ? 'destructive' : 'secondary'}
                className="h-8 text-xs"
                onClick={() => void toggleVoiceMic()}
                title="Cari ayat dengan suara"
              >
                {isListening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" />}
                {isListening ? 'Stop' : 'Suara'}
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="h-8 text-xs whitespace-nowrap"
                disabled={syncingBook}
                onClick={async () => {
                  setSyncingBook(true);
                  notify(`Menyimpan seluruh kitab ${selectedBook} ke cache offline SQLite...`);
                  try {
                    const res = await api.syncBibleBook(selectedVersionId, selectedBook);
                    notify(`Kitab ${res.bookName} (${res.chaptersSynced}/${res.chaptersTotal} pasal) siap offline!`);
                    const refreshed = await api.getBibleVerses(selectedVersionId, selectedBook, selectedChapter);
                    setVerses(refreshed);
                  } catch (err) {
                    notify(err instanceof Error ? err.message : 'Gagal menyinkronkan kitab');
                  } finally {
                    setSyncingBook(false);
                  }
                }}
                title="Unduh seluruh pasal kitab ini dari Alkitab API ke SQLite lokal agar siap dipakai tanpa internet"
              >
                <Download className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                {syncingBook ? 'Menyimpan...' : 'Simpan Kitab'}
              </Button>
              <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => setBibleImportOpen(true)}>
                <FileUp className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" /> Impor
              </Button>
            </div>

            {aiBibleSummary && (
              <div className="rounded-lg border border-cyan-500/30 bg-cyan-50 dark:bg-cyan-950/25 px-3 py-1.5 text-xs text-cyan-900 dark:text-cyan-200 flex items-center justify-between gap-2">
                <span>
                  {aiBibleSummary}
                  {voiceResult ? ` · ${voiceResult.engineUsed}` : ''}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setBibleSearchResults(null);
                    setAiBibleSummary(null);
                    setVoiceResult(null);
                  }}
                  className="text-slate-500 hover:text-slate-900 dark:hover:text-white shrink-0"
                >
                  Reset
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
              <div className="lg:col-span-8 max-h-[195px] overflow-y-auto space-y-1.5 pr-1">
                {visibleVerses.map((v) => (
                  <div
                    key={`${v.versionId}-${v.id}`}
                    onClick={() => {
                      const { item, startIndex } = versesToPlaylistItem(visibleVerses, v.id);
                      sendPlaylistItemToPreview(item, startIndex);
                    }}
                    onDoubleClick={() => {
                      const { item, startIndex } = versesToPlaylistItem(visibleVerses, v.id);
                      void sendItemDirectlyToLive(item, startIndex);
                    }}
                    className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0D14] hover:border-cyan-500/50 cursor-pointer p-2.5 flex items-start justify-between gap-3 transition-colors"
                  >
                    <div className="min-w-0">
                      <span className="text-[11px] font-bold text-cyan-700 dark:text-cyan-400 tabular-nums">
                        {v.bookName} {v.chapter}:{v.verse} ({v.versionCode || 'TB'})
                      </span>
                      <p className="text-xs text-slate-800 dark:text-slate-200 mt-0.5 leading-relaxed">{v.text}</p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-6 px-2 text-[10px]"
                        onClick={() => {
                          const { item, startIndex } = versesToPlaylistItem(visibleVerses, v.id);
                          sendPlaylistItemToPreview(item, startIndex);
                        }}
                      >
                        Preview
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        className="h-6 px-2 text-[10px]"
                        onClick={() => {
                          const { item } = versesToPlaylistItem([v]);
                          void addToPlaylist(item);
                        }}
                      >
                        + Sched
                      </Button>
                      <Button
                        size="sm"
                        variant="live"
                        className="h-6 px-2 text-[10px]"
                        onClick={() => {
                          const { item, startIndex } = versesToPlaylistItem(visibleVerses, v.id);
                          void sendItemDirectlyToLive(item, startIndex);
                        }}
                      >
                        Live
                      </Button>
                      <button
                        type="button"
                        onClick={async () => {
                          const cmp = await api.compareBibleVerse(v.bookName, v.chapter, v.verse);
                          setCompareVerses(cmp);
                        }}
                        className="p-1 text-slate-400 hover:text-cyan-500"
                        title="Bandingkan Terjemahan"
                      >
                        <Columns2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await api.addBibleBookmark({
                            versionId: v.versionId,
                            bookName: v.bookName,
                            chapter: v.chapter,
                            verse: v.verse,
                            highlightColor: '#7c3aed',
                            note: 'Bookmark konsol',
                          });
                          setBookmarks(await api.getBibleBookmarks());
                          notify('Bookmark disimpan.');
                        }}
                        className="p-1 text-slate-400 hover:text-violet-500"
                        title="Bookmark Ayat"
                      >
                        <Bookmark className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
                {bibleLoading && visibleVerses.length === 0 && (
                  <p className="text-xs text-cyan-600 dark:text-cyan-400 py-6 text-center">
                    Mengambil pasal {selectedBook} {selectedChapter} dari Alkitab API (TB) &amp; menyimpan ke cache offline...
                  </p>
                )}
                {!bibleLoading && visibleVerses.length === 0 && (
                  <p className="text-xs text-slate-500 py-6 text-center">
                    Belum ada ayat untuk pasal/pencarian ini. Gunakan pencarian cepat (mis. &quot;Mazmur 23:1-6&quot;) atau Impor Alkitab.
                  </p>
                )}
              </div>

              <div className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0D14] p-2.5 max-h-[195px] overflow-y-auto space-y-2">
                {compareVerses.length > 0 ? (
                  <>
                    <div className="flex items-center justify-between">
                      <p className="text-[11px] font-bold text-cyan-700 dark:text-cyan-400">Perbandingan Versi</p>
                      <button
                        type="button"
                        onClick={() => setCompareVerses([])}
                        className="text-[10px] text-slate-400 hover:text-slate-700 dark:hover:text-white"
                      >
                        Tutup
                      </button>
                    </div>
                    {compareVerses.map((c) => (
                      <div key={c.id} className="text-xs border-b border-slate-200 dark:border-slate-800 pb-1.5">
                        <span className="font-semibold text-violet-700 dark:text-violet-300">{c.versionCode}: </span>
                        <span className="text-slate-700 dark:text-slate-300">{c.text}</span>
                      </div>
                    ))}
                  </>
                ) : (
                  <>
                    <p className="text-[11px] font-bold text-violet-700 dark:text-violet-300">
                      Bookmark Ayat ({bookmarks.length})
                    </p>
                    {bookmarks.slice(0, 6).map((b) => (
                      <div
                        key={b.id}
                        className="text-xs border-b border-slate-200 dark:border-slate-800 pb-1.5 flex items-center justify-between gap-2"
                      >
                        <span className="text-slate-700 dark:text-slate-300 truncate">
                          {b.bookName} {b.chapter}:{b.verse}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedBook(b.bookName);
                            setSelectedChapter(b.chapter);
                            setBibleSearchResults(null);
                          }}
                          className="text-[10px] text-cyan-600 dark:text-cyan-400 hover:underline"
                        >
                          Buka
                        </button>
                      </div>
                    ))}
                    <p className="text-[10px] text-slate-500 pt-1">
                      Tips: Klik ayat di kiri untuk memuat satu pasal ke Preview, lalu tekan Panah Kanan / Spasi untuk lanjut ke ayat berikutnya.
                    </p>
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: MEDIA LIBRARY + INTEGRATED AV DECK */}
        {activeTab === 'media' && (
          <div className="p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 overflow-x-auto">
                {MEDIA_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setMediaCat(cat)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium whitespace-nowrap ${
                      mediaCat === cat
                        ? 'bg-violet-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <Input
                  value={mediaQuery}
                  onChange={(e) => setMediaQuery(e.target.value)}
                  placeholder="Cari latar / video / audio..."
                  className="h-8 w-44 text-xs"
                />
                <label className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-violet-600 text-white text-xs font-medium cursor-pointer hover:bg-violet-500 whitespace-nowrap">
                  <Upload className="h-3.5 w-3.5" /> {uploadingMedia ? 'Mengunggah...' : 'Impor Media'}
                  <input
                    type="file"
                    accept="image/*,video/*,audio/*,.mkv,.flac"
                    onChange={handleMediaUpload}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            {selectedAvMedia && (
              <div className="rounded-lg border border-cyan-500/35 bg-cyan-50 dark:bg-cyan-950/20 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <Film className="h-4 w-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
                  <span className="font-semibold text-slate-900 dark:text-white truncate">{selectedAvMedia.title}</span>
                  <span className="text-[10px] uppercase text-slate-500">{selectedAvMedia.mediaType}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button
                    size="sm"
                    variant="live"
                    className="h-7 text-xs"
                    onClick={() =>
                      void updateLive({
                        activeMediaUrl: selectedAvMedia.url,
                        activeMediaType: selectedAvMedia.mediaType === 'audio' ? 'audio' : 'video',
                        mediaIsPlaying: true,
                        mediaVolume: 1,
                        isBlackScreen: false,
                        isLogoScreen: false,
                        isClearScreen: selectedAvMedia.mediaType === 'video',
                      })
                    }
                  >
                    <Send className="h-3 w-3" /> Putar di Proyektor
                  </Button>
                  <Button size="sm" variant="secondary" className="h-7 text-xs" onClick={() => fadeOutLiveAudio()}>
                    <VolumeX className="h-3 w-3 text-amber-500" /> Fade Audio
                  </Button>
                  <button
                    type="button"
                    onClick={() => setSelectedAvMedia(null)}
                    className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5 max-h-[200px] overflow-y-auto pr-1">
              {mediaItems.map((m) => (
                <div
                  key={m.id}
                  className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0D14] overflow-hidden flex flex-col"
                >
                  <div className="aspect-video bg-black relative">
                    {m.mediaType === 'image' ? (
                      <img src={m.url} alt={m.title} className="w-full h-full object-cover" />
                    ) : m.mediaType === 'video' ? (
                      <video src={m.url} muted className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-cyan-400 text-xs font-semibold">
                        AUDIO TRACK
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={async () => {
                        await api.updateMedia(m.id, { isFavorite: !m.isFavorite });
                        await loadMedia();
                      }}
                      className="absolute top-1.5 right-1.5 p-1 rounded-full bg-black/60 text-amber-300"
                    >
                      <Star className={`h-3 w-3 ${m.isFavorite ? 'fill-amber-300' : ''}`} />
                    </button>
                  </div>
                  <div className="p-2 space-y-1.5">
                    <p className="text-[11px] font-medium text-slate-900 dark:text-white truncate">{m.title}</p>
                    <p className="text-[10px] text-slate-500 tabular-nums">{formatBytes(m.fileSize)}</p>
                    <div className="flex flex-wrap gap-1">
                      {m.mediaType !== 'audio' && (
                        <>
                          <button
                            type="button"
                            onClick={() => applyBackground(m.url, m.mediaType === 'video' ? 'video' : 'image', 'preview')}
                            className="rounded border border-slate-300 dark:border-slate-700 px-1.5 py-0.5 text-[10px] text-slate-700 dark:text-slate-200 hover:border-violet-500"
                          >
                            BG Prev
                          </button>
                          <button
                            type="button"
                            onClick={() => applyBackground(m.url, m.mediaType === 'video' ? 'video' : 'image', 'live')}
                            className="rounded border border-cyan-500/40 bg-cyan-500/10 px-1.5 py-0.5 text-[10px] text-cyan-700 dark:text-cyan-300"
                          >
                            BG Live
                          </button>
                          <button
                            type="button"
                            onClick={() => applyBackground(m.url, m.mediaType === 'video' ? 'video' : 'image', 'all')}
                            className="rounded border border-violet-500/40 bg-violet-500/10 px-1.5 py-0.5 text-[10px] text-violet-700 dark:text-violet-300"
                            title="Terapkan latar ke seluruh Schedule & Live"
                          >
                            Semua
                          </button>
                        </>
                      )}
                      {(m.mediaType === 'video' || m.mediaType === 'audio') && (
                        <button
                          type="button"
                          onClick={() => setSelectedAvMedia(m)}
                          className="rounded border border-emerald-500/40 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] text-emerald-700 dark:text-emerald-300"
                        >
                          Putar
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 4: THEMES & DYNAMIC TYPOGRAPHY */}
        {activeTab === 'themes' && (
          <div className="p-3 grid grid-cols-1 md:grid-cols-12 gap-4 text-xs">
            {/* Presets */}
            <div className="md:col-span-4 space-y-2">
              <p className="font-semibold text-slate-900 dark:text-white">Preset Tema EasyWorship</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {THEME_PRESETS.map((preset) => (
                  <button
                    key={preset.name}
                    type="button"
                    onClick={() => handleApplyThemePreset(preset)}
                    className="text-left rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0D14] hover:border-violet-500 p-2 transition-colors"
                  >
                    <p className="font-semibold text-slate-900 dark:text-white text-[11px]">{preset.name}</p>
                    <p className="text-[10px] text-slate-500 line-clamp-1">{preset.desc}</p>
                  </button>
                ))}
              </div>
              <p className="font-semibold text-slate-900 dark:text-white pt-1">Mode Tampilan Lirik</p>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    ['single_line', 'Single Line'],
                    ['double_line', 'Double Line'],
                    ['paragraph', 'Paragraf'],
                    ['progressive', 'Bertahap'],
                  ] as Array<[LyricsDisplayMode, string]>
                ).map(([m, label]) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => handleChangeDisplayMode(m)}
                    className={`px-2 py-1.5 rounded-lg border text-left ${
                      previewState.typography.displayMode === m
                        ? 'border-cyan-500 bg-cyan-50 dark:bg-cyan-950/35 text-cyan-800 dark:text-cyan-300 font-medium'
                        : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Sliders */}
            <div className="md:col-span-4 space-y-2.5">
              <div>
                <label className="text-slate-600 dark:text-slate-400 block mb-1 tabular-nums">
                  Ukuran Huruf Maksimum: {previewState.typography.maxFontSize}px
                </label>
                <Slider
                  value={[previewState.typography.maxFontSize]}
                  min={52}
                  max={140}
                  onValueChange={([v]) =>
                    setPreviewState((p) => ({ ...p, typography: { ...p.typography, maxFontSize: v } }))
                  }
                />
              </div>
              <div>
                <label className="text-slate-600 dark:text-slate-400 block mb-1 tabular-nums">
                  Safe Area Padding: {previewState.typography.safeAreaPaddingPct}%
                </label>
                <Slider
                  value={[previewState.typography.safeAreaPaddingPct]}
                  min={4}
                  max={18}
                  onValueChange={([v]) =>
                    setPreviewState((p) => ({ ...p, typography: { ...p.typography, safeAreaPaddingPct: v } }))
                  }
                />
              </div>
              <div>
                <label className="text-slate-600 dark:text-slate-400 block mb-1 tabular-nums">
                  Gelap Overlay Latar: {Math.round(previewState.typography.backgroundOverlayOpacity * 100)}%
                </label>
                <Slider
                  value={[Math.round(previewState.typography.backgroundOverlayOpacity * 100)]}
                  min={0}
                  max={85}
                  onValueChange={([v]) =>
                    setPreviewState((p) => ({
                      ...p,
                      typography: { ...p.typography, backgroundOverlayOpacity: v / 100 },
                    }))
                  }
                />
              </div>
              <div>
                <label className="text-slate-600 dark:text-slate-400 block mb-1">Jenis Huruf &amp; Perataan</label>
                <div className="flex items-center gap-1.5">
                  <select
                    value={previewState.typography.fontFamily}
                    onChange={(e) =>
                      setPreviewState((p) => ({ ...p, typography: { ...p.typography, fontFamily: e.target.value } }))
                    }
                    className="flex-1 h-8 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0D14] px-2 text-xs"
                  >
                    <option value="Plus Jakarta Sans">Plus Jakarta Sans</option>
                    <option value="DM Sans">DM Sans</option>
                    <option value="Georgia">Georgia (Serif Klasik)</option>
                    <option value="Arial">Arial (Standar Proyektor)</option>
                  </select>
                  {(
                    [
                      ['left', AlignLeft],
                      ['center', AlignCenter],
                      ['right', AlignRight],
                    ] as const
                  ).map(([al, Icon]) => (
                    <button
                      key={al}
                      type="button"
                      onClick={() =>
                        setPreviewState((p) => ({ ...p, typography: { ...p.typography, textAlign: al } }))
                      }
                      className={`h-8 w-8 rounded-lg border flex items-center justify-center ${
                        previewState.typography.textAlign === al
                          ? 'border-violet-500 bg-violet-500/15 text-violet-600 dark:text-violet-300'
                          : 'border-slate-200 dark:border-slate-800 text-slate-500'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Effects & Transition */}
            <div className="md:col-span-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-slate-700 dark:text-slate-300">Bayangan Teks (Shadow)</span>
                <Switch
                  checked={previewState.typography.textShadow}
                  onCheckedChange={(v) =>
                    setPreviewState((p) => ({ ...p, typography: { ...p.typography, textShadow: v } }))
                  }
                />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-700 dark:text-slate-300">Garis Luar (Outline)</span>
                <Switch
                  checked={previewState.typography.textOutline}
                  onCheckedChange={(v) =>
                    setPreviewState((p) => ({ ...p, typography: { ...p.typography, textOutline: v } }))
                  }
                />
              </div>
              <div>
                <p className="font-semibold text-slate-900 dark:text-white mb-1">Transisi Slide</p>
                <div className="grid grid-cols-4 gap-1">
                  {(['none', 'fade', 'slide', 'zoom'] as SlideTransition[]).map((tr) => (
                    <button
                      key={tr}
                      type="button"
                      onClick={() => {
                        setPreviewState((p) => ({ ...p, typography: { ...p.typography, transition: tr } }));
                        void updateLive({ typography: { ...liveState.typography, transition: tr } });
                      }}
                      className={`px-2 py-1 rounded border uppercase text-[10px] ${
                        liveState.typography.transition === tr
                          ? 'border-violet-500 bg-violet-500/15 text-violet-700 dark:text-violet-200 font-semibold'
                          : 'border-slate-200 dark:border-slate-800 text-slate-500'
                      }`}
                    >
                      {tr}
                    </button>
                  ))}
                </div>
              </div>
              <Button
                size="sm"
                variant="live"
                className="w-full"
                onClick={() => {
                  void updateLive({ typography: previewState.typography });
                  notify('Tema & tipografi diterapkan ke Live Proyektor.');
                }}
              >
                <Sliders className="h-3.5 w-3.5" /> Terapkan Gaya ke Live Proyektor
              </Button>
            </div>
          </div>
        )}

        {/* TAB 5: FREE GOOGLE AI DOCK (gemini-4-hydrogen) */}
        {activeTab === 'ai' && (
          <div className="p-3 space-y-2.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {(
                  [
                    ['sermon', 'Slide Khotbah AI', FileText],
                    ['backdrop', 'Latar 16:9 Gratis', ImageIcon],
                    ['announcement', 'Warta & Alert AI', Megaphone],
                  ] as const
                ).map(([k, label, Icon]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setAiTool(k)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium ${
                      aiTool === k
                        ? 'bg-violet-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" /> {label}
                  </button>
                ))}
              </div>
              <span className="text-[11px] text-slate-500">
                Didukung Google AI Gratis (Gemini 4 Hydrogen) · Otomatis terhubung ke Schedule &amp; Proyektor
              </span>
            </div>

            {aiTool === 'sermon' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
                <div className="lg:col-span-6 space-y-2">
                  <Input
                    value={sermonTitle}
                    onChange={(e) => setSermonTitle(e.target.value)}
                    placeholder="Judul Khotbah"
                    className="h-8 text-xs"
                  />
                  <Textarea
                    rows={3}
                    value={sermonNotes}
                    onChange={(e) => setSermonNotes(e.target.value)}
                    placeholder="Tempel catatan khotbah pendeta di sini..."
                    className="text-xs"
                  />
                  <Button size="sm" variant="live" disabled={aiBusy} onClick={() => void handleGenerateSermonSlides()}>
                    <Sparkles className="h-3.5 w-3.5" /> {aiBusy ? 'Menyusun Slide...' : 'Ubah Jadi Slide Khotbah'}
                  </Button>
                </div>
                <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0D14] p-2.5 max-h-[165px] overflow-y-auto space-y-2">
                  {sermonResult ? (
                    <>
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-semibold text-slate-900 dark:text-white truncate">
                          {sermonResult.title} ({sermonResult.slides.length} slide)
                        </p>
                        <div className="flex gap-1 shrink-0">
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-6 px-2 text-[10px]"
                            onClick={() =>
                              sendPlaylistItemToPreview(
                                {
                                  id: `sermon-${Date.now()}`,
                                  type: 'sermon',
                                  title: sermonResult.title,
                                  subtitle: 'Khotbah',
                                  slides: sermonResult.slides,
                                  backgroundUrl: '/src/assets/images/bg_worship_abstract_waves_1795844117461.jpg',
                                  backgroundType: 'image',
                                },
                                0
                              )
                            }
                          >
                            Preview
                          </Button>
                          <Button
                            size="sm"
                            variant="live"
                            className="h-6 px-2 text-[10px]"
                            onClick={() =>
                              void addToPlaylist({
                                id: `sermon-${Date.now()}`,
                                type: 'sermon',
                                title: sermonResult.title,
                                subtitle: 'Khotbah',
                                slides: sermonResult.slides,
                                backgroundUrl: '/src/assets/images/bg_worship_abstract_waves_1795844117461.jpg',
                                backgroundType: 'image',
                              })
                            }
                          >
                            + Schedule
                          </Button>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {sermonResult.slides.map((sl, i) => (
                          <div key={sl.id} className="rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111420] p-1.5">
                            <p className="text-[10px] font-semibold text-cyan-600 dark:text-cyan-400">
                              {i + 1}. {sl.label}
                            </p>
                            <p className="text-[11px] text-slate-700 dark:text-slate-200 line-clamp-2">{sl.text}</p>
                          </div>
                        ))}
                      </div>
                    </>
                  ) : (
                    <p className="text-slate-500">
                      Tempel ringkasan khotbah pendeta di kiri. Google AI akan memecahnya menjadi slide proyektor yang rapi dan mengecek ayat Alkitab lokal secara otomatis.
                    </p>
                  )}
                </div>
              </div>
            )}

            {aiTool === 'backdrop' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
                <div className="lg:col-span-6 space-y-2">
                  <Textarea
                    rows={2}
                    value={backdropPrompt}
                    onChange={(e) => setBackdropPrompt(e.target.value)}
                    placeholder="Deskripsikan suasana latar ibadah 16:9..."
                    className="text-xs"
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={backdropMood}
                      onChange={(e) =>
                        setBackdropMood(e.target.value as 'worship' | 'praise' | 'scripture' | 'sermon' | 'communion')
                      }
                      className="h-8 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0D14] px-2 text-xs"
                    >
                      <option value="worship">Suasana Penyembahan (Teduh)</option>
                      <option value="praise">Suasana Pujian (Hangat)</option>
                      <option value="scripture">Pembacaan Alkitab (Biru Dalam)</option>
                      <option value="sermon">Khotbah (Minimalis Bersih)</option>
                      <option value="communion">Perjamuan Kudus (Khidmat)</option>
                    </select>
                    <Button size="sm" variant="live" disabled={aiBusy} onClick={() => void handleGenerateFreeBackdrop()}>
                      <Wand2 className="h-3.5 w-3.5" /> {aiBusy ? 'Mendesain...' : 'Desain Latar 16:9 Gratis'}
                    </Button>
                  </div>
                </div>
                <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0D14] p-2.5 flex items-center gap-3">
                  {backdropResult ? (
                    <>
                      <img
                        src={backdropResult.url}
                        alt={backdropResult.title}
                        className="w-40 aspect-video rounded-lg object-cover border border-slate-700 shrink-0"
                      />
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <p className="font-semibold text-slate-900 dark:text-white truncate">{backdropResult.title}</p>
                        <p className="text-[11px] text-slate-500">
                          Tersimpan di Media Library · Zona gelap aman untuk lirik
                        </p>
                        <div className="flex flex-wrap gap-1">
                          <Button size="sm" variant="outline" className="h-6 px-2 text-[10px]" onClick={() => applyBackground(backdropResult.url, 'image', 'preview')}>
                            BG Preview
                          </Button>
                          <Button size="sm" variant="live" className="h-6 px-2 text-[10px]" onClick={() => applyBackground(backdropResult.url, 'image', 'live')}>
                            BG Live
                          </Button>
                          <Button size="sm" variant="secondary" className="h-6 px-2 text-[10px]" onClick={() => applyBackground(backdropResult.url, 'image', 'all')}>
                            BG Semua
                          </Button>
                        </div>
                      </div>
                    </>
                  ) : (
                    <p className="text-slate-500">
                      Google AI merancang latar belakang vektor HD 1920×1080 gratis tanpa kuota gambar berbayar, langsung tersimpan ke Media Library.
                    </p>
                  )}
                </div>
              </div>
            )}

            {aiTool === 'announcement' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
                <div className="lg:col-span-6 space-y-2">
                  <Textarea
                    rows={3}
                    value={annRawText}
                    onChange={(e) => setAnnRawText(e.target.value)}
                    placeholder="Tempel teks warta jemaat dari WhatsApp sekretariat..."
                    className="text-xs"
                  />
                  <Button size="sm" variant="live" disabled={aiBusy} onClick={() => void handleGenerateAnnouncementSlides()}>
                    <Megaphone className="h-3.5 w-3.5" /> {aiBusy ? 'Memformat Warta...' : 'Buat Slide Warta & Live Alert'}
                  </Button>
                </div>
                <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0D14] p-2.5 max-h-[165px] overflow-y-auto space-y-2">
                  {annResult ? (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-semibold text-slate-900 dark:text-white">
                          {annResult.title} ({annResult.slides.length} slide)
                        </p>
                        <div className="flex gap-1">
                          <Button
                            size="sm"
                            variant="secondary"
                            className="h-6 px-2 text-[10px]"
                            onClick={() =>
                              void addToPlaylist({
                                id: `ann-${Date.now()}`,
                                type: 'announcement',
                                title: annResult.title,
                                slides: annResult.slides,
                                backgroundUrl: '/src/assets/images/bg_worship_golden_sky_1795844115592.jpg',
                                backgroundType: 'image',
                              })
                            }
                          >
                            + Schedule
                          </Button>
                          {annResult.shortAlert && (
                            <Button
                              size="sm"
                              variant="live"
                              className="h-6 px-2 text-[10px]"
                              onClick={() => {
                                void updateLive({ alertMessage: annResult.shortAlert, alertVisible: true });
                                notify('Live Alert dari warta ditampilkan di proyektor!');
                              }}
                            >
                              Tayangkan Alert
                            </Button>
                          )}
                        </div>
                      </div>
                      {annResult.shortAlert && (
                        <p className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-500/10 rounded px-2 py-1">
                          Alert singkat: {annResult.shortAlert}
                        </p>
                      )}
                      {annResult.slides.map((sl, i) => (
                        <p key={sl.id} className="text-[11px] text-slate-700 dark:text-slate-300">
                          <strong>{i + 1}.</strong> {sl.text}
                        </p>
                      ))}
                    </>
                  ) : (
                    <p className="text-slate-500">
                      Tempel pesan WhatsApp warta jemaat. Google AI akan merapikannya menjadi slide pengumuman + baris Live Alert pendek.
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 6: STAGE & REMOTE LAN */}
        {activeTab === 'stage_remote' && (
          <div className="p-3 grid grid-cols-1 lg:grid-cols-12 gap-3 text-xs">
            <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0D14] p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900 dark:text-white">Kontrol Stage Display (WL &amp; Pemusik)</span>
                <span className="font-mono tabular-nums text-lg text-cyan-600 dark:text-cyan-400">
                  {String(Math.floor(stageState.countdownSeconds / 60)).padStart(2, '0')}:
                  {String(stageState.countdownSeconds % 60).padStart(2, '0')}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <Button
                  size="sm"
                  variant="secondary"
                  className="h-7 text-xs"
                  onClick={() => void updateStage({ countdownRunning: !stageState.countdownRunning })}
                >
                  {stageState.countdownRunning ? 'Pause' : 'Start Countdown'}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs"
                  onClick={() => void updateStage({ countdownSeconds: 300, countdownRunning: false })}
                >
                  05:00
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs"
                  onClick={() => void updateStage({ countdownSeconds: 600, countdownRunning: false })}
                >
                  10:00
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs"
                  onClick={() => void updateStage({ serviceTimerRunning: !stageState.serviceTimerRunning })}
                >
                  {stageState.serviceTimerRunning ? 'Stop Timer Ibadah' : 'Start Timer Ibadah'}
                </Button>
              </div>
              <div className="flex gap-1.5">
                <Input
                  value={stageMsgDraft}
                  onChange={(e) => setStageMsgDraft(e.target.value)}
                  placeholder="Kirim pesan panggung ke WL / Pemusik..."
                  className="h-8 text-xs"
                />
                <Button size="sm" className="h-8 text-xs" onClick={() => void updateStage({ stageMessage: stageMsgDraft })}>
                  Kirim
                </Button>
                {stageState.stageMessage && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-8 text-xs"
                    onClick={() => {
                      setStageMsgDraft('');
                      void updateStage({ stageMessage: '' });
                    }}
                  >
                    Hapus
                  </Button>
                )}
              </div>
            </div>

            <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0D14] p-3 flex items-center gap-4">
              <div className="bg-white p-2 rounded-lg border border-slate-200 shrink-0">
                <QRCodeSVG value={primaryLanUrl} size={92} />
              </div>
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900 dark:text-white flex items-center gap-1">
                    <Smartphone className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" /> LAN Remote HP
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await api.regeneratePairingCode();
                      setRemoteInfo((p) => ({ ...p, pairingCode: res.pairingCode }));
                      notify('Kode pairing baru dibuat.');
                    }}
                    className="text-cyan-600 dark:text-cyan-400 hover:underline inline-flex items-center gap-1 text-[11px]"
                  >
                    <RefreshCw className="h-3 w-3" /> Reset Kode
                  </button>
                </div>
                <p className="font-mono text-xl font-bold tracking-widest text-violet-700 dark:text-violet-300 tabular-nums">
                  {remoteInfo.pairingCode}
                </p>
                <p className="text-[10px] text-slate-500 truncate">{primaryLanUrl}</p>
                <div className="flex items-center justify-between text-[10px] text-slate-500">
                  <span>Perangkat terhubung: {remoteDevices.length}</span>
                  <a
                    href="/?view=remote"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-violet-600 dark:text-violet-400 hover:underline inline-flex items-center gap-0.5"
                  >
                    Buka Remote <ExternalLink className="h-2.5 w-2.5" />
                  </a>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* MODALS */}
      {/* Quick Add Schedule Item */}
      <Dialog open={quickItemModalOpen} onOpenChange={setQuickItemModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Tambah Item Cepat ke Schedule</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 mt-2">
            <select
              value={quickItemForm.type}
              onChange={(e) => setQuickItemForm((p) => ({ ...p, type: e.target.value as 'announcement' | 'sermon' | 'countdown' }))}
              className="w-full h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0E111A] px-3 text-sm text-slate-900 dark:text-white"
            >
              <option value="announcement">Pengumuman / Warta Jemaat</option>
              <option value="sermon">Poin Khotbah</option>
              <option value="countdown">Countdown Slide</option>
            </select>
            <Input
              value={quickItemForm.title}
              onChange={(e) => setQuickItemForm((p) => ({ ...p, title: e.target.value }))}
              placeholder="Judul Item"
            />
            <Textarea
              rows={4}
              value={quickItemForm.content}
              onChange={(e) => setQuickItemForm((p) => ({ ...p, content: e.target.value }))}
              placeholder="Isi slide..."
            />
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setQuickItemModalOpen(false)}>Batal</Button>
              <Button
                onClick={async () => {
                  await addToPlaylist({
                    id: `pl-custom-${Date.now()}`,
                    type: quickItemForm.type,
                    title: quickItemForm.title,
                    rawLyrics: quickItemForm.content,
                    slides: generateSlidesFromLyrics(quickItemForm.content, previewState.typography.displayMode),
                    backgroundUrl: '/src/assets/images/bg_worship_abstract_waves_1795844117461.jpg',
                    backgroundType: 'image',
                  });
                  setQuickItemModalOpen(false);
                }}
              >
                Tambahkan ke Schedule
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* AI Liturgy Builder Modal */}
      <Dialog open={aiLiturgyOpen} onOpenChange={setAiLiturgyOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>AI Penyusun Liturgi Ibadah (Gratis)</DialogTitle>
          </DialogHeader>
          <form onSubmit={(e) => void handleBuildAiLiturgy(e)} className="space-y-3 mt-2">
            <Input
              value={aiLiturgyTitle}
              onChange={(e) => setAiLiturgyTitle(e.target.value)}
              placeholder="Nama Ibadah (mis. Ibadah Raya Minggu)"
            />
            <Input
              value={aiLiturgyTopic}
              onChange={(e) => setAiLiturgyTopic(e.target.value)}
              placeholder="Tema Ibadah (mis. Pengharapan di Tengah Badai)"
            />
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Google AI gratis akan memilih lagu dari koleksi lokal dan ayat terverifikasi SQLite untuk menyusun urutan ibadah langsung ke Schedule.
            </p>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setAiLiturgyOpen(false)}>Batal</Button>
              <Button type="submit" disabled={aiLiturgyBusy}>
                <Sparkles className="h-4 w-4" /> {aiLiturgyBusy ? 'Menyusun...' : 'Buat & Muat Schedule'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Song Create/Edit Modal */}
      <Dialog open={songModalOpen} onOpenChange={setSongModalOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{songForm.id ? 'Edit Lagu Ibadah' : 'Tambah Lagu Baru'}</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const slides = generateSlidesFromLyrics(songForm.rawLyrics, previewState.typography.displayMode);
              if (songForm.id) {
                await api.updateSong(songForm.id, { ...songForm, slides });
                notify('Lagu diperbarui.');
              } else {
                await api.createSong({ ...songForm, slides });
                notify('Lagu ditambahkan.');
              }
              setSongModalOpen(false);
              await loadSongs();
            }}
            className="space-y-3 mt-2"
          >
            <div className="grid grid-cols-2 gap-2">
              <Input value={songForm.title} onChange={(e) => setSongForm((p) => ({ ...p, title: e.target.value }))} placeholder="Judul Lagu *" required />
              <Input value={songForm.artist} onChange={(e) => setSongForm((p) => ({ ...p, artist: e.target.value }))} placeholder="Artis / Pengarang" />
              <Input value={songForm.category} onChange={(e) => setSongForm((p) => ({ ...p, category: e.target.value }))} placeholder="Kategori" />
              <Input value={songForm.theme} onChange={(e) => setSongForm((p) => ({ ...p, theme: e.target.value }))} placeholder="Tema" />
            </div>
            <div className="flex flex-wrap justify-between items-center gap-2">
              <span className="text-xs text-slate-500">Gunakan [Bait 1], [Chorus], [Bridge]</span>
              <div className="flex gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={aiSongBusy}
                  onClick={() => void handleAiLyricsTransform('modal', 'format')}
                >
                  <Sparkles className="h-3.5 w-3.5 text-violet-500" /> AI Rapikan &amp; Hapus Chord
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={aiSongBusy}
                  onClick={() => void handleAiLyricsTransform('modal', 'translate')}
                >
                  <Languages className="h-3.5 w-3.5 text-cyan-500" /> AI Bilingual ID/EN
                </Button>
              </div>
            </div>
            <Textarea
              rows={8}
              value={songForm.rawLyrics}
              onChange={(e) => setSongForm((p) => ({ ...p, rawLyrics: e.target.value }))}
              required
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setSongModalOpen(false)}>Batal</Button>
              <Button type="submit">Simpan Lagu</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Bible Import Wizard Modal */}
      <Dialog open={bibleImportOpen} onOpenChange={setBibleImportOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Impor Alkitab (USFM / OSIS / Zefania / JSON / CSV / TXT)</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 mt-2 text-xs">
            <input
              type="file"
              accept=".usfm,.sfm,.xml,.json,.csv,.txt"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                setImportFilename(f.name);
                const r = new FileReader();
                r.onload = async () => {
                  const text = String(r.result || '');
                  setImportContent(text);
                  const rep = await api.validateBibleImport(f.name, text);
                  setImportReport(rep);
                  const baseName = f.name.replace(/\.[^.]+$/, '');
                  const suggestedCode =
                    baseName.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 8) || 'CUSTOM';
                  setImportMeta({
                    code: suggestedCode,
                    name: baseName || 'Alkitab Impor',
                    language: 'Indonesia',
                    copyright: '',
                    sourceInfo: f.name,
                  });
                };
                r.readAsText(f);
              }}
            />
            {importReport && (
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0D14] p-3 space-y-2">
                <p className="font-semibold text-cyan-700 dark:text-cyan-400">
                  Format: {importReport.detectedFormat.toUpperCase()} · {importReport.totalVerses} ayat terdeteksi
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <Input
                    value={importMeta.code}
                    onChange={(e) => setImportMeta((p) => ({ ...p, code: e.target.value }))}
                    placeholder="Kode Versi (mis. TB2)"
                    className="h-8 text-xs"
                  />
                  <Input
                    value={importMeta.name}
                    onChange={(e) => setImportMeta((p) => ({ ...p, name: e.target.value }))}
                    placeholder="Nama Terjemahan"
                    className="h-8 text-xs"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button size="sm" variant="outline" onClick={() => setBibleImportOpen(false)}>Batal</Button>
                  <Button
                    size="sm"
                    variant="live"
                    onClick={async () => {
                      await api.commitBibleImport({
                        filename: importFilename,
                        content: importContent,
                        code: importMeta.code || 'CUSTOM',
                        name: importMeta.name || 'Alkitab Impor',
                        language: importMeta.language,
                        copyright: importMeta.copyright,
                        sourceInfo: importMeta.sourceInfo,
                      });
                      setVersions(await api.getBibleVersions());
                      setBibleImportOpen(false);
                      notify('Terjemahan Alkitab berhasil diimpor.');
                    }}
                  >
                    Simpan Terjemahan
                  </Button>
                </div>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

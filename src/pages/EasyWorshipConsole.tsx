import React, { useCallback, useEffect, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Bookmark,
  BookOpen,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Edit3,
  ExternalLink,
  EyeOff,
  Film,
  FileUp,
  Heart,
  Image as ImageIcon,
  ListPlus,
  Lock,
  Mic,
  MicOff,
  MonitorOff,
  Music2,
  Palette,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Repeat,
  Save,
  Search,
  Send,
  Shuffle,
  Sliders,
  Smartphone,
  Sparkles,
  Square,
  Star,
  Trash2,
  Tv2,
  Unlock,
  Upload,
  Video,
  Volume2,
  VolumeX,
  Wand2,
} from 'lucide-react';
import { api } from '@/src/services/api';
import { useWorshipStore } from '@/src/stores/useWorshipStore';
import { SlideCanvas } from '@/src/components/SlideCanvas';
import { generateSlidesFromLyrics } from '@/src/utils/dynamicLyrics';
import { BIBLE_BOOKS } from '@/src/utils/bibleEngine';
import { formatBytes, formatDuration } from '@/src/lib/utils';
import { Button } from '@/src/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/src/components/ui/controls';
import { Slider, Switch } from '@/src/components/ui/controls';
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
  VoiceModelInfo,
  VoiceSearchResult,
  WorshipService,
} from '@/src/types';

type ResourceTab = 'songs' | 'bible' | 'media' | 'player' | 'themes' | 'ai' | 'stage_remote';

const SONG_CATEGORIES = ['Semua', 'Pujian & Penyembahan', 'Penyembahan', 'Pujian Pembuka', 'Hymn', 'Sekolah Minggu'];
const MEDIA_CATEGORIES: Array<'Semua' | MediaCategory> = [
  'Semua',
  'Worship Backgrounds',
  'Images',
  'Videos',
  'Audio',
  'Announcements',
  'Imported Media',
  'Generated AI Media',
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

  const getSectionBadgeColor = (sectionType?: string) => {
    switch (sectionType) {
      case 'chorus':
        return 'border-l-emerald-400 text-emerald-300';
      case 'bridge':
        return 'border-l-amber-400 text-amber-300';
      case 'pre-chorus':
        return 'border-l-violet-400 text-violet-300';
      case 'scripture':
        return 'border-l-cyan-400 text-cyan-300';
      case 'announcement':
      case 'sermon':
        return 'border-l-rose-400 text-rose-300';
      default:
        return 'border-l-sky-400 text-sky-300';
    }
  };

  const [activeTab, setActiveTab] = useState<ResourceTab>('songs');
  const [inlineEditMode, setInlineEditMode] = useState(false);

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
  const [bibleSearchQuery, setBibleSearchQuery] = useState('');
  const [bibleSearchResults, setBibleSearchResults] = useState<BibleVerse[] | null>(null);
  const [aiBibleSummary, setAiBibleSummary] = useState<string | null>(null);
  const [aiBibleBusy, setAiBibleBusy] = useState(false);
  const [compareVerses, setCompareVerses] = useState<Array<BibleVerse & { versionName: string }>>([]);
  const [bookmarks, setBookmarks] = useState<BibleBookmark[]>([]);
  const [voiceModels, setVoiceModels] = useState<VoiceModelInfo[]>([]);
  const [voiceTranscript, setVoiceTranscript] = useState('');
  const [voiceResult, setVoiceResult] = useState<VoiceSearchResult | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [voiceModalOpen, setVoiceModalOpen] = useState(false);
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

  // Media Library & Player State
  const [mediaItems, setMediaItems] = useState<MediaItem[]>([]);
  const [mediaCat, setMediaCat] = useState<'Semua' | MediaCategory>('Semua');
  const [mediaQuery, setMediaQuery] = useState('');
  const [playerQueue, setPlayerQueue] = useState<MediaItem[]>([]);
  const [playerIdx, setPlayerIdx] = useState(0);
  const [playerPlaying, setPlayerPlaying] = useState(false);
  const [playerTime, setPlayerTime] = useState(0);
  const [playerDuration, setPlayerDuration] = useState(0);
  const [playerVolume, setPlayerVolume] = useState(1);
  const [playerRepeat, setPlayerRepeat] = useState(false);
  const [playerShuffle, setPlayerShuffle] = useState(false);
  const playerRef = useRef<HTMLVideoElement | null>(null);

  // AI Creative Studio State (Google Workflow AI -> .webp & .webm)
  const [aiPrompt, setAiPrompt] = useState('Cahaya keemasan lembut menembus awan di atas perairan tenang, atmosfer ibadah kontemplatif 16:9 tanpa tulisan');
  const [aiDesignTopic, setAiDesignTopic] = useState('Kasih Setia Tuhan di Tengah Badai');
  const [aiImgModel, setAiImgModel] = useState<'gemini-3.1-flash-lite-image' | 'gemini-nano-banana-2.1'>('gemini-3.1-flash-lite-image');
  const [aiEnhancePrompt, setAiEnhancePrompt] = useState(true);
  const [aiLastImgUrl, setAiLastImgUrl] = useState<string | null>(null);
  const [aiLastInteractionId, setAiLastInteractionId] = useState<string | null>(null);
  const [aiLastVidUrl, setAiLastVidUrl] = useState<string | null>(null);
  const [aiWorkflowSteps, setAiWorkflowSteps] = useState<
    Array<{ id: string; name: string; model: string; status: string; detail: string }>
  >([]);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiDesignResult, setAiDesignResult] = useState<{
    themeTitle: string;
    imagePrompt: string;
    paletteHex: string[];
    recommendedFont: string;
    announcementDraft: string;
  } | null>(null);
  const [aiWorshipResult, setAiWorshipResult] = useState<Awaited<ReturnType<typeof api.runWorshipAssistant>> | null>(null);

  // Stage & Remote LAN State
  const [stageMsgDraft, setStageMsgDraft] = useState(stageState.stageMessage || '');
  const [remoteInfo, setRemoteInfo] = useState<{
    pairingCode: string;
    lanIps: string[];
    port: number;
  }>({ pairingCode: '------', lanIps: ['127.0.0.1'], port: 3000 });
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
      const av = list.filter((m) => m.mediaType === 'video' || m.mediaType === 'audio');
      if (av.length > 0 && playerQueue.length === 0) setPlayerQueue(av);
    } catch {
      // ignore
    }
  }, [mediaCat, mediaQuery, playerQueue.length]);

  const loadInitialData = useCallback(async () => {
    try {
      const [srvs, vers, bms, vms, rInfo, rDevs] = await Promise.all([
        api.getServices(),
        api.getBibleVersions(),
        api.getBibleBookmarks(),
        api.getVoiceModels(),
        api.getRemoteInfo(),
        api.getRemoteDevices(),
      ]);
      setServices(srvs);
      if (srvs.length > 0) setSelectedServiceId((prev) => prev || srvs[0].id);
      setVersions(vers);
      const defVer = vers.find((v) => v.isDefault) ?? vers[0];
      if (defVer) setSelectedVersionId(defVer.id);
      setBookmarks(bms);
      setVoiceModels(vms);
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
    api
      .getBibleVerses(selectedVersionId, selectedBook, selectedChapter)
      .then(setVerses)
      .catch(() => {});
  }, [selectedVersionId, selectedBook, selectedChapter]);

  // Helpers to convert Song / Verse / Service Item to PlaylistItem
  const songToPlaylistItem = (song: Song): PlaylistItem => ({
    id: `pl-${song.id}-${Date.now()}`,
    type: 'song',
    sourceId: song.id,
    title: song.title,
    subtitle: song.artist,
    slides:
      song.slides?.length > 0
        ? song.slides
        : generateSlidesFromLyrics(
            song.rawLyrics,
            previewState.typography.displayMode,
            previewState.typography.longTextPolicy
          ),
    backgroundUrl:
      previewState.item?.backgroundUrl || '/src/assets/images/bg_worship_light_rays_1795844114752.jpg',
    backgroundType: previewState.item?.backgroundType || 'image',
    operatorNotes: song.notes,
  });

  const verseToPlaylistItem = (v: BibleVerse): PlaylistItem => {
    const ref = `${v.bookName} ${v.chapter}:${v.verse}`;
    return {
      id: `bible-${v.versionId}-${v.bookNumber}-${v.chapter}-${v.verse}-${Date.now()}`,
      type: 'bible',
      title: `${ref} (${v.versionCode || 'TB'})`,
      subtitle: v.bookName,
      backgroundUrl: '/src/assets/images/bg_worship_ocean_calm_1795844116168.jpg',
      backgroundType: 'image',
      slides: [
        {
          id: `slide-${v.id}`,
          label: ref,
          sectionType: 'scripture',
          text: settings.bible.showVerseNumbers ? `${v.verse}. ${v.text}` : v.text,
          lines: [v.text],
          reference: ref,
          bibleVersion: settings.bible.showVersionOnProjector ? v.versionCode || 'TB' : undefined,
        },
      ],
    };
  };

  // Load Worship Service into EasyWorship Schedule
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
      mapped.push({
        id: `srv-item-${it.id}-${Date.now()}`,
        type: it.bibleRef ? 'bible' : it.orderType === 'countdown' ? 'countdown' : it.orderType === 'sermon' ? 'sermon' : 'announcement',
        title: it.title,
        subtitle: it.bibleRef || srv.title,
        backgroundUrl: '/src/assets/images/bg_worship_golden_sky_1795844115592.jpg',
        backgroundType: 'image',
        operatorNotes: it.notes,
        slides: generateSlidesFromLyrics(
          it.contentText || it.title,
          mode,
          previewState.typography.longTextPolicy
        ),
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

  // AI Smart Liturgy Builder directly into Schedule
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
        notes: 'Disusun dengan bantuan Google AI + koleksi lagu & ayat lokal.',
        items: res.items,
      });
      const updatedSrvs = await api.getServices();
      setServices(updatedSrvs);
      setSelectedServiceId(created.id);

      // Immediately materialize into Schedule
      const allSongs = await api.getSongs();
      const mapped: PlaylistItem[] = res.items.map((it) => {
        const s = it.songId ? allSongs.find((x) => x.id === it.songId) : undefined;
        if (s) return songToPlaylistItem(s);
        return {
          id: `ai-pl-${it.id}-${Date.now()}`,
          type: it.bibleRef ? 'bible' : 'announcement',
          title: it.title,
          subtitle: it.bibleRef || res.theme,
          backgroundUrl: '/src/assets/images/bg_worship_light_rays_1795844114752.jpg',
          backgroundType: 'image',
          operatorNotes: it.notes,
          slides: generateSlidesFromLyrics(it.contentText || it.title, previewState.typography.displayMode),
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

  // Inline Preview Lyrics Edit + AI Auto-Format (isolated from Live!)
  const handleOpenInlineEdit = () => {
    if (!previewState.item) return;
    const raw =
      previewState.item.slides
        .map((s) => `[${s.label}]\n${s.text}`)
        .join('\n\n') || '';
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
      previewState.typography.longTextPolicy,
      previewState.item?.backgroundUrl,
      previewState.item?.backgroundType || 'image'
    );
    setPreviewState((prev) => ({
      ...prev,
      item: prev.item
        ? { ...prev.item, title: editorState.title, slides }
        : {
            id: `preview-${Date.now()}`,
            type: 'song',
            title: editorState.title,
            slides,
          },
      slideIndex: 0,
    }));
    if (saveToDb && editorState.songId) {
      await api.updateSong(editorState.songId, {
        title: editorState.title,
        artist: editorState.artist,
        rawLyrics: editorState.rawLyrics,
        slides,
      });
      await loadSongs();
      notify('Lirik disimpan ke SQLite & diterapkan ke Preview (Live tidak berubah).');
    } else {
      notify('Perubahan diterapkan ke Preview (Live tetap aman hingga Go Live).');
    }
    setInlineEditMode(false);
  };

  const handleAiFormatLyrics = async (target: 'inline' | 'modal') => {
    const raw = target === 'inline' ? editorState.rawLyrics : songForm.rawLyrics;
    if (!raw.trim()) {
      notify('Tempelkan teks lirik terlebih dahulu untuk dirapikan AI.');
      return;
    }
    setAiSongBusy(true);
    try {
      const res = await api.runAiLyricsAssist({ mode: 'format', rawLyrics: raw });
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
      notify(res.offlineFallback ? 'Lirik dirapikan dengan formatter lokal offline.' : 'Lirik dirapikan oleh Google AI!');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal merapikan lirik');
    } finally {
      setAiSongBusy(false);
    }
  };

  const handleAiSongSearch = async () => {
    if (!songQuery.trim()) {
      notify('Ketik tema atau penggalan kata di kotak pencarian lagu.');
      return;
    }
    setAiSongBusy(true);
    try {
      const res = await api.runAiLyricsAssist({ mode: 'semantic_search', query: songQuery });
      if (res.matches?.length) {
        setAiSongTip(res.matches.map((m) => `${m.title} — ${m.reason}`).join(' | '));
      } else {
        setAiSongTip('Belum ada kecocokan semantik di koleksi lokal.');
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menjalankan AI Pencari Lagu');
    } finally {
      setAiSongBusy(false);
    }
  };

  // Bible Search & AI Grounded Bible Assist + Voice Search (WebSpeech + MediaRecorder -> Gemini Transcribe)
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
      notify('Ketik topik atau pertanyaan (mis. "penghiburan saat berduka") terlebih dahulu.');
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
    setVoiceTranscript(transcript);
    const res = await api.voiceSearch(transcript, selectedVersionId, engineLabel || 'Offline Indonesian NLU + FTS5');
    setVoiceResult(res);
    if (res.verses.length > 0) {
      setBibleSearchResults(res.verses);
      setAiBibleSummary(`Hasil Voice Search (${res.intent}): "${transcript}"`);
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
        if (text) void runVoiceSearch(text, 'Web Speech + Offline Indonesian Parser');
      };
      rec.onerror = () => setIsListening(false);
      rec.onend = () => setIsListening(false);
      recognitionRef.current = rec;
      setIsListening(true);
      rec.start();
      notify('Mendengarkan suara (ucap misal: "Yohanes tiga ayat enam belas")...');
      return;
    }

    // Fallback: record audio snippet & transcribe via Gemini /api/ai/transcribe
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
              if (tr.transcript) await runVoiceSearch(tr.transcript, 'Gemini Audio Transcribe + FTS5');
            } catch (err) {
              notify(err instanceof Error ? err.message : 'Ketik perintah suara di kolom pencarian.');
            }
          };
          reader.readAsDataURL(blob);
        };
        recorderRef.current = recorder;
        recorder.start();
        setIsListening(true);
        notify('Merekam suara (klik tombol mikrofon lagi untuk berhenti & mencari)...');
      } catch {
        notify('Akses mikrofon ditolak. Gunakan kolom input perintah suara offline.');
      }
    } else {
      notify('Ketik kalimat perintah suara di kotak Voice Search untuk pencarian offline.');
    }
  };

  // Media Upload & Player controls
  const handleMediaUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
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
      notify(`Media "${file.name}" diunggah ke Library.`);
      await loadMedia();
    };
    reader.readAsDataURL(file);
  };

  const applyBackground = (url: string, bgType: 'image' | 'video', target: 'preview' | 'live' | 'all') => {
    if (target === 'preview') {
      setPreviewState((prev) =>
        prev.item
          ? {
              ...prev,
              item: { ...prev.item, backgroundUrl: url, backgroundType: bgType },
            }
          : prev
      );
      notify('Background diterapkan ke Preview.');
    } else if (target === 'live' && liveState.item) {
      void updateLive({
        item: { ...liveState.item, backgroundUrl: url, backgroundType: bgType },
        activeMediaUrl: null,
        activeMediaType: null,
      });
      notify('Background diterapkan ke Live Display.');
    } else if (target === 'all') {
      const updatedPlaylist = playlist.map((item) => ({
        ...item,
        backgroundUrl: url,
        backgroundType: bgType,
      }));
      void setPlaylistAndSync(updatedPlaylist);
      setPreviewState((prev) =>
        prev.item ? { ...prev, item: { ...prev.item, backgroundUrl: url, backgroundType: bgType } } : prev
      );
      notify(`Background diterapkan ke seluruh ${updatedPlaylist.length} item Schedule.`);
    }
  };

  const handleSaveScheduleToService = async () => {
    if (playlist.length === 0) {
      notify('Schedule masih kosong untuk disimpan.');
      return;
    }
    const items = playlist.map((pl, idx) => ({
      id: `srv-saved-${idx + 1}`,
      orderType: (pl.type === 'song' ? 'worship' : pl.type === 'bible' ? 'bible' : 'announcement') as
        | 'worship'
        | 'bible'
        | 'announcement',
      title: pl.title,
      durationMin: 5,
      songId: pl.sourceId,
      bibleRef: pl.type === 'bible' ? pl.subtitle : undefined,
      contentText: pl.slides.map((s) => `[${s.label}]\n${s.text}`).join('\n\n'),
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
    notify('Schedule saat ini tersimpan ke Worship Planner SQLite!');
  };

  const activeTrack = playerQueue[playerIdx] ?? null;
  const triggerLocalPlayerFadeOut = () => {
    const el = playerRef.current;
    if (!el) return;
    const startVol = el.volume;
    const steps = 15;
    const durMs = Math.max(800, (settings.media.fadeDurationSec || 3) * 1000);
    let i = 0;
    const timer = window.setInterval(() => {
      i += 1;
      const r = 1 - i / steps;
      const v = Math.max(0, startVol * r * r);
      el.volume = v;
      setPlayerVolume(Number(v.toFixed(2)));
      if (i >= steps) window.clearInterval(timer);
    }, Math.round(durMs / steps));
    notify('Fade Out Audio aktif — video tetap berjalan halus.');
  };

  // AI Studio Quick Actions inside Dock (Google Workflow AI -> .webp / .webm)
  const handleAiGenerateBackground = async () => {
    setAiBusy(true);
    try {
      const res = await api.generateAiImage({
        prompt: aiPrompt,
        aspectRatio: '16:9',
        model: aiImgModel,
        enhancePrompt: aiEnhancePrompt,
        title: 'AI Worship BG (.webp)',
      });
      setAiLastImgUrl(res.url);
      setAiLastInteractionId(res.interactionId ?? null);
      setAiWorkflowSteps(res.workflowSteps ?? []);
      await loadMedia();
      applyBackground(res.url, 'image', 'preview');
      notify('Background AI (.webp) dibuat lewat Google Workflow AI & dipasang di Preview!');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal membuat gambar AI');
    } finally {
      setAiBusy(false);
    }
  };

  const handleAiGenerateVideo = async () => {
    setAiBusy(true);
    try {
      const res = await api.generateAiVideo({
        prompt: aiPrompt,
        aspectRatio: '16:9',
        duration: '5s',
        previousInteractionId: aiLastInteractionId ?? undefined,
        title: 'AI Motion BG (.webm)',
      });
      setAiLastVidUrl(res.url);
      await loadMedia();
      applyBackground(res.url, 'video', 'preview');
      notify('Motion Video AI (.webm) selesai dibuat & dipasang di Preview!');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal membuat video AI (.webm)');
    } finally {
      setAiBusy(false);
    }
  };

  const handleAiDesign = async () => {
    setAiBusy(true);
    try {
      const res = await api.runDesignAssistant(aiDesignTopic, 'worship_theme');
      setAiDesignResult(res.result);
      if (res.result.imagePrompt) setAiPrompt(res.result.imagePrompt);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menjalankan AI Design Assistant');
    } finally {
      setAiBusy(false);
    }
  };

  const handleAiWorshipPlan = async () => {
    setAiBusy(true);
    try {
      const res = await api.runWorshipAssistant(aiDesignTopic);
      setAiWorshipResult(res);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menjalankan AI Worship Assistant');
    } finally {
      setAiBusy(false);
    }
  };

  const previewSlide = previewState.item?.slides?.[previewState.slideIndex] ?? null;
  const liveSlide = liveState.item?.slides?.[liveState.slideIndex] ?? null;
  const currentBookMeta = BIBLE_BOOKS.find((b) => b.nameId === selectedBook) ?? BIBLE_BOOKS[42];
  const primaryLanUrl = `http://${remoteInfo.lanIps[0] || '127.0.0.1'}:${remoteInfo.port}/?view=remote`;

  return (
    <div className="flex flex-col gap-3 min-h-[calc(100vh-4.5rem)]">
      {/* 1. EASYWORSHIP PRODUCTION RIBBON */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111420] px-3 py-2 shadow-sm">
        <div className="flex flex-wrap items-center gap-1.5">
          <Button size="sm" variant="live" onClick={() => void takePreviewToLive()}>
            <Send className="h-3.5 w-3.5" /> Go Live (F5)
          </Button>
          <Button
            size="sm"
            variant={liveState.isBlackScreen ? 'destructive' : 'secondary'}
            onClick={() => void updateLive({ isBlackScreen: !liveState.isBlackScreen })}
          >
            <MonitorOff className="h-3.5 w-3.5" /> Black (B)
          </Button>
          <Button
            size="sm"
            variant={liveState.isClearScreen ? 'destructive' : 'secondary'}
            onClick={() => void updateLive({ isClearScreen: !liveState.isClearScreen })}
          >
            <EyeOff className="h-3.5 w-3.5" /> Clear (C)
          </Button>
          <Button
            size="sm"
            variant={liveState.isEmergencyScreen ? 'destructive' : 'secondary'}
            onClick={() => void updateLive({ isEmergencyScreen: !liveState.isEmergencyScreen })}
          >
            <AlertTriangle className="h-3.5 w-3.5" /> Logo / Darurat (E)
          </Button>
          <Button
            size="sm"
            variant={liveState.isLiveLocked ? 'destructive' : 'outline'}
            onClick={() => void updateLive({ isLiveLocked: !liveState.isLiveLocked })}
          >
            {liveState.isLiveLocked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
            {liveState.isLiveLocked ? 'Locked' : 'Lock (L)'}
          </Button>
        </div>

        {/* Active Live Media Strip + Output Popups */}
        <div className="flex flex-wrap items-center gap-2">
          {liveState.activeMediaUrl && (
            <div className="flex items-center gap-1.5 rounded-lg border border-cyan-500/30 bg-cyan-950/20 px-2.5 py-1 text-xs">
              <button
                onClick={() => void updateLive({ mediaIsPlaying: !liveState.mediaIsPlaying })}
                className="text-cyan-300 hover:text-white"
                title={liveState.mediaIsPlaying ? 'Jeda Media Proyektor' : 'Putar Media Proyektor'}
              >
                {liveState.mediaIsPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              </button>
              <span className="text-[11px] text-cyan-200 tabular-nums">
                Vol {Math.round((liveState.mediaVolume ?? 1) * 100)}%
              </span>
              <button
                onClick={() => fadeOutLiveAudio()}
                className="rounded bg-amber-600/20 border border-amber-500/40 px-1.5 py-0.5 text-[10px] text-amber-200 hover:bg-amber-600/40"
              >
                Fade Audio
              </button>
              <button
                onClick={() => void updateLive({ activeMediaUrl: null, activeMediaType: null, mediaIsPlaying: false, mediaVolume: 1 })}
                className="text-slate-400 hover:text-rose-400"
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
            className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            Proyektor <ExternalLink className="h-3 w-3" />
          </a>
          <a
            href="/?view=stage"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            Stage <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>

      {/* 2. UPPER TRIPLE-VIEW DECK: SCHEDULE | PREVIEW | LIVE */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
        {/* LEFT COLUMN: SCHEDULE (URUTAN IBADAH) */}
        <div className="xl:col-span-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111420] flex flex-col h-[390px]">
          <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <CalendarDays className="h-4 w-4 text-violet-400" />
              <span className="font-display font-semibold text-xs uppercase tracking-wider text-slate-800 dark:text-slate-100">
                Schedule ({playlist.length})
              </span>
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={() => void handleSaveScheduleToService()}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border border-slate-700 text-slate-300 hover:bg-slate-800"
                title="Simpan Schedule ini ke Worship Planner SQLite"
              >
                <Save className="h-3 w-3 text-cyan-400" />
              </button>
              <button
                onClick={() => setAiLiturgyOpen(true)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium bg-violet-600/20 text-violet-300 border border-violet-500/30 hover:bg-violet-600/30"
                title="Susun Urutan Ibadah Otomatis dengan Google AI"
              >
                <Sparkles className="h-3 w-3" /> AI Liturgi
              </button>
              <button
                onClick={() => setQuickItemModalOpen(true)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border border-slate-700 text-slate-300 hover:bg-slate-800"
              >
                <Plus className="h-3 w-3" /> Item
              </button>
              {playlist.length > 0 && (
                <button
                  onClick={() => {
                    void setPlaylistAndSync([]);
                    notify('Schedule dibersihkan.');
                  }}
                  className="p-1 rounded-md border border-slate-700 text-slate-400 hover:text-rose-400"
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
              className="flex-1 min-w-0 h-7 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-2 text-xs"
            >
              {services.map((s) => (
                <option key={s.id} value={s.id} className="bg-[#111420]">
                  {s.isTemplate ? `[Template] ${s.title}` : s.title}
                </option>
              ))}
            </select>
            <Button
              size="sm"
              variant="secondary"
              className="h-7 px-2 text-[11px]"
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
                      ? 'border-cyan-500/60 bg-cyan-950/25'
                      : isPreview
                      ? 'border-violet-500/60 bg-violet-950/25'
                      : 'border-slate-200 dark:border-slate-800/80 hover:border-slate-600'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-mono text-slate-500">{idx + 1}.</span>
                      <span className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                        {item.title}
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-500 truncate pl-4">
                      {item.type.toUpperCase()} · {item.slides.length} slide
                    </p>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0 opacity-80 group-hover:opacity-100">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        void sendItemDirectlyToLive(item, 0);
                      }}
                      className="p-1 rounded hover:bg-emerald-500/20 text-emerald-400"
                      title="Tayangkan Langsung (Double-click)"
                    >
                      <Play className="h-3 w-3" />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        movePlaylistItem(idx, -1);
                      }}
                      className="p-1 rounded hover:bg-slate-800 text-slate-400"
                    >
                      <ArrowUp className="h-3 w-3" />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        movePlaylistItem(idx, 1);
                      }}
                      className="p-1 rounded hover:bg-slate-800 text-slate-400"
                    >
                      <ArrowDown className="h-3 w-3" />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        removePlaylistItem(idx);
                      }}
                      className="p-1 rounded hover:bg-rose-950 text-rose-400"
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

        {/* CENTER COLUMN: PREVIEW (STRICTLY ISOLATED FROM LIVE) */}
        <div className="xl:col-span-4 rounded-xl border border-violet-500/30 bg-white dark:bg-[#111420] flex flex-col h-[390px]">
          <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="rounded bg-violet-600/20 border border-violet-500/40 px-1.5 py-0.5 text-[10px] font-bold text-violet-300">
                PREVIEW
              </span>
              <span className="text-xs font-medium text-slate-900 dark:text-white truncate">
                {previewState.item?.title || 'Belum Dipilih'}
              </span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                onClick={() =>
                  setPreviewState((p) => ({
                    ...p,
                    slideIndex: Math.max(0, p.slideIndex - 1),
                  }))
                }
                className="h-7 px-1.5 rounded-md border border-slate-700 text-slate-300 hover:bg-slate-800"
                title="Slide Preview Sebelumnya"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <span className="text-[10px] font-mono text-slate-400 px-0.5">
                {previewState.item ? `${previewState.slideIndex + 1}/${previewState.item.slides.length}` : '0/0'}
              </span>
              <button
                onClick={() =>
                  setPreviewState((p) => ({
                    ...p,
                    slideIndex: Math.min((p.item?.slides.length ?? 1) - 1, p.slideIndex + 1),
                  }))
                }
                className="h-7 px-1.5 rounded-md border border-slate-700 text-slate-300 hover:bg-slate-800"
                title="Slide Preview Berikutnya"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={handleOpenInlineEdit}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border ${
                  inlineEditMode
                    ? 'border-cyan-500 bg-cyan-950/30 text-cyan-300'
                    : 'border-slate-700 text-slate-300 hover:bg-slate-800'
                }`}
              >
                <Edit3 className="h-3 w-3" /> Edit
              </button>
              <Button size="sm" variant="live" className="h-7 px-2.5 text-xs" onClick={() => void takePreviewToLive()}>
                <Send className="h-3 w-3" /> Go Live
              </Button>
            </div>
          </div>

          {inlineEditMode ? (
            <div className="flex-1 p-3 flex flex-col gap-2 overflow-y-auto">
              <div className="flex items-center justify-between gap-2">
                <Input
                  value={editorState.title}
                  onChange={(e) => setEditorState((p) => ({ ...p, title: e.target.value }))}
                  placeholder="Judul Lagu / Slide"
                  className="h-8 text-xs"
                />
                <Button
                  size="sm"
                  variant="secondary"
                  className="h-8 shrink-0 text-[11px]"
                  disabled={aiSongBusy}
                  onClick={() => void handleAiFormatLyrics('inline')}
                >
                  <Sparkles className="h-3 w-3 text-violet-400" /> AI Rapikan
                </Button>
              </div>
              <Textarea
                value={editorState.rawLyrics}
                onChange={(e) => setEditorState((p) => ({ ...p, rawLyrics: e.target.value }))}
                className="flex-1 min-h-[160px] text-xs font-mono"
                placeholder="[Bait 1]..."
              />
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] text-slate-400">
                  Live tidak terpengaruh sampai klik Go Live.
                </span>
                <div className="flex gap-1.5">
                  <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => void handleApplyInlineEditToPreview(false)}>
                    Ke Preview
                  </Button>
                  {editorState.songId && (
                    <Button size="sm" className="h-7 text-xs" onClick={() => void handleApplyInlineEditToPreview(true)}>
                      <Save className="h-3 w-3" /> Simpan DB
                    </Button>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex-1 p-2.5 flex flex-col gap-2 min-h-0">
              <div className="aspect-video w-full rounded-lg overflow-hidden border border-slate-800 bg-black shrink-0 max-h-[185px] mx-auto">
                <SlideCanvas
                  slide={previewSlide}
                  fallbackBackgroundUrl={previewState.item?.backgroundUrl}
                  fallbackBackgroundType={previewState.item?.backgroundType}
                  typography={previewState.typography}
                  scale={0.21}
                />
              </div>

              {/* Preview Slide Cards (EasyWorship Section Color-Coded) */}
              <div className="flex-1 overflow-y-auto grid grid-cols-2 gap-1.5 content-start pr-0.5">
                {(previewState.item?.slides ?? []).map((sl, idx) => {
                  const accent = getSectionBadgeColor(sl.sectionType);
                  return (
                    <button
                      key={sl.id}
                      onClick={() => setPreviewState((p) => ({ ...p, slideIndex: idx }))}
                      onDoubleClick={() => {
                        if (previewState.item) void sendItemDirectlyToLive(previewState.item, idx);
                      }}
                      className={`text-left rounded-lg p-2 border border-l-[3px] transition-colors ${accent.split(' ')[0]} ${
                        previewState.slideIndex === idx
                          ? 'border-violet-500 bg-violet-950/35'
                          : 'border-slate-200 dark:border-slate-800 hover:border-slate-600'
                      }`}
                    >
                      <span className={`text-[10px] font-semibold block truncate ${accent.split(' ')[1]}`}>
                        {idx + 1}. {sl.label}
                      </span>
                      <span className="text-[11px] text-slate-700 dark:text-slate-200 line-clamp-2">
                        {sl.text}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: LIVE OUTPUT MONITOR */}
        <div className="xl:col-span-5 rounded-xl border border-cyan-500/40 bg-white dark:bg-[#111420] flex flex-col h-[390px]">
          <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                  liveState.isBlackScreen
                    ? 'bg-slate-800 text-slate-300'
                    : liveState.item
                    ? 'bg-emerald-500/20 border border-emerald-500/40 text-emerald-300'
                    : 'bg-slate-800 text-slate-400'
                }`}
              >
                {liveState.isBlackScreen ? 'BLACK' : liveState.isClearScreen ? 'CLEAR' : liveState.item ? 'LIVE' : 'STANDBY'}
              </span>
              <span className="text-xs font-medium text-slate-900 dark:text-white truncate">
                {liveState.item?.title || 'Belum Ada Tayangan Aktif'}
              </span>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <Button size="sm" variant="secondary" className="h-7 px-2" onClick={() => void prevLiveSlide()}>
                <ChevronLeft className="h-3.5 w-3.5" />
              </Button>
              <span className="text-[11px] font-mono text-slate-400 px-1">
                {liveState.item ? `${liveState.slideIndex + 1}/${liveState.item.slides.length}` : '0/0'}
              </span>
              <Button size="sm" variant="secondary" className="h-7 px-2" onClick={() => void nextLiveSlide()}>
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
              {playlist.length > 0 && (
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 px-2 text-[11px]"
                  onClick={() => void nextScheduleItemToLive()}
                  title="Lompat ke item Schedule berikutnya & antrekan Preview"
                >
                  Item Next →
                </Button>
              )}
            </div>
          </div>

          <div className="flex-1 p-2.5 flex flex-col gap-2 min-h-0">
            <div className="aspect-video w-full rounded-lg overflow-hidden border border-cyan-500/30 bg-black shrink-0 max-h-[205px] mx-auto">
              <SlideCanvas
                slide={liveSlide}
                fallbackBackgroundUrl={liveState.item?.backgroundUrl}
                fallbackBackgroundType={liveState.item?.backgroundType}
                typography={liveState.typography}
                isBlackScreen={liveState.isBlackScreen}
                isClearScreen={liveState.isClearScreen}
                isEmergencyScreen={liveState.isEmergencyScreen}
                emergencyMessage={liveState.emergencyMessage}
                activeMediaUrl={liveState.activeMediaUrl}
                activeMediaType={liveState.activeMediaType}
                mediaIsPlaying={liveState.mediaIsPlaying}
                mediaVolume={liveState.mediaVolume}
                scale={0.23}
              />
            </div>

            {/* Live Slide Direct Jump Strip (Color-coded by section) */}
            <div className="flex-1 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 gap-1.5 content-start pr-0.5">
              {(liveState.item?.slides ?? []).map((sl, idx) => {
                const accent = getSectionBadgeColor(sl.sectionType);
                return (
                  <button
                    key={sl.id}
                    onClick={() =>
                      void updateLive({
                        slideIndex: idx,
                        isBlackScreen: false,
                        isClearScreen: false,
                        isEmergencyScreen: false,
                      })
                    }
                    className={`text-left rounded-lg p-1.5 border border-l-[3px] transition-colors ${accent.split(' ')[0]} ${
                      liveState.slideIndex === idx
                        ? 'border-cyan-400 bg-cyan-950/35'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-600'
                    }`}
                  >
                    <span className={`text-[10px] font-semibold block truncate ${accent.split(' ')[1]}`}>
                      {idx + 1}. {sl.label}
                    </span>
                    <span className="text-[11px] text-slate-700 dark:text-slate-200 line-clamp-1">
                      {sl.text}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* 3. LOWER RESOURCE DOCK (ALL EASYWORSHIP MODULES IN ONE UNIFIED SCREEN) */}
      <div className="flex-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111420] flex flex-col min-h-[340px]">
        {/* Dock Tab Bar */}
        <div className="px-3 pt-2 border-b border-slate-200 dark:border-slate-800 flex items-center gap-1 overflow-x-auto">
          {[
            { id: 'songs', label: 'Lagu & FTS5', icon: Music2 },
            { id: 'bible', label: 'Alkitab & Voice', icon: BookOpen },
            { id: 'media', label: 'Media & Latar', icon: ImageIcon },
            { id: 'player', label: 'Media Player', icon: Film },
            { id: 'themes', label: 'Tema & Lirik', icon: Palette },
            { id: 'ai', label: 'Google AI Studio', icon: Sparkles },
            { id: 'stage_remote', label: 'Stage & Remote LAN', icon: Tv2 },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as ResourceTab)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border-b-2 whitespace-nowrap transition-colors ${
                  active
                    ? 'border-cyan-400 text-cyan-400 bg-cyan-950/15 rounded-t-lg'
                    : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* TAB 1: SONGS & FTS5 SMART SEARCH */}
        {activeTab === 'songs' && (
          <div className="p-3 grid grid-cols-1 lg:grid-cols-12 gap-3 flex-1">
            <div className="lg:col-span-7 flex flex-col gap-2.5">
              <div className="flex flex-wrap gap-2">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <Input
                    value={songQuery}
                    onChange={(e) => setSongQuery(e.target.value)}
                    placeholder='Cari judul atau penggalan lirik (mis. "Bagaikan bahtera")...'
                    className="h-8 pl-8 text-xs"
                  />
                </div>
                <Button size="sm" variant="secondary" className="h-8 text-xs" disabled={aiSongBusy} onClick={() => void handleAiSongSearch()}>
                  <Sparkles className="h-3.5 w-3.5 text-violet-400" /> AI Tema
                </Button>
                <label className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-slate-700 text-xs cursor-pointer hover:bg-slate-800">
                  <FileUp className="h-3.5 w-3.5 text-cyan-400" /> Impor .txt
                  <input
                    type="file"
                    accept=".txt,.usr,.cho"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const r = new FileReader();
                      r.onload = async () => {
                        await api.createSong({
                          title: f.name.replace(/\.(txt|usr|cho)$/i, ''),
                          artist: 'Impor Lokal',
                          rawLyrics: String(r.result || ''),
                        });
                        notify('Lagu berhasil diimpor.');
                        await loadSongs();
                      };
                      r.readAsText(f);
                    }}
                  />
                </label>
                <Button
                  size="sm"
                  className="h-8 text-xs"
                  onClick={() => {
                    setSongForm({ id: '', title: '', artist: '', category: 'Pujian & Penyembahan', theme: '', notes: '', rawLyrics: '[Bait 1]\n\n[Chorus]\n' });
                    setSongModalOpen(true);
                  }}
                >
                  <Plus className="h-3.5 w-3.5" /> Lagu Baru
                </Button>
              </div>

              <div className="flex items-center gap-1 overflow-x-auto pb-1">
                {SONG_CATEGORIES.map((c) => (
                  <button
                    key={c}
                    onClick={() => setSongCategory(c)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium whitespace-nowrap ${
                      songCategory === c ? 'bg-violet-600 text-white' : 'bg-slate-800/60 text-slate-300'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>

              {aiSongTip && (
                <div className="rounded-lg border border-violet-500/30 bg-violet-950/20 px-3 py-1.5 text-[11px] text-violet-200 flex items-center justify-between">
                  <span>{aiSongTip}</span>
                  <button onClick={() => setAiSongTip(null)} className="text-slate-400 hover:text-white ml-2">
                    ×
                  </button>
                </div>
              )}

              <div className="max-h-[210px] overflow-y-auto space-y-1 pr-1">
                {songs.map((song) => (
                  <div
                    key={song.id}
                    onClick={() => setSelectedSong(song)}
                    onDoubleClick={() => sendPlaylistItemToPreview(songToPlaylistItem(song), 0)}
                    className={`rounded-lg px-3 py-2 border cursor-pointer flex items-center justify-between gap-2 ${
                      selectedSong?.id === song.id
                        ? 'border-violet-500 bg-violet-950/20'
                        : 'border-slate-800/70 hover:border-slate-700'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-white truncate">{song.title}</p>
                      <p className="text-[11px] text-slate-400 truncate">
                        {song.artist || 'Koleksi Lokal'} · {song.category}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <Button size="sm" variant="outline" className="h-6 px-2 text-[10px]" onClick={(e) => { e.stopPropagation(); sendPlaylistItemToPreview(songToPlaylistItem(song), 0); }}>
                        Preview
                      </Button>
                      <Button size="sm" variant="secondary" className="h-6 px-2 text-[10px]" onClick={(e) => { e.stopPropagation(); void addToPlaylist(songToPlaylistItem(song)); }}>
                        + Schedule
                      </Button>
                      <Button size="sm" variant="live" className="h-6 px-2 text-[10px]" onClick={(e) => { e.stopPropagation(); void sendItemDirectlyToLive(songToPlaylistItem(song), 0); }}>
                        Live
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Selected Song Slides Strip */}
            <div className="lg:col-span-5 rounded-xl border border-slate-800 bg-[#0B0D14] p-3 flex flex-col gap-2">
              {selectedSong ? (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-xs font-bold text-white truncate">{selectedSong.title}</h3>
                      <p className="text-[11px] text-slate-400 truncate">{selectedSong.theme || selectedSong.artist}</p>
                    </div>
                    <div className="flex gap-1">
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 px-2 text-[11px]"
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
                      >
                        <Edit3 className="h-3 w-3" /> Edit
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        className="h-7 px-2 text-[11px]"
                        onClick={async () => {
                          await api.deleteSong(selectedSong.id);
                          notify('Lagu dihapus.');
                          await loadSongs();
                        }}
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </div>
                  </div>
                  <div className="max-h-[210px] overflow-y-auto grid grid-cols-2 gap-1.5">
                    {selectedSong.slides.map((sl, idx) => (
                      <button
                        key={sl.id}
                        onClick={() => sendPlaylistItemToPreview(songToPlaylistItem(selectedSong), idx)}
                        onDoubleClick={() => void sendItemDirectlyToLive(songToPlaylistItem(selectedSong), idx)}
                        className="text-left rounded-lg border border-slate-800 p-2 hover:border-violet-500/50 bg-[#121521]"
                      >
                        <span className="text-[10px] font-semibold text-violet-400 block">{sl.label}</span>
                        <span className="text-[11px] text-slate-200 line-clamp-2">{sl.text}</span>
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <p className="text-xs text-slate-500 m-auto">Pilih lagu untuk melihat rincian slide.</p>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: BIBLE & OFFLINE VOICE SEARCH */}
        {activeTab === 'bible' && (
          <div className="p-3 space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedVersionId}
                onChange={(e) => setSelectedVersionId(e.target.value)}
                className="h-8 rounded-lg border border-slate-700 bg-[#0E111A] px-2 text-xs text-white"
              >
                {versions.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.code} — {v.name} ({v.verseCount})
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
                className="h-8 rounded-lg border border-slate-700 bg-[#0E111A] px-2 text-xs text-white"
              >
                {BIBLE_BOOKS.map((b) => (
                  <option key={b.number} value={b.nameId}>
                    {b.number}. {b.nameId}
                  </option>
                ))}
              </select>

              <select
                value={selectedChapter}
                onChange={(e) => {
                  setSelectedChapter(Number(e.target.value));
                  setBibleSearchResults(null);
                }}
                className="h-8 rounded-lg border border-slate-700 bg-[#0E111A] px-2 text-xs text-white"
              >
                {Array.from({ length: currentBookMeta.chapters }, (_, i) => i + 1).map((c) => (
                  <option key={c} value={c}>
                    Pasal {c}
                  </option>
                ))}
              </select>

              <form onSubmit={(e) => void handleSearchBible(e)} className="flex flex-1 min-w-[220px] gap-1.5">
                <Input
                  value={bibleSearchQuery}
                  onChange={(e) => setBibleSearchQuery(e.target.value)}
                  placeholder='Cari "Yohanes 3:16" atau topik (mis. "pengharapan")...'
                  className="h-8 text-xs"
                />
                <Button size="sm" type="submit" variant="secondary" className="h-8 text-xs">
                  Cari
                </Button>
                <Button size="sm" type="button" variant="outline" className="h-8 text-xs" disabled={aiBibleBusy} onClick={() => void handleAiBibleSearch()}>
                  <Sparkles className="h-3 w-3 text-violet-400" /> AI Ayat
                </Button>
              </form>

              <Button
                size="sm"
                variant={isListening ? 'destructive' : 'secondary'}
                className="h-8 text-xs"
                onClick={() => void toggleVoiceMic()}
              >
                {isListening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5 text-cyan-400" />}
                {isListening ? 'Stop' : 'Suara'}
              </Button>
              <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => setVoiceModalOpen(true)}>
                Model Offline
              </Button>
              <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => setBibleImportOpen(true)}>
                <FileUp className="h-3.5 w-3.5 text-cyan-400" /> Impor Alkitab
              </Button>
            </div>

            {/* Quick Voice Test Input Strip */}
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
              <span>Perintah suara cepat:</span>
              {[
                'Yohanes tiga ayat enam belas',
                'Mazmur pasal dua puluh tiga',
                'Cari ayat tentang kasih',
                'Ayat tentang Tuhan sebagai gembala',
              ].map((sample) => (
                <button
                  key={sample}
                  onClick={() => void runVoiceSearch(sample)}
                  className="rounded-md border border-slate-700 px-2 py-0.5 hover:border-cyan-400 text-slate-300"
                >
                  &quot;{sample}&quot;
                </button>
              ))}
              {voiceResult && (
                <span className="text-cyan-300 ml-auto">
                  [{voiceResult.engineUsed}] Intent: {voiceResult.intent} ({voiceResult.verses.length} hasil)
                </span>
              )}
            </div>

            {aiBibleSummary && (
              <div className="rounded-lg border border-cyan-500/30 bg-cyan-950/20 px-3 py-1.5 text-xs text-cyan-200 flex items-center justify-between">
                <span>{aiBibleSummary}</span>
                <button
                  onClick={() => {
                    setBibleSearchResults(null);
                    setAiBibleSummary(null);
                  }}
                  className="text-slate-400 hover:text-white ml-2"
                >
                  Reset
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
              <div className="lg:col-span-8 max-h-[200px] overflow-y-auto space-y-1.5 pr-1">
                {(bibleSearchResults ?? verses).map((v) => (
                  <div key={`${v.versionId}-${v.id}`} className="rounded-lg border border-slate-800 bg-[#0B0D14] p-2.5 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <span className="text-[11px] font-bold text-cyan-400">
                        {v.bookName} {v.chapter}:{v.verse} ({v.versionCode || 'TB'})
                      </span>
                      <p className="text-xs text-slate-200 mt-0.5">{v.text}</p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <Button size="sm" variant="outline" className="h-6 px-2 text-[10px]" onClick={() => sendPlaylistItemToPreview(verseToPlaylistItem(v), 0)}>
                        Preview
                      </Button>
                      <Button size="sm" variant="secondary" className="h-6 px-2 text-[10px]" onClick={() => void addToPlaylist(verseToPlaylistItem(v))}>
                        + Sched
                      </Button>
                      <Button size="sm" variant="live" className="h-6 px-2 text-[10px]" onClick={() => void sendItemDirectlyToLive(verseToPlaylistItem(v), 0)}>
                        Live
                      </Button>
                      <button
                        onClick={async () => {
                          const cmp = await api.compareBibleVerse(v.bookName, v.chapter, v.verse);
                          setCompareVerses(cmp);
                        }}
                        className="p-1 text-slate-400 hover:text-cyan-300"
                        title="Bandingkan Terjemahan"
                      >
                        <Columns2 className="h-3.5 w-3.5" />
                      </button>
                      <button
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
                        className="p-1 text-slate-400 hover:text-violet-300"
                        title="Bookmark Ayat"
                      >
                        <Bookmark className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
                {(bibleSearchResults ?? verses).length === 0 && (
                  <p className="text-xs text-slate-500 py-6 text-center">
                    Belum ada ayat untuk pasal/pencarian ini pada versi terpilih. Gunakan Impor Alkitab untuk menambahkan teks penuh terjemahan Anda.
                  </p>
                )}
              </div>

              <div className="lg:col-span-4 rounded-xl border border-slate-800 bg-[#0B0D14] p-2.5 max-h-[200px] overflow-y-auto space-y-2">
                {compareVerses.length > 0 ? (
                  <>
                    <p className="text-[11px] font-bold text-cyan-400">Perbandingan Versi</p>
                    {compareVerses.map((c) => (
                      <div key={c.id} className="text-xs border-b border-slate-800 pb-1.5">
                        <span className="font-semibold text-violet-300">{c.versionCode}: </span>
                        <span className="text-slate-300">{c.text}</span>
                      </div>
                    ))}
                  </>
                ) : (
                  <>
                    <p className="text-[11px] font-bold text-violet-300">Bookmark ({bookmarks.length})</p>
                    {bookmarks.slice(0, 6).map((b) => (
                      <div key={b.id} className="text-xs border-b border-slate-800 pb-1.5 flex items-center justify-between gap-2">
                        <span className="text-slate-300 truncate">
                          {b.bookName} {b.chapter}:{b.verse}
                        </span>
                        <button
                          onClick={() => {
                            setSelectedBook(b.bookName);
                            setSelectedChapter(b.chapter);
                            setBibleSearchResults(null);
                          }}
                          className="text-[10px] text-cyan-400 hover:underline"
                        >
                          Buka
                        </button>
                      </div>
                    ))}
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: MEDIA LIBRARY */}
        {activeTab === 'media' && (
          <div className="p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 overflow-x-auto">
                {MEDIA_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setMediaCat(cat)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium whitespace-nowrap ${
                      mediaCat === cat ? 'bg-violet-600 text-white' : 'bg-slate-800/60 text-slate-300'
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
                  placeholder="Cari media..."
                  className="h-8 w-44 text-xs"
                />
                <label className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-violet-600 text-white text-xs font-medium cursor-pointer hover:bg-violet-500">
                  <Upload className="h-3.5 w-3.5" /> Impor Media
                  <input type="file" accept="image/*,video/*,audio/*,.mkv,.flac" onChange={handleMediaUpload} className="hidden" />
                </label>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5 max-h-[210px] overflow-y-auto pr-1">
              {mediaItems.map((m) => (
                <div key={m.id} className="rounded-lg border border-slate-800 bg-[#0B0D14] overflow-hidden flex flex-col">
                  <div className="aspect-video bg-black relative">
                    {m.mediaType === 'image' ? (
                      <img src={m.url} alt={m.title} className="w-full h-full object-cover" />
                    ) : m.mediaType === 'video' ? (
                      <video src={m.url} muted className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-cyan-400 text-xs">AUDIO</div>
                    )}
                    <button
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
                    <p className="text-[11px] font-medium text-white truncate">{m.title}</p>
                    <p className="text-[10px] text-slate-500">{formatBytes(m.fileSize)}</p>
                    <div className="flex flex-wrap gap-1">
                      {m.mediaType !== 'audio' && (
                        <>
                          <button
                            onClick={() => applyBackground(m.url, m.mediaType === 'video' ? 'video' : 'image', 'preview')}
                            className="rounded border border-slate-700 px-1.5 py-0.5 text-[10px] text-slate-200 hover:border-violet-400"
                          >
                            BG Prev
                          </button>
                          <button
                            onClick={() => applyBackground(m.url, m.mediaType === 'video' ? 'video' : 'image', 'live')}
                            className="rounded border border-cyan-600/40 bg-cyan-950/30 px-1.5 py-0.5 text-[10px] text-cyan-300"
                          >
                            BG Live
                          </button>
                          <button
                            onClick={() => applyBackground(m.url, m.mediaType === 'video' ? 'video' : 'image', 'all')}
                            className="rounded border border-violet-600/40 bg-violet-950/30 px-1.5 py-0.5 text-[10px] text-violet-300"
                            title="Terapkan latar ke seluruh item Schedule"
                          >
                            BG Semua
                          </button>
                        </>
                      )}
                      {(m.mediaType === 'video' || m.mediaType === 'audio') && (
                        <button
                          onClick={() => {
                            setPlayerQueue((q) => (q.some((x) => x.id === m.id) ? q : [...q, m]));
                            setActiveTab('player');
                          }}
                          className="rounded border border-emerald-600/40 bg-emerald-950/30 px-1.5 py-0.5 text-[10px] text-emerald-300"
                        >
                          Player
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 4: INTEGRATED MEDIA PLAYER */}
        {activeTab === 'player' && (
          <div className="p-3 grid grid-cols-1 lg:grid-cols-12 gap-3">
            <div className="lg:col-span-7 flex flex-col gap-2">
              <div className="aspect-video max-h-[175px] bg-black rounded-lg border border-slate-800 overflow-hidden flex items-center justify-center">
                {activeTrack ? (
                  <video
                    ref={playerRef}
                    key={activeTrack.url}
                    src={activeTrack.url}
                    loop={playerRepeat}
                    onLoadedMetadata={(e) => setPlayerDuration(e.currentTarget.duration || 0)}
                    onTimeUpdate={(e) => setPlayerTime(e.currentTarget.currentTime)}
                    onEnded={() => setPlayerPlaying(false)}
                    className={`w-full h-full object-contain ${activeTrack.mediaType === 'audio' ? 'hidden' : ''}`}
                  />
                ) : (
                  <p className="text-xs text-slate-500">Muat file Video (MP4, WebM, MOV, MKV) atau Audio (MP3, WAV, FLAC)</p>
                )}
                {activeTrack?.mediaType === 'audio' && (
                  <p className="text-xs font-semibold text-cyan-300">{activeTrack.title} (Audio)</p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  className="h-7 px-2.5 text-xs"
                  onClick={() => {
                    const el = playerRef.current;
                    if (!el || !activeTrack) return;
                    if (el.paused) {
                      void el.play().catch(() => {});
                      setPlayerPlaying(true);
                    } else {
                      el.pause();
                      setPlayerPlaying(false);
                    }
                  }}
                >
                  {playerPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  {playerPlaying ? 'Jeda' : 'Putar'}
                </Button>
                <Button size="sm" variant="secondary" className="h-7 px-2.5 text-xs" onClick={triggerLocalPlayerFadeOut}>
                  <VolumeX className="h-3.5 w-3.5 text-amber-400" /> Fade Out Audio
                </Button>
                <span className="text-[11px] font-mono text-slate-400">
                  {formatDuration(playerTime)} / {formatDuration(playerDuration)}
                </span>
                <div className="w-28">
                  <Slider
                    value={[Math.round(playerVolume * 100)]}
                    min={0}
                    max={100}
                    onValueChange={([v]) => {
                      const val = v / 100;
                      setPlayerVolume(val);
                      if (playerRef.current) playerRef.current.volume = val;
                    }}
                  />
                </div>
                {activeTrack && (
                  <Button
                    size="sm"
                    variant="live"
                    className="h-7 px-2.5 text-xs ml-auto"
                    onClick={() =>
                      void updateLive({
                        activeMediaUrl: activeTrack.url,
                        activeMediaType: activeTrack.mediaType === 'audio' ? 'audio' : 'video',
                        mediaIsPlaying: true,
                        mediaVolume: playerVolume,
                        isBlackScreen: false,
                        isClearScreen: activeTrack.mediaType === 'video',
                      })
                    }
                  >
                    <Send className="h-3 w-3" /> Kirim ke Proyektor
                  </Button>
                )}
              </div>
            </div>

            <div className="lg:col-span-5 rounded-xl border border-slate-800 bg-[#0B0D14] p-2.5 flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white">Antrean Putar ({playerQueue.length})</span>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => setPlayerRepeat((r) => !r)}
                    className={`p-1 rounded ${playerRepeat ? 'bg-violet-600 text-white' : 'text-slate-400'}`}
                  >
                    <Repeat className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => setPlayerShuffle((s) => !s)}
                    className={`p-1 rounded ${playerShuffle ? 'bg-violet-600 text-white' : 'text-slate-400'}`}
                  >
                    <Shuffle className="h-3.5 w-3.5" />
                  </button>
                  <label className="inline-flex items-center gap-1 px-2 py-1 rounded bg-violet-600 text-white text-[11px] cursor-pointer">
                    <Plus className="h-3 w-3" /> File
                    <input
                      type="file"
                      accept="video/*,audio/*,.mkv,.flac"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        const item: MediaItem = {
                          id: `local-${Date.now()}`,
                          title: f.name,
                          category: f.type.startsWith('audio') ? 'Audio' : 'Videos',
                          mediaType: f.type.startsWith('audio') ? 'audio' : 'video',
                          filePath: f.name,
                          url: URL.createObjectURL(f),
                          mimeType: f.type || 'video/mp4',
                          fileSize: f.size,
                          durationSec: 0,
                          thumbnailUrl: '',
                          isFavorite: false,
                          folder: 'Antrean',
                          metadata: {},
                          createdAt: new Date().toISOString(),
                        };
                        setPlayerQueue((q) => [...q, item]);
                        setPlayerIdx(playerQueue.length);
                      }}
                    />
                  </label>
                </div>
              </div>
              <div className="max-h-[160px] overflow-y-auto space-y-1">
                {playerQueue.map((q, i) => (
                  <button
                    key={q.id}
                    onClick={() => setPlayerIdx(i)}
                    className={`w-full text-left rounded px-2 py-1.5 text-xs flex justify-between ${
                      playerIdx === i ? 'bg-violet-600/25 border border-violet-500/40 text-white' : 'text-slate-300 hover:bg-slate-800/50'
                    }`}
                  >
                    <span className="truncate">{q.title}</span>
                    <span className="text-[10px] text-slate-400 uppercase">{q.mediaType}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: THEMES & DYNAMIC TYPOGRAPHY */}
        {activeTab === 'themes' && (
          <div className="p-3 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="space-y-2">
              <p className="font-semibold text-white">Mode Tampilan Lirik</p>
              <div className="grid grid-cols-2 gap-1.5">
                {(['single_line', 'double_line', 'paragraph', 'progressive'] as LyricsDisplayMode[]).map((m) => (
                  <button
                    key={m}
                    onClick={() => {
                      const nextTyp = { ...previewState.typography, displayMode: m };
                      setPreviewState((p) => ({
                        ...p,
                        typography: nextTyp,
                        item: p.item && p.item.type === 'song' && editorState.rawLyrics
                          ? { ...p.item, slides: generateSlidesFromLyrics(editorState.rawLyrics, m, nextTyp.longTextPolicy, p.item.backgroundUrl, p.item.backgroundType) }
                          : p.item,
                        slideIndex: 0,
                      }));
                    }}
                    className={`px-2 py-1.5 rounded-lg border text-left ${
                      previewState.typography.displayMode === m
                        ? 'border-cyan-400 bg-cyan-950/30 text-cyan-300'
                        : 'border-slate-800 text-slate-300'
                    }`}
                  >
                    {m.replace('_', ' ')}
                  </button>
                ))}
              </div>
              <p className="font-semibold text-white pt-1">Transisi Slide</p>
              <div className="grid grid-cols-4 gap-1">
                {(['none', 'fade', 'slide', 'zoom'] as SlideTransition[]).map((tr) => (
                  <button
                    key={tr}
                    onClick={() => {
                      setPreviewState((p) => ({ ...p, typography: { ...p.typography, transition: tr } }));
                      void updateLive({ typography: { ...liveState.typography, transition: tr } });
                    }}
                    className={`px-2 py-1 rounded border uppercase text-[10px] ${
                      liveState.typography.transition === tr ? 'border-violet-400 bg-violet-950/40 text-violet-200' : 'border-slate-800 text-slate-400'
                    }`}
                  >
                    {tr}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2.5">
              <div>
                <label className="text-slate-400 block mb-1">
                  Ukuran Huruf Maksimum: {previewState.typography.maxFontSize}px
                </label>
                <Slider
                  value={[previewState.typography.maxFontSize]}
                  min={56}
                  max={140}
                  onValueChange={([v]) =>
                    setPreviewState((p) => ({ ...p, typography: { ...p.typography, maxFontSize: v } }))
                  }
                />
              </div>
              <div>
                <label className="text-slate-400 block mb-1">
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
                <label className="text-slate-400 block mb-1">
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
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-slate-300">Bayangan Teks (Shadow)</span>
                <Switch
                  checked={previewState.typography.textShadow}
                  onCheckedChange={(v) =>
                    setPreviewState((p) => ({ ...p, typography: { ...p.typography, textShadow: v } }))
                  }
                />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-300">Garis Luar (Outline)</span>
                <Switch
                  checked={previewState.typography.textOutline}
                  onCheckedChange={(v) =>
                    setPreviewState((p) => ({ ...p, typography: { ...p.typography, textOutline: v } }))
                  }
                />
              </div>
              <Button
                size="sm"
                variant="live"
                className="w-full"
                onClick={() => void updateLive({ typography: previewState.typography })}
              >
                <Sliders className="h-3.5 w-3.5" /> Terapkan Gaya ke Live Proyektor
              </Button>
            </div>
          </div>
        )}

        {/* TAB 6: GOOGLE AI STUDIO */}
        {activeTab === 'ai' && (
          <div className="p-3 grid grid-cols-1 lg:grid-cols-12 gap-3 text-xs">
            <div className="lg:col-span-6 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-white flex items-center gap-1.5">
                  <Wand2 className="h-3.5 w-3.5 text-cyan-400" /> Google Workflow AI (.WEBP Gambar &amp; .WEBM Video)
                </p>
                <div className="flex items-center gap-2">
                  <select
                    value={aiImgModel}
                    onChange={(e) =>
                      setAiImgModel(e.target.value as 'gemini-3.1-flash-lite-image' | 'gemini-nano-banana-2.1')
                    }
                    className="h-7 rounded-md border border-slate-700 bg-[#0E111A] px-2 text-[11px] text-slate-200"
                  >
                    <option value="gemini-3.1-flash-lite-image">3.1 Flash Image</option>
                    <option value="gemini-nano-banana-2.1">Nano Banana 2.1</option>
                  </select>
                  <label className="inline-flex items-center gap-1 text-[11px] text-slate-300">
                    <input
                      type="checkbox"
                      checked={aiEnhancePrompt}
                      onChange={(e) => setAiEnhancePrompt(e.target.checked)}
                      className="accent-violet-500"
                    />
                    Workflow Prompt
                  </label>
                </div>
              </div>
              <Textarea
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                rows={2}
                className="text-xs"
              />
              <div className="flex flex-wrap gap-1.5">
                <Button size="sm" disabled={aiBusy} onClick={() => void handleAiGenerateBackground()}>
                  <Sparkles className="h-3.5 w-3.5" /> {aiBusy ? 'Memproses...' : 'Buat Gambar (.WEBP)'}
                </Button>
                <Button size="sm" variant="live" disabled={aiBusy} onClick={() => void handleAiGenerateVideo()}>
                  <Video className="h-3.5 w-3.5" /> {aiLastInteractionId ? 'Animasikan (.WEBM)' : 'Buat Video (.WEBM)'}
                </Button>
                <Button size="sm" variant="secondary" disabled={aiBusy} onClick={() => void handleAiDesign()}>
                  AI Ide Desain
                </Button>
                <Button size="sm" variant="outline" disabled={aiBusy} onClick={() => void handleAiWorshipPlan()}>
                  AI Asisten Ibadah
                </Button>
              </div>
              <Input
                value={aiDesignTopic}
                onChange={(e) => setAiDesignTopic(e.target.value)}
                placeholder="Tema khotbah / ibadah untuk AI Asisten..."
                className="h-8 text-xs"
              />
            </div>

            <div className="lg:col-span-6 rounded-xl border border-slate-800 bg-[#0B0D14] p-3 max-h-[210px] overflow-y-auto space-y-2">
              {aiLastVidUrl && (
                <div className="space-y-1">
                  <p className="text-[11px] font-semibold text-cyan-300">Hasil Video Motion (.WEBM):</p>
                  <video src={aiLastVidUrl} controls loop muted className="w-full max-h-28 rounded bg-black object-cover" />
                </div>
              )}
              {aiLastImgUrl && (
                <div className="flex items-center gap-2.5 rounded-lg border border-slate-800 bg-black/40 p-2">
                  <img src={aiLastImgUrl} alt="AI WebP" className="w-24 aspect-video rounded object-cover" />
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-[11px] font-semibold text-emerald-400">Output .WEBP Siap (Interactions API)</p>
                    {aiWorkflowSteps.map((st) => (
                      <p key={st.id} className="text-[10px] text-slate-400 truncate">
                        • {st.name}: {st.detail}
                      </p>
                    ))}
                  </div>
                </div>
              )}
              {aiDesignResult && (
                <div className="space-y-1">
                  <p className="font-bold text-cyan-300">{aiDesignResult.themeTitle}</p>
                  <p className="text-slate-300">Font: {aiDesignResult.recommendedFont} · Palet: {aiDesignResult.paletteHex?.join(', ')}</p>
                  <p className="text-slate-400">{aiDesignResult.announcementDraft}</p>
                </div>
              )}
              {aiWorshipResult && (
                <div className="space-y-1.5">
                  <p className="font-bold text-violet-300">{aiWorshipResult.generativePlan.serviceTitle}</p>
                  <p className="text-[11px] text-emerald-400">
                    Ayat Terverifikasi SQLite ({aiWorshipResult.verifiedDatabaseVerses.length}):{' '}
                    {aiWorshipResult.verifiedDatabaseVerses.map((v) => `${v.book_name} ${v.chapter}:${v.verse}`).join(', ') || 'Gunakan tab Alkitab'}
                  </p>
                  <p className="text-[11px] text-slate-300">
                    Lagu Lokal ({aiWorshipResult.verifiedLocalSongs.length}):{' '}
                    {aiWorshipResult.verifiedLocalSongs.map((s) => s.title).join(', ')}
                  </p>
                </div>
              )}
              {!aiLastImgUrl && !aiLastVidUrl && !aiDesignResult && !aiWorshipResult && (
                <p className="text-slate-500">
                  Google AI Workflow (Interactions API) menghasilkan gambar .WEBP dan motion video .WEBM otomatis ke Media Library. Seluruh kutipan ayat diverifikasi langsung terhadap database SQLite lokal.
                </p>
              )}
            </div>
          </div>
        )}

        {/* TAB 7: STAGE & REMOTE LAN */}
        {activeTab === 'stage_remote' && (
          <div className="p-3 grid grid-cols-1 lg:grid-cols-12 gap-3 text-xs">
            <div className="lg:col-span-6 rounded-xl border border-slate-800 bg-[#0B0D14] p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-white">Stage Display Controls</span>
                <span className="font-mono text-lg text-cyan-400">
                  {String(Math.floor(stageState.countdownSeconds / 60)).padStart(2, '0')}:
                  {String(stageState.countdownSeconds % 60).padStart(2, '0')}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <Button size="sm" variant="secondary" className="h-7 text-xs" onClick={() => void updateStage({ countdownRunning: !stageState.countdownRunning })}>
                  {stageState.countdownRunning ? 'Pause' : 'Start'}
                </Button>
                <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => void updateStage({ countdownSeconds: 300, countdownRunning: false })}>
                  Reset 05:00
                </Button>
                <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => void updateStage({ serviceTimerRunning: !stageState.serviceTimerRunning })}>
                  {stageState.serviceTimerRunning ? 'Stop Timer Ibadah' : 'Start Timer Ibadah'}
                </Button>
              </div>
              <div className="flex gap-1.5">
                <Input
                  value={stageMsgDraft}
                  onChange={(e) => setStageMsgDraft(e.target.value)}
                  placeholder="Pesan panggung ke WL / Pemusik..."
                  className="h-8 text-xs"
                />
                <Button size="sm" className="h-8 text-xs" onClick={() => void updateStage({ stageMessage: stageMsgDraft })}>
                  Kirim
                </Button>
              </div>
            </div>

            <div className="lg:col-span-6 rounded-xl border border-slate-800 bg-[#0B0D14] p-3 flex items-center gap-4">
              <div className="bg-white p-2 rounded-lg shrink-0">
                <QRCodeSVG value={primaryLanUrl} size={96} />
              </div>
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-white flex items-center gap-1">
                    <Smartphone className="h-3.5 w-3.5 text-cyan-400" /> LAN Remote Pairing
                  </span>
                  <button
                    onClick={async () => {
                      const res = await api.regeneratePairingCode();
                      setRemoteInfo((p) => ({ ...p, pairingCode: res.pairingCode }));
                    }}
                    className="text-cyan-400 hover:underline inline-flex items-center gap-1 text-[11px]"
                  >
                    <RefreshCw className="h-3 w-3" /> Reset Kode
                  </button>
                </div>
                <p className="font-mono text-xl font-bold tracking-widest text-violet-300">
                  {remoteInfo.pairingCode}
                </p>
                <p className="text-[10px] text-slate-400 truncate">{primaryLanUrl}</p>
                <p className="text-[10px] text-slate-500">
                  Perangkat terhubung: {remoteDevices.length}
                </p>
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
              className="w-full h-9 rounded-lg border border-slate-700 bg-[#0E111A] px-3 text-sm text-white"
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
            <DialogTitle>AI Penyusun Liturgi Ibadah Otomatis</DialogTitle>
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
            <p className="text-xs text-slate-400">
              AI akan memilih lagu dari koleksi lokal dan ayat terverifikasi SQLite untuk menyusun 10 bagian ibadah langsung ke Schedule.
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
            <div className="flex justify-between items-center">
              <span className="text-xs text-slate-400">Gunakan [Bait 1], [Chorus], [Bridge]</span>
              <Button type="button" size="sm" variant="secondary" disabled={aiSongBusy} onClick={() => void handleAiFormatLyrics('modal')}>
                <Sparkles className="h-3.5 w-3.5 text-violet-400" /> AI Rapikan &amp; Pecah Slide
              </Button>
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

      {/* Voice Offline Models Modal */}
      <Dialog open={voiceModalOpen} onOpenChange={setVoiceModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Pengelola Model Suara Offline</DialogTitle>
          </DialogHeader>
          <div className="space-y-2.5 mt-2">
            {voiceModels.map((vm) => (
              <div key={vm.id} className="rounded-lg border border-slate-800 p-3 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold text-white">{vm.name}</p>
                  <p className="text-[11px] text-slate-400">{vm.description} ({vm.sizeMb} MB)</p>
                </div>
                {vm.status === 'installed' ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      await api.uninstallVoiceModel(vm.id);
                      setVoiceModels(await api.getVoiceModels());
                    }}
                  >
                    Terpasang
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    onClick={async () => {
                      await api.installVoiceModel(vm.id);
                      setVoiceModels(await api.getVoiceModels());
                      notify(`${vm.name} siap dipakai offline.`);
                    }}
                  >
                    Pasang
                  </Button>
                )}
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      {/* Bible Import Wizard Modal */}
      <Dialog open={bibleImportOpen} onOpenChange={setBibleImportOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Bible Import Wizard (USFM / OSIS / Zefania / JSON / CSV / TXT)</DialogTitle>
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
                  const content = String(r.result || '');
                  setImportContent(content);
                  const rep = await api.validateBibleImport(f.name, content);
                  setImportReport(rep);
                };
                r.readAsText(f);
              }}
            />
            <Textarea
              rows={4}
              value={importContent}
              onChange={(e) => setImportContent(e.target.value)}
              placeholder='Contoh TXT: Yohanes 3:16 | Karena begitu besar kasih Allah akan dunia ini.'
            />
            <Button
              size="sm"
              variant="secondary"
              onClick={async () => {
                if (!importContent.trim()) return;
                const rep = await api.validateBibleImport(importFilename || 'manual.txt', importContent);
                setImportReport(rep);
              }}
            >
              Validasi Format
            </Button>

            {importReport && (
              <div className="rounded-lg border border-cyan-500/30 bg-cyan-950/20 p-2.5 space-y-2">
                <p>
                  Format: <b>{importReport.detectedFormat.toUpperCase()}</b> · {importReport.totalBooks} Kitab ·{' '}
                  {importReport.totalVerses} Ayat · Duplikat dilewati: {importReport.duplicateCount}
                </p>
                <div className="grid grid-cols-3 gap-2">
                  <Input placeholder="Kode (TB-FULL)" value={importMeta.code} onChange={(e) => setImportMeta((p) => ({ ...p, code: e.target.value }))} />
                  <Input placeholder="Nama Terjemahan" value={importMeta.name} onChange={(e) => setImportMeta((p) => ({ ...p, name: e.target.value }))} />
                  <Input placeholder="Bahasa" value={importMeta.language} onChange={(e) => setImportMeta((p) => ({ ...p, language: e.target.value }))} />
                </div>
                <Button
                  size="sm"
                  onClick={async () => {
                    const res = await api.commitBibleImport({
                      filename: importFilename || 'manual.txt',
                      content: importContent,
                      ...importMeta,
                    });
                    notify(`Berhasil mengimpor ${res.importedVerses} ayat!`);
                    setBibleImportOpen(false);
                    setVersions(await api.getBibleVersions());
                  }}
                >
                  Simpan Versi Baru (Non-Destruktif)
                </Button>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

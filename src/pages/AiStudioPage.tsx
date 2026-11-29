import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  FileText,
  Image as ImageIcon,
  ListPlus,
  Loader2,
  Megaphone,
  MessageSquare,
  Mic,
  MicOff,
  Monitor,
  Music2,
  Plus,
  RotateCcw,
  Save,
  Send,
  Settings2,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { api } from '@/src/services/api';
import { useWorshipStore } from '@/src/stores/useWorshipStore';
import { SlideCanvas } from '@/src/components/SlideCanvas';
import { GeminiModelsPanel } from '@/src/components/GeminiModelsPanel';
import { generateSlidesFromLyrics } from '@/src/utils/dynamicLyrics';
import { Button } from '@/src/components/ui/button';
import { Input, Textarea } from '@/src/components/ui/input';
import type {
  AiChatMode,
  AiChatResponse,
  AIProviderConfig,
  BibleVerse,
  BibleVersion,
  PlaylistItem,
} from '@/src/types';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  intent?: AiChatResponse['intent'];
  activeModel?: string;
  offlineFallback?: boolean;
  songResult?: AiChatResponse['songResult'];
  bibleResult?: AiChatResponse['bibleResult'];
  sermonResult?: AiChatResponse['sermonResult'];
  announcementResult?: AiChatResponse['announcementResult'];
  backdropResult?: AiChatResponse['backdropResult'];
  savedSongId?: string | null;
}

const MODE_OPTIONS: Array<{
  id: AiChatMode;
  label: string;
  placeholder: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: 'auto',
    label: 'Otomatis',
    placeholder: 'Tanya apa saja, cari lirik ("lirik Bapa Engkau Sungguh Baik"), atau ayat ("maz 1 1-10")...',
    icon: Sparkles,
  },
  {
    id: 'lyrics',
    label: 'Cari Lirik',
    placeholder: 'Ketik judul lagu atau potongan lirik (mis. Bapa Engkau Sungguh Baik, Kubersyukur)...',
    icon: Music2,
  },
  {
    id: 'bible',
    label: 'Cari Alkitab',
    placeholder: 'Ketik referensi singkat ("maz 1 1-10", "yoh 1-10") atau tema ("ayat tentang kasih")...',
    icon: BookOpen,
  },
  {
    id: 'sermon',
    label: 'Slide Khotbah',
    placeholder: 'Tempel catatan atau garis besar khotbah untuk diubah menjadi slide proyektor...',
    icon: FileText,
  },
  {
    id: 'announcement',
    label: 'Warta & Alert',
    placeholder: 'Tempel warta jemaat untuk dirapikan menjadi slide + teks Live Alert...',
    icon: Megaphone,
  },
  {
    id: 'backdrop',
    label: 'Latar 16:9',
    placeholder: 'Deskripsikan latar ibadah 16:9 (mis. cahaya keemasan malam tenang untuk penyembahan)...',
    icon: ImageIcon,
  },
  {
    id: 'general',
    label: 'Chat Umum',
    placeholder: 'Tanya apa saja: susun liturgi, renungan, terjemahan, atau tips multimedia gereja...',
    icon: MessageSquare,
  },
];

const QUICK_PROMPTS: Array<{ label: string; prompt: string; mode: AiChatMode }> = [
  {
    label: 'Cari lirik Bapa Engkau Sungguh Baik',
    prompt: 'Carikan lirik lagu Bapa Engkau Sungguh Baik',
    mode: 'lyrics',
  },
  {
    label: 'Ayat cepat: maz 1 1-10',
    prompt: 'maz 1 1-10',
    mode: 'bible',
  },
  {
    label: 'Ayat tentang pengharapan',
    prompt: 'Carikan ayat Alkitab tentang pengharapan dan kekuatan dari Tuhan',
    mode: 'bible',
  },
  {
    label: 'Desain latar penyembahan 16:9',
    prompt: 'Buatkan latar belakang ibadah cahaya keemasan lembut langit malam yang tenang',
    mode: 'backdrop',
  },
  {
    label: 'Susun urutan ibadah Minggu',
    prompt: 'Bantu susun urutan ibadah Minggu pagi dengan tema Syukur & Pengharapan',
    mode: 'general',
  },
];

const DEFAULT_SONG_BG = '/src/assets/images/bg_worship_light_rays_1795844114752.jpg';
const DEFAULT_BIBLE_BG = '/src/assets/images/bg_worship_ocean_calm_1795844116168.jpg';
const DEFAULT_SERMON_BG = '/src/assets/images/bg_worship_abstract_waves_1795844117461.jpg';
const DEFAULT_ANN_BG = '/src/assets/images/bg_worship_golden_sky_1795844115592.jpg';

function nowTimeStr(): string {
  return new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
}

export function AiStudioPage() {
  const {
    previewState,
    setPreviewState,
    sendPlaylistItemToPreview,
    nextPreviewSlide,
    prevPreviewSlide,
    liveState,
    takePreviewToLive,
    sendItemDirectlyToLive,
    updateLive,
    playlist,
    setPlaylistAndSync,
    addToPlaylist,
    setActivePage,
    settings,
    notify,
  } = useWorshipStore();

  const [mode, setMode] = useState<AiChatMode>('auto');
  const [rightPanelTab, setRightPanelTab] = useState<'preview' | 'settings'>('preview');
  const [inputText, setInputText] = useState('');
  const [sending, setSending] = useState(false);
  const [savingMsgId, setSavingMsgId] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [bibleVersionId, setBibleVersionId] = useState(settings.bible.defaultVersionId || 'tb-id');
  const [bibleVersions, setBibleVersions] = useState<BibleVersion[]>([]);
  const [activeModelLabel, setActiveModelLabel] = useState('gemini-4-hydrogen');
  const [geminiConfigured, setGeminiConfigured] = useState(false);

  // Local / LAN Providers inside Settings tab
  const [providers, setProviders] = useState<AIProviderConfig[]>([]);
  const [newProvider, setNewProvider] = useState({
    name: '',
    providerType: 'ollama' as AIProviderConfig['providerType'],
    endpoint: 'http://127.0.0.1:11434',
    model: 'llama3.1:8b',
    requiresInternet: false,
  });

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome-ai',
      role: 'assistant',
      timestamp: nowTimeStr(),
      text:
        'Halo! Semua fitur AI kini dipusatkan di Chatbot AI ini. Anda bisa mencari lirik lagu online lalu langsung menampilkannya di Preview tanpa harus menyimpan ke lagu baru (atau menyimpannya kapan saja), mencari ayat Alkitab cepat seperti "maz 1 1-10", membuat slide khotbah/warta/latar 16:9, chat umum, hingga mengatur model AI di panel sebelah kanan.',
    },
  ]);

  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);

  useEffect(() => {
    api.getBibleVersions().then(setBibleVersions).catch(() => {});
    api.getAiProviders().then(setProviders).catch(() => {});
    api
      .getGeminiModels()
      .then((res) => {
        setActiveModelLabel(res.activeModel || 'gemini-4-hydrogen');
        setGeminiConfigured(res.configured);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const activeModeMeta = useMemo(
    () => MODE_OPTIONS.find((m) => m.id === mode) || MODE_OPTIONS[0],
    [mode]
  );

  // Helpers to convert chat results directly into Preview / Live / Schedule items
  const buildSongPlaylistItem = (song: NonNullable<AiChatResponse['songResult']>): PlaylistItem => {
    const slides = generateSlidesFromLyrics(
      song.rawLyrics,
      previewState.typography.displayMode,
      previewState.typography.longTextPolicy
    );
    return {
      id: `ai-preview-song-${Date.now()}`,
      type: 'song',
      title: song.title,
      subtitle: song.artist || 'Tim Pujian',
      rawLyrics: song.rawLyrics,
      slides:
        slides.length > 0
          ? slides
          : [
              {
                id: `ai-sl-0-${Date.now()}`,
                label: 'Lirik',
                sectionType: 'verse',
                text: song.rawLyrics,
                lines: song.rawLyrics.split('\n').filter(Boolean),
              },
            ],
      backgroundUrl: DEFAULT_SONG_BG,
      backgroundType: 'image',
    };
  };

  const buildBiblePlaylistItem = (title: string, verses: BibleVerse[]): PlaylistItem => ({
    id: `ai-preview-bible-${Date.now()}`,
    type: 'bible',
    title,
    subtitle: verses[0]?.versionCode || 'TB',
    slides: verses.map((v, idx) => ({
      id: `ai-bv-${idx}-${Date.now()}`,
      label: `${v.bookName} ${v.chapter}:${v.verse}`,
      sectionType: 'scripture',
      text: `${v.verse}. ${v.text}`,
      lines: [`${v.verse}. ${v.text}`],
      reference: `${v.bookName} ${v.chapter}:${v.verse}`,
      bibleVersion: v.versionCode || 'TB',
    })),
    backgroundUrl: DEFAULT_BIBLE_BG,
    backgroundType: 'image',
  });

  const handlePreviewSongDirect = (song: NonNullable<AiChatResponse['songResult']>) => {
    const item = buildSongPlaylistItem(song);
    sendPlaylistItemToPreview(item, 0);
    setRightPanelTab('preview');
    notify(`"${song.title}" ditampilkan langsung di Preview (tanpa menyimpan ke database).`);
  };

  const handleLiveSongDirect = (song: NonNullable<AiChatResponse['songResult']>) => {
    const item = buildSongPlaylistItem(song);
    void sendItemDirectlyToLive(item, 0);
    setRightPanelTab('preview');
    notify(`"${song.title}" langsung tayang ke Live Proyektor.`);
  };

  const handleScheduleSongDirect = async (song: NonNullable<AiChatResponse['songResult']>) => {
    const item = buildSongPlaylistItem(song);
    await addToPlaylist(item);
    sendPlaylistItemToPreview(item, 0);
    setRightPanelTab('preview');
  };

  const handleSaveSongToLibrary = async (msgId: string, song: NonNullable<AiChatResponse['songResult']>) => {
    setSavingMsgId(msgId);
    try {
      const created = await api.createSong({
        title: song.title,
        artist: song.artist || 'Tim Pujian',
        category: song.category || 'Pujian & Penyembahan',
        theme: song.theme || 'Pujian & Penyembahan',
        language: 'Indonesia',
        rawLyrics: song.rawLyrics,
        notes: 'Ditambahkan dari Chatbot AI',
      });
      setMessages((prev) =>
        prev.map((m) => (m.id === msgId ? { ...m, savedSongId: created.id } : m))
      );
      notify(`Lagu "${song.title}" berhasil disimpan ke Database Lagu baru.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menyimpan lagu baru.');
    } finally {
      setSavingMsgId(null);
    }
  };

  const handlePreviewVerses = (label: string, verses: BibleVerse[], startIndex = 0) => {
    if (verses.length === 0) return;
    const item = buildBiblePlaylistItem(label, verses);
    sendPlaylistItemToPreview(item, startIndex);
    setRightPanelTab('preview');
    notify(`${label} ditampilkan di Preview.`);
  };

  const handleLiveVerses = (label: string, verses: BibleVerse[], startIndex = 0) => {
    if (verses.length === 0) return;
    const item = buildBiblePlaylistItem(label, verses);
    void sendItemDirectlyToLive(item, startIndex);
    setRightPanelTab('preview');
  };

  const handleScheduleVerses = async (label: string, verses: BibleVerse[]) => {
    if (verses.length === 0) return;
    const item = buildBiblePlaylistItem(label, verses);
    await addToPlaylist(item);
    sendPlaylistItemToPreview(item, 0);
    setRightPanelTab('preview');
  };

  const applyBackdropToTarget = (url: string, target: 'preview' | 'live' | 'all') => {
    const applyTo = (item: PlaylistItem): PlaylistItem => ({
      ...item,
      backgroundUrl: url,
      backgroundType: 'image',
      slides: item.slides.map((s) => ({ ...s, backgroundUrl: undefined, backgroundType: undefined })),
    });
    if (target === 'preview') {
      setPreviewState((p) => (p.item ? { ...p, item: applyTo(p.item) } : p));
      setRightPanelTab('preview');
      notify('Latar belakang dipasang di Preview.');
    } else if (target === 'live' && liveState.item) {
      void updateLive({ item: applyTo(liveState.item), activeMediaUrl: null, activeMediaType: null });
      notify('Latar belakang dipasang langsung ke Live Proyektor.');
    } else if (target === 'all') {
      const updated = playlist.map(applyTo);
      void setPlaylistAndSync(updated);
      setPreviewState((p) => (p.item ? { ...p, item: applyTo(p.item) } : p));
      if (liveState.item) void updateLive({ item: applyTo(liveState.item) });
      notify(`Latar diterapkan ke seluruh ${updated.length} item Schedule.`);
    }
  };

  const handleSendMessage = async (overrideText?: string, overrideMode?: AiChatMode) => {
    const text = (overrideText ?? inputText).trim();
    const activeMode = overrideMode ?? mode;
    if (!text || sending) return;

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      text,
      timestamp: nowTimeStr(),
    };

    const historyPayload = messages
      .filter((m) => m.id !== 'welcome-ai')
      .slice(-8)
      .map((m) => ({ role: m.role, text: m.text }));

    setMessages((prev) => [...prev, userMsg]);
    if (!overrideText) setInputText('');
    setSending(true);

    try {
      const res = await api.sendAiChat({
        message: text,
        mode: activeMode,
        versionId: bibleVersionId,
        history: historyPayload,
      });

      const assistantMsg: ChatMessage = {
        id: `ai-${Date.now()}`,
        role: 'assistant',
        text: res.reply,
        timestamp: nowTimeStr(),
        intent: res.intent,
        activeModel: res.activeModel,
        offlineFallback: res.offlineFallback,
        songResult: res.songResult,
        bibleResult: res.bibleResult,
        sermonResult: res.sermonResult,
        announcementResult: res.announcementResult,
        backdropResult: res.backdropResult,
        savedSongId: res.songResult?.existingSongId || null,
      };
      setMessages((prev) => [...prev, assistantMsg]);
      if (res.activeModel) setActiveModelLabel(res.activeModel);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Gagal menghubungi Chatbot AI.';
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          text: `Terjadi kendala: ${errMsg}`,
          timestamp: nowTimeStr(),
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleToggleVoice = () => {
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;

    if (!SpeechRec) {
      notify('Browser tidak mendukung input suara. Ketik langsung di kolom chat.');
      return;
    }

    const rec = new SpeechRec() as {
      lang: string;
      interimResults: boolean;
      maxAlternatives: number;
      onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
      onerror: (() => void) | null;
      onend: (() => void) | null;
      start: () => void;
      stop: () => void;
    };
    rec.lang = 'id-ID';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (ev) => {
      const transcript = ev.results?.[0]?.[0]?.transcript?.trim();
      if (transcript) {
        setInputText((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  };

  const handleAddProvider = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.addAiProvider({ ...newProvider, parameters: {}, isDefault: false });
      setProviders(await api.getAiProviders());
      setNewProvider({
        name: '',
        providerType: 'ollama',
        endpoint: 'http://127.0.0.1:11434',
        model: 'llama3.1:8b',
        requiresInternet: false,
      });
      notify('Provider AI lokal ditambahkan.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menambah provider.');
    }
  };

  const previewSlides = previewState.item?.slides ?? [];
  const activePreviewSlide = previewSlides[previewState.slideIndex] ?? null;
  const nextPreviewSlideItem = previewSlides[previewState.slideIndex + 1] ?? null;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch min-h-[calc(100vh-5.5rem)]">
      {/* LEFT / MAIN COLUMN: UNIFIED CHATBOT AI WORKSPACE */}
      <section className="lg:col-span-7 xl:col-span-8 flex flex-col rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111420] overflow-hidden min-h-[600px] max-h-[calc(100vh-5.5rem)]">
        {/* Clean Workspace Header */}
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <h1 className="font-display text-base font-bold text-slate-900 dark:text-white leading-tight">
              Chatbot AI
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
              <span>Model: {activeModelLabel}</span>
              <span aria-hidden="true"> · </span>
              <span>{geminiConfigured ? 'Google AI Aktif' : 'Mode Lokal + Pencarian Online'}</span>
              <span aria-hidden="true"> · </span>
              <span>Lirik, Alkitab, Slide, Latar &amp; Chat Umum</span>
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <Button
              type="button"
              size="sm"
              variant={rightPanelTab === 'settings' ? 'default' : 'outline'}
              className="h-8 text-xs whitespace-nowrap"
              onClick={() => setRightPanelTab(rightPanelTab === 'settings' ? 'preview' : 'settings')}
            >
              <Settings2 className="h-3.5 w-3.5" />
              {rightPanelTab === 'settings' ? 'Lihat Preview' : 'Pengaturan AI'}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-8 text-xs whitespace-nowrap"
              onClick={() =>
                setMessages([
                  {
                    id: `welcome-${Date.now()}`,
                    role: 'assistant',
                    timestamp: nowTimeStr(),
                    text: 'Percakapan baru dimulai. Ketik judul lagu, referensi ayat singkat (mis. "maz 1 1-10"), catatan khotbah, atau pertanyaan umum apa saja.',
                  },
                ])
              }
              title="Mulai percakapan baru"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset
            </Button>
          </div>
        </div>

        {/* Conversation Stream */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
          {/* Quick Action Starters when fresh */}
          {messages.length <= 1 && (
            <div className="space-y-2 pb-1">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Coba perintah cepat:
              </p>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_PROMPTS.map((qp) => (
                  <button
                    key={qp.label}
                    type="button"
                    onClick={() => {
                      setMode(qp.mode);
                      void handleSendMessage(qp.prompt, qp.mode);
                    }}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0D14] hover:border-violet-500 text-xs text-slate-700 dark:text-slate-200 transition-colors text-left"
                  >
                    {qp.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((msg) => {
            const isUser = msg.role === 'user';
            return (
              <div
                key={msg.id}
                className={`flex flex-col gap-1.5 ${isUser ? 'items-end' : 'items-start'}`}
              >
                <div className="flex items-center gap-2 text-[11px] text-slate-400">
                  <span className="font-medium text-slate-600 dark:text-slate-300">
                    {isUser ? 'Operator' : 'Chatbot AI'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{msg.timestamp}</span>
                  {!isUser && msg.activeModel && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-[10px]">{msg.activeModel}</span>
                    </>
                  )}
                </div>

                <div
                  className={`max-w-[92%] rounded-xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-line ${
                    isUser
                      ? 'bg-violet-600 text-white'
                      : 'border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0D14] text-slate-800 dark:text-slate-100'
                  }`}
                >
                  {msg.text}
                </div>

                {/* RICH RESULT 1: SONG LYRICS (DIRECT PREVIEW WITHOUT SAVING + OPTIONAL SAVE AS NEW SONG) */}
                {msg.songResult && (
                  <div className="w-full max-w-[95%] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E111B] p-3.5 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                          {msg.songResult.title}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          <span>{msg.songResult.artist}</span>
                          <span aria-hidden="true"> · </span>
                          <span>{msg.songResult.category}</span>
                          {msg.songResult.sources[0]?.title && (
                            <>
                              <span aria-hidden="true"> · </span>
                              <span>{msg.songResult.sources[0].title}</span>
                            </>
                          )}
                          {msg.songResult.removedDuplicates > 0 && (
                            <>
                              <span aria-hidden="true"> · </span>
                              <span className="text-emerald-600 dark:text-emerald-400">
                                {msg.songResult.removedDuplicates} duplikat dibersihkan
                              </span>
                            </>
                          )}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="live"
                          className="h-8 text-xs whitespace-nowrap"
                          onClick={() => handlePreviewSongDirect(msg.songResult!)}
                        >
                          <Eye className="h-3.5 w-3.5" /> Tampilkan di Preview
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          className="h-8 text-xs whitespace-nowrap"
                          onClick={() => handleLiveSongDirect(msg.songResult!)}
                        >
                          <Send className="h-3.5 w-3.5" /> Go Live
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-8 text-xs whitespace-nowrap"
                          onClick={() => void handleScheduleSongDirect(msg.songResult!)}
                        >
                          <ListPlus className="h-3.5 w-3.5" /> + Schedule
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={Boolean(msg.savedSongId) || savingMsgId === msg.id}
                          className="h-8 text-xs whitespace-nowrap"
                          onClick={() => void handleSaveSongToLibrary(msg.id, msg.songResult!)}
                        >
                          {savingMsgId === msg.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : msg.savedSongId ? (
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                          ) : (
                            <Save className="h-3.5 w-3.5" />
                          )}
                          {msg.savedSongId ? 'Tersimpan di Lagu' : 'Simpan ke Lagu Baru'}
                        </Button>
                      </div>
                    </div>

                    <div className="rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50 dark:bg-[#090B12] p-3 max-h-56 overflow-y-auto text-xs leading-relaxed text-slate-700 dark:text-slate-200 whitespace-pre-line font-sans">
                      {msg.songResult.rawLyrics}
                    </div>
                  </div>
                )}

                {/* RICH RESULT 2: BIBLE VERSES */}
                {msg.bibleResult && msg.bibleResult.verses.length > 0 && (
                  <div className="w-full max-w-[95%] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E111B] p-3.5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                          {msg.bibleResult.referenceLabel}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {msg.bibleResult.verses.length} ayat ditemukan · Klik salah satu ayat untuk Preview cepat
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="live"
                          className="h-8 text-xs whitespace-nowrap"
                          onClick={() =>
                            handlePreviewVerses(msg.bibleResult!.referenceLabel, msg.bibleResult!.verses, 0)
                          }
                        >
                          <Eye className="h-3.5 w-3.5" /> Tampilkan di Preview
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          className="h-8 text-xs whitespace-nowrap"
                          onClick={() =>
                            handleLiveVerses(msg.bibleResult!.referenceLabel, msg.bibleResult!.verses, 0)
                          }
                        >
                          <Send className="h-3.5 w-3.5" /> Go Live
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-8 text-xs whitespace-nowrap"
                          onClick={() =>
                            void handleScheduleVerses(msg.bibleResult!.referenceLabel, msg.bibleResult!.verses)
                          }
                        >
                          <ListPlus className="h-3.5 w-3.5" /> + Schedule
                        </Button>
                      </div>
                    </div>

                    <div className="max-h-60 overflow-y-auto divide-y divide-slate-200/70 dark:divide-slate-800/80 border border-slate-200/80 dark:border-slate-800 rounded-lg bg-slate-50 dark:bg-[#090B12]">
                      {msg.bibleResult.verses.map((v, idx) => (
                        <button
                          key={v.id || `${v.bookName}-${v.chapter}-${v.verse}-${idx}`}
                          type="button"
                          onClick={() =>
                            handlePreviewVerses(msg.bibleResult!.referenceLabel, msg.bibleResult!.verses, idx)
                          }
                          className="w-full text-left px-3 py-2 hover:bg-violet-500/10 transition-colors flex items-start gap-2.5 text-xs"
                        >
                          <span className="font-mono font-semibold text-cyan-700 dark:text-cyan-400 shrink-0 tabular-nums">
                            {v.bookName} {v.chapter}:{v.verse}
                          </span>
                          <span className="text-slate-700 dark:text-slate-200 leading-relaxed">{v.text}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* RICH RESULT 3: SERMON SLIDES */}
                {msg.sermonResult && (
                  <div className="w-full max-w-[95%] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E111B] p-3.5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                          {msg.sermonResult.title}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {msg.sermonResult.slides.length} slide khotbah siap tayang
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="live"
                          className="h-8 text-xs whitespace-nowrap"
                          onClick={() => {
                            const item: PlaylistItem = {
                              id: `ai-sermon-${Date.now()}`,
                              type: 'sermon',
                              title: msg.sermonResult!.title,
                              subtitle: 'Khotbah',
                              slides: msg.sermonResult!.slides,
                              backgroundUrl: DEFAULT_SERMON_BG,
                              backgroundType: 'image',
                            };
                            sendPlaylistItemToPreview(item, 0);
                            setRightPanelTab('preview');
                            notify(`Slide khotbah "${item.title}" ditampilkan di Preview.`);
                          }}
                        >
                          <Eye className="h-3.5 w-3.5" /> Tampilkan di Preview
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-8 text-xs whitespace-nowrap"
                          onClick={async () => {
                            const item: PlaylistItem = {
                              id: `ai-sermon-${Date.now()}`,
                              type: 'sermon',
                              title: msg.sermonResult!.title,
                              subtitle: 'Khotbah',
                              slides: msg.sermonResult!.slides,
                              backgroundUrl: DEFAULT_SERMON_BG,
                              backgroundType: 'image',
                            };
                            await addToPlaylist(item);
                            sendPlaylistItemToPreview(item, 0);
                            setRightPanelTab('preview');
                          }}
                        >
                          <ListPlus className="h-3.5 w-3.5" /> + Schedule
                        </Button>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {msg.sermonResult.slides.map((sl, i) => (
                        <div
                          key={sl.id}
                          className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090B12] p-2.5 text-xs space-y-1"
                        >
                          <p className="font-semibold text-cyan-700 dark:text-cyan-400 tabular-nums">
                            {i + 1}. {sl.label}
                          </p>
                          <p className="text-slate-700 dark:text-slate-200 whitespace-pre-line">{sl.text}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* RICH RESULT 4: ANNOUNCEMENT & LIVE ALERT */}
                {msg.announcementResult && (
                  <div className="w-full max-w-[95%] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E111B] p-3.5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                          {msg.announcementResult.title}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {msg.announcementResult.slides.length} slide pengumuman
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="live"
                          className="h-8 text-xs whitespace-nowrap"
                          onClick={() => {
                            const item: PlaylistItem = {
                              id: `ai-ann-${Date.now()}`,
                              type: 'announcement',
                              title: msg.announcementResult!.title,
                              slides: msg.announcementResult!.slides,
                              backgroundUrl: DEFAULT_ANN_BG,
                              backgroundType: 'image',
                            };
                            sendPlaylistItemToPreview(item, 0);
                            setRightPanelTab('preview');
                            notify('Slide warta ditampilkan di Preview.');
                          }}
                        >
                          <Eye className="h-3.5 w-3.5" /> Tampilkan di Preview
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          className="h-8 text-xs whitespace-nowrap"
                          onClick={() => {
                            void updateLive({
                              alertMessage: msg.announcementResult!.shortAlert,
                              alertVisible: true,
                            });
                            notify('Live Alert aktif di proyektor!');
                          }}
                        >
                          <Bell className="h-3.5 w-3.5" /> Tayangkan Alert
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-8 text-xs whitespace-nowrap"
                          onClick={() =>
                            void addToPlaylist({
                              id: `ai-ann-${Date.now()}`,
                              type: 'announcement',
                              title: msg.announcementResult!.title,
                              slides: msg.announcementResult!.slides,
                              backgroundUrl: DEFAULT_ANN_BG,
                              backgroundType: 'image',
                            })
                          }
                        >
                          <ListPlus className="h-3.5 w-3.5" /> + Schedule
                        </Button>
                      </div>
                    </div>
                    {msg.announcementResult.shortAlert && (
                      <p className="text-xs text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/30 border border-amber-500/30 rounded-lg px-3 py-2">
                        Live Alert: {msg.announcementResult.shortAlert}
                      </p>
                    )}
                  </div>
                )}

                {/* RICH RESULT 5: 16:9 BACKDROP */}
                {msg.backdropResult && (
                  <div className="w-full max-w-[95%] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E111B] p-3.5 space-y-3">
                    <div className="aspect-video rounded-lg overflow-hidden border border-slate-200 dark:border-slate-800 bg-black">
                      <img
                        src={msg.backdropResult.url}
                        alt={msg.backdropResult.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-slate-900 dark:text-white">
                          {msg.backdropResult.title}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {msg.backdropResult.designNote}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-8 text-xs whitespace-nowrap"
                          onClick={() => applyBackdropToTarget(msg.backdropResult!.url, 'preview')}
                        >
                          Pasang di Preview
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="live"
                          className="h-8 text-xs whitespace-nowrap"
                          onClick={() => applyBackdropToTarget(msg.backdropResult!.url, 'live')}
                        >
                          Pasang di Live
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          className="h-8 text-xs whitespace-nowrap"
                          onClick={() => applyBackdropToTarget(msg.backdropResult!.url, 'all')}
                        >
                          Semua Schedule
                        </Button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}

          {sending && (
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <Loader2 className="h-4 w-4 animate-spin text-violet-500" />
              <span>Chatbot AI sedang memproses...</span>
            </div>
          )}
          <div ref={chatEndRef} />
        </div>

        {/* Bottom Mode Switcher & Composer */}
        <div className="border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#0D101A] p-3 space-y-2.5 shrink-0">
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
            {MODE_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const active = mode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setMode(opt.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'bg-violet-600 text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSendMessage();
            }}
            className="flex items-end gap-2"
          >
            <Textarea
              rows={2}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSendMessage();
                }
              }}
              placeholder={activeModeMeta.placeholder}
              className="flex-1 min-h-[44px] max-h-32 resize-none text-sm bg-white dark:bg-[#111420]"
            />
            <Button
              type="button"
              size="sm"
              variant={listening ? 'destructive' : 'outline'}
              className="h-11 w-11 p-0 shrink-0"
              onClick={handleToggleVoice}
              title={listening ? 'Hentikan input suara' : 'Bicara ke Chatbot AI (Bahasa Indonesia)'}
              aria-label="Input suara"
            >
              {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </Button>
            <Button
              type="submit"
              size="sm"
              variant="live"
              disabled={sending || !inputText.trim()}
              className="h-11 px-4 text-xs whitespace-nowrap shrink-0"
            >
              {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              Kirim
            </Button>
          </form>
        </div>
      </section>

      {/* RIGHT COLUMN: LIVE PREVIEW MONITOR + UNIFIED AI SETTINGS & MODELS */}
      <aside className="lg:col-span-5 xl:col-span-4 flex flex-col rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111420] overflow-hidden max-h-[calc(100vh-5.5rem)]">
        {/* 2-Tab Header */}
        <div className="px-3 pt-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setRightPanelTab('preview')}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border-b-2 whitespace-nowrap transition-colors ${
              rightPanelTab === 'preview'
                ? 'border-violet-600 dark:border-violet-400 text-violet-700 dark:text-white'
                : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Monitor className="h-3.5 w-3.5" />
            <span>Preview Proyektor</span>
          </button>
          <button
            type="button"
            onClick={() => setRightPanelTab('settings')}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border-b-2 whitespace-nowrap transition-colors ${
              rightPanelTab === 'settings'
                ? 'border-violet-600 dark:border-violet-400 text-violet-700 dark:text-white'
                : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Pengaturan &amp; Model</span>
          </button>
        </div>

        {/* TAB 1: INSTANT PREVIEW MONITOR (DIRECTLY CONNECTED TO EASYWORSHIP PREVIEW & LIVE) */}
        {rightPanelTab === 'preview' && (
          <div className="flex-1 overflow-y-auto p-3.5 space-y-3 flex flex-col">
            <div className="flex items-center justify-between gap-2 text-xs">
              <div className="min-w-0">
                <p className="font-semibold text-slate-900 dark:text-white truncate">
                  {previewState.item ? previewState.item.title : 'Preview Kosong'}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {previewSlides.length > 0
                    ? `Slide ${previewState.slideIndex + 1} / ${previewSlides.length}`
                    : 'Klik "Tampilkan di Preview" dari hasil chat'}
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 text-[11px] whitespace-nowrap shrink-0"
                onClick={() => setActivePage('easyworship')}
              >
                Konsol Live
              </Button>
            </div>

            {/* 16:9 Real Projector Preview */}
            <div className="aspect-video w-full rounded-lg overflow-hidden border border-slate-200 dark:border-slate-800 bg-black shrink-0">
              <SlideCanvas
                slide={activePreviewSlide}
                nextSlideText={nextPreviewSlideItem?.text ?? null}
                typography={previewState.typography}
                fallbackBackgroundUrl={activePreviewSlide?.backgroundUrl || previewState.item?.backgroundUrl}
                fallbackBackgroundType={activePreviewSlide?.backgroundType || previewState.item?.backgroundType}
                churchName={settings.general.churchName}
                scale={0.24}
              />
            </div>

            {/* Quick Slide Navigation & Go Live */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 px-2.5 text-xs"
                  disabled={previewSlides.length <= 1}
                  onClick={prevPreviewSlide}
                >
                  <ChevronLeft className="h-4 w-4" /> Prev
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 px-2.5 text-xs"
                  disabled={previewSlides.length <= 1}
                  onClick={nextPreviewSlide}
                >
                  Next <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
              <Button
                type="button"
                size="sm"
                variant="live"
                className="h-8 px-3.5 text-xs whitespace-nowrap"
                disabled={!previewState.item}
                onClick={() => void takePreviewToLive()}
              >
                <Send className="h-3.5 w-3.5" /> Go Live
              </Button>
            </div>

            {/* Clickable Slides List */}
            {previewSlides.length > 0 ? (
              <div className="flex-1 overflow-y-auto space-y-1.5 pr-0.5">
                {previewSlides.map((sl, idx) => {
                  const isActive = idx === previewState.slideIndex;
                  return (
                    <button
                      key={sl.id || idx}
                      type="button"
                      onClick={() => setPreviewState((p) => ({ ...p, slideIndex: idx }))}
                      className={`w-full text-left rounded-lg border p-2.5 text-xs transition-colors ${
                        isActive
                          ? 'border-violet-500 bg-violet-50 dark:bg-violet-950/30 text-slate-900 dark:text-white'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0D14] text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <p className="text-[10px] font-semibold text-cyan-700 dark:text-cyan-400 tabular-nums">
                        {idx + 1}. {sl.label}
                      </p>
                      <p className="mt-0.5 line-clamp-2 whitespace-pre-line">{sl.text}</p>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="flex-1 rounded-lg border border-dashed border-slate-200 dark:border-slate-800 p-4 flex items-center justify-center text-center text-xs text-slate-500 dark:text-slate-400">
                Hasil lirik lagu atau ayat Alkitab yang Anda klik &quot;Tampilkan di Preview&quot; akan langsung muncul di sini dan siap dikirim ke Proyektor Live.
              </div>
            )}
          </div>
        )}

        {/* TAB 2: ALL AI SETTINGS, SERVER API KEY STATUS, ALL GEMINI MODELS & LOCAL PROVIDERS */}
        {rightPanelTab === 'settings' && (
          <div className="flex-1 overflow-y-auto p-3.5 space-y-4 text-xs">
            {/* Bible Version used by Chatbot AI */}
            <div className="space-y-1.5">
              <label className="font-semibold text-slate-900 dark:text-white block">
                Versi Alkitab untuk Pencarian AI
              </label>
              <select
                value={bibleVersionId}
                onChange={(e) => setBibleVersionId(e.target.value)}
                className="w-full h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0D14] text-slate-900 dark:text-slate-100 px-2.5 text-xs"
              >
                {bibleVersions.length > 0 ? (
                  bibleVersions.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.code} — {v.name}
                    </option>
                  ))
                ) : (
                  <option value="tb-id">TB — Terjemahan Baru (Indonesia)</option>
                )}
              </select>
            </div>

            {/* Live Gemini Models & Server-Managed API Key Status */}
            <GeminiModelsPanel
              compact
              onModelChanged={(modelId) => {
                setActiveModelLabel(modelId);
                api.getAiProviders().then(setProviders).catch(() => {});
              }}
            />

            {/* Local / LAN AI Providers */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-3">
              <div>
                <h3 className="font-semibold text-slate-900 dark:text-white text-xs">
                  Provider AI Terdaftar (Cloud &amp; Offline Lokal)
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Tambahkan Ollama atau server AI lokal LAN gereja jika dibutuhkan.
                </p>
              </div>

              <div className="space-y-2">
                {providers.map((p) => (
                  <div
                    key={p.id}
                    className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0D14] p-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5 truncate">
                        <span className="truncate">{p.name}</span>
                        {p.isDefault && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />}
                      </p>
                      <p className="text-[11px] text-slate-500 font-mono truncate">
                        {p.model} · {p.providerType}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {!p.isDefault && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-7 px-2 text-[11px]"
                          onClick={async () => {
                            await api.setDefaultAiProvider(p.id);
                            setProviders(await api.getAiProviders());
                            notify(`${p.name} dijadikan default.`);
                          }}
                        >
                          Default
                        </Button>
                      )}
                      {p.id !== 'prov-gemini' && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-7 w-7 p-0"
                          onClick={async () => {
                            await api.deleteAiProvider(p.id);
                            setProviders(await api.getAiProviders());
                          }}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <form onSubmit={handleAddProvider} className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <p className="font-semibold text-slate-900 dark:text-white text-[11px]">
                  Tambah Provider Lokal / LAN
                </p>
                <Input
                  value={newProvider.name}
                  onChange={(e) => setNewProvider({ ...newProvider, name: e.target.value })}
                  placeholder="Nama Provider (mis. Ollama Gereja)"
                  className="h-8 text-xs"
                  required
                />
                <select
                  value={newProvider.providerType}
                  onChange={(e) =>
                    setNewProvider({
                      ...newProvider,
                      providerType: e.target.value as AIProviderConfig['providerType'],
                    })
                  }
                  className="w-full h-8 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0D14] px-2.5 text-xs"
                >
                  <option value="ollama">Ollama (Offline Lokal)</option>
                  <option value="stable_diffusion">Stable Diffusion WebUI (Offline)</option>
                  <option value="comfyui">ComfyUI Lokal</option>
                  <option value="openai_compatible">OpenAI-Compatible Endpoint</option>
                </select>
                <Input
                  value={newProvider.endpoint}
                  onChange={(e) => setNewProvider({ ...newProvider, endpoint: e.target.value })}
                  placeholder="http://127.0.0.1:11434"
                  className="h-8 text-xs"
                  required
                />
                <Input
                  value={newProvider.model}
                  onChange={(e) => setNewProvider({ ...newProvider, model: e.target.value })}
                  placeholder="Nama Model"
                  className="h-8 text-xs"
                  required
                />
                <Button type="submit" size="sm" variant="outline" className="w-full h-8 text-xs">
                  <Plus className="h-3.5 w-3.5" /> Tambah Provider
                </Button>
              </form>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}

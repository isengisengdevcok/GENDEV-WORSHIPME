import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type {
  AppPage,
  AppSettings,
  EditorState,
  LiveState,
  PlaylistItem,
  PreviewState,
  Song,
  StageState,
  TypographyConfig,
} from '@/src/types';
import { DEFAULT_TYPOGRAPHY, generateSlidesFromLyrics } from '@/src/utils/dynamicLyrics';
import { api } from '@/src/services/api';
import { getCurrentViewMode } from '@/src/services/platform';

const DEFAULT_SETTINGS_CLIENT: AppSettings = {
  general: {
    churchName: 'Gereja Kristen Modern',
    autoSaveIntervalSec: 15,
    crashRecoveryEnabled: true,
    installationProfile: 'standard',
    lowSpecMode: false,
  },
  appearance: {
    theme: 'dark',
    accentColor: 'violet',
    language: 'id',
    compactSidebar: false,
  },
  display: {
    projectorMonitorId: 'display-2',
    stageMonitorId: 'display-3',
    projectorResolution: '1920x1080',
    fullscreenOnLaunch: false,
  },
  typography: DEFAULT_TYPOGRAPHY,
  bible: {
    defaultVersionId: 'tb-id',
    showVerseNumbers: true,
    showVersionOnProjector: true,
    versesPerSlide: 1,
  },
  voice: {
    activeModelId: 'vosk-model-small-id',
    microphoneDeviceId: 'default',
    speechLanguage: 'id-ID',
    autoLoadModelOnStartup: false,
    offlineOnlyMode: true,
  },
  media: {
    fadeDurationSec: 3,
    autoFadeNearEndSec: 4,
    hardwareAcceleration: true,
    thumbnailCaching: true,
  },
  storage: {
    mediaLibraryLocation: 'data/media',
    importFolder: 'data/imports',
    cacheLocation: 'data/cache',
    aiOutputLocation: 'data/ai-outputs',
    backupLocation: 'data/backups',
  },
  network: {
    remoteServerEnabled: true,
    remotePort: 3000,
    bindLocalOnly: true,
    requirePairingCode: true,
  },
  shortcuts: {
    nextSlide: 'ArrowRight',
    prevSlide: 'ArrowLeft',
    takeLive: 'Enter',
    blackScreen: 'b',
    clearScreen: 'c',
    toggleLock: 'l',
  },
  updates: {
    channel: 'stable',
    autoCheckUpdates: false,
    currentVersion: '1.0.0',
  },
};

const INITIAL_EDITOR: EditorState = {
  songId: null,
  title: 'Lagu Baru Ibadah',
  artist: 'Tim Pujian Jemaat',
  author: '',
  category: 'Pujian & Penyembahan',
  language: 'Indonesia',
  rawLyrics: `[Bait 1]\nBagaikan bahtera berlayar di samudra luas\nNamun tangan-Mu selalu menopang langkahku\n\n[Chorus]\nKasih setia-Mu takkan pernah beranjak\nPengharapanku hanya di dalam-Mu Yesus`,
  slides: generateSlidesFromLyrics(
    `[Bait 1]\nBagaikan bahtera berlayar di samudra luas\nNamun tangan-Mu selalu menopang langkahku\n\n[Chorus]\nKasih setia-Mu takkan pernah beranjak\nPengharapanku hanya di dalam-Mu Yesus`,
    'single_line',
    'shrink_then_split',
    '/src/assets/images/bg_worship_light_rays_1795844114752.jpg',
    'image'
  ),
  selectedSlideIndex: 0,
  typography: { ...DEFAULT_TYPOGRAPHY },
  backgroundUrl: '/src/assets/images/bg_worship_light_rays_1795844114752.jpg',
  backgroundType: 'image',
  operatorNotes: 'Fokus ke lirik Single Line besar agar terbaca dari balkon belakang.',
  isDirty: false,
  lastSavedAt: null,
};

interface WorshipContextValue {
  activePage: AppPage;
  setActivePage: (page: AppPage) => void;
  editorState: EditorState;
  setEditorState: React.Dispatch<React.SetStateAction<EditorState>>;
  loadSongIntoEditor: (song: Song) => void;
  previewState: PreviewState;
  setPreviewState: React.Dispatch<React.SetStateAction<PreviewState>>;
  sendEditorToPreview: () => void;
  sendPlaylistItemToPreview: (item: PlaylistItem, slideIndex?: number) => void;
  nextPreviewSlide: () => void;
  prevPreviewSlide: () => void;
  focusedDeck: 'preview' | 'live';
  setFocusedDeck: React.Dispatch<React.SetStateAction<'preview' | 'live'>>;
  liveState: LiveState;
  takePreviewToLive: () => Promise<void>;
  sendItemDirectlyToLive: (item: PlaylistItem, slideIndex?: number) => Promise<void>;
  nextScheduleItemToLive: () => Promise<void>;
  prevScheduleItemToLive: () => Promise<void>;
  updateLive: (patch: Partial<LiveState>) => Promise<void>;
  nextLiveSlide: () => Promise<void>;
  prevLiveSlide: () => Promise<void>;
  stageState: StageState;
  updateStage: (patch: Partial<StageState>) => Promise<void>;
  playlist: PlaylistItem[];
  setPlaylistAndSync: (items: PlaylistItem[]) => Promise<void>;
  addToPlaylist: (item: PlaylistItem) => Promise<void>;
  settings: AppSettings;
  updateSettings: (next: AppSettings) => Promise<void>;
  wsConnected: boolean;
  toastMessage: string | null;
  notify: (msg: string) => void;
  fadeOutLiveAudio: (durationSec?: number) => void;
}

const WorshipContext = createContext<WorshipContextValue | null>(null);

export function WorshipProvider({ children }: { children: React.ReactNode }) {
  const [activePage, setActivePage] = useState<AppPage>('easyworship');
  const [focusedDeck, setFocusedDeck] = useState<'preview' | 'live'>('preview');
  const [editorState, setEditorState] = useState<EditorState>(INITIAL_EDITOR);
  const [previewState, setPreviewState] = useState<PreviewState>({
    item: {
      id: 'preview-init',
      type: 'song',
      title: INITIAL_EDITOR.title,
      subtitle: INITIAL_EDITOR.artist,
      rawLyrics: INITIAL_EDITOR.rawLyrics,
      slides: INITIAL_EDITOR.slides,
      backgroundUrl: INITIAL_EDITOR.backgroundUrl,
      backgroundType: INITIAL_EDITOR.backgroundType,
      operatorNotes: INITIAL_EDITOR.operatorNotes,
    },
    slideIndex: 0,
    progressiveStep: 0,
    typography: { ...DEFAULT_TYPOGRAPHY },
  });

  const [liveState, setLiveState] = useState<LiveState>({
    item: null,
    slideIndex: 0,
    progressiveStep: 0,
    typography: { ...DEFAULT_TYPOGRAPHY },
    isBlackScreen: false,
    isClearScreen: false,
    isLogoScreen: false,
    isLiveLocked: false,
    isEmergencyScreen: false,
    emergencyMessage: 'Selamat Datang — Ibadah Segera Dimulai',
    alertMessage: '',
    alertVisible: false,
    activeMediaUrl: null,
    activeMediaType: null,
    mediaIsPlaying: false,
    mediaVolume: 1,
    updatedAt: new Date().toISOString(),
  });

  const [stageState, setStageState] = useState<StageState>({
    countdownSeconds: 300,
    countdownRunning: false,
    countdownLabel: 'Ibadah Segera Dimulai',
    serviceTimerSeconds: 0,
    serviceTimerRunning: false,
    stageMessage: '',
    showClock: true,
    showNextSlide: true,
    showNotes: true,
  });

  const [playlist, setPlaylist] = useState<PlaylistItem[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS_CLIENT);
  const [wsConnected, setWsConnected] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const channelRef = useRef<BroadcastChannel | null>(null);

  const notify = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMessage(null), 3600);
  }, []);

  // Apply theme class to document root
  useEffect(() => {
    const html = document.documentElement;
    if (settings.appearance.theme === 'dark') {
      html.classList.add('dark');
    } else {
      html.classList.remove('dark');
    }
  }, [settings.appearance.theme]);

  // Initial fetch + WebSocket + BroadcastChannel synchronization
  useEffect(() => {
    api.getPresentationState().then((data) => {
      if (data && data.liveState && typeof data.liveState === 'object') {
        setLiveState((prev) => ({ ...prev, ...data.liveState }));
      }
      if (data && data.stageState && typeof data.stageState === 'object') {
        setStageState((prev) => ({ ...prev, ...data.stageState }));
      }
      if (data && Array.isArray(data.playlist)) {
        setPlaylist(data.playlist);
        if (data.playlist.length > 0) {
          setPreviewState((prev) => ({
            ...prev,
            item: data.playlist[0],
            slideIndex: 0,
          }));
        }
      }
    }).catch(() => {});

    api.getSettings().then((s) => {
      if (s && typeof s === 'object' && s.appearance && s.general) {
        const mergedTypography: TypographyConfig = {
          ...DEFAULT_TYPOGRAPHY,
          ...(s.typography || {}),
        };
        setSettings((prev) => ({
          general: { ...prev.general, ...s.general },
          appearance: { ...prev.appearance, ...s.appearance },
          display: { ...prev.display, ...(s.display || {}) },
          typography: mergedTypography,
          bible: { ...prev.bible, ...(s.bible || {}) },
          voice: { ...prev.voice, ...(s.voice || {}) },
          media: { ...prev.media, ...(s.media || {}) },
          storage: { ...prev.storage, ...(s.storage || {}) },
          network: { ...prev.network, ...(s.network || {}) },
          shortcuts: { ...prev.shortcuts, ...(s.shortcuts || {}) },
          updates: { ...prev.updates, ...(s.updates || {}) },
        }));
        setPreviewState((prev) => ({
          ...prev,
          typography: mergedTypography,
        }));
      }
    }).catch(() => {});

    if (typeof BroadcastChannel !== 'undefined') {
      const bc = new BroadcastChannel('gendev_worshipme_sync');
      channelRef.current = bc;
      bc.onmessage = (ev) => {
        if (ev.data?.type === 'live:update' && ev.data.payload) setLiveState(ev.data.payload);
        if (ev.data?.type === 'stage:update' && ev.data.payload) setStageState(ev.data.payload);
        if (ev.data?.type === 'playlist:update' && Array.isArray(ev.data.payload)) setPlaylist(ev.data.payload);
      };
    }

    const onStorageSync = (ev: StorageEvent) => {
      if (ev.key === 'gendev_live_sync' && ev.newValue) {
        try {
          setLiveState(JSON.parse(ev.newValue));
        } catch {
          // Ignore malformed storage sync
        }
      } else if (ev.key === 'gendev_stage_sync' && ev.newValue) {
        try {
          setStageState(JSON.parse(ev.newValue));
        } catch {
          // Ignore malformed storage sync
        }
      }
    };
    window.addEventListener('storage', onStorageSync);

    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let fallbackPollTimer: number | null = null;
    let stopped = false;

    const currentView = getCurrentViewMode();
    const isStandaloneDisplay = currentView === 'projector' || currentView === 'stage';
    const isTauriStandaloneOrigin =
      window.location.protocol === 'tauri:' ||
      window.location.protocol === 'file:' ||
      window.location.hostname === 'tauri.localhost' ||
      window.location.hostname.endsWith('.tauri.localhost');

    const connectWs = () => {
      if (stopped || isTauriStandaloneOrigin) return;
      try {
        const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        ws = new WebSocket(`${proto}//${window.location.host}/ws`);
        ws.onopen = () => setWsConnected(true);
        ws.onclose = () => {
          setWsConnected(false);
          if (!stopped) {
            reconnectTimer = window.setTimeout(connectWs, 2500);
          }
        };
        ws.onmessage = (msg) => {
          try {
            const data = JSON.parse(msg.data);
            if (data.event === 'state:init' && data.payload) {
              if (data.payload.liveState) setLiveState(data.payload.liveState);
              if (data.payload.stageState) setStageState(data.payload.stageState);
              if (Array.isArray(data.payload.playlist)) setPlaylist(data.payload.playlist);
            } else if (data.event === 'live:update' && data.payload) {
              setLiveState(data.payload);
            } else if (data.event === 'stage:update' && data.payload) {
              setStageState(data.payload);
            } else if (data.event === 'playlist:update' && Array.isArray(data.payload)) {
              setPlaylist(data.payload);
            }
          } catch {
            // Ignore malformed WS packet
          }
        };
      } catch {
        setWsConnected(false);
      }
    };
    connectWs();

    if (isStandaloneDisplay) {
      const pollIntervalMs = isTauriStandaloneOrigin ? 350 : 1200;
      fallbackPollTimer = window.setInterval(() => {
        if (!ws || ws.readyState !== WebSocket.OPEN) {
          api
            .getPresentationState()
            .then((data) => {
              if (data?.liveState) setLiveState((prev) => ({ ...prev, ...data.liveState }));
              if (data?.stageState) setStageState((prev) => ({ ...prev, ...data.stageState }));
            })
            .catch(() => {});
        }
      }, pollIntervalMs);
    }

    return () => {
      stopped = true;
      window.removeEventListener('storage', onStorageSync);
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (fallbackPollTimer) window.clearInterval(fallbackPollTimer);
      ws?.close();
      channelRef.current?.close();
    };
  }, []);

  // IMPORTANT RULE: Editor changes NEVER automatically alter Live Display!
  // They only update previewState when synced or previewed.
  const sendEditorToPreview = useCallback(() => {
    setPreviewState({
      item: {
        id: editorState.songId ? `ed-${editorState.songId}` : `ed-draft`,
        type: 'song',
        sourceId: editorState.songId ?? undefined,
        title: editorState.title,
        subtitle: editorState.artist,
        rawLyrics: editorState.rawLyrics,
        slides: editorState.slides,
        backgroundUrl: editorState.backgroundUrl,
        backgroundType: editorState.backgroundType,
        operatorNotes: editorState.operatorNotes,
      },
      slideIndex: Math.min(editorState.selectedSlideIndex, Math.max(0, editorState.slides.length - 1)),
      progressiveStep: 0,
      typography: { ...editorState.typography },
    });
  }, [editorState]);

  const loadSongIntoEditor = useCallback((song: Song) => {
    const slides = song.slides?.length
      ? song.slides
      : generateSlidesFromLyrics(
          song.rawLyrics,
          editorState.typography.displayMode,
          editorState.typography.longTextPolicy,
          editorState.backgroundUrl,
          editorState.backgroundType
        );
    setEditorState((prev) => ({
      ...prev,
      songId: song.id,
      title: song.title,
      artist: song.artist,
      author: song.author,
      category: song.category,
      language: song.language,
      rawLyrics: song.rawLyrics,
      slides,
      selectedSlideIndex: 0,
      operatorNotes: song.notes,
      isDirty: false,
      lastSavedAt: song.updatedAt,
    }));
  }, [editorState.backgroundType, editorState.backgroundUrl, editorState.typography.displayMode, editorState.typography.longTextPolicy]);

  const sendPlaylistItemToPreview = useCallback((item: PlaylistItem, slideIndex = 0) => {
    setPreviewState((prev) => ({
      ...prev,
      item,
      slideIndex,
      progressiveStep: 0,
    }));
    setFocusedDeck('preview');
  }, []);

  const nextPreviewSlide = useCallback(() => {
    setPreviewState((prev) => {
      const len = prev.item?.slides?.length ?? 0;
      if (len === 0) return prev;
      return { ...prev, slideIndex: Math.min(len - 1, prev.slideIndex + 1) };
    });
  }, []);

  const prevPreviewSlide = useCallback(() => {
    setPreviewState((prev) => {
      if (!prev.item) return prev;
      return { ...prev, slideIndex: Math.max(0, prev.slideIndex - 1) };
    });
  }, []);

  const updateLive = useCallback(
    async (patch: Partial<LiveState>) => {
      try {
        const updated = await api.updateLiveState(patch);
        setLiveState(updated);
        channelRef.current?.postMessage({ type: 'live:update', payload: updated });
        try {
          localStorage.setItem('gendev_live_sync', JSON.stringify(updated));
        } catch {
          // Ignore storage quota errors
        }
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Gagal memperbarui Live Display');
      }
    },
    [notify]
  );

  const takePreviewToLive = useCallback(async () => {
    if (!previewState.item) {
      notify('Pilih slide atau item di Preview terlebih dahulu.');
      return;
    }
    await updateLive({
      item: previewState.item,
      slideIndex: previewState.slideIndex,
      progressiveStep: previewState.progressiveStep,
      typography: previewState.typography,
      activeMediaUrl: null,
      activeMediaType: null,
      mediaIsPlaying: false,
      isBlackScreen: false,
      isClearScreen: false,
      isLogoScreen: false,
      isEmergencyScreen: false,
    });
    setFocusedDeck('preview');
    notify(`Ditayangkan ke Live: ${previewState.item.title}`);
  }, [notify, previewState, updateLive]);

  const sendItemDirectlyToLive = useCallback(
    async (item: PlaylistItem, slideIndex = 0) => {
      setPreviewState((prev) => ({
        ...prev,
        item,
        slideIndex,
        progressiveStep: 0,
      }));
      await updateLive({
        item,
        slideIndex,
        progressiveStep: 0,
        typography: previewState.typography,
        activeMediaUrl: null,
        activeMediaType: null,
        mediaIsPlaying: false,
        isBlackScreen: false,
        isClearScreen: false,
        isLogoScreen: false,
        isEmergencyScreen: false,
      });
      setFocusedDeck('preview');
      notify(`Live: ${item.title}`);
    },
    [notify, previewState.typography, updateLive]
  );

  const nextScheduleItemToLive = useCallback(async () => {
    if (playlist.length === 0) {
      notify('Schedule kosong.');
      return;
    }
    const currentIdx = previewState.item
      ? playlist.findIndex((p) => p.id === previewState.item?.id)
      : liveState.item
      ? playlist.findIndex((p) => p.id === liveState.item?.id)
      : -1;
    const nextIdx = currentIdx >= 0 ? Math.min(playlist.length - 1, currentIdx + 1) : 0;
    const targetItem = playlist[nextIdx];
    if (!targetItem) return;
    await sendItemDirectlyToLive(targetItem, 0);
  }, [liveState.item, notify, playlist, previewState.item, sendItemDirectlyToLive]);

  const prevScheduleItemToLive = useCallback(async () => {
    if (playlist.length === 0) {
      notify('Schedule kosong.');
      return;
    }
    const currentIdx = previewState.item
      ? playlist.findIndex((p) => p.id === previewState.item?.id)
      : liveState.item
      ? playlist.findIndex((p) => p.id === liveState.item?.id)
      : 0;
    const prevIdx = Math.max(0, currentIdx - 1);
    const targetItem = playlist[prevIdx];
    if (!targetItem) return;
    await sendItemDirectlyToLive(targetItem, 0);
  }, [liveState.item, notify, playlist, previewState.item, sendItemDirectlyToLive]);

  const nextLiveSlide = useCallback(async () => {
    const slides = liveState.item?.slides ?? [];
    if (slides.length === 0) return;
    const nextIdx = Math.min(slides.length - 1, liveState.slideIndex + 1);
    if (previewState.item?.id === liveState.item?.id) {
      setPreviewState((prev) => ({ ...prev, slideIndex: nextIdx }));
    }
    await updateLive({
      slideIndex: nextIdx,
      isBlackScreen: false,
      isClearScreen: false,
      isLogoScreen: false,
    });
  }, [liveState.item, liveState.slideIndex, previewState.item?.id, updateLive]);

  const prevLiveSlide = useCallback(async () => {
    if (!liveState.item) return;
    const prevIdx = Math.max(0, liveState.slideIndex - 1);
    if (previewState.item?.id === liveState.item?.id) {
      setPreviewState((prev) => ({ ...prev, slideIndex: prevIdx }));
    }
    await updateLive({
      slideIndex: prevIdx,
      isBlackScreen: false,
      isClearScreen: false,
      isLogoScreen: false,
    });
  }, [liveState.item, liveState.slideIndex, previewState.item?.id, updateLive]);

  const updateStage = useCallback(async (patch: Partial<StageState>) => {
    const updated = await api.updateStageState(patch);
    setStageState(updated);
    channelRef.current?.postMessage({ type: 'stage:update', payload: updated });
  }, []);

  const setPlaylistAndSync = useCallback(async (items: PlaylistItem[]) => {
    setPlaylist(items);
    await api.updatePlaylist(items);
    channelRef.current?.postMessage({ type: 'playlist:update', payload: items });
  }, []);

  const addToPlaylist = useCallback(
    async (item: PlaylistItem) => {
      const next = [...playlist, item];
      await setPlaylistAndSync(next);
      notify(`Ditambahkan ke Schedule: ${item.title}`);
    },
    [notify, playlist, setPlaylistAndSync]
  );

  const updateSettings = useCallback(
    async (next: AppSettings) => {
      setSettings(next);
      await api.saveSettings(next);
      const nextTyp = next.typography;
      const reflowSongItem = (it: PlaylistItem): PlaylistItem => {
        if (it.type !== 'song' || !it.rawLyrics?.trim()) return it;
        return {
          ...it,
          slides: generateSlidesFromLyrics(it.rawLyrics, nextTyp.displayMode, nextTyp.longTextPolicy),
        };
      };

      setPreviewState((prev) => ({
        ...prev,
        typography: nextTyp,
        item: prev.item ? reflowSongItem(prev.item) : null,
        slideIndex: 0,
      }));

      if (playlist.length > 0) {
        const nextPlaylist = playlist.map(reflowSongItem);
        await setPlaylistAndSync(nextPlaylist);
      }

      await updateLive({
        typography: nextTyp,
        item: liveState.item ? reflowSongItem(liveState.item) : liveState.item,
        slideIndex: liveState.item?.type === 'song' ? 0 : liveState.slideIndex,
      });

      notify('Pengaturan tersimpan & langsung diterapkan ke semua lirik.');
    },
    [liveState.item, liveState.slideIndex, notify, playlist, setPlaylistAndSync, updateLive]
  );

  const fadeOutLiveAudio = useCallback(
    (durationSec = settings.media.fadeDurationSec || 3) => {
      const startVol = liveState.mediaVolume ?? 1;
      if (startVol <= 0.01) {
        void updateLive({ mediaVolume: 0 });
        return;
      }
      const steps = 12;
      const intervalMs = Math.max(80, Math.round((durationSec * 1000) / steps));
      let currentStep = 0;
      notify(`Fade Out Audio proyektor (${durationSec} detik)...`);
      const timer = window.setInterval(() => {
        currentStep += 1;
        const ratio = 1 - currentStep / steps;
        const nextVol = Math.max(0, Number((startVol * ratio * ratio).toFixed(2)));
        void updateLive({ mediaVolume: nextVol });
        if (currentStep >= steps) {
          window.clearInterval(timer);
        }
      }, intervalMs);
    },
    [liveState.mediaVolume, notify, settings.media.fadeDurationSec, updateLive]
  );

  // Global Keyboard Shortcuts when operator is not typing inside an input/textarea
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      const isDeckSlideBtn = Boolean(target?.closest?.('[data-deck-slide]'));
      const isInteractiveTarget =
        target &&
        !isDeckSlideBtn &&
        (target.tagName === 'BUTTON' || target.tagName === 'A' || target.getAttribute('role') === 'button');
      const key = e.key;

      if (key === 'F5' || (key === 'Enter' && !isInteractiveTarget)) {
        e.preventDefault();
        void takePreviewToLive();
      } else if (key === settings.shortcuts.nextSlide || key === 'ArrowRight' || key === 'ArrowDown') {
        e.preventDefault();
        if (previewState.item && liveState.item && previewState.item.id === liveState.item.id) {
          void nextLiveSlide();
        } else {
          nextPreviewSlide();
        }
      } else if (key === settings.shortcuts.prevSlide || key === 'ArrowLeft' || key === 'ArrowUp') {
        e.preventDefault();
        if (previewState.item && liveState.item && previewState.item.id === liveState.item.id) {
          void prevLiveSlide();
        } else {
          prevPreviewSlide();
        }
      } else if (key === ' ' && !isInteractiveTarget) {
        e.preventDefault();
        if (previewState.item && liveState.item && previewState.item.id === liveState.item.id) {
          void nextLiveSlide();
        } else if (liveState.item?.slides?.length) {
          void nextLiveSlide();
        } else {
          nextPreviewSlide();
        }
      } else if (key === 'PageDown') {
        e.preventDefault();
        void nextScheduleItemToLive();
      } else if (key === 'PageUp') {
        e.preventDefault();
        void prevScheduleItemToLive();
      } else if (!e.ctrlKey && !e.metaKey && !e.altKey) {
        const lower = key.toLowerCase();
        if (lower === settings.shortcuts.blackScreen.toLowerCase()) {
          e.preventDefault();
          void updateLive({ isBlackScreen: !liveState.isBlackScreen });
        } else if (lower === settings.shortcuts.clearScreen.toLowerCase()) {
          e.preventDefault();
          void updateLive({ isClearScreen: !liveState.isClearScreen });
        } else if (lower === 'g') {
          e.preventDefault();
          void updateLive({ isLogoScreen: !liveState.isLogoScreen, isBlackScreen: false });
        } else if (lower === settings.shortcuts.toggleLock.toLowerCase()) {
          e.preventDefault();
          void updateLive({ isLiveLocked: !liveState.isLiveLocked });
        } else if (lower === 'e') {
          e.preventDefault();
          void updateLive({ isEmergencyScreen: !liveState.isEmergencyScreen });
        }
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [
    liveState.isBlackScreen,
    liveState.isClearScreen,
    liveState.isEmergencyScreen,
    liveState.isLiveLocked,
    liveState.isLogoScreen,
    liveState.item,
    nextLiveSlide,
    nextPreviewSlide,
    nextScheduleItemToLive,
    prevLiveSlide,
    prevPreviewSlide,
    prevScheduleItemToLive,
    previewState.item,
    settings.shortcuts,
    takePreviewToLive,
    updateLive,
  ]);

  return (
    <WorshipContext.Provider
      value={{
        activePage,
        setActivePage,
        editorState,
        setEditorState,
        loadSongIntoEditor,
        previewState,
        setPreviewState,
        sendEditorToPreview,
        sendPlaylistItemToPreview,
        nextPreviewSlide,
        prevPreviewSlide,
        focusedDeck,
        setFocusedDeck,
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
        updateSettings,
        wsConnected,
        toastMessage,
        notify,
        fadeOutLiveAudio,
      }}
    >
      {children}
    </WorshipContext.Provider>
  );
}

export function useWorshipStore() {
  const ctx = useContext(WorshipContext);
  if (!ctx) throw new Error('useWorshipStore must be used inside WorshipProvider');
  return ctx;
}

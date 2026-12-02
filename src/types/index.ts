export type AppPage =
  | 'easyworship'
  | 'dashboard'
  | 'presentation'
  | 'lyrics'
  | 'bible'
  | 'ai-studio'
  | 'media-library'
  | 'worship-planner'
  | 'media-player'
  | 'stage-display'
  | 'remote-controller'
  | 'settings'
  | 'help';

export type LyricsDisplayMode =
  | 'single_line'
  | 'double_line'
  | 'paragraph'
  | 'progressive'
  | 'two_words_progressive';

export type LongTextPolicy =
  | 'shrink_then_split'
  | 'auto_split'
  | 'wrap_two_lines';

export type SlideTransition = 'none' | 'fade' | 'slide' | 'zoom';

export interface TypographyConfig {
  fontFamily: string;
  fontWeight: number;
  maxFontSize: number;
  minFontSize: number;
  manualFontSize?: number | null;
  textColor: string;
  textAlign: 'left' | 'center' | 'right';
  verticalAlign: 'top' | 'middle' | 'bottom';
  textShadow: boolean;
  textOutline: boolean;
  outlineColor: string;
  textBackgroundOpacity: number;
  backgroundOverlayOpacity: number;
  safeAreaPaddingPct: number;
  displayMode: LyricsDisplayMode;
  longTextPolicy: LongTextPolicy;
  uppercaseLyrics?: boolean;
  transition: SlideTransition;
  transitionDurationMs: number;
}

export interface SlideContent {
  id: string;
  label: string; // e.g., "Bait 1", "Chorus", "Yohanes 3:16", "Pengumuman"
  sectionType?: 'verse' | 'chorus' | 'bridge' | 'pre-chorus' | 'outro' | 'scripture' | 'announcement' | 'sermon' | 'countdown' | 'prayer' | 'roster';
  text: string;
  lines: string[];
  nextLinePreview?: string;
  progressiveIndex?: number;
  backgroundUrl?: string;
  backgroundType?: 'image' | 'video' | 'color';
  backgroundColor?: string;
  operatorNotes?: string;
  reference?: string;
  bibleVersion?: string;
}

export interface PlaylistItem {
  id: string;
  type: 'song' | 'bible' | 'media' | 'announcement' | 'sermon' | 'countdown' | 'prayer' | 'roster';
  sourceId?: string;
  title: string;
  subtitle?: string;
  rawLyrics?: string;
  slides: SlideContent[];
  backgroundUrl?: string;
  backgroundType?: 'image' | 'video' | 'color';
  operatorNotes?: string;
}

export interface EditorState {
  songId: string | null;
  title: string;
  artist: string;
  author: string;
  category: string;
  language: string;
  rawLyrics: string;
  slides: SlideContent[];
  selectedSlideIndex: number;
  typography: TypographyConfig;
  backgroundUrl: string;
  backgroundType: 'image' | 'video' | 'color';
  operatorNotes: string;
  isDirty: boolean;
  lastSavedAt: string | null;
}

export interface PreviewState {
  item: PlaylistItem | null;
  slideIndex: number;
  progressiveStep: number;
  typography: TypographyConfig;
}

export interface LiveState {
  item: PlaylistItem | null;
  slideIndex: number;
  progressiveStep: number;
  typography: TypographyConfig;
  isBlackScreen: boolean;
  isClearScreen: boolean;
  isLogoScreen?: boolean;
  isLiveLocked: boolean;
  isEmergencyScreen: boolean;
  emergencyMessage: string;
  alertMessage?: string;
  alertVisible?: boolean;
  activeMediaUrl: string | null;
  activeMediaType: 'video' | 'audio' | 'image' | null;
  mediaIsPlaying: boolean;
  mediaVolume: number;
  updatedAt: string;
}

export interface StageState {
  countdownSeconds: number;
  countdownRunning: boolean;
  countdownLabel: string;
  serviceTimerSeconds: number;
  serviceTimerRunning: boolean;
  stageMessage: string;
  showClock: boolean;
  showNextSlide: boolean;
  showNotes: boolean;
}

export interface Song {
  id: string;
  title: string;
  artist: string;
  author: string;
  year: number | null;
  language: string;
  category: string;
  theme: string;
  notes: string;
  rawLyrics: string;
  slides: SlideContent[];
  createdAt: string;
  updatedAt: string;
}

export interface BibleVersion {
  id: string;
  code: string;
  name: string;
  language: string;
  copyright: string;
  sourceInfo: string;
  isDefault: boolean;
  verseCount: number;
  createdAt: string;
}

export interface BibleVerse {
  id: number;
  versionId: string;
  versionCode?: string;
  testament: 'OT' | 'NT';
  bookNumber: number;
  bookName: string;
  chapter: number;
  verse: number;
  text: string;
}

export interface BibleBookmark {
  id: string;
  versionId: string;
  bookName: string;
  chapter: number;
  verse: number;
  highlightColor: string;
  note: string;
  text?: string;
  createdAt: string;
}

export interface BibleHistoryItem {
  id: string;
  versionId: string;
  bookName: string;
  chapter: number;
  verse: number;
  viewedAt: string;
}

export type BibleImportFormat = 'usfm' | 'osis' | 'zefania' | 'json' | 'csv' | 'txt';

export interface BibleImportValidationReport {
  detectedFormat: BibleImportFormat;
  totalBooks: number;
  totalChapters: number;
  totalVerses: number;
  duplicateCount: number;
  missingSequenceWarnings: string[];
  malformedLines: string[];
  sampleVerses: Array<{
    testament: 'OT' | 'NT';
    bookNumber: number;
    bookName: string;
    chapter: number;
    verse: number;
    text: string;
  }>;
}

export interface VoiceModelInfo {
  id: string;
  name: string;
  engine: 'whisper.cpp' | 'vosk' | 'browser-offline';
  language: string;
  sizeMb: number;
  status: 'not_installed' | 'downloading' | 'installed';
  description: string;
  localPath: string;
  installedAt: string | null;
}

export interface VoiceSearchResult {
  transcript: string;
  intent: 'reference' | 'thematic' | 'keyword';
  parsedReference?: {
    bookName: string;
    chapter: number;
    chapterEnd?: number;
    verse?: number;
    verseEnd?: number;
    label?: string;
  };
  verses: BibleVerse[];
  engineUsed: string;
  offline: boolean;
}

export type MediaCategory =
  | 'Images'
  | 'Videos'
  | 'Audio'
  | 'Worship Backgrounds'
  | 'Announcements'
  | 'Presentations'
  | 'Imported Media'
  | 'Generated AI Media';

export interface MediaItem {
  id: string;
  title: string;
  category: MediaCategory;
  mediaType: 'image' | 'video' | 'audio';
  filePath: string;
  url: string;
  mimeType: string;
  fileSize: number;
  durationSec: number;
  thumbnailUrl: string;
  isFavorite: boolean;
  folder: string;
  metadata: Record<string, string | number>;
  createdAt: string;
}

export type ServiceItemType =
  | 'countdown'
  | 'opening'
  | 'roster'
  | 'praise'
  | 'worship'
  | 'prayer'
  | 'bible'
  | 'sermon'
  | 'offering'
  | 'announcement'
  | 'closing';

export interface ServiceOrderItem {
  id: string;
  orderType: ServiceItemType;
  title: string;
  durationMin: number;
  songId?: string;
  bibleRef?: string;
  mediaId?: string;
  contentText?: string;
  notes?: string;
  backgroundUrl?: string;
}

export interface WorshipService {
  id: string;
  title: string;
  serviceDate: string;
  theme: string;
  isTemplate: boolean;
  notes: string;
  items: ServiceOrderItem[];
  createdAt: string;
  updatedAt: string;
}

export interface AIProviderConfig {
  id: string;
  name: string;
  providerType: 'gemini' | 'openai_compatible' | 'ollama' | 'stable_diffusion' | 'comfyui';
  endpoint: string;
  model: string;
  parameters: Record<string, string | number | boolean>;
  isDefault: boolean;
  requiresInternet: boolean;
  createdAt: string;
}

export interface GeminiModelInfo {
  id: string;
  name: string;
  displayName: string;
  description: string;
  supportedActions: string[];
  inputTokenLimit: number | null;
  outputTokenLimit: number | null;
  supportsGenerateContent: boolean;
  isFreeTier?: boolean;
}

export interface GeminiModelsResponse {
  configured: boolean;
  freeOnly?: boolean;
  source?: 'live' | 'catalog';
  activeModel: string;
  total: number;
  models: GeminiModelInfo[];
  message?: string;
}

export interface GeminiConnectionTestResponse {
  ok: boolean;
  configured: boolean;
  activeModel: string;
  latencyMs: number;
  replyPreview?: string;
  message: string;
}

export type AiChatMode = 'auto' | 'lyrics' | 'bible' | 'sermon' | 'announcement' | 'backdrop' | 'general';

export interface AiChatResponse {
  reply: string;
  intent: Exclude<AiChatMode, 'auto'>;
  offlineFallback: boolean;
  activeModel: string;
  songResult?: {
    title: string;
    artist: string;
    category: string;
    theme: string;
    rawLyrics: string;
    removedDuplicates: number;
    sources: Array<{ title: string; url: string }>;
    existingSongId?: string | null;
  };
  bibleResult?: {
    referenceLabel: string;
    pastoralSummary: string;
    verses: BibleVerse[];
  };
  sermonResult?: {
    title: string;
    summary: string;
    slides: SlideContent[];
  };
  announcementResult?: {
    title: string;
    slides: SlideContent[];
    shortAlert: string;
  };
  backdropResult?: {
    id: string;
    url: string;
    title: string;
    designNote: string;
    palette: string[];
  };
}

export interface RemoteDevice {
  id: string;
  deviceName: string;
  lastSeen: string;
  isAuthorized: boolean;
  createdAt: string;
}

export interface AppSettings {
  general: {
    churchName: string;
    autoSaveIntervalSec: number;
    crashRecoveryEnabled: boolean;
    installationProfile: 'minimal' | 'standard' | 'full';
    lowSpecMode: boolean;
  };
  appearance: {
    theme: 'dark' | 'light';
    accentColor: 'violet' | 'blue' | 'cyan';
    language: 'id' | 'en';
    compactSidebar: boolean;
  };
  display: {
    projectorMonitorId: string;
    stageMonitorId: string;
    projectorResolution: '1920x1080' | '1280x720' | '3840x2160';
    fullscreenOnLaunch: boolean;
  };
  typography: TypographyConfig;
  bible: {
    defaultVersionId: string;
    showVerseNumbers: boolean;
    showVersionOnProjector: boolean;
    versesPerSlide: number;
  };
  voice: {
    activeModelId: string;
    microphoneDeviceId: string;
    speechLanguage: 'id-ID' | 'en-US';
    autoLoadModelOnStartup: boolean;
    offlineOnlyMode: boolean;
  };
  media: {
    fadeDurationSec: number;
    autoFadeNearEndSec: number;
    hardwareAcceleration: boolean;
    thumbnailCaching: boolean;
  };
  storage: {
    mediaLibraryLocation: string;
    importFolder: string;
    cacheLocation: string;
    aiOutputLocation: string;
    backupLocation: string;
  };
  network: {
    remoteServerEnabled: boolean;
    remotePort: number;
    bindLocalOnly: boolean;
    requirePairingCode: boolean;
  };
  shortcuts: {
    nextSlide: string;
    prevSlide: string;
    takeLive: string;
    blackScreen: string;
    clearScreen: string;
    toggleLock: string;
  };
  updates: {
    channel: 'stable' | 'beta';
    autoCheckUpdates: boolean;
    currentVersion: string;
  };
}

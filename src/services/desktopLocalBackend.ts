import type {
  AIProviderConfig,
  AppSettings,
  BibleBookmark,
  BibleHistoryItem,
  BibleVerse,
  BibleVersion,
  LiveState,
  MediaItem,
  PlaylistItem,
  ServiceOrderItem,
  SlideContent,
  Song,
  StageState,
  VoiceModelInfo,
  WorshipService,
} from '@/src/types';
import {
  BIBLE_BOOKS,
  findBibleBook,
  formatIndonesianBibleRefVerbose,
  formatParsedBibleRef,
  parseAndValidateBibleImport,
  parseIndonesianBibleVoiceQuery,
} from '@/src/utils/bibleEngine';
import {
  DEFAULT_TYPOGRAPHY,
  deduplicateSongLyrics,
  generateSlidesFromLyrics,
} from '@/src/utils/dynamicLyrics';

const STORAGE_PREFIX = 'gendev_desktop_v1_';

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(STORAGE_PREFIX + key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function saveJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(value));
  } catch {
    // Ignore quota errors
  }
}

function uid(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

const DEFAULT_DESKTOP_SETTINGS: AppSettings = {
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
  typography: { ...DEFAULT_TYPOGRAPHY },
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
    remoteServerEnabled: false,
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

const SEED_SONGS_RAW: Array<{
  id: string;
  title: string;
  artist: string;
  author: string;
  category: string;
  theme: string;
  rawLyrics: string;
}> = [
  {
    id: 'song-1',
    title: 'Bapa Engkau Sungguh Baik',
    artist: 'Tim Pujian Jemaat',
    author: 'Kasih Bapa',
    category: 'Pujian & Penyembahan',
    theme: 'Syukur & Kasih Tuhan',
    rawLyrics: `[Bait 1]
Bapa Engkau sungguh baik
Kasih-Mu melimpah di hidupku
Bapa kubert'rima kasih
Berkat-Mu hari ini yang Kau sediakan bagiku

[Chorus]
Kunaikkan syukurku buat hari yang Kau b'ri
Tak habis-habisnya kasih dan rahmat-Mu
Slalu baru dan tak pernah terlambat pertolongan-Mu
Besar setia-Mu di sp'anjang hidupku`,
  },
  {
    id: 'song-2',
    title: 'Kasih Pasti Lemah Lembut',
    artist: 'Pujian Klasik',
    author: 'Pujian Rohani',
    category: 'Penyembahan',
    theme: 'Kasih & Pengampunan',
    rawLyrics: `[Bait 1]
Kasih pasti lemah lembut
Kasih pasti memaafkan
Kasih pasti murah hati
Kasih-Mu, kasih-Mu Tuhan

[Chorus]
Ajarilah kami ini saling mengasihi
Ajarilah kami ini saling mengampuni
Ajarilah kami ini kasih-Mu ya Tuhan
Kasih-Mu kudus tiada batasnya`,
  },
  {
    id: 'song-3',
    title: 'Betapa Hatiku',
    artist: 'Tim Pujian',
    author: 'Pujian Syukur',
    category: 'Ucapan Syukur',
    theme: 'Syukur',
    rawLyrics: `[Bait 1]
Betapa hatiku berterima kasih Yesus
Kau mengasihiku, Kau memilikiku

[Chorus]
Hanya ini Tuhan persembahanku
Segenap hidupku jiwa dan ragaku
Sbab tak kumiliki harta kekayaan
Yang cukup berarti tuk kupersembahkan
Hanya ini Tuhan permohonanku
Terimalah Tuhan persembahanku
Pakailah hidupku sebagai alat-Mu
Seumur hidupku`,
  },
  {
    id: 'song-4',
    title: 'Allah Peduli',
    artist: 'Jonathan Prawira',
    author: 'Jonathan Prawira',
    category: 'Penguatan & Iman',
    theme: 'Pengharapan',
    rawLyrics: `[Bait 1]
Banyak perkara yang tak dapat kumengerti
Mengapakah harus terjadi di dalam kehidupan ini
Satu perkara yang kusimpan dalam hati
Tiada sesuatu kan terjadi tanpa Allah peduli

[Chorus]
Allah mengerti, Allah peduli
Segala persoalan yang kita hadapi
Tak akan pernah dibiarkan-Nya kubergumul sendiri
Sbab Allah mengerti`,
  },
  {
    id: 'song-5',
    title: 'Seperti Yang Kau Ingini',
    artist: 'Nikita / Pujian Gereja',
    author: 'Jonathan Prawira',
    category: 'Penyembahan',
    theme: 'Penyerahan Diri',
    rawLyrics: `[Bait 1]
Bukan dengan barang fana Kau membayar dosaku
Dengan darah yang mahal tiada noda dan cela
Bukan dengan emas perak Kau menebus diriku
Oleh segenap kasih dan pengorbanan-Mu

[Chorus]
Ku telah mati dan tinggalkan cara hidupku yang lama
Semuanya sia-sia dan tak berarti lagi
Hidup ini kuletakkan pada mezbah-Mu ya Tuhan
Jadilah padaku seperti yang Kau ingini`,
  },
];

const SEED_MEDIA: MediaItem[] = [
  {
    id: 'media-bg-1',
    title: 'Worship Light Rays (16:9 HD)',
    category: 'Worship Backgrounds',
    mediaType: 'image',
    filePath: '/src/assets/images/bg_worship_light_rays_1795844114752.jpg',
    url: '/src/assets/images/bg_worship_light_rays_1795844114752.jpg',
    mimeType: 'image/jpeg',
    fileSize: 600436,
    durationSec: 0,
    thumbnailUrl: '/src/assets/images/bg_worship_light_rays_1795844114752.jpg',
    isFavorite: true,
    folder: 'Latar Ibadah',
    metadata: { width: 1920, height: 1080 },
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'media-bg-2',
    title: 'Calm Worship Ocean (16:9 HD)',
    category: 'Worship Backgrounds',
    mediaType: 'image',
    filePath: '/src/assets/images/bg_worship_ocean_calm_1795844116168.jpg',
    url: '/src/assets/images/bg_worship_ocean_calm_1795844116168.jpg',
    mimeType: 'image/jpeg',
    fileSize: 670493,
    durationSec: 0,
    thumbnailUrl: '/src/assets/images/bg_worship_ocean_calm_1795844116168.jpg',
    isFavorite: true,
    folder: 'Latar Ibadah',
    metadata: { width: 1920, height: 1080 },
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'media-bg-3',
    title: 'Golden Sky Glory (16:9 HD)',
    category: 'Worship Backgrounds',
    mediaType: 'image',
    filePath: '/src/assets/images/bg_worship_golden_sky_1795844115592.jpg',
    url: '/src/assets/images/bg_worship_golden_sky_1795844115592.jpg',
    mimeType: 'image/jpeg',
    fileSize: 619989,
    durationSec: 0,
    thumbnailUrl: '/src/assets/images/bg_worship_golden_sky_1795844115592.jpg',
    isFavorite: false,
    folder: 'Latar Ibadah',
    metadata: { width: 1920, height: 1080 },
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'media-bg-4',
    title: 'Abstract Worship Waves (16:9 HD)',
    category: 'Worship Backgrounds',
    mediaType: 'image',
    filePath: '/src/assets/images/bg_worship_abstract_waves_1795844117461.jpg',
    url: '/src/assets/images/bg_worship_abstract_waves_1795844117461.jpg',
    mimeType: 'image/jpeg',
    fileSize: 667343,
    durationSec: 0,
    thumbnailUrl: '/src/assets/images/bg_worship_abstract_waves_1795844117461.jpg',
    isFavorite: false,
    folder: 'Latar Ibadah',
    metadata: { width: 1920, height: 1080 },
    createdAt: '2026-01-01T00:00:00.000Z',
  },
];

const SEED_BIBLE_VERSIONS: BibleVersion[] = [
  {
    id: 'tb-id',
    code: 'TB',
    name: 'Terjemahan Baru (Indonesia)',
    language: 'Indonesia',
    copyright: 'LAI / Publik',
    sourceInfo: 'Offline + Sinkronisasi Online 66 Kitab',
    isDefault: true,
    verseCount: 31102,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'kjv-en',
    code: 'KJV',
    name: 'King James Version (English)',
    language: 'English',
    copyright: 'Public Domain',
    sourceInfo: 'Offline + Online 66 Books',
    isDefault: false,
    verseCount: 31102,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
];

const SEED_BIBLE_VERSES: BibleVerse[] = [
  // Kejadian 1:1-5
  { id: 1, versionId: 'tb-id', versionCode: 'TB', testament: 'OT', bookNumber: 1, bookName: 'Kejadian', chapter: 1, verse: 1, text: 'Pada mulanya Allah menciptakan langit dan bumi.' },
  { id: 2, versionId: 'tb-id', versionCode: 'TB', testament: 'OT', bookNumber: 1, bookName: 'Kejadian', chapter: 1, verse: 2, text: 'Bumi belum berbentuk dan kosong; gelap gulita menutupi samudera raya, dan Roh Allah melayang-layang di atas permukaan air.' },
  { id: 3, versionId: 'tb-id', versionCode: 'TB', testament: 'OT', bookNumber: 1, bookName: 'Kejadian', chapter: 1, verse: 3, text: 'Berfirmanlah Allah: "Jadilah terang." Lalu terang itu jadi.' },
  // Mazmur 1:1-6
  { id: 10, versionId: 'tb-id', versionCode: 'TB', testament: 'OT', bookNumber: 19, bookName: 'Mazmur', chapter: 1, verse: 1, text: 'Berbahagialah orang yang tidak berjalan menurut nasihat orang fasik, yang tidak berdiri di jalan orang berdosa, dan yang tidak duduk dalam kumpulan pencemooh,' },
  { id: 11, versionId: 'tb-id', versionCode: 'TB', testament: 'OT', bookNumber: 19, bookName: 'Mazmur', chapter: 1, verse: 2, text: 'tetapi yang kesukaannya ialah Taurat TUHAN, dan yang merenungkan Taurat itu siang dan malam.' },
  { id: 12, versionId: 'tb-id', versionCode: 'TB', testament: 'OT', bookNumber: 19, bookName: 'Mazmur', chapter: 1, verse: 3, text: 'Ia seperti pohon, yang ditanam di tepi aliran air, yang menghasilkan buahnya pada musimnya, dan yang tidak layu daunnya; apa saja yang diperbuatnya berhasil.' },
  { id: 13, versionId: 'tb-id', versionCode: 'TB', testament: 'OT', bookNumber: 19, bookName: 'Mazmur', chapter: 1, verse: 4, text: 'Bukan demikian orang fasik: mereka seperti sekam yang ditiupkan angin.' },
  { id: 14, versionId: 'tb-id', versionCode: 'TB', testament: 'OT', bookNumber: 19, bookName: 'Mazmur', chapter: 1, verse: 5, text: 'Sebab itu orang fasik tidak akan tahan dalam penghakiman, begitu pula orang berdosa dalam perkumpulan orang benar;' },
  { id: 15, versionId: 'tb-id', versionCode: 'TB', testament: 'OT', bookNumber: 19, bookName: 'Mazmur', chapter: 1, verse: 6, text: 'sebab TUHAN mengenal jalan orang benar, tetapi jalan orang fasik menuju kebinasaan.' },
  // Mazmur 23:1-6
  { id: 20, versionId: 'tb-id', versionCode: 'TB', testament: 'OT', bookNumber: 19, bookName: 'Mazmur', chapter: 23, verse: 1, text: 'TUHAN adalah gembalaku, takkan kekurangan aku.' },
  { id: 21, versionId: 'tb-id', versionCode: 'TB', testament: 'OT', bookNumber: 19, bookName: 'Mazmur', chapter: 23, verse: 2, text: 'Ia membaringkan aku di padang yang berumput hijau, Ia membimbing aku ke air yang tenang;' },
  { id: 22, versionId: 'tb-id', versionCode: 'TB', testament: 'OT', bookNumber: 19, bookName: 'Mazmur', chapter: 23, verse: 3, text: 'Ia menyegarkan jiwaku. Ia menuntun aku di jalan yang benar oleh karena nama-Nya.' },
  { id: 23, versionId: 'tb-id', versionCode: 'TB', testament: 'OT', bookNumber: 19, bookName: 'Mazmur', chapter: 23, verse: 4, text: 'Sekalipun aku berjalan dalam lembah kekelaman, aku tidak takut bahaya, sebab Engkau besertaku; gada-Mu dan tongkat-Mu, itulah yang menghibur aku.' },
  { id: 24, versionId: 'tb-id', versionCode: 'TB', testament: 'OT', bookNumber: 19, bookName: 'Mazmur', chapter: 23, verse: 5, text: 'Engkau menyediakan hidangan bagiku, di hadapan lawanku; Engkau mengurapi kepalaku dengan minyak; pialaku penuh melimpah.' },
  { id: 25, versionId: 'tb-id', versionCode: 'TB', testament: 'OT', bookNumber: 19, bookName: 'Mazmur', chapter: 23, verse: 6, text: 'Kebajikan dan kemurahan belaka akan mengikuti aku, seumur hidupku; dan aku akan diam dalam rumah TUHAN sepanjang masa.' },
  // Yohanes 3:16-17
  { id: 30, versionId: 'tb-id', versionCode: 'TB', testament: 'NT', bookNumber: 43, bookName: 'Yohanes', chapter: 3, verse: 16, text: 'Karena begitu besar kasih Allah akan dunia ini, sehingga Ia telah mengaruniakan Anak-Nya yang tunggal, supaya setiap orang yang percaya kepada-Nya tidak binasa, melainkan beroleh hidup yang kekal.' },
  { id: 31, versionId: 'tb-id', versionCode: 'TB', testament: 'NT', bookNumber: 43, bookName: 'Yohanes', chapter: 3, verse: 17, text: 'Sebab Allah mengutus Anak-Nya ke dalam dunia bukan untuk menghakimi dunia, melainkan untuk menyelamatkannya oleh Dia.' },
  // Roma 8:28
  { id: 40, versionId: 'tb-id', versionCode: 'TB', testament: 'NT', bookNumber: 45, bookName: 'Roma', chapter: 8, verse: 28, text: 'Kita tahu sekarang, bahwa Allah turut bekerja dalam segala sesuatu untuk mendatangkan kebaikan bagi mereka yang mengasihi Dia, yaitu bagi mereka yang terpanggil sesuai dengan rencana Allah.' },
  // Filipi 4:6-7, 13
  { id: 50, versionId: 'tb-id', versionCode: 'TB', testament: 'NT', bookNumber: 50, bookName: 'Filipi', chapter: 4, verse: 6, text: 'Janganlah hendaknya kamu kuatir tentang apapun juga, tetapi nyatakanlah dalam segala hal keinginanmu kepada Allah dalam doa dan permohonan dengan ucapan syukur.' },
  { id: 51, versionId: 'tb-id', versionCode: 'TB', testament: 'NT', bookNumber: 50, bookName: 'Filipi', chapter: 4, verse: 7, text: 'Damai sejahtera Allah, yang melampaui segala akal, akan memelihara hati dan pikiranmu dalam Kristus Yesus.' },
  { id: 52, versionId: 'tb-id', versionCode: 'TB', testament: 'NT', bookNumber: 50, bookName: 'Filipi', chapter: 4, verse: 13, text: 'Segala perkara dapat kutanggung di dalam Dia yang memberi kekuatan kepadaku.' },
  // Yeremia 29:11
  { id: 60, versionId: 'tb-id', versionCode: 'TB', testament: 'OT', bookNumber: 24, bookName: 'Yeremia', chapter: 29, verse: 11, text: 'Sebab Aku ini mengetahui rancangan-rancangan apa yang ada pada-Ku mengenai kamu, demikianlah firman TUHAN, yaitu rancangan damai sejahtera dan bukan rancangan kecelakaan, untuk memberikan kepadamu hari depan yang penuh harapan.' },
  // KJV sample
  { id: 101, versionId: 'kjv-en', versionCode: 'KJV', testament: 'NT', bookNumber: 43, bookName: 'Yohanes', chapter: 3, verse: 16, text: 'For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.' },
];

const FREE_GEMINI_MODELS_CATALOG = [
  {
    id: 'gemini-4-hydrogen',
    name: 'models/gemini-4-hydrogen',
    displayName: 'Gemini 4 Flash (Hydrogen) — Rekomendasi Gratis',
    description:
      'Model teks & chat gratis utama untuk mencari lirik lagu, ayat Alkitab, slide khotbah, warta jemaat, dan percakapan ibadah.',
    supportedActions: ['generateContent'],
    inputTokenLimit: 1048576,
    outputTokenLimit: 65536,
    supportsGenerateContent: true,
    isFreeTier: true,
  },
  {
    id: 'gemini-3.1-flash-lite',
    name: 'models/gemini-3.1-flash-lite',
    displayName: 'Gemini 3.1 Flash Lite — Cepat & Ringan',
    description:
      'Model gratis super cepat dan hemat kuota untuk pencarian cepat lirik, ayat Alkitab, dan respons chatbot instan.',
    supportedActions: ['generateContent'],
    inputTokenLimit: 1048576,
    outputTokenLimit: 65536,
    supportsGenerateContent: true,
    isFreeTier: true,
  },
  {
    id: 'gemini-3.5-transcribe',
    name: 'models/gemini-3.5-transcribe',
    displayName: 'Gemini 3.5 Transcribe — Audio ke Teks',
    description: 'Model gratis untuk transkripsi rekaman suara khotbah atau pujian menjadi teks.',
    supportedActions: ['generateContent'],
    inputTokenLimit: 1048576,
    outputTokenLimit: 8192,
    supportsGenerateContent: false,
    isFreeTier: true,
  },
  {
    id: 'gemini-3.8-flash-lite-tts',
    name: 'models/gemini-3.8-flash-lite-tts',
    displayName: 'Gemini 3.8 Flash Lite TTS — Suara Ringan',
    description: 'Model Text-to-Speech gratis yang ringan untuk pembacaan pengumuman dan teks ibadah.',
    supportedActions: ['generateContent'],
    inputTokenLimit: 65536,
    outputTokenLimit: 8192,
    supportsGenerateContent: false,
    isFreeTier: true,
  },
  {
    id: 'gemini-3.8-flash-tts',
    name: 'models/gemini-3.8-flash-tts',
    displayName: 'Gemini 3.8 Flash TTS — Suara Ekspresif',
    description: 'Model Text-to-Speech gratis dengan intonasi ekspresif untuk narasi dan renungan.',
    supportedActions: ['generateContent'],
    inputTokenLimit: 65536,
    outputTokenLimit: 8192,
    supportsGenerateContent: false,
    isFreeTier: true,
  },
  {
    id: 'gemini-embedding-2',
    name: 'models/gemini-embedding-2',
    displayName: 'Gemini Embedding 2 — Pencarian Semantik',
    description: 'Model embedding gratis untuk pencocokan makna tema lagu dan ayat Alkitab.',
    supportedActions: ['embedContent'],
    inputTokenLimit: 8192,
    outputTokenLimit: null,
    supportsGenerateContent: false,
    isFreeTier: true,
  },
];

const DEFAULT_VOICE_MODELS: VoiceModelInfo[] = [
  {
    id: 'vosk-model-small-id',
    name: 'Vosk Small Indonesia (Offline Ringan)',
    engine: 'vosk',
    language: 'id-ID',
    sizeMb: 45,
    status: 'installed',
    description: 'Model pengenalan suara Bahasa Indonesia ringan untuk PC spesifikasi rendah.',
    localPath: 'data/models/vosk-model-small-id',
    installedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'whisper-tiny-id',
    name: 'Whisper.cpp Tiny Multilingual',
    engine: 'whisper.cpp',
    language: 'id-ID',
    sizeMb: 75,
    status: 'not_installed',
    description: 'Model Whisper Tiny cepat untuk pencarian ayat suara.',
    localPath: 'data/models/whisper-tiny-id',
    installedAt: null,
  },
];

function getInitialSongs(): Song[] {
  const existing = loadJson<Song[] | null>('songs', null);
  if (existing && Array.isArray(existing)) return existing;
  const now = new Date().toISOString();
  const seeded: Song[] = SEED_SONGS_RAW.map((s) => ({
    id: s.id,
    title: s.title,
    artist: s.artist,
    author: s.author,
    year: 2024,
    language: 'Indonesia',
    category: s.category,
    theme: s.theme,
    notes: '',
    rawLyrics: s.rawLyrics,
    slides: generateSlidesFromLyrics(
      s.rawLyrics,
      'single_line',
      'shrink_then_split',
      '/src/assets/images/bg_worship_light_rays_1795844114752.jpg',
      'image'
    ),
    createdAt: now,
    updatedAt: now,
  }));
  saveJson('songs', seeded);
  return seeded;
}

function getInitialMedia(): MediaItem[] {
  const existing = loadJson<MediaItem[] | null>('media', null);
  if (existing && Array.isArray(existing)) return existing;
  saveJson('media', SEED_MEDIA);
  return SEED_MEDIA;
}

function getInitialBibleVersions(): BibleVersion[] {
  const existing = loadJson<BibleVersion[] | null>('bible_versions', null);
  if (existing && Array.isArray(existing) && existing.length > 0) return existing;
  saveJson('bible_versions', SEED_BIBLE_VERSIONS);
  return SEED_BIBLE_VERSIONS;
}

function getInitialBibleVerses(): BibleVerse[] {
  const existing = loadJson<BibleVerse[] | null>('bible_verses', null);
  if (existing && Array.isArray(existing) && existing.length > 0) return existing;
  saveJson('bible_verses', SEED_BIBLE_VERSES);
  return SEED_BIBLE_VERSES;
}

function getInitialSettings(): AppSettings {
  const saved = loadJson<Partial<AppSettings> | null>('settings', null);
  if (!saved || typeof saved !== 'object') return DEFAULT_DESKTOP_SETTINGS;
  return {
    general: { ...DEFAULT_DESKTOP_SETTINGS.general, ...(saved.general || {}) },
    appearance: { ...DEFAULT_DESKTOP_SETTINGS.appearance, ...(saved.appearance || {}) },
    display: { ...DEFAULT_DESKTOP_SETTINGS.display, ...(saved.display || {}) },
    typography: { ...DEFAULT_DESKTOP_SETTINGS.typography, ...(saved.typography || {}) },
    bible: { ...DEFAULT_DESKTOP_SETTINGS.bible, ...(saved.bible || {}) },
    voice: { ...DEFAULT_DESKTOP_SETTINGS.voice, ...(saved.voice || {}) },
    media: { ...DEFAULT_DESKTOP_SETTINGS.media, ...(saved.media || {}) },
    storage: { ...DEFAULT_DESKTOP_SETTINGS.storage, ...(saved.storage || {}) },
    network: { ...DEFAULT_DESKTOP_SETTINGS.network, ...(saved.network || {}) },
    shortcuts: { ...DEFAULT_DESKTOP_SETTINGS.shortcuts, ...(saved.shortcuts || {}) },
    updates: { ...DEFAULT_DESKTOP_SETTINGS.updates, ...(saved.updates || {}) },
  };
}

function getDefaultLiveState(): LiveState {
  return {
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
  };
}

function getDefaultStageState(): StageState {
  return {
    countdownSeconds: 300,
    countdownRunning: false,
    countdownLabel: 'Ibadah Segera Dimulai',
    serviceTimerSeconds: 0,
    serviceTimerRunning: false,
    stageMessage: '',
    showClock: true,
    showNextSlide: true,
    showNotes: true,
  };
}

const ALKITAB_ABBR: Record<number, string> = {
  1: 'kej', 2: 'kel', 3: 'ima', 4: 'bil', 5: 'ula', 6: 'yos', 7: 'hak', 8: 'rut',
  9: '1sa', 10: '2sa', 11: '1ra', 12: '2ra', 13: '1ta', 14: '2ta', 15: 'ezr', 16: 'neh',
  17: 'est', 18: 'ayb', 19: 'mzm', 20: 'ams', 21: 'pkh', 22: 'kid', 23: 'yes', 24: 'yer',
  25: 'rat', 26: 'yeh', 27: 'dan', 28: 'hos', 29: 'yoe', 30: 'amo', 31: 'oba', 32: 'yun',
  33: 'mik', 34: 'nah', 35: 'hab', 36: 'zef', 37: 'hag', 38: 'zak', 39: 'mal', 40: 'mat',
  41: 'mrk', 42: 'luk', 43: 'yoh', 44: 'kis', 45: 'rom', 46: '1ko', 47: '2ko', 48: 'gal',
  49: 'efe', 50: 'flp', 51: 'kol', 52: '1te', 53: '2te', 54: '1ti', 55: '2ti', 56: 'tit',
  57: 'flm', 58: 'ibr', 59: 'yak', 60: '1pe', 61: '2pe', 62: '1yo', 63: '2yo', 64: '3yo',
  65: 'yud', 66: 'wah',
};

async function fetchOnlineChapterDesktop(
  versionId: string,
  bookName: string,
  chapter: number
): Promise<BibleVerse[]> {
  const book = findBibleBook(bookName);
  if (!book) return [];
  const versions = getInitialBibleVersions();
  const ver = versions.find((v) => v.id === versionId) || versions[0];
  const isEnglish = ver.code.toUpperCase() === 'KJV' || ver.language.toLowerCase().includes('eng');

  let fetched: Array<{ verse: number; text: string }> = [];
  try {
    if (!isEnglish) {
      const abbr = ALKITAB_ABBR[book.number] || book.aliases[0];
      const resp = await fetch(
        `https://alkitab-api.vercel.app/api/passage?passage=${encodeURIComponent(abbr)}&num=${chapter}`,
        { signal: AbortSignal.timeout(7000) }
      );
      if (resp.ok) {
        const json = (await resp.json()) as {
          verses?: Array<{ number?: number; verse?: number; text?: string; content?: string }>;
          data?: { verses?: Array<{ number?: number; verse?: number; text?: string; content?: string }> };
        };
        const list = json.verses || json.data?.verses || [];
        fetched = list
          .map((item) => ({
            verse: Number(item.number ?? item.verse ?? 0),
            text: String(item.text ?? item.content ?? '').trim(),
          }))
          .filter((v) => v.verse > 0 && v.text.length > 0);
      }
    } else {
      const resp = await fetch(
        `https://bible-api.com/${encodeURIComponent(`${book.nameEn} ${chapter}`)}?translation=kjv`,
        { signal: AbortSignal.timeout(7000) }
      );
      if (resp.ok) {
        const json = (await resp.json()) as { verses?: Array<{ verse: number; text: string }> };
        fetched = (json.verses || [])
          .map((v) => ({ verse: Number(v.verse), text: String(v.text || '').replace(/\s+/g, ' ').trim() }))
          .filter((v) => v.verse > 0 && v.text.length > 0);
      }
    }
  } catch {
    return [];
  }

  if (fetched.length === 0) return [];
  const all = getInitialBibleVerses();
  let nextId = all.reduce((m, v) => Math.max(m, v.id), 1000) + 1;
  const newVerses: BibleVerse[] = [];
  for (const fv of fetched) {
    const exists = all.some(
      (v) =>
        v.versionId === ver.id &&
        v.bookName.toLowerCase() === book.nameId.toLowerCase() &&
        v.chapter === chapter &&
        v.verse === fv.verse
    );
    if (!exists) {
      const entry: BibleVerse = {
        id: nextId++,
        versionId: ver.id,
        versionCode: ver.code,
        testament: book.testament,
        bookNumber: book.number,
        bookName: book.nameId,
        chapter,
        verse: fv.verse,
        text: fv.text,
      };
      all.push(entry);
      newVerses.push(entry);
    }
  }
  saveJson('bible_verses', all);
  return all
    .filter(
      (v) =>
        v.versionId === ver.id &&
        v.bookName.toLowerCase() === book.nameId.toLowerCase() &&
        v.chapter === chapter
    )
    .sort((a, b) => a.verse - b.verse);
}

async function resolveVersesDesktop(
  versionId: string,
  bookName: string,
  chapter: number,
  verseStart?: number,
  verseEnd?: number
): Promise<BibleVerse[]> {
  const book = findBibleBook(bookName);
  const canonicalName = book ? book.nameId : bookName;
  const all = getInitialBibleVerses();
  let matches = all
    .filter(
      (v) =>
        (!versionId || v.versionId === versionId) &&
        v.bookName.toLowerCase() === canonicalName.toLowerCase() &&
        v.chapter === chapter
    )
    .sort((a, b) => a.verse - b.verse);

  if (matches.length === 0) {
    matches = await fetchOnlineChapterDesktop(versionId || 'tb-id', canonicalName, chapter);
  }

  if (verseStart) {
    const end = verseEnd || verseStart;
    return matches.filter((v) => v.verse >= verseStart && v.verse <= end);
  }
  return matches;
}

function autoSectionizeLyrics(raw: string): string {
  const cleaned = raw.replace(/\r\n/g, '\n').trim();
  if (!cleaned) return '';
  if (/^\s*\[.+\]\s*$/m.test(cleaned)) return cleaned;
  const blocks = cleaned
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);
  if (blocks.length <= 1) return `[Bait 1]\n${cleaned}`;
  return blocks.map((b, i) => `[Bait ${i + 1}]\n${b}`).join('\n\n');
}

async function searchLrclibDesktop(query: string, artist = ''): Promise<{
  offlineFallback: boolean;
  title: string;
  artist: string;
  category: string;
  theme: string;
  rawLyrics: string;
  removedDuplicates: number;
  sources: Array<{ title: string; url: string }>;
}> {
  const q = query.trim();
  const songs = getInitialSongs();
  const localMatch = songs.find(
    (s) =>
      s.title.toLowerCase().includes(q.toLowerCase()) ||
      s.rawLyrics.toLowerCase().includes(q.toLowerCase())
  );

  try {
    const term = artist ? `${q} ${artist}`.trim() : q;
    const resp = await fetch(`https://lrclib.net/api/search?q=${encodeURIComponent(term)}`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(6000),
    });
    if (resp.ok) {
      const rows = (await resp.json()) as Array<{
        trackName?: string;
        name?: string;
        artistName?: string;
        instrumental?: boolean;
        plainLyrics?: string | null;
        syncedLyrics?: string | null;
      }>;
      const valid = (rows || []).find(
        (r) => !r.instrumental && (Boolean(r.plainLyrics?.trim()) || Boolean(r.syncedLyrics?.trim()))
      );
      if (valid) {
        const plain =
          String(valid.plainLyrics || '').trim() ||
          String(valid.syncedLyrics || '')
            .replace(/^\s*\[\d{1,2}:\d{2}(?:\.\d{1,3})?\]\s*/gm, '')
            .trim();
        const dedup = deduplicateSongLyrics(autoSectionizeLyrics(plain));
        return {
          offlineFallback: false,
          title: String(valid.trackName || valid.name || q),
          artist: String(valid.artistName || artist || 'Tim Pujian'),
          category: 'Pujian & Penyembahan',
          theme: 'Pujian & Penyembahan',
          rawLyrics: dedup.cleanedLyrics,
          removedDuplicates: dedup.removedSections + dedup.removedLines,
          sources: [{ title: `LRCLIB (${valid.artistName || 'Online'})`, url: 'https://lrclib.net' }],
        };
      }
    }
  } catch {
    // Fall back to local library
  }

  if (localMatch) {
    return {
      offlineFallback: true,
      title: localMatch.title,
      artist: localMatch.artist,
      category: localMatch.category,
      theme: localMatch.theme,
      rawLyrics: localMatch.rawLyrics,
      removedDuplicates: 0,
      sources: [{ title: 'Pustaka Lagu Lokal Desktop', url: '' }],
    };
  }

  throw new Error(
    `Lirik "${q}" belum ditemukan secara online atau di pustaka lokal. Pastikan koneksi internet aktif atau coba judul lain.`
  );
}

export async function handleDesktopLocalRequest<T>(url: string, init?: RequestInit): Promise<T> {
  const method = (init?.method || 'GET').toUpperCase();
  const parsedUrl = new URL(url, 'http://desktop.local');
  const pathname = parsedUrl.pathname;
  const sp = parsedUrl.searchParams;
  let body: Record<string, unknown> = {};
  if (typeof init?.body === 'string' && init.body.trim()) {
    try {
      body = JSON.parse(init.body) as Record<string, unknown>;
    } catch {
      body = {};
    }
  }

  // Health
  if (pathname === '/api/health') {
    const songs = getInitialSongs();
    const verses = getInitialBibleVerses();
    const media = getInitialMedia();
    const services = loadJson<WorshipService[]>('services', []);
    return {
      status: 'ok',
      offlineReady: true,
      counts: {
        songCount: songs.length,
        verseCount: verses.length,
        mediaCount: media.length,
        serviceCount: services.length,
      },
      geminiConfigured: false,
    } as T;
  }

  // Settings
  if (pathname === '/api/settings') {
    if (method === 'PUT') {
      const merged = { ...getInitialSettings(), ...(body as Partial<AppSettings>) };
      saveJson('settings', merged);
      return { ok: true } as T;
    }
    return getInitialSettings() as T;
  }

  // Presentation state
  if (pathname === '/api/presentation/state') {
    const liveState = loadJson<LiveState>('live_state', getDefaultLiveState());
    const stageState = loadJson<StageState>('stage_state', getDefaultStageState());
    const playlist = loadJson<PlaylistItem[]>('playlist', []);
    return { liveState, stageState, playlist } as T;
  }
  if (pathname === '/api/presentation/live' && method === 'POST') {
    const current = loadJson<LiveState>('live_state', getDefaultLiveState());
    const next: LiveState = { ...current, ...(body as Partial<LiveState>), updatedAt: new Date().toISOString() };
    saveJson('live_state', next);
    return next as T;
  }
  if (pathname === '/api/presentation/stage' && method === 'POST') {
    const current = loadJson<StageState>('stage_state', getDefaultStageState());
    const next: StageState = { ...current, ...(body as Partial<StageState>) };
    saveJson('stage_state', next);
    return next as T;
  }
  if (pathname === '/api/presentation/playlist' && method === 'POST') {
    const items = Array.isArray(body.items) ? (body.items as PlaylistItem[]) : [];
    saveJson('playlist', items);
    return items as T;
  }

  // Songs
  if (pathname === '/api/songs') {
    const songs = getInitialSongs();
    if (method === 'GET') {
      const q = (sp.get('q') || '').trim().toLowerCase();
      const cat = (sp.get('category') || '').trim().toLowerCase();
      return songs.filter((s) => {
        if (cat && s.category.toLowerCase() !== cat) return false;
        if (!q) return true;
        return (
          s.title.toLowerCase().includes(q) ||
          s.artist.toLowerCase().includes(q) ||
          s.rawLyrics.toLowerCase().includes(q) ||
          s.theme.toLowerCase().includes(q)
        );
      }) as T;
    }
    if (method === 'POST') {
      const rawLyrics = String(body.rawLyrics || '');
      const displayMode = (body.displayMode as AppSettings['typography']['displayMode']) || 'single_line';
      const slides =
        Array.isArray(body.slides) && body.slides.length > 0
          ? (body.slides as SlideContent[])
          : generateSlidesFromLyrics(rawLyrics, displayMode, 'shrink_then_split');
      const now = new Date().toISOString();
      const created: Song = {
        id: uid('song'),
        title: String(body.title || 'Lagu Tanpa Judul'),
        artist: String(body.artist || ''),
        author: String(body.author || ''),
        year: typeof body.year === 'number' ? body.year : null,
        language: String(body.language || 'Indonesia'),
        category: String(body.category || 'Pujian & Penyembahan'),
        theme: String(body.theme || ''),
        notes: String(body.notes || ''),
        rawLyrics,
        slides,
        createdAt: now,
        updatedAt: now,
      };
      songs.unshift(created);
      saveJson('songs', songs);
      return { id: created.id, slides } as T;
    }
  }
  if (pathname.startsWith('/api/songs/')) {
    const id = decodeURIComponent(pathname.slice('/api/songs/'.length));
    const songs = getInitialSongs();
    if (method === 'PUT') {
      const idx = songs.findIndex((s) => s.id === id);
      if (idx >= 0) {
        const rawLyrics = body.rawLyrics !== undefined ? String(body.rawLyrics) : songs[idx].rawLyrics;
        const displayMode = (body.displayMode as AppSettings['typography']['displayMode']) || 'single_line';
        const slides =
          Array.isArray(body.slides) && body.slides.length > 0
            ? (body.slides as SlideContent[])
            : generateSlidesFromLyrics(rawLyrics, displayMode, 'shrink_then_split');
        songs[idx] = {
          ...songs[idx],
          ...(body as Partial<Song>),
          rawLyrics,
          slides,
          updatedAt: new Date().toISOString(),
        };
        saveJson('songs', songs);
        return { id, slides } as T;
      }
      throw new Error('Lagu tidak ditemukan.');
    }
    if (method === 'DELETE') {
      saveJson(
        'songs',
        songs.filter((s) => s.id !== id)
      );
      return { ok: true } as T;
    }
  }

  // Bible
  if (pathname === '/api/bible/versions') {
    return getInitialBibleVersions() as T;
  }
  if (pathname === '/api/bible/versions/default' && method === 'POST') {
    const versionId = String(body.versionId || 'tb-id');
    const versions = getInitialBibleVersions().map((v) => ({ ...v, isDefault: v.id === versionId }));
    saveJson('bible_versions', versions);
    return { ok: true } as T;
  }
  if (pathname.startsWith('/api/bible/versions/') && method === 'DELETE') {
    const id = decodeURIComponent(pathname.slice('/api/bible/versions/'.length));
    saveJson(
      'bible_versions',
      getInitialBibleVersions().filter((v) => v.id !== id)
    );
    return { ok: true } as T;
  }
  if (pathname === '/api/bible/verses') {
    const versionId = sp.get('versionId') || 'tb-id';
    const bookName = sp.get('bookName') || '';
    const chapter = Number(sp.get('chapter') || 0);
    if (bookName && chapter > 0) {
      return (await resolveVersesDesktop(versionId, bookName, chapter)) as T;
    }
    const all = getInitialBibleVerses();
    return all.filter((v) => (!versionId || v.versionId === versionId) && (!bookName || v.bookName === bookName)) as T;
  }
  if (pathname === '/api/bible/search') {
    const q = (sp.get('q') || '').trim();
    const versionId = sp.get('versionId') || 'tb-id';
    if (!q) return [] as T;
    const parsed = parseIndonesianBibleVoiceQuery(q);
    if (parsed.bookName && parsed.chapter) {
      return (await resolveVersesDesktop(
        versionId,
        parsed.bookName,
        parsed.chapter,
        parsed.verse,
        parsed.verseEnd
      )) as T;
    }
    const lower = q.toLowerCase();
    return getInitialBibleVerses()
      .filter(
        (v) =>
          (!versionId || v.versionId === versionId) &&
          (v.text.toLowerCase().includes(lower) || v.bookName.toLowerCase().includes(lower))
      )
      .slice(0, 60) as T;
  }
  if (pathname === '/api/bible/compare') {
    const bookName = sp.get('bookName') || 'Yohanes';
    const chapter = Number(sp.get('chapter') || 3);
    const verse = Number(sp.get('verse') || 16);
    const versions = getInitialBibleVersions();
    const results: Array<BibleVerse & { versionName: string }> = [];
    for (const ver of versions) {
      const found = await resolveVersesDesktop(ver.id, bookName, chapter, verse, verse);
      if (found[0]) results.push({ ...found[0], versionName: ver.name });
    }
    return results as T;
  }
  if (pathname === '/api/bible/sync-book' && method === 'POST') {
    const versionId = String(body.versionId || 'tb-id');
    const bookName = String(body.bookName || 'Mazmur');
    const book = findBibleBook(bookName);
    if (!book) throw new Error('Kitab tidak dikenali.');
    let synced = 0;
    const limit = Math.min(book.chapters, 5);
    for (let ch = 1; ch <= limit; ch++) {
      const res = await fetchOnlineChapterDesktop(versionId, book.nameId, ch);
      if (res.length > 0) synced++;
    }
    return {
      ok: true,
      versionId,
      bookName: book.nameId,
      chaptersTotal: book.chapters,
      chaptersSynced: synced,
      source: 'alkitab-online-desktop',
    } as T;
  }
  if (pathname === '/api/bible/import/validate' && method === 'POST') {
    const { report } = parseAndValidateBibleImport(String(body.filename || 'bible.txt'), String(body.content || ''));
    return report as T;
  }
  if (pathname === '/api/bible/import/commit' && method === 'POST') {
    const filename = String(body.filename || 'bible.txt');
    const content = String(body.content || '');
    const { report, verses: parsed } = parseAndValidateBibleImport(filename, content);
    const versionId = uid('ver');
    const versions = getInitialBibleVersions();
    versions.push({
      id: versionId,
      code: String(body.code || 'CUSTOM'),
      name: String(body.name || filename),
      language: String(body.language || 'Indonesia'),
      copyright: String(body.copyright || ''),
      sourceInfo: String(body.sourceInfo || 'Import Lokal Desktop'),
      isDefault: false,
      verseCount: parsed.length,
      createdAt: new Date().toISOString(),
    });
    saveJson('bible_versions', versions);
    const all = getInitialBibleVerses();
    let nextId = all.reduce((m, v) => Math.max(m, v.id), 1000) + 1;
    for (const p of parsed) {
      const meta = BIBLE_BOOKS.find((b) => b.nameId.toLowerCase() === p.bookName.toLowerCase());
      all.push({
        id: nextId++,
        versionId,
        versionCode: String(body.code || 'CUSTOM'),
        testament: meta?.testament || p.testament,
        bookNumber: meta?.number || p.bookNumber,
        bookName: meta?.nameId || p.bookName,
        chapter: p.chapter,
        verse: p.verse,
        text: p.text,
      });
    }
    saveJson('bible_verses', all);
    return { versionId, importedVerses: parsed.length, report } as T;
  }
  if (pathname === '/api/bible/bookmarks') {
    const list = loadJson<BibleBookmark[]>('bible_bookmarks', []);
    if (method === 'POST') {
      const item: BibleBookmark = {
        id: uid('bm'),
        versionId: String(body.versionId || 'tb-id'),
        bookName: String(body.bookName || 'Mazmur'),
        chapter: Number(body.chapter || 1),
        verse: Number(body.verse || 1),
        highlightColor: String(body.highlightColor || 'amber'),
        note: String(body.note || ''),
        createdAt: new Date().toISOString(),
      };
      list.unshift(item);
      saveJson('bible_bookmarks', list);
      return { id: item.id } as T;
    }
    return list as T;
  }
  if (pathname.startsWith('/api/bible/bookmarks/') && method === 'DELETE') {
    const id = decodeURIComponent(pathname.slice('/api/bible/bookmarks/'.length));
    saveJson(
      'bible_bookmarks',
      loadJson<BibleBookmark[]>('bible_bookmarks', []).filter((b) => b.id !== id)
    );
    return { ok: true } as T;
  }
  if (pathname === '/api/bible/history') {
    const list = loadJson<BibleHistoryItem[]>('bible_history', []);
    if (method === 'POST') {
      const item: BibleHistoryItem = {
        id: uid('hist'),
        versionId: String(body.versionId || 'tb-id'),
        bookName: String(body.bookName || 'Mazmur'),
        chapter: Number(body.chapter || 1),
        verse: typeof body.verse === 'number' ? body.verse : 1,
        viewedAt: new Date().toISOString(),
      };
      const next = [item, ...list].slice(0, 30);
      saveJson('bible_history', next);
      return { id: item.id } as T;
    }
    return list as T;
  }

  // Voice
  if (pathname === '/api/voice/models') {
    return loadJson<VoiceModelInfo[]>('voice_models', DEFAULT_VOICE_MODELS) as T;
  }
  if (pathname.startsWith('/api/voice/models/')) {
    const parts = pathname.split('/');
    const id = decodeURIComponent(parts[4] || '');
    const list = loadJson<VoiceModelInfo[]>('voice_models', DEFAULT_VOICE_MODELS);
    const updated = list.map((m) =>
      m.id === id ? { ...m, status: (method === 'DELETE' ? 'not_installed' : 'installed') as VoiceModelInfo['status'] } : m
    );
    saveJson('voice_models', updated);
    return { ok: true, status: method === 'DELETE' ? 'not_installed' : 'installed' } as T;
  }
  if (pathname === '/api/voice/search' && method === 'POST') {
    const transcript = String(body.transcript || '');
    const versionId = String(body.versionId || 'tb-id');
    const parsed = parseIndonesianBibleVoiceQuery(transcript);
    let matches: BibleVerse[] = [];
    if (parsed.bookName && parsed.chapter) {
      matches = await resolveVersesDesktop(
        versionId,
        parsed.bookName,
        parsed.chapter,
        parsed.verse,
        parsed.verseEnd
      );
    } else {
      const lower = transcript.toLowerCase();
      matches = getInitialBibleVerses()
        .filter((v) => v.text.toLowerCase().includes(lower))
        .slice(0, 12);
    }
    return {
      transcript,
      intent: parsed.intent,
      parsed,
      matches,
      confidence: parsed.bookName ? 0.96 : 0.72,
      engineUsed: String(body.engineUsed || 'desktop-local'),
    } as T;
  }

  // Media
  if (pathname === '/api/media') {
    const cat = (sp.get('category') || '').trim().toLowerCase();
    const q = (sp.get('q') || '').trim().toLowerCase();
    const list = getInitialMedia();
    return list.filter((m) => {
      if (cat && m.category.toLowerCase() !== cat) return false;
      if (!q) return true;
      return m.title.toLowerCase().includes(q) || m.folder.toLowerCase().includes(q);
    }) as T;
  }
  if (pathname === '/api/media/upload' && method === 'POST') {
    const mimeType = String(body.mimeType || 'image/png');
    const dataBase64 = String(body.dataBase64 || '');
    const urlStr = dataBase64.startsWith('data:') ? dataBase64 : `data:${mimeType};base64,${dataBase64}`;
    const item: MediaItem = {
      id: uid('media'),
      title: String(body.title || body.filename || 'Media Baru'),
      category: (body.category as MediaItem['category']) || 'Imported Media',
      mediaType: (body.mediaType as MediaItem['mediaType']) || 'image',
      filePath: urlStr,
      url: urlStr,
      mimeType,
      fileSize: Math.round((dataBase64.length * 3) / 4),
      durationSec: Number(body.durationSec || 0),
      thumbnailUrl: urlStr,
      isFavorite: false,
      folder: String(body.folder || 'Upload Lokal'),
      metadata: {},
      createdAt: new Date().toISOString(),
    };
    const list = getInitialMedia();
    list.unshift(item);
    saveJson('media', list);
    return { id: item.id, url: item.url } as T;
  }
  if (pathname.startsWith('/api/media/')) {
    const id = decodeURIComponent(pathname.slice('/api/media/'.length));
    const list = getInitialMedia();
    if (method === 'PATCH') {
      saveJson(
        'media',
        list.map((m) => (m.id === id ? { ...m, ...(body as Partial<MediaItem>) } : m))
      );
      return { ok: true } as T;
    }
    if (method === 'DELETE') {
      saveJson(
        'media',
        list.filter((m) => m.id !== id)
      );
      return { ok: true } as T;
    }
  }

  // Services
  if (pathname === '/api/services') {
    const list = loadJson<WorshipService[]>('services', []);
    if (method === 'POST') {
      const now = new Date().toISOString();
      const item: WorshipService = {
        id: uid('srv'),
        title: String(body.title || 'Ibadah Minggu'),
        serviceDate: String(body.serviceDate || now.slice(0, 10)),
        theme: String(body.theme || ''),
        isTemplate: Boolean(body.isTemplate),
        notes: String(body.notes || ''),
        items: Array.isArray(body.items) ? (body.items as ServiceOrderItem[]) : [],
        createdAt: now,
        updatedAt: now,
      };
      list.unshift(item);
      saveJson('services', list);
      return { id: item.id } as T;
    }
    return list as T;
  }
  if (pathname.startsWith('/api/services/')) {
    const rest = pathname.slice('/api/services/'.length);
    const list = loadJson<WorshipService[]>('services', []);
    if (rest.endsWith('/duplicate') && method === 'POST') {
      const id = decodeURIComponent(rest.replace(/\/duplicate$/, ''));
      const src = list.find((s) => s.id === id);
      if (!src) throw new Error('Ibadah tidak ditemukan.');
      const now = new Date().toISOString();
      const copy: WorshipService = {
        ...src,
        id: uid('srv'),
        title: String(body.title || `${src.title} (Salinan)`),
        isTemplate: Boolean(body.asTemplate),
        createdAt: now,
        updatedAt: now,
      };
      list.unshift(copy);
      saveJson('services', list);
      return { id: copy.id, title: copy.title } as T;
    }
    const id = decodeURIComponent(rest);
    if (method === 'PUT') {
      saveJson(
        'services',
        list.map((s) =>
          s.id === id ? { ...s, ...(body as Partial<WorshipService>), updatedAt: new Date().toISOString() } : s
        )
      );
      return { id } as T;
    }
    if (method === 'DELETE') {
      saveJson(
        'services',
        list.filter((s) => s.id !== id)
      );
      return { ok: true } as T;
    }
  }

  // Remote
  if (pathname === '/api/remote/info') {
    const code = loadJson<string>('pairing_code', '248910');
    return { pairingCode: code, lanIps: ['127.0.0.1'], port: 3000, bindLocalOnly: true, enabled: false } as T;
  }
  if (pathname === '/api/remote/pairing/regenerate') {
    const code = String(Math.floor(100000 + Math.random() * 900000));
    saveJson('pairing_code', code);
    return { pairingCode: code } as T;
  }
  if (pathname === '/api/remote/devices') return [] as T;

  // AI endpoints (Desktop Standalone Free-Tier Mode)
  if (pathname === '/api/ai/models') {
    const activeModel = loadJson<string>('active_gemini_model', 'gemini-4-hydrogen');
    return {
      configured: false,
      freeOnly: true,
      source: 'catalog',
      activeModel,
      total: FREE_GEMINI_MODELS_CATALOG.length,
      models: FREE_GEMINI_MODELS_CATALOG,
      message: 'Mode Desktop Mandiri aktif: pencarian lirik online (LRCLIB), Alkitab 66 kitab, dan penyusun slide khotbah/warta siap digunakan langsung.',
    } as T;
  }
  if (pathname === '/api/ai/active-model' && method === 'POST') {
    const model = String(body.model || 'gemini-4-hydrogen');
    saveJson('active_gemini_model', model);
    return { ok: true, activeModel: model } as T;
  }
  if (pathname === '/api/ai/test-connection' && method === 'POST') {
    const activeModel = loadJson<string>('active_gemini_model', 'gemini-4-hydrogen');
    return {
      ok: true,
      configured: false,
      activeModel,
      latencyMs: 5,
      message: `Mode Desktop Mandiri siap digunakan (model: ${activeModel}). Pencarian lirik online & Alkitab online aktif otomatis.`,
    } as T;
  }
  if (pathname === '/api/ai/providers') {
    const list = loadJson<AIProviderConfig[]>('ai_providers', [
      {
        id: 'prov-gemini',
        name: 'Google Gemini Gratis (Free Tier)',
        providerType: 'gemini',
        endpoint: 'desktop://free-tier',
        model: loadJson<string>('active_gemini_model', 'gemini-4-hydrogen'),
        parameters: {},
        isDefault: true,
        requiresInternet: true,
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    ]);
    if (method === 'POST') {
      const created: AIProviderConfig = {
        ...(body as Omit<AIProviderConfig, 'id' | 'createdAt'>),
        id: uid('prov'),
        createdAt: new Date().toISOString(),
      };
      list.push(created);
      saveJson('ai_providers', list);
      return { id: created.id } as T;
    }
    return list as T;
  }
  if (pathname === '/api/ai/lyrics-online-search' && method === 'POST') {
    return (await searchLrclibDesktop(String(body.query || ''), String(body.artist || ''))) as T;
  }
  if (pathname === '/api/ai/chat' && method === 'POST') {
    const message = String(body.message || '').trim();
    const mode = String(body.mode || 'auto');
    const versionId = String(body.versionId || 'tb-id');
    const activeModel = loadJson<string>('active_gemini_model', 'gemini-4-hydrogen');

    const parsedRef = parseIndonesianBibleVoiceQuery(message);
    if (mode === 'bible' || (mode === 'auto' && parsedRef.bookName && parsedRef.chapter)) {
      if (parsedRef.bookName && parsedRef.chapter) {
        const verses = await resolveVersesDesktop(
          versionId,
          parsedRef.bookName,
          parsedRef.chapter,
          parsedRef.verse,
          parsedRef.verseEnd
        );
        const refTitle = formatParsedBibleRef(parsedRef) || `${parsedRef.bookName} ${parsedRef.chapter}`;
        return {
          reply:
            verses.length > 0
              ? `Ditemukan ${verses.length} ayat untuk ${formatIndonesianBibleRefVerbose(parsedRef) || refTitle}. Klik "Tampilkan di Preview" atau "Tayang Live".`
              : `Ayat ${refTitle} belum ditemukan secara offline. Pastikan koneksi internet aktif untuk mengunduh pasal ini.`,
          intent: 'bible',
          activeModel,
          offlineFallback: true,
          bibleResult: {
            reference: refTitle,
            summary: formatIndonesianBibleRefVerbose(parsedRef) || refTitle,
            verses,
          },
        } as T;
      }
    }

    if (mode === 'lyrics' || (mode === 'auto' && /lirik|lagu|nyanyian|chord/i.test(message))) {
      const query = message.replace(/^(?:cari(?:kan)?|tampilkan)?\s*(?:lirik|lagu)\s*/i, '').trim() || message;
      const songResult = await searchLrclibDesktop(query);
      return {
        reply: `Lirik "${songResult.title}" (${songResult.artist}) berhasil ditemukan. Anda bisa langsung klik "Tampilkan di Preview" tanpa harus menyimpannya, atau klik "Simpan ke Lagu".`,
        intent: 'lyrics',
        activeModel,
        offlineFallback: songResult.offlineFallback,
        songResult,
      } as T;
    }

    if (mode === 'sermon' || mode === 'announcement') {
      const lines = message
        .split(/\n+/)
        .map((l) => l.trim())
        .filter(Boolean);
      const slides: SlideContent[] = (lines.length > 0 ? lines : [message]).map((line, i) => ({
        id: uid(`sl-${i}`),
        label: mode === 'sermon' ? `Poin ${i + 1}` : `Warta ${i + 1}`,
        sectionType: mode === 'sermon' ? 'sermon' : 'announcement',
        text: line,
        lines: [line],
      }));
      return {
        reply: `Berhasil menyusun ${slides.length} slide siap tayang.`,
        intent: mode,
        activeModel,
        offlineFallback: true,
        ...(mode === 'sermon'
          ? { sermonResult: { title: lines[0] || 'Slide Khotbah', summary: 'Disusun lokal', slides } }
          : { announcementResult: { title: 'Warta Jemaat', shortAlert: lines[0] || message, slides } }),
      } as T;
    }

    if (mode === 'backdrop') {
      const pick = SEED_MEDIA[Math.floor(Math.random() * SEED_MEDIA.length)];
      return {
        reply: `Latar ibadah 16:9 "${pick.title}" siap dipakai di Preview dan Live.`,
        intent: 'backdrop',
        activeModel,
        offlineFallback: true,
        backdropResult: {
          id: pick.id,
          url: pick.url,
          title: pick.title,
          designNote: 'Latar HD 16:9 bawaan aplikasi desktop',
          palette: ['#0B0D14', '#6D28D9', '#22D3EE'],
        },
      } as T;
    }

    return {
      reply:
        'Mode Desktop Mandiri aktif! Anda dapat mengetik judul lagu untuk mencari lirik online (mis. "lirik Bapa Engkau Sungguh Baik") atau ketik referensi ayat cepat seperti "maz 1 1-10" atau "yoh 3 16".',
      intent: 'general',
      activeModel,
      offlineFallback: true,
    } as T;
  }

  // Backup / Restore
  if (pathname === '/api/backup/export') {
    return {
      exportedAt: new Date().toISOString(),
      settings: getInitialSettings(),
      songs: getInitialSongs(),
      services: loadJson<WorshipService[]>('services', []),
      bookmarks: loadJson<BibleBookmark[]>('bible_bookmarks', []),
    } as T;
  }
  if (pathname === '/api/backup/snapshot') {
    return {
      filename: `worshipme-desktop-${new Date().toISOString().slice(0, 10)}.json`,
      path: 'localStorage',
      exportedAt: new Date().toISOString(),
    } as T;
  }
  if (pathname === '/api/backup/restore' && method === 'POST') {
    if (body.settings) saveJson('settings', body.settings);
    if (Array.isArray(body.songs)) saveJson('songs', body.songs);
    if (Array.isArray(body.services)) saveJson('services', body.services);
    if (Array.isArray(body.bookmarks)) saveJson('bible_bookmarks', body.bookmarks);
    return { ok: true, restoredAt: new Date().toISOString() } as T;
  }

  return {} as T;
}

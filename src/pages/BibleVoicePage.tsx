import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  BookOpen,
  CheckCircle2,
  Columns2,
  Download,
  FileUp,
  History,
  Mic,
  MicOff,
  Play,
  Search,
  Send,
  Trash2,
  Volume2,
} from 'lucide-react';
import { api } from '@/src/services/api';
import { useWorshipStore } from '@/src/stores/useWorshipStore';
import { BIBLE_BOOKS } from '@/src/utils/bibleEngine';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/src/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/src/components/ui/controls';
import { Input, Textarea } from '@/src/components/ui/input';
import type {
  BibleBookmark,
  BibleHistoryItem,
  BibleImportValidationReport,
  BibleVerse,
  BibleVersion,
  VoiceModelInfo,
  VoiceSearchResult,
} from '@/src/types';

export function BibleVoicePage() {
  const { sendPlaylistItemToPreview, sendItemDirectlyToLive, addToPlaylist, settings, notify } = useWorshipStore();

  const [versions, setVersions] = useState<BibleVersion[]>([]);
  const [selectedVersionId, setSelectedVersionId] = useState('tb-id');
  const [testamentFilter, setTestamentFilter] = useState<'ALL' | 'OT' | 'NT'>('ALL');
  const [selectedBook, setSelectedBook] = useState('Yohanes');
  const [selectedChapter, setSelectedChapter] = useState(3);
  const [verses, setVerses] = useState<BibleVerse[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<BibleVerse[] | null>(null);

  // Compare, Bookmarks, History
  const [compareData, setCompareData] = useState<Array<BibleVerse & { versionName: string }>>([]);
  const [bookmarks, setBookmarks] = useState<BibleBookmark[]>([]);
  const [history, setHistory] = useState<BibleHistoryItem[]>([]);
  const [activeTab, setActiveTab] = useState<'reader' | 'voice' | 'bookmarks' | 'history'>('reader');

  // Bible Import Wizard (10-Step)
  const [wizardOpen, setWizardOpen] = useState(false);
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(1);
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

  // Offline Voice Search & Model Management
  const [voiceModels, setVoiceModels] = useState<VoiceModelInfo[]>([]);
  const [isListening, setIsListening] = useState(false);
  const [voiceTranscript, setVoiceTranscript] = useState('');
  const [voiceResult, setVoiceResult] = useState<VoiceSearchResult | null>(null);
  const [micDevices, setMicDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedMicId, setSelectedMicId] = useState(settings.voice.microphoneDeviceId || 'default');
  const recognitionRef = useRef<unknown>(null);

  const loadVersions = useCallback(async () => {
    const list = await api.getBibleVersions();
    setVersions(list);
    const def = list.find((v) => v.isDefault) ?? list[0];
    if (def) setSelectedVersionId((prev) => (list.some((v) => v.id === prev) ? prev : def.id));
  }, []);

  const loadChapterVerses = useCallback(async () => {
    const list = await api.getBibleVerses(selectedVersionId, selectedBook, selectedChapter);
    setVerses(list);
    if (list.length > 0) {
      void api.recordBibleHistory({ versionId: selectedVersionId, bookName: selectedBook, chapter: selectedChapter, verse: list[0].verse });
    }
  }, [selectedBook, selectedChapter, selectedVersionId]);

  useEffect(() => {
    void loadVersions();
    api.getBibleBookmarks().then(setBookmarks).catch(() => {});
    api.getBibleHistory().then(setHistory).catch(() => {});
    api.getVoiceModels().then(setVoiceModels).catch(() => {});
    if (navigator.mediaDevices?.enumerateDevices) {
      navigator.mediaDevices
        .enumerateDevices()
        .then((devs) => setMicDevices(devs.filter((d) => d.kind === 'audioinput')))
        .catch(() => {});
    }
  }, [loadVersions]);

  useEffect(() => {
    void loadChapterVerses();
  }, [loadChapterVerses]);

  const handleSearchBible = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!searchQuery.trim()) {
      setSearchResults(null);
      return;
    }
    const res = await api.searchBible(searchQuery, selectedVersionId);
    setSearchResults(res);
  };

  const handleProjectVerse = (v: BibleVerse, mode: 'preview' | 'live' | 'playlist') => {
    const ref = `${v.bookName} ${v.chapter}:${v.verse}`;
    const item = {
      id: `bible-${v.versionId}-${v.bookNumber}-${v.chapter}-${v.verse}`,
      type: 'bible' as const,
      title: `${ref} (${v.versionCode || 'TB'})`,
      subtitle: v.bookName,
      backgroundUrl: '/src/assets/images/bg_worship_ocean_calm_1795844116168.jpg',
      backgroundType: 'image' as const,
      slides: [
        {
          id: `slide-${v.id}`,
          label: ref,
          sectionType: 'scripture' as const,
          text: settings.bible.showVerseNumbers ? `${v.verse}. ${v.text}` : v.text,
          lines: [v.text],
          reference: ref,
          bibleVersion: settings.bible.showVersionOnProjector ? v.versionCode || 'TB' : undefined,
        },
      ],
    };
    if (mode === 'preview') sendPlaylistItemToPreview(item, 0);
    else if (mode === 'live') void sendItemDirectlyToLive(item, 0);
    else void addToPlaylist(item);
  };

  const handleBookmarkVerse = async (v: BibleVerse) => {
    await api.addBibleBookmark({
      versionId: v.versionId,
      bookName: v.bookName,
      chapter: v.chapter,
      verse: v.verse,
      highlightColor: '#7c3aed',
      note: 'Ditandai untuk ibadah',
    });
    const updated = await api.getBibleBookmarks();
    setBookmarks(updated);
    notify(`Bookmark ditambahkan: ${v.bookName} ${v.chapter}:${v.verse}`);
  };

  // Bible Import Wizard Handlers
  const handlePickImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportFilename(file.name);
    const reader = new FileReader();
    reader.onload = async () => {
      const content = String(reader.result || '');
      setImportContent(content);
      try {
        const report = await api.validateBibleImport(file.name, content);
        setImportReport(report);
        setWizardStep(2);
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Gagal membaca file Alkitab');
      }
    };
    reader.readAsText(file);
  };

  const handleValidateRawContent = async () => {
    if (!importContent.trim()) return;
    const report = await api.validateBibleImport(importFilename || 'manual_tb.txt', importContent);
    setImportReport(report);
    setWizardStep(2);
  };

  const handleCommitImport = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.commitBibleImport({
        filename: importFilename || 'custom.txt',
        content: importContent,
        ...importMeta,
      });
      notify(`Berhasil mengimpor ${res.importedVerses} ayat (${importMeta.code}).`);
      setWizardOpen(false);
      setWizardStep(1);
      await loadVersions();
      setSelectedVersionId(res.versionId);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menyimpan impor Alkitab');
    }
  };

  // Offline Indonesian Voice Search Handlers
  const runVoiceSearchQuery = async (transcript: string, engineLabel?: string) => {
    if (!transcript.trim()) return;
    setVoiceTranscript(transcript);
    const activeModel = voiceModels.find((m) => m.id === settings.voice.activeModelId);
    const res = await api.voiceSearch(
      transcript,
      selectedVersionId,
      engineLabel || activeModel?.name || 'Offline Indonesian Parser + FTS5'
    );
    setVoiceResult(res);
  };

  const toggleMicrophoneListening = () => {
    if (isListening) {
      const rec = recognitionRef.current as { stop?: () => void } | null;
      rec?.stop?.();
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
    if (!SpeechRec) {
      notify('Browser tidak mendukung SpeechRecognition langsung. Gunakan input perintah suara di bawah untuk pencarian offline.');
      return;
    }

    const rec = new SpeechRec();
    rec.lang = settings.voice.speechLanguage || 'id-ID';
    rec.interimResults = false;
    rec.onresult = (ev) => {
      const spoken = ev.results?.[0]?.[0]?.transcript || '';
      if (spoken) {
        void runVoiceSearchQuery(spoken, 'Offline Speech Engine + SQLite FTS5');
      }
    };
    rec.onerror = () => setIsListening(false);
    rec.onend = () => setIsListening(false);
    recognitionRef.current = rec;
    setIsListening(true);
    rec.start();
  };

  const filteredBooks = BIBLE_BOOKS.filter((b) => testamentFilter === 'ALL' || b.testament === testamentFilter);
  const activeBookMeta = BIBLE_BOOKS.find((b) => b.nameId === selectedBook) ?? BIBLE_BOOKS[42];
  const activeVersion = versions.find((v) => v.id === selectedVersionId);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Alkitab Multiversi &amp; Pencarian Suara Offline
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Default: Terjemahan Baru (TB) · Mendukung impor USFM, OSIS XML, Zefania XML, JSON, CSV, TXT
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedVersionId}
            onChange={(e) => setSelectedVersionId(e.target.value)}
            className="h-9 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#121521] px-3 text-sm"
          >
            {versions.map((v) => (
              <option key={v.id} value={v.id}>
                {v.code} — {v.name} ({v.verseCount} ayat)
              </option>
            ))}
          </select>

          <Button variant="outline" onClick={() => setWizardOpen(true)}>
            <FileUp className="h-4 w-4 text-cyan-400" /> Bible Import Wizard
          </Button>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#121521] w-fit border border-slate-200 dark:border-slate-800">
        {(
          [
            ['reader', 'Bible Reader', BookOpen],
            ['voice', 'Offline Voice Search', Mic],
            ['bookmarks', `Bookmark (${bookmarks.length})`, Bookmark],
            ['history', 'Riwayat Baca', History],
          ] as const
        ).map(([tabKey, label, Icon]) => (
          <button
            key={tabKey}
            onClick={() => setActiveTab(tabKey)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              activeTab === tabKey
                ? 'bg-violet-600 text-white'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: BIBLE READER */}
      {activeTab === 'reader' && (
        <div className="space-y-4">
          {/* Honest Licensing Note for TB */}
          {activeVersion?.code === 'TB' && activeVersion.verseCount < 1000 && (
            <div className="rounded-xl border border-blue-500/30 bg-blue-950/20 px-4 py-3 text-xs text-blue-200 flex flex-wrap items-center justify-between gap-2">
              <span>
                Versi TB saat ini berisi {activeVersion.verseCount} ayat utama siap pakai. Untuk teks TB 31.102 ayat lengkap sesuai lisensi, impor file TB resmi Anda melalui Bible Import Wizard.
              </span>
              <Button size="sm" variant="secondary" onClick={() => setWizardOpen(true)}>
                Buka Import Wizard
              </Button>
            </div>
          )}

          <form onSubmit={handleSearchBible} className="flex gap-2">
            <div className="relative flex-1">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder='Cari referensi ("Yohanes 3:16") atau kata kunci ("kasih", "pengharapan", "gembala")...'
                className="pl-9"
              />
            </div>
            <Button type="submit">Cari Ayat</Button>
            {searchResults && (
              <Button type="button" variant="outline" onClick={() => { setSearchResults(null); setSearchQuery(''); }}>
                Reset
              </Button>
            )}
          </form>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Book & Chapter Selector */}
            <Card className="lg:col-span-4">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-sm">Navigasi Kitab &amp; Pasal</CardTitle>
                  <div className="flex gap-1">
                    {(['ALL', 'OT', 'NT'] as const).map((tf) => (
                      <button
                        key={tf}
                        onClick={() => setTestamentFilter(tf)}
                        className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                          testamentFilter === tf ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {tf === 'ALL' ? 'Semua' : tf === 'OT' ? 'PL' : 'PB'}
                      </button>
                    ))}
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="grid grid-cols-2 gap-1.5 max-h-[250px] overflow-y-auto pr-1">
                  {filteredBooks.map((b) => (
                    <button
                      key={b.number}
                      onClick={() => {
                        setSelectedBook(b.nameId);
                        setSelectedChapter(1);
                        setSearchResults(null);
                      }}
                      className={`text-left px-2.5 py-1.5 rounded-lg text-xs truncate ${
                        selectedBook === b.nameId
                          ? 'bg-violet-600 text-white font-medium'
                          : 'bg-slate-100 dark:bg-[#0B0D14] text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
                      }`}
                    >
                      {b.nameId}
                    </button>
                  ))}
                </div>

                <div className="border-t border-slate-200 dark:border-slate-800 pt-3">
                  <p className="text-xs text-slate-400 mb-2">Pasal ({activeBookMeta.nameId})</p>
                  <div className="grid grid-cols-6 gap-1 max-h-[140px] overflow-y-auto">
                    {Array.from({ length: activeBookMeta.chapters }, (_, i) => i + 1).map((ch) => (
                      <button
                        key={ch}
                        onClick={() => {
                          setSelectedChapter(ch);
                          setSearchResults(null);
                        }}
                        className={`h-7 rounded text-xs font-mono ${
                          selectedChapter === ch
                            ? 'bg-cyan-600 text-white font-semibold'
                            : 'bg-slate-100 dark:bg-[#0B0D14] text-slate-400 hover:text-white'
                        }`}
                      >
                        {ch}
                      </button>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Verses Display + Compare */}
            <Card className="lg:col-span-8">
              <CardHeader>
                <CardTitle>
                  {searchResults
                    ? `Hasil Pencarian (${searchResults.length} ayat)`
                    : `${selectedBook} Pasal ${selectedChapter}`}
                </CardTitle>
                <CardDescription>
                  Klik Preview, Live, atau Bandingkan terjemahan pada ayat pilihan Anda
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 max-h-[520px] overflow-y-auto">
                {(searchResults ?? verses).length === 0 ? (
                  <div className="py-8 text-center space-y-2">
                    <p className="text-sm text-slate-400">
                      Belum ada ayat tersimpan untuk pasal ini di korpus starter.
                    </p>
                    <Button size="sm" variant="outline" onClick={() => setWizardOpen(true)}>
                      Impor Alkitab Lengkap via Wizard
                    </Button>
                  </div>
                ) : (
                  (searchResults ?? verses).map((v) => (
                    <div
                      key={v.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0D14] p-3.5 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-display text-xs font-semibold text-cyan-400">
                          {v.bookName} {v.chapter}:{v.verse} ({v.versionCode || 'TB'})
                        </span>
                        <div className="flex items-center gap-1">
                          <Button size="sm" variant="ghost" onClick={() => handleProjectVerse(v, 'preview')}>
                            <Play className="h-3.5 w-3.5" /> Preview
                          </Button>
                          <Button size="sm" variant="live" onClick={() => handleProjectVerse(v, 'live')}>
                            <Send className="h-3.5 w-3.5" /> Live
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={async () => {
                              const comp = await api.compareBibleVerse(v.bookName, v.chapter, v.verse);
                              setCompareData(comp);
                            }}
                          >
                            <Columns2 className="h-3.5 w-3.5" /> Bandingkan
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => void handleBookmarkVerse(v)}>
                            <Bookmark className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                      <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-100">{v.text}</p>
                    </div>
                  ))
                )}

                {compareData.length > 0 && (
                  <div className="rounded-xl border border-violet-500/40 bg-violet-950/15 p-4 space-y-2 mt-4">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-semibold text-violet-300">
                        Perbandingan Multiversi ({compareData[0].bookName} {compareData[0].chapter}:{compareData[0].verse})
                      </p>
                      <button onClick={() => setCompareData([])} className="text-xs text-slate-400 hover:text-white">
                        Tutup
                      </button>
                    </div>
                    {compareData.map((c) => (
                      <div key={c.id} className="text-xs space-y-0.5 border-t border-slate-800 pt-2">
                        <p className="font-semibold text-cyan-300">{c.versionCode} — {c.versionName}</p>
                        <p className="text-slate-200">{c.text}</p>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* TAB 2: OFFLINE VOICE SEARCH */}
      {activeTab === 'voice' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <Card className="lg:col-span-7">
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle>Offline Bible Voice Search (Bahasa Indonesia)</CardTitle>
                  <CardDescription>
                    Berjalan lokal menggunakan pengenalan ucapan + SQLite FTS5 tanpa internet
                  </CardDescription>
                </div>
                <span className="text-xs font-medium text-emerald-400">Siap Offline</span>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap items-center gap-3">
                <Button
                  size="lg"
                  variant={isListening ? 'destructive' : 'live'}
                  onClick={toggleMicrophoneListening}
                >
                  {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                  {isListening ? 'Hentikan Mikrofon' : 'Mulai Bicara (Mikrofon)'}
                </Button>

                <select
                  value={selectedMicId}
                  onChange={(e) => setSelectedMicId(e.target.value)}
                  className="h-9 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0E111B] px-3 text-xs max-w-[240px]"
                >
                  <option value="default">Mikrofon Default Sistem</option>
                  {micDevices.map((d) => (
                    <option key={d.deviceId} value={d.deviceId}>
                      {d.label || `Mikrofon (${d.deviceId.slice(0, 8)})`}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex gap-2">
                <Input
                  value={voiceTranscript}
                  onChange={(e) => setVoiceTranscript(e.target.value)}
                  placeholder='Ketik atau ucapkan: "Yohanes tiga ayat enam belas" atau "Cari ayat tentang kasih"'
                />
                <Button onClick={() => void runVoiceSearchQuery(voiceTranscript)}>Proses Suara</Button>
              </div>

              {/* Quick Indonesian Voice Command Presets */}
              <div className="space-y-1.5">
                <p className="text-xs text-slate-400">Contoh perintah suara Bahasa Indonesia:</p>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    'Yohanes tiga ayat enam belas',
                    'Mazmur pasal dua puluh tiga',
                    'Cari ayat tentang kasih',
                    'Cari ayat tentang pengharapan',
                    'Ayat tentang kesabaran',
                    'Cari ayat tentang Tuhan sebagai gembala',
                  ].map((cmd) => (
                    <button
                      key={cmd}
                      onClick={() => void runVoiceSearchQuery(cmd)}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-[#0B0D14] border border-slate-200 dark:border-slate-800 text-xs hover:border-cyan-500/50 transition-colors"
                    >
                      &ldquo;{cmd}&rdquo;
                    </button>
                  ))}
                </div>
              </div>

              {/* Voice Search Result */}
              {voiceResult && (
                <div className="space-y-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                  <div className="flex flex-wrap items-center justify-between text-xs text-slate-400">
                    <span>
                      Intent: <strong className="text-cyan-400">{voiceResult.intent}</strong>
                      {voiceResult.parsedReference
                        ? ` (${voiceResult.parsedReference.bookName} ${voiceResult.parsedReference.chapter}${
                            voiceResult.parsedReference.verse ? `:${voiceResult.parsedReference.verse}` : ''
                          })`
                        : ''}
                    </span>
                    <span>{voiceResult.engineUsed}</span>
                  </div>

                  {voiceResult.verses.length === 0 ? (
                    <p className="text-sm text-slate-400">Tidak ada ayat yang cocok di versi terpilih.</p>
                  ) : (
                    <div className="space-y-2 max-h-[300px] overflow-y-auto">
                      {voiceResult.verses.map((v) => (
                        <div
                          key={v.id}
                          className="rounded-xl border border-slate-800 bg-[#0B0D14] p-3 flex items-start justify-between gap-3"
                        >
                          <div>
                            <p className="text-xs font-semibold text-cyan-400">
                              {v.bookName} {v.chapter}:{v.verse} ({v.versionCode})
                            </p>
                            <p className="text-sm text-slate-200 mt-1">{v.text}</p>
                          </div>
                          <div className="flex flex-col gap-1 shrink-0">
                            <Button size="sm" variant="outline" onClick={() => handleProjectVerse(v, 'preview')}>
                              Preview
                            </Button>
                            <Button size="sm" variant="live" onClick={() => handleProjectVerse(v, 'live')}>
                              Live
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Offline Voice Model Manager */}
          <Card className="lg:col-span-5">
            <CardHeader>
              <CardTitle>Manajemen Model Suara Offline</CardTitle>
              <CardDescription>
                Model berat tidak dimuat otomatis saat startup agar ringan di RAM 4GB
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {voiceModels.map((m) => (
                <div
                  key={m.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0D14] p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold">{m.name}</p>
                      <p className="text-xs text-slate-400">
                        {m.engine} · {m.language} · {m.sizeMb} MB
                      </p>
                    </div>
                    {m.status === 'installed' ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={async () => {
                          await api.uninstallVoiceModel(m.id);
                          setVoiceModels(await api.getVoiceModels());
                          notify(`Model ${m.name} dihapus.`);
                        }}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" /> Terpasang
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={async () => {
                          await api.installVoiceModel(m.id);
                          setVoiceModels(await api.getVoiceModels());
                          notify(`Model ${m.name} berhasil dipasang offline.`);
                        }}
                      >
                        <Download className="h-3.5 w-3.5" /> Unduh ({m.sizeMb} MB)
                      </Button>
                    )}
                  </div>
                  <p className="text-xs text-slate-400">{m.description}</p>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 3: BOOKMARKS */}
      {activeTab === 'bookmarks' && (
        <Card>
          <CardHeader>
            <CardTitle>Bookmark &amp; Catatan Pribadi Ayat</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {bookmarks.length === 0 ? (
              <p className="text-sm text-slate-500 py-6 text-center">Belum ada ayat yang di-bookmark.</p>
            ) : (
              bookmarks.map((bm) => (
                <div
                  key={bm.id}
                  className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#0B0D14] p-3"
                >
                  <div>
                    <p className="text-xs font-semibold text-violet-300">
                      {bm.bookName} {bm.chapter}:{bm.verse}
                    </p>
                    <p className="text-sm text-slate-200 mt-0.5">{bm.text || bm.note}</p>
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      await api.deleteBibleBookmark(bm.id);
                      setBookmarks(await api.getBibleBookmarks());
                    }}
                  >
                    <Trash2 className="h-4 w-4 text-rose-400" />
                  </Button>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}

      {/* TAB 4: HISTORY */}
      {activeTab === 'history' && (
        <Card>
          <CardHeader>
            <CardTitle>Riwayat Pembacaan Alkitab</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {history.map((h) => (
              <button
                key={h.id}
                onClick={() => {
                  setSelectedVersionId(h.versionId);
                  setSelectedBook(h.bookName);
                  setSelectedChapter(h.chapter);
                  setActiveTab('reader');
                }}
                className="w-full text-left flex items-center justify-between p-3 rounded-xl border border-slate-800 bg-[#0B0D14] hover:border-violet-500/40"
              >
                <span className="text-sm font-medium">
                  {h.bookName} Pasal {h.chapter}
                </span>
                <span className="text-xs text-slate-400 font-mono">
                  {new Date(h.viewedAt).toLocaleString('id-ID')}
                </span>
              </button>
            ))}
          </CardContent>
        </Card>
      )}

      {/* 10-Step BIBLE IMPORT WIZARD MODAL */}
      <Dialog open={wizardOpen} onOpenChange={setWizardOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Bible Import Wizard (Multi-Versi SQLite)</DialogTitle>
          </DialogHeader>

          {wizardStep === 1 && (
            <div className="space-y-4">
              <p className="text-xs text-slate-400">
                Mendukung format: USFM (.usfm/.sfm), OSIS XML, Zefania XML, JSON, CSV, dan TXT terstruktur. Impor bersifat non-destruktif (tidak menimpa versi lain).
              </p>

              <label className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-700 p-6 cursor-pointer hover:border-violet-500 transition-colors">
                <FileUp className="h-7 w-7 text-cyan-400 mb-2" />
                <span className="text-sm font-medium">Pilih File Alkitab dari Komputer</span>
                <span className="text-xs text-slate-500 mt-1">.usfm, .xml, .json, .csv, .txt</span>
                <input type="file" accept=".usfm,.sfm,.xml,.json,.csv,.txt" onChange={handlePickImportFile} className="hidden" />
              </label>

              <div className="space-y-2">
                <label className="text-xs text-slate-400">Atau tempel teks terstruktur (contoh: &quot;Yohanes 3:16 | Karena begitu besar...&quot;)</label>
                <Textarea
                  rows={5}
                  value={importContent}
                  onChange={(e) => setImportContent(e.target.value)}
                  placeholder="Yohanes 3:16 | Karena begitu besar kasih Allah akan dunia ini..."
                />
                <Button variant="secondary" onClick={() => void handleValidateRawContent()}>
                  Deteksi &amp; Validasi Struktur
                </Button>
              </div>
            </div>
          )}

          {wizardStep === 2 && importReport && (
            <div className="space-y-4">
              <div className="rounded-xl border border-slate-800 bg-[#0B0D14] p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                <div>
                  <p className="text-[11px] text-slate-400">Format</p>
                  <p className="font-mono font-bold text-cyan-400 uppercase">{importReport.detectedFormat}</p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-400">Kitab</p>
                  <p className="font-mono font-bold">{importReport.totalBooks}</p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-400">Ayat Valid</p>
                  <p className="font-mono font-bold text-emerald-400">{importReport.totalVerses}</p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-400">Duplikat Ditolak</p>
                  <p className="font-mono font-bold text-amber-400">{importReport.duplicateCount}</p>
                </div>
              </div>

              {importReport.missingSequenceWarnings.length > 0 && (
                <div className="rounded-xl border border-amber-500/40 bg-amber-950/25 p-3 text-xs text-amber-200 space-y-1">
                  <p className="font-semibold">Peringatan Urutan Ayat:</p>
                  {importReport.missingSequenceWarnings.map((w, idx) => (
                    <p key={idx}>{w}</p>
                  ))}
                </div>
              )}

              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                <p className="text-xs font-medium text-slate-400">Preview Ayat Terbaca:</p>
                {importReport.sampleVerses.map((sv, i) => (
                  <p key={i} className="text-xs text-slate-200 bg-[#0B0D14] rounded-lg p-2">
                    <strong>{sv.bookName} {sv.chapter}:{sv.verse}</strong> — {sv.text}
                  </p>
                ))}
              </div>

              <div className="flex justify-between">
                <Button variant="outline" onClick={() => setWizardStep(1)}>
                  Kembali
                </Button>
                <Button onClick={() => setWizardStep(3)} disabled={importReport.totalVerses === 0}>
                  Lanjut ke Informasi Terjemahan
                </Button>
              </div>
            </div>
          )}

          {wizardStep === 3 && (
            <form onSubmit={handleCommitImport} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <Input
                  value={importMeta.code}
                  onChange={(e) => setImportMeta({ ...importMeta, code: e.target.value })}
                  placeholder="Kode Singkat (mis. TB2 / BIS / NIV) *"
                  required
                />
                <Input
                  value={importMeta.language}
                  onChange={(e) => setImportMeta({ ...importMeta, language: e.target.value })}
                  placeholder="Bahasa *"
                  required
                />
              </div>
              <Input
                value={importMeta.name}
                onChange={(e) => setImportMeta({ ...importMeta, name: e.target.value })}
                placeholder="Nama Lengkap Terjemahan *"
                required
              />
              <Input
                value={importMeta.sourceInfo}
                onChange={(e) => setImportMeta({ ...importMeta, sourceInfo: e.target.value })}
                placeholder="Sumber File"
              />
              <Input
                value={importMeta.copyright}
                onChange={(e) => setImportMeta({ ...importMeta, copyright: e.target.value })}
                placeholder="Informasi Hak Cipta & Lisensi"
              />

              <div className="flex justify-between pt-2">
                <Button type="button" variant="outline" onClick={() => setWizardStep(2)}>
                  Kembali
                </Button>
                <Button type="submit" variant="live">
                  Simpan ke Database SQLite
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

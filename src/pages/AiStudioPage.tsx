import React, { useEffect, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  FileText,
  Image as ImageIcon,
  ListPlus,
  Megaphone,
  Plus,
  Send,
  Settings2,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react';
import { api } from '@/src/services/api';
import { useWorshipStore } from '@/src/stores/useWorshipStore';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/src/components/ui/card';
import { Input, Textarea } from '@/src/components/ui/input';
import type { AIProviderConfig, PlaylistItem } from '@/src/types';

export function AiStudioPage() {
  const {
    addToPlaylist,
    sendPlaylistItemToPreview,
    setPreviewState,
    liveState,
    updateLive,
    playlist,
    setPlaylistAndSync,
    setActivePage,
    notify,
  } = useWorshipStore();

  const [tab, setTab] = useState<'sermon' | 'backdrop' | 'announcement' | 'worship' | 'providers'>('sermon');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // 1. Sermon Slides Builder (Free Google AI)
  const [sermonTitle, setSermonTitle] = useState('Pengharapan di Tengah Badai');
  const [sermonNotes, setSermonNotes] = useState(
    'Pendahuluan: Hidup tidak selalu tenang, tetapi janji Tuhan selalu teguh.\nPoin 1: Tuhan adalah Gembala yang memelihara kita (Mazmur 23:1-3).\nPoin 2: Kasih Allah nyata melalui Yesus Kristus (Yohanes 3:16).\nAplikasi: Tetap berdoa, mengucap syukur, dan saling menguatkan dalam komunitas gereja.'
  );
  const [sermonResult, setSermonResult] = useState<Awaited<ReturnType<typeof api.buildSermonSlides>> | null>(null);
  const [sermonLoading, setSermonLoading] = useState(false);

  // 2. Free 16:9 Sanctuary Backdrop Designer (Free Google AI -> SVG in Media Library)
  const [bgPrompt, setBgPrompt] = useState(
    'Cahaya keemasan lembut menembus langit biru malam yang tenang, cocok untuk latar penyembahan gereja'
  );
  const [bgMood, setBgMood] = useState<'worship' | 'praise' | 'scripture' | 'sermon' | 'communion'>('worship');
  const [bgResult, setBgResult] = useState<Awaited<ReturnType<typeof api.generateFreeBackdrop>> | null>(null);
  const [bgLoading, setBgLoading] = useState(false);

  // 3. Announcement & Live Alert Generator
  const [annRaw, setAnnRaw] = useState(
    'Warta Jemaat Minggu Ini:\n1. Doa Malam hari Rabu pukul 19.00 WIB di Ruang Utama.\n2. Latihan Musik & Multimedia hari Jumat pukul 18.30 WIB.\n3. Ibadah Pemuda hari Sabtu pukul 17.00 WIB dengan tema "Terang Dunia".\n4. Mohon kendaraan parkir rapi agar tidak menghalangi jalur keluar.'
  );
  const [annResult, setAnnResult] = useState<Awaited<ReturnType<typeof api.buildAnnouncementSlides>> | null>(null);
  const [annLoading, setAnnLoading] = useState(false);

  // 4. Worship & Design Assistant
  const [assistantPrompt, setAssistantPrompt] = useState('Persiapkan ibadah Minggu dengan tema kasih dan pengharapan.');
  const [assistantResult, setAssistantResult] = useState<Awaited<ReturnType<typeof api.runWorshipAssistant>> | null>(null);
  const [designResult, setDesignResult] = useState<Awaited<ReturnType<typeof api.runDesignAssistant>>['result'] | null>(null);
  const [assistantLoading, setAssistantLoading] = useState(false);

  // 5. Providers
  const [providers, setProviders] = useState<AIProviderConfig[]>([]);
  const [newProvider, setNewProvider] = useState({
    name: '',
    providerType: 'ollama' as AIProviderConfig['providerType'],
    endpoint: 'http://127.0.0.1:11434',
    model: 'llama3.1:8b',
    requiresInternet: false,
  });

  useEffect(() => {
    api.getAiProviders().then(setProviders).catch(() => {});
  }, []);

  const applyBackdropToTarget = (url: string, target: 'preview' | 'live' | 'all') => {
    const clearBg = (item: PlaylistItem): PlaylistItem => ({
      ...item,
      backgroundUrl: url,
      backgroundType: 'image',
      slides: item.slides.map((s) => ({ ...s, backgroundUrl: undefined, backgroundType: undefined })),
    });
    if (target === 'preview') {
      setPreviewState((p) => (p.item ? { ...p, item: clearBg(p.item) } : p));
      notify('Latar belakang dipasang di Preview.');
    } else if (target === 'live' && liveState.item) {
      void updateLive({ item: clearBg(liveState.item), activeMediaUrl: null, activeMediaType: null });
      notify('Latar belakang dipasang langsung ke Live Proyektor.');
    } else if (target === 'all') {
      const updated = playlist.map(clearBg);
      void setPlaylistAndSync(updated);
      setPreviewState((p) => (p.item ? { ...p, item: clearBg(p.item) } : p));
      if (liveState.item) void updateLive({ item: clearBg(liveState.item) });
      notify(`Latar belakang diterapkan ke seluruh ${updated.length} item Schedule.`);
    }
  };

  const handleBuildSermon = async () => {
    setErrorMsg(null);
    setSermonLoading(true);
    try {
      const res = await api.buildSermonSlides(sermonNotes, sermonTitle);
      setSermonResult(res);
      notify(`Berhasil membuat ${res.slides.length} slide khotbah.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal membuat slide khotbah');
    } finally {
      setSermonLoading(false);
    }
  };

  const handleGenerateBackdrop = async () => {
    setErrorMsg(null);
    setBgLoading(true);
    try {
      const res = await api.generateFreeBackdrop({ prompt: bgPrompt, mood: bgMood });
      setBgResult(res);
      notify(`Latar "${res.title}" berhasil dibuat gratis & disimpan ke Media Library.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mendesain latar belakang');
    } finally {
      setBgLoading(false);
    }
  };

  const handleBuildAnnouncements = async () => {
    setErrorMsg(null);
    setAnnLoading(true);
    try {
      const res = await api.buildAnnouncementSlides(annRaw);
      setAnnResult(res);
      notify(`Warta Jemaat (${res.slides.length} slide) siap ditayangkan.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memformat warta jemaat');
    } finally {
      setAnnLoading(false);
    }
  };

  const handleRunAssistant = async () => {
    setErrorMsg(null);
    setAssistantLoading(true);
    try {
      const [worshipRes, designRes] = await Promise.all([
        api.runWorshipAssistant(assistantPrompt),
        api.runDesignAssistant(assistantPrompt, 'worship_theme'),
      ]);
      setAssistantResult(worshipRes);
      setDesignResult(designRes.result);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menjalankan asisten ibadah');
    } finally {
      setAssistantLoading(false);
    }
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
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menambah provider');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Google AI Church Studio (Gratis)
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Alat bantu cerdas berbasis Google AI gratis (Gemini 4 Hydrogen) yang terhubung langsung ke Schedule, Proyektor, dan database Alkitab lokal
          </p>
        </div>
        <Button size="sm" variant="outline" onClick={() => setActivePage('easyworship')}>
          Kembali ke Konsol Live
        </Button>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#121521] w-fit border border-slate-200 dark:border-slate-800">
        {(
          [
            ['sermon', 'Slide Khotbah AI', FileText],
            ['backdrop', 'Desain Latar 16:9 Gratis', ImageIcon],
            ['announcement', 'Warta & Live Alert', Megaphone],
            ['worship', 'Asisten Ibadah', Sparkles],
            ['providers', 'Provider AI', Settings2],
          ] as const
        ).map(([k, label, Icon]) => (
          <button
            key={k}
            type="button"
            onClick={() => {
              setTab(k);
              setErrorMsg(null);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
              tab === k
                ? 'bg-violet-600 text-white'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Icon className="h-3.5 w-3.5" /> {label}
          </button>
        ))}
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-50 dark:bg-rose-950/30 px-4 py-3 text-xs text-rose-700 dark:text-rose-200">
          {errorMsg}
        </div>
      )}

      {/* TAB 1: SERMON SLIDE GENERATOR */}
      {tab === 'sermon' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <Card className="lg:col-span-5">
            <CardHeader>
              <CardTitle>Pembuat Slide Khotbah Otomatis</CardTitle>
              <CardDescription>
                Tempel catatan khotbah pendeta — Google AI akan memecahnya menjadi slide ringkas &amp; memverifikasi referensi ayat dari Alkitab lokal
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Input
                value={sermonTitle}
                onChange={(e) => setSermonTitle(e.target.value)}
                placeholder="Judul Khotbah"
              />
              <Textarea
                rows={7}
                value={sermonNotes}
                onChange={(e) => setSermonNotes(e.target.value)}
                placeholder="Tempel poin atau catatan khotbah di sini..."
              />
              <Button onClick={() => void handleBuildSermon()} disabled={sermonLoading} className="w-full" variant="live">
                <Sparkles className="h-4 w-4" />
                {sermonLoading ? 'Menyusun Slide Khotbah...' : 'Buat Slide Khotbah'}
              </Button>
            </CardContent>
          </Card>

          <Card className="lg:col-span-7">
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <div>
                <CardTitle>Pratinjau Slide Khotbah</CardTitle>
                <CardDescription>Siap kirim langsung ke Schedule atau Preview Konsol Live</CardDescription>
              </div>
              {sermonResult && (
                <div className="flex gap-1.5">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={async () => {
                      const item: PlaylistItem = {
                        id: `sermon-${Date.now()}`,
                        type: 'sermon',
                        title: sermonResult.title,
                        subtitle: 'Khotbah',
                        slides: sermonResult.slides,
                        backgroundUrl: '/src/assets/images/bg_worship_abstract_waves_1795844117461.jpg',
                        backgroundType: 'image',
                      };
                      await addToPlaylist(item);
                      sendPlaylistItemToPreview(item, 0);
                      setActivePage('easyworship');
                    }}
                  >
                    <ListPlus className="h-3.5 w-3.5" /> Kirim ke Schedule
                  </Button>
                </div>
              )}
            </CardHeader>
            <CardContent className="space-y-3">
              {sermonResult ? (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {sermonResult.slides.map((sl, idx) => (
                      <div
                        key={sl.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0D14] p-3 space-y-1"
                      >
                        <p className="text-[11px] font-bold text-cyan-700 dark:text-cyan-400">
                          {idx + 1}. {sl.label}
                        </p>
                        <p className="text-xs text-slate-800 dark:text-slate-100 whitespace-pre-line">{sl.text}</p>
                        {sl.reference && (
                          <p className="text-[10px] text-violet-600 dark:text-violet-300 font-medium">{sl.reference}</p>
                        )}
                      </div>
                    ))}
                  </div>
                  {sermonResult.verifiedVerses.length > 0 && (
                    <div className="rounded-xl border border-cyan-500/30 bg-cyan-50 dark:bg-cyan-950/20 p-3 space-y-1.5 text-xs">
                      <p className="font-semibold text-cyan-800 dark:text-cyan-300">
                        Ayat Terverifikasi dari Database Alkitab Lokal ({sermonResult.verifiedVerses.length}):
                      </p>
                      {sermonResult.verifiedVerses.map((v, i) => (
                        <p key={i} className="text-slate-700 dark:text-slate-200">
                          <strong>
                            {v.bookName} {v.chapter}:{v.verse} ({v.versionCode})
                          </strong>{' '}
                          — {v.text}
                        </p>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <p className="text-xs text-slate-500 py-10 text-center">
                  Masukkan catatan khotbah di sebelah kiri lalu klik &quot;Buat Slide Khotbah&quot;.
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 2: FREE 16:9 SANCTUARY BACKDROP DESIGNER */}
      {tab === 'backdrop' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <Card className="lg:col-span-5">
            <CardHeader>
              <CardTitle>Desainer Latar Ibadah 16:9 Gratis</CardTitle>
              <CardDescription>
                Google AI merancang komposisi warna, cahaya lembut, dan area kontras gelap HD 1920×1080 tanpa perlu paket API berbayar
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Textarea rows={4} value={bgPrompt} onChange={(e) => setBgPrompt(e.target.value)} />
              <select
                value={bgMood}
                onChange={(e) => setBgMood(e.target.value as 'worship' | 'praise' | 'scripture' | 'sermon' | 'communion')}
                className="w-full h-9 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0E111B] px-3 text-xs"
              >
                <option value="worship">Penyembahan (Teduh &amp; Kontemplatif)</option>
                <option value="praise">Pujian (Hangat &amp; Bersemangat)</option>
                <option value="scripture">Pembacaan Alkitab (Biru Samudra)</option>
                <option value="sermon">Khotbah (Minimalis Bersih)</option>
                <option value="communion">Perjamuan Kudus (Khidmat)</option>
              </select>
              <Button onClick={() => void handleGenerateBackdrop()} disabled={bgLoading} className="w-full" variant="live">
                <Wand2 className="h-4 w-4" />
                {bgLoading ? 'Mendesain Latar 16:9...' : 'Desain Latar Ibadah Gratis'}
              </Button>
            </CardContent>
          </Card>

          <Card className="lg:col-span-7">
            <CardHeader>
              <CardTitle>Pratinjau Latar HD 1920×1080</CardTitle>
              <CardDescription>Otomatis tersimpan di Media Library dan siap diterapkan ke Preview / Live</CardDescription>
            </CardHeader>
            <CardContent>
              {bgResult ? (
                <div className="space-y-3">
                  <div className="aspect-video rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-black">
                    <img src={bgResult.url} alt={bgResult.title} className="w-full h-full object-cover" />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-slate-900 dark:text-white">{bgResult.title}</span>
                      <div className="flex items-center gap-1">
                        {bgResult.palette.map((hex) => (
                          <span
                            key={hex}
                            className="w-4 h-4 rounded border border-white/20"
                            style={{ backgroundColor: hex }}
                            title={hex}
                          />
                        ))}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <Button size="sm" variant="outline" onClick={() => applyBackdropToTarget(bgResult.url, 'preview')}>
                        Pasang di Preview
                      </Button>
                      <Button size="sm" variant="live" onClick={() => applyBackdropToTarget(bgResult.url, 'live')}>
                        Pasang di Live
                      </Button>
                      <Button size="sm" variant="secondary" onClick={() => applyBackdropToTarget(bgResult.url, 'all')}>
                        Terapkan ke Semua Schedule
                      </Button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="aspect-video rounded-xl border border-dashed border-slate-300 dark:border-slate-800 flex items-center justify-center text-xs text-slate-500">
                  Hasil desain latar ibadah 16:9 akan muncul di sini.
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 3: ANNOUNCEMENT & LIVE ALERT */}
      {tab === 'announcement' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <Card className="lg:col-span-5">
            <CardHeader>
              <CardTitle>Format Warta Jemaat &amp; Live Alert</CardTitle>
              <CardDescription>
                Ubah teks warta dari WhatsApp menjadi slide proyektor yang rapi sekaligus baris pengumuman Live Alert
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Textarea rows={7} value={annRaw} onChange={(e) => setAnnRaw(e.target.value)} />
              <Button onClick={() => void handleBuildAnnouncements()} disabled={annLoading} className="w-full" variant="live">
                <Megaphone className="h-4 w-4" />
                {annLoading ? 'Memformat Warta...' : 'Buat Slide Warta & Live Alert'}
              </Button>
            </CardContent>
          </Card>

          <Card className="lg:col-span-7">
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <div>
                <CardTitle>Hasil Slide Warta &amp; Live Alert</CardTitle>
                <CardDescription>Kirim ke Schedule atau tampilkan langsung sebagai pita Alert proyektor</CardDescription>
              </div>
              {annResult && (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={async () => {
                    await addToPlaylist({
                      id: `ann-${Date.now()}`,
                      type: 'announcement',
                      title: annResult.title,
                      slides: annResult.slides,
                      backgroundUrl: '/src/assets/images/bg_worship_golden_sky_1795844115592.jpg',
                      backgroundType: 'image',
                    });
                    setActivePage('easyworship');
                  }}
                >
                  <Send className="h-3.5 w-3.5" /> Masukkan ke Schedule
                </Button>
              )}
            </CardHeader>
            <CardContent className="space-y-3">
              {annResult ? (
                <>
                  {annResult.shortAlert && (
                    <div className="rounded-xl border border-amber-500/40 bg-amber-50 dark:bg-amber-950/25 p-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[11px] font-bold text-amber-700 dark:text-amber-300">
                          Saran Teks Live Alert (Lower-Third):
                        </p>
                        <p className="text-xs text-slate-800 dark:text-amber-100 mt-0.5">{annResult.shortAlert}</p>
                      </div>
                      <Button
                        size="sm"
                        variant="live"
                        onClick={() => {
                          void updateLive({ alertMessage: annResult.shortAlert, alertVisible: true });
                          notify('Live Alert aktif di proyektor!');
                        }}
                      >
                        <Bell className="h-3.5 w-3.5" /> Tampilkan Alert
                      </Button>
                    </div>
                  )}
                  <div className="space-y-2">
                    {annResult.slides.map((sl, i) => (
                      <div
                        key={sl.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0D14] p-3"
                      >
                        <p className="text-[11px] font-bold text-violet-700 dark:text-violet-300">
                          Slide {i + 1} · {sl.label}
                        </p>
                        <p className="text-xs text-slate-800 dark:text-slate-100 mt-0.5 whitespace-pre-line">{sl.text}</p>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <p className="text-xs text-slate-500 py-10 text-center">
                  Tempel warta jemaat di kiri lalu klik &quot;Buat Slide Warta &amp; Live Alert&quot;.
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 4: WORSHIP & DESIGN ASSISTANT */}
      {tab === 'worship' && (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Asisten Ibadah &amp; Konsep Visual (Terhubung Database Lokal)</CardTitle>
              <CardDescription>
                Menyusun rencana liturgi, memilih ayat terverifikasi SQLite, lagu lokal, dan rekomendasi palet desain
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col sm:flex-row gap-2">
              <Input
                value={assistantPrompt}
                onChange={(e) => setAssistantPrompt(e.target.value)}
                placeholder='Contoh: "Persiapkan ibadah Minggu bertema pengharapan"'
              />
              <Button onClick={() => void handleRunAssistant()} disabled={assistantLoading} variant="live">
                <Sparkles className="h-4 w-4" />
                {assistantLoading ? 'Menyusun...' : 'Siapkan Rencana Ibadah'}
              </Button>
            </CardContent>
          </Card>

          {assistantResult && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm text-cyan-700 dark:text-cyan-400">
                    Referensi Terverifikasi Database Lokal
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-xs">
                  <div>
                    <p className="font-semibold text-slate-500 mb-1.5">Ayat Alkitab Relevan:</p>
                    <div className="space-y-1.5">
                      {assistantResult.verifiedDatabaseVerses.map((v, i) => (
                        <div key={i} className="rounded-lg bg-slate-50 dark:bg-[#0B0D14] border border-slate-200 dark:border-slate-800 p-2">
                          <p className="font-semibold text-cyan-700 dark:text-cyan-300">
                            {v.book_name} {v.chapter}:{v.verse} ({v.version_code})
                          </p>
                          <p className="text-slate-700 dark:text-slate-200 mt-0.5">{v.text}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="font-semibold text-slate-500 mb-1.5">Lagu Koleksi Lokal:</p>
                    <div className="space-y-1">
                      {assistantResult.verifiedLocalSongs.map((s) => (
                        <div key={s.id} className="rounded-lg bg-slate-50 dark:bg-[#0B0D14] border border-slate-200 dark:border-slate-800 p-2 flex justify-between">
                          <span className="font-medium text-slate-900 dark:text-white">{s.title}</span>
                          <span className="text-slate-500">{s.theme}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-sm text-violet-700 dark:text-violet-300">
                    {assistantResult.generativePlan.serviceTitle}
                  </CardTitle>
                  {designResult && (
                    <CardDescription>
                      Tipografi: {designResult.recommendedFont} · {designResult.typographyAdvice}
                    </CardDescription>
                  )}
                </CardHeader>
                <CardContent className="space-y-3 text-xs">
                  {assistantResult.generativePlan.liturgySummary && (
                    <div>
                      <p className="font-semibold text-slate-700 dark:text-slate-300 mb-1">Urutan Ibadah:</p>
                      <ul className="list-disc pl-4 space-y-1 text-slate-600 dark:text-slate-300">
                        {assistantResult.generativePlan.liturgySummary.map((item, idx) => (
                          <li key={idx}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {designResult && (
                    <div className="rounded-lg bg-slate-50 dark:bg-[#0B0D14] border border-slate-200 dark:border-slate-800 p-2.5 space-y-2">
                      <p className="font-semibold text-cyan-700 dark:text-cyan-400">Ide Latar Visual:</p>
                      <p className="text-slate-700 dark:text-slate-200">{designResult.imagePrompt}</p>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setBgPrompt(designResult.imagePrompt);
                          setTab('backdrop');
                        }}
                      >
                        Desain Latar Ini Gratis
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      )}

      {/* TAB 5: AI PROVIDERS */}
      {tab === 'providers' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <Card className="lg:col-span-7">
            <CardHeader>
              <CardTitle>Daftar Provider AI</CardTitle>
              <CardDescription>
                Google AI Gratis (server-managed) aktif otomatis; Anda juga dapat menambahkan Ollama atau Stable Diffusion lokal offline
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {providers.map((p) => (
                <div
                  key={p.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0D14] p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold flex items-center gap-2 text-slate-900 dark:text-white">
                      {p.name}
                      {p.isDefault && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />}
                    </p>
                    <p className="text-xs text-slate-500 font-mono truncate">
                      {p.providerType} · {p.model} · {p.endpoint}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {!p.isDefault && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={async () => {
                          await api.setDefaultAiProvider(p.id);
                          setProviders(await api.getAiProviders());
                          notify(`${p.name} dijadikan provider default.`);
                        }}
                      >
                        Jadikan Default
                      </Button>
                    )}
                    {p.id !== 'prov-gemini' && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={async () => {
                          await api.deleteAiProvider(p.id);
                          setProviders(await api.getAiProviders());
                        }}
                      >
                        <Trash2 className="h-4 w-4 text-rose-500" />
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card className="lg:col-span-5">
            <CardHeader>
              <CardTitle>Tambah Provider Lokal / LAN</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleAddProvider} className="space-y-3">
                <Input
                  value={newProvider.name}
                  onChange={(e) => setNewProvider({ ...newProvider, name: e.target.value })}
                  placeholder="Nama Provider (mis. Ollama Gereja)"
                  required
                />
                <select
                  value={newProvider.providerType}
                  onChange={(e) =>
                    setNewProvider({ ...newProvider, providerType: e.target.value as AIProviderConfig['providerType'] })
                  }
                  className="w-full h-9 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0E111B] px-3 text-xs"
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
                  required
                />
                <Input
                  value={newProvider.model}
                  onChange={(e) => setNewProvider({ ...newProvider, model: e.target.value })}
                  placeholder="Nama Model"
                  required
                />
                <Button type="submit" className="w-full">
                  <Plus className="h-4 w-4" /> Tambah Provider
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}

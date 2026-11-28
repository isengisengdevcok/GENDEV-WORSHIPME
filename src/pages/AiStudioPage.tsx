import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Film,
  Image as ImageIcon,
  Layers,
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
import type { AIProviderConfig } from '@/src/types';

export function AiStudioPage() {
  const { addToPlaylist, setActivePage, notify } = useWorshipStore();
  const [tab, setTab] = useState<'image' | 'video' | 'design' | 'worship' | 'providers'>('image');

  // Text/Image to Image
  const [imgPrompt, setImgPrompt] = useState(
    'Buat background ibadah bertema kasih Tuhan, nuansa biru gelap, cahaya lembut, cinematic, tanpa tulisan, 16:9'
  );
  const [imgAspect, setImgAspect] = useState('16:9');
  const [sourceImageB64, setSourceImageB64] = useState<string>('');
  const [sourceImageMime, setSourceImageMime] = useState<string>('image/png');
  const [generatedImgUrl, setGeneratedImgUrl] = useState<string | null>(null);
  const [imgLoading, setImgLoading] = useState(false);

  // Text/Image to Video
  const [vidPrompt, setVidPrompt] = useState(
    'Cahaya keemasan bergerak lembut di antara kabut biru tua untuk latar penyembahan gereja, seamless loop, tanpa teks'
  );
  const [vidDuration, setVidDuration] = useState('5s');
  const [generatedVidUrl, setGeneratedVidUrl] = useState<string | null>(null);
  const [vidLoading, setVidLoading] = useState(false);

  // Design Assistant
  const [designTopic, setDesignTopic] = useState('Kasih Tuhan yang Memulihkan');
  const [designMode, setDesignMode] = useState('worship_theme');
  const [designResult, setDesignResult] = useState<{
    themeTitle: string;
    imagePrompt: string;
    paletteHex: string[];
    recommendedFont: string;
    typographyAdvice: string;
    announcementDraft: string;
    scriptureVisualIdea: string;
  } | null>(null);
  const [designLoading, setDesignLoading] = useState(false);

  // Worship Assistant
  const [assistantPrompt, setAssistantPrompt] = useState('Persiapkan presentasi ibadah dengan tema pengharapan.');
  const [assistantResult, setAssistantResult] = useState<{
    offlineFallback: boolean;
    verifiedDatabaseVerses: Array<{
      book_name: string;
      chapter: number;
      verse: number;
      text: string;
      version_code: string;
    }>;
    verifiedLocalSongs: Array<{ id: string; title: string; artist: string; theme: string }>;
    generativePlan: {
      serviceTitle: string;
      liturgySummary?: string[];
      backgroundIdeas?: string[];
      announcementDraft?: string;
      sermonOutline?: string[];
      note?: string;
    };
  } | null>(null);
  const [assistantLoading, setAssistantLoading] = useState(false);

  // Providers
  const [providers, setProviders] = useState<AIProviderConfig[]>([]);
  const [newProvider, setNewProvider] = useState({
    name: '',
    providerType: 'ollama' as AIProviderConfig['providerType'],
    endpoint: 'http://127.0.0.1:11434',
    model: 'llama3.1:8b',
    requiresInternet: false,
  });

  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    api.getAiProviders().then(setProviders).catch(() => {});
  }, []);

  const handleSourceImagePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSourceImageMime(file.type || 'image/png');
    const reader = new FileReader();
    reader.onload = () => setSourceImageB64(String(reader.result || ''));
    reader.readAsDataURL(file);
  };

  const handleGenerateImage = async () => {
    setErrorMsg(null);
    setImgLoading(true);
    try {
      const res = await api.generateAiImage({
        prompt: imgPrompt,
        aspectRatio: imgAspect,
        sourceImageBase64: sourceImageB64 || undefined,
        sourceMimeType: sourceImageMime,
      });
      setGeneratedImgUrl(res.url);
      notify('Gambar background AI berhasil dibuat dan disimpan ke Media Library!');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal membuat gambar AI');
    } finally {
      setImgLoading(false);
    }
  };

  const handleGenerateVideo = async () => {
    setErrorMsg(null);
    setVidLoading(true);
    try {
      const res = await api.generateAiVideo({
        prompt: vidPrompt,
        aspectRatio: '16:9',
        duration: vidDuration,
        sourceImageBase64: sourceImageB64 || undefined,
        sourceMimeType: sourceImageMime,
      });
      setGeneratedVidUrl(res.url);
      notify('Motion background video AI berhasil dibuat dan disimpan ke Media Library!');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal membuat video AI');
    } finally {
      setVidLoading(false);
    }
  };

  const handleRunDesignAssistant = async () => {
    setErrorMsg(null);
    setDesignLoading(true);
    try {
      const res = await api.runDesignAssistant(designTopic, designMode);
      setDesignResult(res.result);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menjalankan AI Design Assistant');
    } finally {
      setDesignLoading(false);
    }
  };

  const handleRunWorshipAssistant = async () => {
    setErrorMsg(null);
    setAssistantLoading(true);
    try {
      const res = await api.runWorshipAssistant(assistantPrompt);
      setAssistantResult(res);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menjalankan AI Worship Assistant');
    } finally {
      setAssistantLoading(false);
    }
  };

  const handleAddProvider = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.addAiProvider({
        ...newProvider,
        parameters: {},
        isDefault: false,
      });
      setProviders(await api.getAiProviders());
      setNewProvider({
        name: '',
        providerType: 'ollama',
        endpoint: 'http://127.0.0.1:11434',
        model: 'llama3.1:8b',
        requiresInternet: false,
      });
      notify('Provider AI ditambahkan.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menambah provider');
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          AI Creative Studio &amp; Worship Assistant
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Hasilkan latar visual 16:9, motion background, saran desain ibadah, dan perencanaan khotbah berbasis koleksi lokal
        </p>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#121521] w-fit border border-slate-200 dark:border-slate-800">
        {(
          [
            ['image', 'Text / Image to Image', ImageIcon],
            ['video', 'Text / Image to Video', Film],
            ['design', 'AI Design Assistant', Wand2],
            ['worship', 'AI Worship Assistant', Sparkles],
            ['providers', 'AI Providers', Settings2],
          ] as const
        ).map(([k, label, Icon]) => (
          <button
            key={k}
            onClick={() => {
              setTab(k);
              setErrorMsg(null);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
              tab === k ? 'bg-violet-600 text-white' : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Icon className="h-3.5 w-3.5" /> {label}
          </button>
        ))}
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-950/30 px-4 py-3 text-xs text-rose-200">
          {errorMsg}
        </div>
      )}

      {/* TAB 1: IMAGE GENERATION & EDITING */}
      {tab === 'image' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <Card className="lg:col-span-5">
            <CardHeader>
              <CardTitle>Text-to-Image &amp; Image-to-Image</CardTitle>
              <CardDescription>Otomatis tersimpan ke Media Library (Generated AI Media)</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-1.5">
                <label className="text-xs text-slate-400">Prompt Background Ibadah</label>
                <Textarea rows={4} value={imgPrompt} onChange={(e) => setImgPrompt(e.target.value)} />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs text-slate-400">Rasio Aspek</label>
                  <select
                    value={imgAspect}
                    onChange={(e) => setImgAspect(e.target.value)}
                    className="w-full h-9 rounded-xl border border-slate-700 bg-[#0E111B] px-3 text-xs"
                  >
                    <option value="16:9">16:9 (Proyektor Standar)</option>
                    <option value="4:3">4:3 (Klasik)</option>
                    <option value="1:1">1:1 (Sosial Media)</option>
                    <option value="9:16">9:16 (Vertikal)</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs text-slate-400">Referensi Gambar (Opsional I2I)</label>
                  <input type="file" accept="image/*" onChange={handleSourceImagePick} className="text-xs w-full" />
                </div>
              </div>

              {sourceImageB64 && (
                <div className="flex items-center justify-between text-xs bg-[#0B0D14] rounded-xl p-2 border border-slate-800">
                  <span className="text-cyan-400">Mode Image-to-Image aktif</span>
                  <button onClick={() => setSourceImageB64('')} className="text-slate-400 hover:text-white">
                    Hapus Referensi
                  </button>
                </div>
              )}

              <Button onClick={() => void handleGenerateImage()} disabled={imgLoading} className="w-full" variant="live">
                <Sparkles className="h-4 w-4" />
                {imgLoading ? 'Sedang Menghasilkan Gambar...' : 'Buat Background Sekarang'}
              </Button>
            </CardContent>
          </Card>

          <Card className="lg:col-span-7">
            <CardHeader>
              <CardTitle>Hasil Visual AI</CardTitle>
              <CardDescription>Siap dipakai langsung di Slide Editor &amp; Proyektor</CardDescription>
            </CardHeader>
            <CardContent>
              {generatedImgUrl ? (
                <div className="space-y-3">
                  <div className="aspect-video rounded-xl overflow-hidden border border-slate-800 bg-black">
                    <img src={generatedImgUrl} alt="Hasil AI" className="w-full h-full object-cover" />
                  </div>
                  <Button variant="outline" onClick={() => setActivePage('media-library')}>
                    Lihat di Media Library
                  </Button>
                </div>
              ) : (
                <div className="aspect-video rounded-xl border border-dashed border-slate-800 flex items-center justify-center text-xs text-slate-500">
                  Hasil generasi gambar akan tampil di sini.
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 2: VIDEO GENERATION */}
      {tab === 'video' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <Card className="lg:col-span-5">
            <CardHeader>
              <CardTitle>Text-to-Video &amp; Image-to-Video (Motion Background)</CardTitle>
              <CardDescription>Menggunakan Gemini Omni Flash Interactions API (720p)</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Textarea rows={4} value={vidPrompt} onChange={(e) => setVidPrompt(e.target.value)} />
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={vidDuration}
                  onChange={(e) => setVidDuration(e.target.value)}
                  className="h-9 rounded-xl border border-slate-700 bg-[#0E111B] px-3 text-xs"
                >
                  <option value="5s">Durasi 5 detik</option>
                  <option value="8s">Durasi 8 detik</option>
                  <option value="10s">Durasi 10 detik</option>
                </select>
                <input type="file" accept="image/*" onChange={handleSourceImagePick} className="text-xs" />
              </div>
              <Button onClick={() => void handleGenerateVideo()} disabled={vidLoading} className="w-full" variant="live">
                <Film className="h-4 w-4" />
                {vidLoading ? 'Merender Motion Video (1–3 menit)...' : 'Generate Motion Background'}
              </Button>
            </CardContent>
          </Card>

          <Card className="lg:col-span-7">
            <CardHeader>
              <CardTitle>Preview Motion Background</CardTitle>
            </CardHeader>
            <CardContent>
              {generatedVidUrl ? (
                <video src={generatedVidUrl} controls autoPlay loop className="w-full aspect-video rounded-xl bg-black" />
              ) : (
                <div className="aspect-video rounded-xl border border-dashed border-slate-800 flex items-center justify-center text-xs text-slate-500">
                  Video latar ibadah akan muncul di sini setelah selesai dirender.
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 3: AI DESIGN ASSISTANT */}
      {tab === 'design' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <Card className="lg:col-span-5">
            <CardHeader>
              <CardTitle>AI Design Assistant</CardTitle>
              <CardDescription>Saran tema ibadah, palet warna, tipografi, pengumuman, dan visual ayat</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Input
                value={designTopic}
                onChange={(e) => setDesignTopic(e.target.value)}
                placeholder="Masukkan tema khotbah atau ibadah..."
              />
              <select
                value={designMode}
                onChange={(e) => setDesignMode(e.target.value)}
                className="w-full h-9 rounded-xl border border-slate-700 bg-[#0E111B] px-3 text-xs"
              >
                <option value="worship_theme">Tema Ibadah &amp; Visual Lengkap</option>
                <option value="announcement">Desain Pengumuman Jemaat</option>
                <option value="scripture_visual">Visualisasi Ayat Alkitab</option>
              </select>
              <Button onClick={() => void handleRunDesignAssistant()} disabled={designLoading} className="w-full">
                <Wand2 className="h-4 w-4" />
                {designLoading ? 'Menyusun Konsep Visual...' : 'Buat Rekomendasi Desain'}
              </Button>
            </CardContent>
          </Card>

          <Card className="lg:col-span-7">
            <CardHeader>
              <CardTitle>Konsep Visual Terstruktur</CardTitle>
            </CardHeader>
            <CardContent>
              {designResult ? (
                <div className="space-y-3 text-sm">
                  <p className="font-display font-bold text-lg text-violet-300">{designResult.themeTitle}</p>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-400">Palet Warna:</span>
                    {designResult.paletteHex?.map((hex) => (
                      <span
                        key={hex}
                        className="inline-flex items-center gap-1.5 text-xs font-mono"
                      >
                        <span className="w-4 h-4 rounded" style={{ backgroundColor: hex }} />
                        {hex}
                      </span>
                    ))}
                  </div>
                  <p className="text-xs text-slate-300">
                    <strong>Tipografi:</strong> {designResult.recommendedFont} — {designResult.typographyAdvice}
                  </p>
                  <div className="rounded-xl bg-[#0B0D14] border border-slate-800 p-3 space-y-1">
                    <p className="text-xs font-semibold text-cyan-400">Prompt Background Siap Pakai:</p>
                    <p className="text-xs text-slate-200">{designResult.imagePrompt}</p>
                    <Button
                      size="sm"
                      variant="secondary"
                      className="mt-2"
                      onClick={() => {
                        setImgPrompt(designResult.imagePrompt);
                        setTab('image');
                      }}
                    >
                      Kirim Prompt ke Image Generator
                    </Button>
                  </div>
                  <div className="rounded-xl bg-[#0B0D14] border border-slate-800 p-3 space-y-1">
                    <p className="text-xs font-semibold text-violet-300">Draf Pengumuman:</p>
                    <p className="text-xs text-slate-200">{designResult.announcementDraft}</p>
                  </div>
                  <p className="text-xs text-slate-300">
                    <strong>Ide Visual Ayat:</strong> {designResult.scriptureVisualIdea}
                  </p>
                </div>
              ) : (
                <p className="text-xs text-slate-500">Masukkan tema khotbah dan klik Buat Rekomendasi Desain.</p>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 4: AI WORSHIP ASSISTANT */}
      {tab === 'worship' && (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>AI Worship Assistant (Terhubung Database Alkitab &amp; Lagu Lokal)</CardTitle>
              <CardDescription>
                Memisahkan kutipan ayat terverifikasi dari SQLite dengan saran susunan liturgi generatif — tidak pernah mengarang ayat
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col sm:flex-row gap-2">
              <Input
                value={assistantPrompt}
                onChange={(e) => setAssistantPrompt(e.target.value)}
                placeholder='Contoh: "Persiapkan presentasi ibadah dengan tema pengharapan."'
              />
              <Button onClick={() => void handleRunWorshipAssistant()} disabled={assistantLoading} variant="live">
                <Sparkles className="h-4 w-4" />
                {assistantLoading ? 'Menyiapkan...' : 'Siapkan Ibadah'}
              </Button>
            </CardContent>
          </Card>

          {assistantResult && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm text-cyan-400">
                    Data Terverifikasi dari Database Lokal SQLite
                  </CardTitle>
                  <CardDescription>
                    Ayat Alkitab dan lagu berikut diambil langsung dari database lokal Anda
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div>
                    <p className="text-xs font-semibold text-slate-400 mb-1.5">Ayat Alkitab Relevan:</p>
                    {assistantResult.verifiedDatabaseVerses.length === 0 ? (
                      <p className="text-xs text-slate-500">Tidak ada kecocokan langsung di korpus lokal.</p>
                    ) : (
                      <div className="space-y-2">
                        {assistantResult.verifiedDatabaseVerses.map((v, i) => (
                          <div key={i} className="rounded-xl bg-[#0B0D14] border border-slate-800 p-2.5 text-xs">
                            <p className="font-semibold text-cyan-300">
                              {v.book_name} {v.chapter}:{v.verse} ({v.version_code})
                            </p>
                            <p className="text-slate-200 mt-0.5">{v.text}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <p className="text-xs font-semibold text-slate-400 mb-1.5">Lagu Koleksi Lokal:</p>
                    <div className="space-y-1.5">
                      {assistantResult.verifiedLocalSongs.map((s) => (
                        <div key={s.id} className="rounded-xl bg-[#0B0D14] border border-slate-800 p-2.5 text-xs flex justify-between">
                          <span>{s.title}</span>
                          <span className="text-slate-400">{s.theme}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-sm text-violet-400">
                    Saran Susunan &amp; Kreatif {assistantResult.offlineFallback ? '(Mode Offline)' : '(AI Generatif)'}
                  </CardTitle>
                  <CardDescription>{assistantResult.generativePlan.serviceTitle}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 text-xs">
                  {assistantResult.generativePlan.liturgySummary && (
                    <div>
                      <p className="font-semibold text-slate-300 mb-1">Urutan Ibadah:</p>
                      <ul className="list-disc pl-4 space-y-1 text-slate-300">
                        {assistantResult.generativePlan.liturgySummary.map((item, idx) => (
                          <li key={idx}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {assistantResult.generativePlan.sermonOutline && (
                    <div>
                      <p className="font-semibold text-slate-300 mb-1">Poin Slide Khotbah:</p>
                      <ul className="list-disc pl-4 space-y-1 text-slate-300">
                        {assistantResult.generativePlan.sermonOutline.map((pt, idx) => (
                          <li key={idx}>{pt}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {assistantResult.generativePlan.announcementDraft && (
                    <div className="rounded-xl bg-[#0B0D14] border border-slate-800 p-3">
                      <p className="font-semibold text-slate-300 mb-1">Draf Pengumuman:</p>
                      <p className="text-slate-200">{assistantResult.generativePlan.announcementDraft}</p>
                      <Button
                        size="sm"
                        variant="secondary"
                        className="mt-2"
                        onClick={() =>
                          void addToPlaylist({
                            id: `pl-ann-${Date.now()}`,
                            type: 'announcement',
                            title: 'Pengumuman Ibadah',
                            slides: [
                              {
                                id: `ann-sl-${Date.now()}`,
                                label: 'Pengumuman',
                                sectionType: 'announcement',
                                text: assistantResult.generativePlan.announcementDraft || '',
                                lines: [assistantResult.generativePlan.announcementDraft || ''],
                              },
                            ],
                          })
                        }
                      >
                        <Send className="h-3.5 w-3.5" /> Masukkan ke Playlist
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      )}

      {/* TAB 5: MODULAR AI PROVIDERS */}
      {tab === 'providers' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <Card className="lg:col-span-7">
            <CardHeader>
              <CardTitle>Arsitektur AI Provider Modular</CardTitle>
              <CardDescription>
                Dukungan multi-vendor: Gemini AI Studio (server-managed), Ollama lokal offline, Stable Diffusion WebUI, atau OpenAI-compatible LAN
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {providers.map((p) => (
                <div
                  key={p.id}
                  className="rounded-xl border border-slate-800 bg-[#0B0D14] p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold flex items-center gap-2">
                      {p.name}
                      {p.isDefault && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />}
                    </p>
                    <p className="text-xs text-slate-400 font-mono truncate">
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
                        <Trash2 className="h-4 w-4 text-rose-400" />
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card className="lg:col-span-5">
            <CardHeader>
              <CardTitle>Tambah Provider Lokal / Kustom</CardTitle>
              <CardDescription>Kredensial cloud dikelola aman melalui Secrets server</CardDescription>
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
                  className="w-full h-9 rounded-xl border border-slate-700 bg-[#0E111B] px-3 text-xs"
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

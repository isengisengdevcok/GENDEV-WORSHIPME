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

  // Text/Image to Image (Google Interactions Workflow -> .webp)
  const [imgPrompt, setImgPrompt] = useState(
    'Buat background ibadah bertema kasih Tuhan, nuansa biru gelap, cahaya lembut, cinematic, tanpa tulisan, 16:9'
  );
  const [imgAspect, setImgAspect] = useState('16:9');
  const [imgModel, setImgModel] = useState<'gemini-3.1-flash-lite-image' | 'gemini-nano-banana-2.1'>('gemini-3.1-flash-lite-image');
  const [imgSize, setImgSize] = useState<'1K' | '2K'>('1K');
  const [enhancePrompt, setEnhancePrompt] = useState(true);
  const [sourceImageB64, setSourceImageB64] = useState<string>('');
  const [sourceImageMime, setSourceImageMime] = useState<string>('image/png');
  const [generatedImgUrl, setGeneratedImgUrl] = useState<string | null>(null);
  const [lastImageInteractionId, setLastImageInteractionId] = useState<string | null>(null);
  const [revisionPrompt, setRevisionPrompt] = useState('');
  const [workflowSteps, setWorkflowSteps] = useState<
    Array<{ id: string; name: string; model: string; status: string; detail: string; interactionId?: string }>
  >([]);
  const [imgLoading, setImgLoading] = useState(false);

  // Text/Image to Video (Google Interactions -> .webm)
  const [vidPrompt, setVidPrompt] = useState(
    'Cahaya keemasan bergerak lembut di antara kabut biru tua untuk latar penyembahan gereja, seamless loop, tanpa teks'
  );
  const [vidDuration, setVidDuration] = useState('5s');
  const [vidPreviousInteractionId, setVidPreviousInteractionId] = useState<string | null>(null);
  const [generatedVidUrl, setGeneratedVidUrl] = useState<string | null>(null);
  const [vidLoading, setVidLoading] = useState(false);
  const [geminiConfigured, setGeminiConfigured] = useState<boolean | null>(null);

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
    api.health().then((h) => setGeminiConfigured(h.geminiConfigured)).catch(() => {});
  }, []);

  const handleSourceImagePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSourceImageMime(file.type || 'image/png');
    const reader = new FileReader();
    reader.onload = () => setSourceImageB64(String(reader.result || ''));
    reader.readAsDataURL(file);
  };

  const handleGenerateImage = async (isRevision = false) => {
    setErrorMsg(null);
    setImgLoading(true);
    try {
      const promptToUse = isRevision && revisionPrompt.trim() ? revisionPrompt.trim() : imgPrompt;
      const res = await api.generateAiImage({
        prompt: promptToUse,
        aspectRatio: imgAspect,
        model: imgModel,
        imageSize: imgSize,
        enhancePrompt: isRevision ? false : enhancePrompt,
        previousInteractionId: isRevision && lastImageInteractionId ? lastImageInteractionId : undefined,
        sourceImageBase64: !isRevision && sourceImageB64 ? sourceImageB64 : undefined,
        sourceMimeType: sourceImageMime,
      });
      setGeneratedImgUrl(res.url);
      setLastImageInteractionId(res.interactionId ?? null);
      setWorkflowSteps(res.workflowSteps ?? []);
      if (isRevision) setRevisionPrompt('');
      notify('Gambar background AI (.webp) berhasil dibuat via Google Workflow AI!');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal membuat gambar AI');
    } finally {
      setImgLoading(false);
    }
  };

  const handleGenerateVideo = async (overrideInteractionId?: string) => {
    setErrorMsg(null);
    setVidLoading(true);
    try {
      const chainId = overrideInteractionId ?? vidPreviousInteractionId ?? undefined;
      const res = await api.generateAiVideo({
        prompt: vidPrompt,
        aspectRatio: '16:9',
        duration: vidDuration,
        previousInteractionId: chainId,
        sourceImageBase64: !chainId && sourceImageB64 ? sourceImageB64 : undefined,
        sourceMimeType: sourceImageMime,
      });
      setGeneratedVidUrl(res.url);
      notify('Motion background video AI (.webm) berhasil dibuat dan disimpan ke Media Library!');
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            AI Creative Studio &amp; Worship Assistant
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Google AI Workflow (Interactions API) menghasilkan gambar .WEBP &amp; motion video .WEBM serta perencanaan liturgi berbasis SQLite lokal
          </p>
        </div>
        {geminiConfigured !== null && (
          <span
            className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border ${
              geminiConfigured
                ? 'border-emerald-500/40 bg-emerald-950/30 text-emerald-300'
                : 'border-amber-500/40 bg-amber-950/30 text-amber-300'
            }`}
          >
            {geminiConfigured
              ? 'Server GEMINI_API_KEY Aktif'
              : 'Mode Offline / Atur GEMINI_API_KEY di Secrets atau .env'}
          </span>
        )}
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

      {/* TAB 1: IMAGE GENERATION & EDITING (GOOGLE WORKFLOW AI -> .WEBP) */}
      {tab === 'image' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <Card className="lg:col-span-5">
            <CardHeader>
              <CardTitle>Google Workflow AI — Visual (.WEBP)</CardTitle>
              <CardDescription>
                Pipeline Interactions API: Penyempurnaan Art Direction → Generasi Gambar → Optimasi .WEBP ke Media Library
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-1.5">
                <label className="text-xs text-slate-400">Prompt Background Ibadah</label>
                <Textarea rows={4} value={imgPrompt} onChange={(e) => setImgPrompt(e.target.value)} />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs text-slate-400">Model Google AI</label>
                  <select
                    value={imgModel}
                    onChange={(e) =>
                      setImgModel(e.target.value as 'gemini-3.1-flash-lite-image' | 'gemini-nano-banana-2.1')
                    }
                    className="w-full h-9 rounded-xl border border-slate-700 bg-[#0E111B] px-3 text-xs"
                  >
                    <option value="gemini-3.1-flash-lite-image">Gemini 3.1 Flash Image (Cepat)</option>
                    <option value="gemini-nano-banana-2.1">Nano Banana 2.1 (HD 1K/2K)</option>
                  </select>
                </div>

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
              </div>

              {imgModel === 'gemini-nano-banana-2.1' && (
                <div className="space-y-1">
                  <label className="text-xs text-slate-400">Resolusi Nano Banana 2.1</label>
                  <select
                    value={imgSize}
                    onChange={(e) => setImgSize(e.target.value as '1K' | '2K')}
                    className="w-full h-9 rounded-xl border border-slate-700 bg-[#0E111B] px-3 text-xs"
                  >
                    <option value="1K">1K (Direkomendasikan)</option>
                    <option value="2K">2K (Ultra Tajam)</option>
                  </select>
                </div>
              )}

              <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#0B0D14] px-3 py-2 text-xs">
                <span>Workflow Penyempurnaan Prompt Otomatis</span>
                <input
                  type="checkbox"
                  checked={enhancePrompt}
                  onChange={(e) => setEnhancePrompt(e.target.checked)}
                  className="accent-violet-500 h-4 w-4"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs text-slate-400">Referensi Gambar (Opsional Image-to-Image)</label>
                <input type="file" accept="image/*" onChange={handleSourceImagePick} className="text-xs w-full" />
              </div>

              {sourceImageB64 && (
                <div className="flex items-center justify-between text-xs bg-[#0B0D14] rounded-xl p-2 border border-slate-800">
                  <span className="text-cyan-400">Mode Image-to-Image aktif</span>
                  <button onClick={() => setSourceImageB64('')} className="text-slate-400 hover:text-white">
                    Hapus Referensi
                  </button>
                </div>
              )}

              <Button onClick={() => void handleGenerateImage(false)} disabled={imgLoading} className="w-full" variant="live">
                <Sparkles className="h-4 w-4" />
                {imgLoading ? 'Menjalankan Google Workflow AI (.WEBP)...' : 'Jalankan Google Workflow AI (.WEBP)'}
              </Button>
            </CardContent>
          </Card>

          <Card className="lg:col-span-7">
            <CardHeader>
              <CardTitle>Hasil Visual AI (.WEBP) &amp; Log Workflow</CardTitle>
              <CardDescription>Siap dipakai langsung di Slide Editor, Proyektor &amp; Animasi Video .WEBM</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {generatedImgUrl ? (
                <div className="space-y-3">
                  <div className="aspect-video rounded-xl overflow-hidden border border-slate-800 bg-black relative">
                    <img src={generatedImgUrl} alt="Hasil AI WebP" className="w-full h-full object-cover" />
                    <span className="absolute top-2 right-2 rounded bg-black/75 border border-cyan-500/40 px-2 py-0.5 text-[10px] font-mono text-cyan-300">
                      WEBP
                    </span>
                  </div>

                  {lastImageInteractionId && (
                    <div className="rounded-xl border border-violet-500/30 bg-violet-950/20 p-3 space-y-2">
                      <p className="text-xs font-semibold text-violet-300">
                        Multi-Turn Workflow Lanjutan (Interaction ID: <span className="font-mono">{lastImageInteractionId.slice(0, 14)}…</span>)
                      </p>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <Input
                          value={revisionPrompt}
                          onChange={(e) => setRevisionPrompt(e.target.value)}
                          placeholder='Revisi gambar ini (mis. "tambahkan cahaya emas lembut di tengah")...'
                          className="h-8 text-xs"
                        />
                        <Button
                          size="sm"
                          disabled={imgLoading || !revisionPrompt.trim()}
                          onClick={() => void handleGenerateImage(true)}
                        >
                          Revisi Gambar
                        </Button>
                      </div>
                    </div>
                  )}

                  {workflowSteps.length > 0 && (
                    <div className="rounded-xl border border-slate-800 bg-[#0B0D14] p-3 space-y-1.5 text-xs">
                      <p className="font-semibold text-cyan-400">Tahapan Google Workflow AI:</p>
                      {workflowSteps.map((st) => (
                        <div key={st.id} className="text-[11px] text-slate-300 flex items-start gap-2">
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0 mt-0.5" />
                          <div>
                            <span className="font-semibold text-white">{st.name}</span>{' '}
                            <span className="text-slate-500">({st.model})</span>
                            <p className="text-slate-400 line-clamp-2">{st.detail}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2">
                    <Button variant="outline" onClick={() => setActivePage('media-library')}>
                      Lihat di Media Library
                    </Button>
                    {lastImageInteractionId && (
                      <Button
                        variant="secondary"
                        onClick={() => {
                          setVidPreviousInteractionId(lastImageInteractionId);
                          setTab('video');
                        }}
                      >
                        <Film className="h-3.5 w-3.5" /> Animasikan ke Video .WEBM
                      </Button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="aspect-video rounded-xl border border-dashed border-slate-800 flex items-center justify-center text-xs text-slate-500">
                  Hasil generasi gambar .WEBP akan tampil di sini.
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 2: VIDEO GENERATION (.WEBM) */}
      {tab === 'video' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <Card className="lg:col-span-5">
            <CardHeader>
              <CardTitle>Text-to-Video &amp; Image-to-Video (.WEBM)</CardTitle>
              <CardDescription>Menggunakan Gemini Omni Flash Interactions API → Transcode .WEBM (720p)</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {vidPreviousInteractionId && (
                <div className="flex items-center justify-between text-xs bg-violet-950/30 rounded-xl p-2 border border-violet-500/40">
                  <span className="text-violet-200">
                    Terhubung ke Gambar Workflow ({vidPreviousInteractionId.slice(0, 12)}…)
                  </span>
                  <button
                    onClick={() => setVidPreviousInteractionId(null)}
                    className="text-slate-400 hover:text-white"
                  >
                    Lepas
                  </button>
                </div>
              )}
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
                {vidLoading ? 'Merender & Mengonversi .WEBM (1–3 menit)...' : 'Generate Motion Background (.WEBM)'}
              </Button>
            </CardContent>
          </Card>

          <Card className="lg:col-span-7">
            <CardHeader>
              <CardTitle>Preview Motion Background (.WEBM)</CardTitle>
            </CardHeader>
            <CardContent>
              {generatedVidUrl ? (
                <div className="space-y-2">
                  <video src={generatedVidUrl} controls autoPlay loop className="w-full aspect-video rounded-xl bg-black" />
                  <p className="text-[11px] font-mono text-cyan-400">{generatedVidUrl}</p>
                </div>
              ) : (
                <div className="aspect-video rounded-xl border border-dashed border-slate-800 flex items-center justify-center text-xs text-slate-500">
                  Video latar ibadah .WEBM akan muncul di sini setelah selesai dirender.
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

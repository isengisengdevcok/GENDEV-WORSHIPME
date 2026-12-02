import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  EyeOff,
  Lock,
  MonitorOff,
  Play,
  Plus,
  Save,
  Send,
  Sparkles,
  Trash2,
  Unlock,
} from 'lucide-react';
import { api } from '@/src/services/api';
import { isTauriDesktop, openTauriOutputWindow } from '@/src/services/platform';
import { useWorshipStore } from '@/src/stores/useWorshipStore';
import { SlideCanvas } from '@/src/components/SlideCanvas';
import { computeDynamicLayout, generateSlidesFromLyrics } from '@/src/utils/dynamicLyrics';
import { Button } from '@/src/components/ui/button';
import { Input, Textarea } from '@/src/components/ui/input';
import { Slider, Switch } from '@/src/components/ui/controls';
import type { LongTextPolicy, LyricsDisplayMode, MediaItem, SlideTransition } from '@/src/types';

export function LivePresentationPage() {
  const {
    editorState,
    setEditorState,
    previewState,
    setPreviewState,
    sendEditorToPreview,
    sendPlaylistItemToPreview,
    liveState,
    takePreviewToLive,
    updateLive,
    nextLiveSlide,
    prevLiveSlide,
    playlist,
    setPlaylistAndSync,
    addToPlaylist,
    settings,
    notify,
  } = useWorshipStore();

  const [backgrounds, setBackgrounds] = useState<MediaItem[]>([]);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [autoSaveTimerMsg, setAutoSaveTimerMsg] = useState<string>('');

  useEffect(() => {
    api.getMedia().then((items) => setBackgrounds(items.filter((m) => m.mediaType !== 'audio'))).catch(() => {});
  }, []);

  // Auto-save draft changes in Editor to SQLite if linked to an existing song, WITHOUT touching Live!
  useEffect(() => {
    if (!editorState.isDirty || !editorState.songId) return;
    const timer = window.setTimeout(async () => {
      try {
        await api.updateSong(editorState.songId!, {
          title: editorState.title,
          artist: editorState.artist,
          author: editorState.author,
          category: editorState.category,
          language: editorState.language,
          notes: editorState.operatorNotes,
          rawLyrics: editorState.rawLyrics,
          slides: editorState.slides,
        });
        setEditorState((prev) => ({
          ...prev,
          isDirty: false,
          lastSavedAt: new Date().toISOString(),
        }));
        setAutoSaveTimerMsg('Tersimpan otomatis');
      } catch {
        // Ignore silent autosave error
      }
    }, 1800);
    return () => window.clearTimeout(timer);
  }, [editorState, setEditorState]);

  const rebuildEditorSlides = (
    rawLyrics: string,
    mode: LyricsDisplayMode,
    policy: LongTextPolicy,
    bgUrl: string,
    bgType: 'image' | 'video' | 'color'
  ) => {
    return generateSlidesFromLyrics(rawLyrics, mode, policy, bgUrl, bgType);
  };

  const handleLyricsChange = (nextRaw: string) => {
    setEditorState((prev) => {
      const nextSlides = rebuildEditorSlides(
        nextRaw,
        prev.typography.displayMode,
        prev.typography.longTextPolicy,
        prev.backgroundUrl,
        prev.backgroundType
      );
      return {
        ...prev,
        rawLyrics: nextRaw,
        slides: nextSlides,
        selectedSlideIndex: Math.min(prev.selectedSlideIndex, Math.max(0, nextSlides.length - 1)),
        isDirty: true,
      };
    });
  };

  const handleDisplayModeChange = (mode: LyricsDisplayMode) => {
    setEditorState((prev) => {
      const nextTypography = { ...prev.typography, displayMode: mode };
      const nextSlides = rebuildEditorSlides(
        prev.rawLyrics,
        mode,
        prev.typography.longTextPolicy,
        prev.backgroundUrl,
        prev.backgroundType
      );
      return {
        ...prev,
        typography: nextTypography,
        slides: nextSlides,
        selectedSlideIndex: 0,
        isDirty: true,
      };
    });
  };

  const handleSaveEditorSong = async () => {
    try {
      if (editorState.songId) {
        await api.updateSong(editorState.songId, {
          title: editorState.title,
          artist: editorState.artist,
          category: editorState.category,
          language: editorState.language,
          notes: editorState.operatorNotes,
          rawLyrics: editorState.rawLyrics,
          slides: editorState.slides,
        });
        notify(`Lagu "${editorState.title}" diperbarui di SQLite.`);
      } else {
        const created = await api.createSong({
          title: editorState.title,
          artist: editorState.artist,
          category: editorState.category,
          language: editorState.language,
          notes: editorState.operatorNotes,
          rawLyrics: editorState.rawLyrics,
          slides: editorState.slides,
        });
        setEditorState((prev) => ({ ...prev, songId: created.id, isDirty: false }));
        notify(`Lagu baru "${editorState.title}" disimpan ke Lyrics Library.`);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menyimpan lagu');
    }
  };

  const handleAddEditorToPlaylist = async () => {
    await addToPlaylist({
      id: `pl-${Date.now()}`,
      type: 'song',
      sourceId: editorState.songId ?? undefined,
      title: editorState.title || 'Lagu Tanpa Judul',
      subtitle: editorState.artist,
      slides: editorState.slides,
      backgroundUrl: editorState.backgroundUrl,
      backgroundType: editorState.backgroundType,
      operatorNotes: editorState.operatorNotes,
    });
  };

  const handleSplitLongSlide = (slideIdx: number) => {
    const slide = editorState.slides[slideIdx];
    if (!slide) return;
    const words = slide.text.split(/\s+/);
    if (words.length < 4) return;
    const half = Math.ceil(words.length / 2);
    const partA = words.slice(0, half).join(' ');
    const partB = words.slice(half).join(' ');
    const updatedSlides = [...editorState.slides];
    updatedSlides.splice(
      slideIdx,
      1,
      { ...slide, id: `${slide.id}-a`, text: partA, lines: [partA], label: `${slide.label} (A)` },
      { ...slide, id: `${slide.id}-b`, text: partB, lines: [partB], label: `${slide.label} (B)` }
    );
    setEditorState((prev) => ({ ...prev, slides: updatedSlides, isDirty: true }));
    notify('Slide panjang berhasil dipecah menjadi 2 slide.');
  };

  const movePlaylistItem = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= playlist.length) return;
    const copy = [...playlist];
    const [moved] = copy.splice(fromIdx, 1);
    copy.splice(toIdx, 0, moved);
    void setPlaylistAndSync(copy);
  };

  const previewSlide = previewState.item?.slides?.[previewState.slideIndex] ?? null;
  const previewNextSlide = previewState.item?.slides?.[previewState.slideIndex + 1] ?? null;
  const liveSlide = liveState.item?.slides?.[liveState.slideIndex] ?? null;
  const selectedEditorSlide = editorState.slides[editorState.selectedSlideIndex] ?? null;

  const selectedEditorLayout = selectedEditorSlide
    ? computeDynamicLayout(selectedEditorSlide.text, editorState.typography, 1920, 1080)
    : null;

  return (
    <div className="space-y-4">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Live Presentation — Triple View Engine
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Editor terisolasi dari Proyektor · Perubahan baru tayang setelah menekan TAKE / SEND TO LIVE
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href="/?view=projector"
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => {
              if (isTauriDesktop()) {
                e.preventDefault();
                void openTauriOutputWindow('projector', settings.display.projectorMonitorId || 'display-2');
              }
            }}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            Proyektor <ExternalLink className="h-3.5 w-3.5" />
          </a>

          <Button
            size="sm"
            variant={liveState.isLiveLocked ? 'destructive' : 'outline'}
            onClick={() => void updateLive({ isLiveLocked: !liveState.isLiveLocked })}
          >
            {liveState.isLiveLocked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
            {liveState.isLiveLocked ? 'Live Terkunci' : 'Live Lock'}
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
            variant={liveState.isClearScreen ? 'cyan' : 'secondary'}
            onClick={() => void updateLive({ isClearScreen: !liveState.isClearScreen })}
          >
            <EyeOff className="h-3.5 w-3.5" /> Clear (C)
          </Button>

          <Button
            size="sm"
            variant={liveState.isEmergencyScreen ? 'destructive' : 'outline'}
            onClick={() => void updateLive({ isEmergencyScreen: !liveState.isEmergencyScreen })}
          >
            <AlertTriangle className="h-3.5 w-3.5" /> Emergency
          </Button>

          <Button size="sm" variant="live" onClick={() => void takePreviewToLive()}>
            <Send className="h-3.5 w-3.5" /> TAKE / SEND TO LIVE
          </Button>
        </div>
      </div>

      {/* Main 4-Zone Triple View Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* LEFT: Playlist Queue (Col 3) */}
        <div className="xl:col-span-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121521] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold">Presentation Playlist</h2>
            <Button size="sm" variant="ghost" onClick={handleAddEditorToPlaylist}>
              <Plus className="h-3.5 w-3.5" /> Dari Editor
            </Button>
          </div>

          <div className="space-y-1.5 max-h-[580px] overflow-y-auto pr-1">
            {playlist.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">
                Playlist kosong. Tambahkan lagu, ayat, atau media.
              </p>
            ) : (
              playlist.map((item, idx) => {
                const isPreview = previewState.item?.id === item.id;
                const isLive = liveState.item?.id === item.id;
                return (
                  <div
                    key={item.id}
                    draggable
                    onDragStart={() => setDragIndex(idx)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (dragIndex !== null && dragIndex !== idx) {
                        movePlaylistItem(dragIndex, idx);
                      }
                      setDragIndex(null);
                    }}
                    className={`rounded-xl border p-2.5 transition-colors cursor-pointer ${
                      isLive
                        ? 'border-blue-500/70 bg-blue-950/20'
                        : isPreview
                        ? 'border-violet-500/70 bg-violet-950/20'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0D14]'
                    }`}
                    onClick={() => sendPlaylistItemToPreview(item, 0)}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold truncate">{item.title}</p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {item.type} · {item.slides.length} slide
                          {isLive ? ' · LIVE' : isPreview ? ' · PREVIEW' : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          title="Naikkan"
                          onClick={(e) => {
                            e.stopPropagation();
                            movePlaylistItem(idx, idx - 1);
                          }}
                          className="p-1 text-slate-400 hover:text-white"
                        >
                          <ArrowUp className="h-3 w-3" />
                        </button>
                        <button
                          title="Turunkan"
                          onClick={(e) => {
                            e.stopPropagation();
                            movePlaylistItem(idx, idx + 1);
                          }}
                          className="p-1 text-slate-400 hover:text-white"
                        >
                          <ArrowDown className="h-3 w-3" />
                        </button>
                        <button
                          title="Hapus dari playlist"
                          onClick={(e) => {
                            e.stopPropagation();
                            void setPlaylistAndSync(playlist.filter((p) => p.id !== item.id));
                          }}
                          className="p-1 text-slate-400 hover:text-rose-400"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* CENTER: A. LYRICS & SLIDE EDITOR (Col 5) */}
        <div className="xl:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121521] p-4 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-semibold">A. Lyrics &amp; Dynamic Slide Editor</h2>
              <p className="text-[11px] text-slate-500">
                {autoSaveTimerMsg || (editorState.isDirty ? 'Perubahan belum disimpan' : 'State terpisah dari Live')}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <Button size="sm" variant="outline" onClick={sendEditorToPreview}>
                <Play className="h-3.5 w-3.5" /> Kirim ke Preview
              </Button>
              <Button size="sm" variant="default" onClick={() => void handleSaveEditorSong()}>
                <Save className="h-3.5 w-3.5" /> Simpan
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <Input
              value={editorState.title}
              onChange={(e) => setEditorState((p) => ({ ...p, title: e.target.value, isDirty: true }))}
              placeholder="Judul Lagu / Slide"
            />
            <Input
              value={editorState.artist}
              onChange={(e) => setEditorState((p) => ({ ...p, artist: e.target.value, isDirty: true }))}
              placeholder="Penyanyi / Penulis"
            />
          </div>

          {/* Dynamic Display Mode Selector (Default: SINGLE LINE) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Mode Tampilan Lirik Dinamis</span>
              <span className="font-mono">{editorState.slides.length} slide dihasilkan</span>
            </div>
            <div className="grid grid-cols-4 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-[#0B0D14]">
              {(
                [
                  ['single_line', 'Single Line'],
                  ['double_line', 'Double Line'],
                  ['paragraph', 'Paragraph'],
                  ['progressive', 'Progressive'],
                ] as const
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  onClick={() => handleDisplayModeChange(mode)}
                  className={`py-1.5 px-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                    editorState.typography.displayMode === mode
                      ? 'bg-violet-600 text-white'
                      : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Warning if long text hits minimum font */}
          {selectedEditorLayout?.suggestSplit && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-500/40 bg-amber-950/30 px-3 py-2 text-xs text-amber-200">
              <span>Teks slide ini terlalu panjang untuk satu baris besar.</span>
              <Button size="sm" variant="secondary" onClick={() => handleSplitLongSlide(editorState.selectedSlideIndex)}>
                Pecah Slide
              </Button>
            </div>
          )}

          {/* Raw Lyrics Textarea */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-400">
              Teks Lirik (Gunakan [Bait 1], [Chorus], [Bridge], [Outro])
            </label>
            <Textarea
              rows={7}
              value={editorState.rawLyrics}
              onChange={(e) => handleLyricsChange(e.target.value)}
              className="font-sans text-sm leading-relaxed"
            />
          </div>

          {/* Slide Strip */}
          <div className="space-y-1.5">
            <span className="text-xs font-medium text-slate-400">Slide Terbentuk (Klik untuk edit di Preview)</span>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {editorState.slides.map((sl, i) => (
                <button
                  key={sl.id}
                  onClick={() => {
                    setEditorState((p) => ({ ...p, selectedSlideIndex: i }));
                    setPreviewState((prev) => ({
                      ...prev,
                      item: {
                        id: editorState.songId ? `ed-${editorState.songId}` : 'ed-draft',
                        type: 'song',
                        title: editorState.title,
                        subtitle: editorState.artist,
                        slides: editorState.slides,
                        backgroundUrl: editorState.backgroundUrl,
                        backgroundType: editorState.backgroundType,
                        operatorNotes: editorState.operatorNotes,
                      },
                      slideIndex: i,
                      typography: { ...editorState.typography },
                    }));
                  }}
                  className={`min-w-[140px] max-w-[160px] text-left rounded-xl border p-2.5 shrink-0 transition-colors ${
                    editorState.selectedSlideIndex === i
                      ? 'border-violet-500 bg-violet-600/15'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0D14]'
                  }`}
                >
                  <p className="text-[11px] font-medium text-cyan-400 truncate">{sl.label}</p>
                  <p className="text-xs text-slate-200 line-clamp-2 mt-0.5">{sl.text}</p>
                </button>
              ))}
            </div>
          </div>

          {/* Typography & Background Controls */}
          <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="space-y-1">
              <label className="text-xs text-slate-400">Font Presentasi</label>
              <select
                value={editorState.typography.fontFamily}
                onChange={(e) =>
                  setEditorState((p) => ({
                    ...p,
                    typography: { ...p.typography, fontFamily: e.target.value },
                    isDirty: true,
                  }))
                }
                className="w-full h-9 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0E111B] px-2.5 text-xs"
              >
                <option value="Plus Jakarta Sans">Plus Jakarta Sans</option>
                <option value="DM Sans">DM Sans</option>
                <option value="Outfit">Outfit</option>
                <option value="Georgia">Georgia Serif</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs text-slate-400">Transisi Slide</label>
              <select
                value={editorState.typography.transition}
                onChange={(e) =>
                  setEditorState((p) => ({
                    ...p,
                    typography: { ...p.typography, transition: e.target.value as SlideTransition },
                  }))
                }
                className="w-full h-9 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0E111B] px-2.5 text-xs"
              >
                <option value="fade">Smooth Fade</option>
                <option value="slide">Slide</option>
                <option value="zoom">Zoom</option>
                <option value="none">Instant (Tanpa Transisi)</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs text-slate-400">Perataan Teks</label>
              <div className="flex gap-1">
                {(['left', 'center', 'right'] as const).map((al) => (
                  <button
                    key={al}
                    onClick={() =>
                      setEditorState((p) => ({
                        ...p,
                        typography: { ...p.typography, textAlign: al },
                      }))
                    }
                    className={`flex-1 h-8 rounded-lg text-xs border ${
                      editorState.typography.textAlign === al
                        ? 'bg-violet-600 border-violet-500 text-white'
                        : 'border-slate-700 text-slate-400'
                    }`}
                  >
                    {al === 'left' ? 'Kiri' : al === 'center' ? 'Tengah' : 'Kanan'}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs text-slate-400">Posisi Vertikal</label>
              <div className="flex gap-1">
                {(['top', 'middle', 'bottom'] as const).map((va) => (
                  <button
                    key={va}
                    onClick={() =>
                      setEditorState((p) => ({
                        ...p,
                        typography: { ...p.typography, verticalAlign: va },
                      }))
                    }
                    className={`flex-1 h-8 rounded-lg text-xs border ${
                      editorState.typography.verticalAlign === va
                        ? 'bg-blue-600 border-blue-500 text-white'
                        : 'border-slate-700 text-slate-400'
                    }`}
                  >
                    {va === 'top' ? 'Atas' : va === 'middle' ? 'Tengah' : 'Bawah'}
                  </button>
                ))}
              </div>
            </div>

            <div className="col-span-2 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Ukuran Maksimum Otomatis</span>
                <span className="font-mono">{editorState.typography.maxFontSize}px</span>
              </div>
              <Slider
                value={[editorState.typography.maxFontSize]}
                min={48}
                max={140}
                step={2}
                onValueChange={(v) =>
                  setEditorState((p) => ({
                    ...p,
                    typography: { ...p.typography, maxFontSize: v[0] ?? 108 },
                  }))
                }
              />
            </div>

            <div className="col-span-2 flex flex-wrap items-center gap-5 text-xs">
              <label className="flex items-center gap-2 cursor-pointer">
                <Switch
                  checked={editorState.typography.textShadow}
                  onCheckedChange={(v) =>
                    setEditorState((p) => ({ ...p, typography: { ...p.typography, textShadow: v } }))
                  }
                />
                Shadow
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <Switch
                  checked={editorState.typography.textOutline}
                  onCheckedChange={(v) =>
                    setEditorState((p) => ({ ...p, typography: { ...p.typography, textOutline: v } }))
                  }
                />
                Outline
              </label>
              <label className="flex items-center gap-2">
                Warna Teks
                <input
                  type="color"
                  value={editorState.typography.textColor}
                  onChange={(e) =>
                    setEditorState((p) => ({
                      ...p,
                      typography: { ...p.typography, textColor: e.target.value },
                    }))
                  }
                  className="h-6 w-8 rounded bg-transparent cursor-pointer"
                />
              </label>
            </div>

            {/* Background Thumbnail Strip */}
            <div className="col-span-2 space-y-1.5">
              <label className="text-xs text-slate-400">Pilih Latar Presentasi</label>
              <div className="flex gap-2 overflow-x-auto pb-1">
                {backgrounds.map((bg) => (
                  <button
                    key={bg.id}
                    onClick={() =>
                      setEditorState((p) => ({
                        ...p,
                        backgroundUrl: bg.url,
                        backgroundType: bg.mediaType === 'video' ? 'video' : 'image',
                        slides: p.slides.map((sl) => ({
                          ...sl,
                          backgroundUrl: bg.url,
                          backgroundType: bg.mediaType === 'video' ? 'video' : 'image',
                        })),
                      }))
                    }
                    className={`w-20 aspect-video rounded-lg overflow-hidden border-2 shrink-0 ${
                      editorState.backgroundUrl === bg.url ? 'border-cyan-400' : 'border-transparent opacity-75 hover:opacity-100'
                    }`}
                  >
                    {bg.mediaType === 'video' ? (
                      <div className="w-full h-full bg-slate-800 flex items-center justify-center text-[10px]">VIDEO</div>
                    ) : (
                      <img src={bg.url} alt={bg.title} className="w-full h-full object-cover" />
                    )}
                  </button>
                ))}
              </div>
            </div>

            <div className="col-span-2">
              <Input
                value={editorState.operatorNotes}
                onChange={(e) => setEditorState((p) => ({ ...p, operatorNotes: e.target.value, isDirty: true }))}
                placeholder="Catatan operator / stage cue (hanya tampil di Operator & Stage Display)..."
              />
            </div>
          </div>
        </div>

        {/* RIGHT: B. PREVIEW & C. LIVE DISPLAY (Col 4) */}
        <div className="xl:col-span-4 space-y-4">
          {/* B. PREVIEW */}
          <div className="rounded-2xl border border-violet-500/30 bg-white dark:bg-[#121521] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-sm font-semibold text-violet-400">B. PREVIEW (Pra-Tayang)</h2>
                <p className="text-[11px] text-slate-500 truncate max-w-[210px]">
                  {previewState.item?.title || 'Kosong'} · Slide {previewState.item ? previewState.slideIndex + 1 : 0}/
                  {previewState.item?.slides?.length ?? 0}
                </p>
              </div>
              <Button size="sm" variant="live" onClick={() => void takePreviewToLive()}>
                <Send className="h-3.5 w-3.5" /> TAKE LIVE
              </Button>
            </div>

            <div className="aspect-video rounded-xl overflow-hidden border border-slate-800 bg-black">
              <SlideCanvas
                slide={previewSlide}
                fallbackBackgroundUrl={previewState.item?.backgroundUrl}
                fallbackBackgroundType={previewState.item?.backgroundType}
                typography={previewState.typography}
                scale={0.22}
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setPreviewState((p) => ({ ...p, slideIndex: Math.max(0, p.slideIndex - 1) }))
                  }
                >
                  <ChevronLeft className="h-4 w-4" /> Prev
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setPreviewState((p) => ({
                      ...p,
                      slideIndex: Math.min(Math.max(0, (p.item?.slides?.length ?? 1) - 1), p.slideIndex + 1),
                    }))
                  }
                >
                  Next <ChevronRight className="h-4 w-4" />
                </Button>
              </div>

              <span className="text-[11px] text-slate-400 truncate max-w-[160px]">
                Berikutnya: {previewNextSlide?.text || 'Akhir'}
              </span>
            </div>
          </div>

          {/* C. LIVE DISPLAY */}
          <div className="rounded-2xl border border-blue-500/40 bg-white dark:bg-[#121521] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-sm font-semibold text-cyan-400">C. LIVE DISPLAY (Proyektor Jemaat)</h2>
                <p className="text-[11px] text-slate-500 truncate max-w-[230px]">
                  {liveState.item?.title || 'Belum tayang'} · Slide {liveState.item ? liveState.slideIndex + 1 : 0}/
                  {liveState.item?.slides?.length ?? 0}
                </p>
              </div>
              {liveState.isLiveLocked && (
                <span className="text-[11px] font-medium text-amber-400 flex items-center gap-1">
                  <Lock className="h-3 w-3" /> Terkunci
                </span>
              )}
            </div>

            <div className="aspect-video rounded-xl overflow-hidden border border-slate-800 bg-black">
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
                scale={0.22}
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Button size="sm" variant="secondary" onClick={() => void prevLiveSlide()}>
                  <ChevronLeft className="h-4 w-4" /> Prev Live
                </Button>
                <Button size="sm" variant="live" onClick={() => void nextLiveSlide()}>
                  Next Live <ChevronRight className="h-4 w-4" />
                </Button>
              </div>

              <span className="text-[11px] font-mono text-slate-400">
                Shortcut: ← / → / B / C / L
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

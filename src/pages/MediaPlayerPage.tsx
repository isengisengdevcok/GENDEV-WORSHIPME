import React, { useEffect, useRef, useState } from 'react';
import {
  FileAudio,
  Film,
  Maximize2,
  Pause,
  Play,
  Plus,
  Repeat,
  Send,
  Shuffle,
  Square,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { api } from '@/src/services/api';
import { useWorshipStore } from '@/src/stores/useWorshipStore';
import { formatDuration } from '@/src/lib/utils';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/src/components/ui/card';
import { Slider } from '@/src/components/ui/controls';
import type { MediaItem } from '@/src/types';

export function MediaPlayerPage() {
  const { settings, updateLive, notify } = useWorshipStore();
  const [libraryItems, setLibraryItems] = useState<MediaItem[]>([]);
  const [queue, setQueue] = useState<MediaItem[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [repeat, setRepeat] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [fadeDurationSec, setFadeDurationSec] = useState(settings.media.fadeDurationSec || 3);
  const [isFadingOut, setIsFadingOut] = useState(false);

  const mediaRef = useRef<HTMLVideoElement | null>(null);
  const fadeRafRef = useRef<number | null>(null);
  const autoFadedForTrackRef = useRef<string | null>(null);

  useEffect(() => {
    api.getMedia().then((all) => {
      const av = all.filter((m) => m.mediaType === 'video' || m.mediaType === 'audio');
      setLibraryItems(av);
      if (av.length > 0 && queue.length === 0) setQueue(av);
    }).catch(() => {});
  }, [queue.length]);

  const activeTrack = queue[currentIdx] ?? null;

  useEffect(() => {
    if (mediaRef.current) {
      mediaRef.current.volume = volume;
    }
  }, [volume]);

  const cancelFade = () => {
    if (fadeRafRef.current) {
      cancelAnimationFrame(fadeRafRef.current);
      fadeRafRef.current = null;
    }
    setIsFadingOut(false);
  };

  /**
   * Smooth Fade Out Audio without cutting video playback abruptly.
   * Video keeps playing smoothly until the end while audio ramps cleanly to 0.
   */
  const triggerAudioFadeOut = (stopAtEnd = false) => {
    const el = mediaRef.current;
    if (!el || isFadingOut) return;
    cancelFade();
    setIsFadingOut(true);

    const startVol = el.volume;
    const durationMs = Math.max(500, fadeDurationSec * 1000);
    const startTs = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTs;
      const progress = Math.min(1, elapsed / durationMs);
      // Smooth ease-out curve
      const nextVol = Math.max(0, startVol * (1 - progress * progress));
      el.volume = nextVol;
      setVolume(nextVol);

      if (progress < 1) {
        fadeRafRef.current = requestAnimationFrame(step);
      } else {
        setIsFadingOut(false);
        if (stopAtEnd) {
          el.pause();
          setIsPlaying(false);
        }
      }
    };

    fadeRafRef.current = requestAnimationFrame(step);
    notify(`Fade Out Audio berjalan (${fadeDurationSec} detik) — video tetap berjalan mulus.`);
  };

  const handlePlayPause = async () => {
    const el = mediaRef.current;
    if (!el || !activeTrack) return;
    if (el.paused) {
      await el.play().catch(() => {});
      setIsPlaying(true);
    } else {
      el.pause();
      setIsPlaying(false);
    }
  };

  const handleStop = () => {
    cancelFade();
    const el = mediaRef.current;
    if (!el) return;
    el.pause();
    el.currentTime = 0;
    setCurrentTime(0);
    setIsPlaying(false);
  };

  const handleLocalFileDrop = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const objectUrl = URL.createObjectURL(file);
    const item: MediaItem = {
      id: `local-${Date.now()}`,
      title: file.name,
      category: file.type.startsWith('audio') ? 'Audio' : 'Videos',
      mediaType: file.type.startsWith('audio') ? 'audio' : 'video',
      filePath: file.name,
      url: objectUrl,
      mimeType: file.type || 'video/mp4',
      fileSize: file.size,
      durationSec: 0,
      thumbnailUrl: '',
      isFavorite: false,
      folder: 'Antrean Lokal',
      metadata: {},
      createdAt: new Date().toISOString(),
    };
    setQueue((prev) => [...prev, item]);
    setCurrentIdx(queue.length);
    autoFadedForTrackRef.current = null;
    notify(`Ditambahkan ke pemutar: ${file.name}`);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Integrated Media Player
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Pemutar Video &amp; Audio terintegrasi dengan Fade Out Audio halus, kontrol terpisah, dan output proyektor
          </p>
        </div>

        <label className="inline-flex items-center gap-2 h-9 px-4 rounded-xl bg-violet-600 text-white text-sm font-medium cursor-pointer hover:bg-violet-500">
          <Plus className="h-4 w-4" /> Muat Video / Audio (MP4, WebM, MOV, MKV, MP3, WAV, FLAC)
          <input type="file" accept="video/*,audio/*,.mkv,.flac" onChange={handleLocalFileDrop} className="hidden" />
        </label>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Player Stage + Controls */}
        <Card className="lg:col-span-8">
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>{activeTrack ? activeTrack.title : 'Belum Ada Media Dipilih'}</CardTitle>
              <CardDescription>
                {activeTrack ? `${activeTrack.mediaType.toUpperCase()} · ${activeTrack.mimeType}` : 'Muat file video/audio lokal atau pilih dari playlist'}
              </CardDescription>
            </div>
            {activeTrack && activeTrack.mediaType === 'video' && (
              <Button
                size="sm"
                variant="live"
                onClick={() =>
                  void updateLive({
                    activeMediaUrl: activeTrack.url,
                    activeMediaType: 'video',
                    mediaIsPlaying: true,
                    isBlackScreen: false,
                    isClearScreen: true,
                  })
                }
              >
                <Send className="h-3.5 w-3.5" /> Kirim Video ke Proyektor
              </Button>
            )}
          </CardHeader>

          <CardContent className="space-y-4">
            <div className="aspect-video rounded-xl bg-black border border-slate-800 overflow-hidden relative flex items-center justify-center">
              {activeTrack ? (
                <video
                  ref={mediaRef}
                  key={activeTrack.url}
                  src={activeTrack.url}
                  loop={repeat}
                  onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
                  onTimeUpdate={(e) => {
                    const t = e.currentTarget.currentTime;
                    const dur = e.currentTarget.duration || 0;
                    setCurrentTime(t);
                    const autoFadeSec = settings.media.autoFadeNearEndSec;
                    if (
                      autoFadeSec > 0 &&
                      dur > autoFadeSec + 2 &&
                      dur - t <= autoFadeSec &&
                      autoFadedForTrackRef.current !== activeTrack.id
                    ) {
                      autoFadedForTrackRef.current = activeTrack.id;
                      triggerAudioFadeOut(false);
                    }
                  }}
                  onEnded={() => {
                    setIsPlaying(false);
                    if (queue.length > 1) {
                      const next = shuffle ? Math.floor(Math.random() * queue.length) : (currentIdx + 1) % queue.length;
                      setCurrentIdx(next);
                    }
                  }}
                  className={`w-full h-full object-contain ${activeTrack.mediaType === 'audio' ? 'hidden' : ''}`}
                />
              ) : null}

              {(!activeTrack || activeTrack.mediaType === 'audio') && (
                <div className="text-center space-y-2 p-6">
                  {activeTrack ? (
                    <>
                      <FileAudio className="h-12 w-12 text-cyan-400 mx-auto" />
                      <p className="font-display font-semibold text-white">{activeTrack.title}</p>
                      <p className="text-xs text-slate-400">Mode Pemutar Audio Aktif</p>
                    </>
                  ) : (
                    <>
                      <Film className="h-10 w-10 text-slate-600 mx-auto" />
                      <p className="text-xs text-slate-400">
                        Klik tombol &quot;Muat Video / Audio&quot; di atas untuk memutar MP4, WebM, MP3, WAV, atau FLAC
                      </p>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Seek bar */}
            <div className="space-y-1.5">
              <Slider
                value={[currentTime]}
                max={Math.max(1, duration)}
                step={0.5}
                onValueChange={(v) => {
                  const val = v[0] ?? 0;
                  setCurrentTime(val);
                  if (mediaRef.current) mediaRef.current.currentTime = val;
                }}
              />
              <div className="flex justify-between text-xs font-mono text-slate-400">
                <span>{formatDuration(currentTime)}</span>
                <span>{formatDuration(duration)}</span>
              </div>
            </div>

            {/* Transport + Fade Out Audio Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-2">
                <Button variant="live" onClick={() => void handlePlayPause()} disabled={!activeTrack}>
                  {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                  {isPlaying ? 'Pause' : 'Play'}
                </Button>
                <Button variant="outline" onClick={handleStop} disabled={!activeTrack}>
                  <Square className="h-4 w-4" /> Stop
                </Button>
                <Button
                  size="icon"
                  variant={repeat ? 'default' : 'outline'}
                  onClick={() => setRepeat(!repeat)}
                  title="Repeat"
                >
                  <Repeat className="h-4 w-4" />
                </Button>
                <Button
                  size="icon"
                  variant={shuffle ? 'default' : 'outline'}
                  onClick={() => setShuffle(!shuffle)}
                  title="Shuffle"
                >
                  <Shuffle className="h-4 w-4" />
                </Button>
                <Button
                  size="icon"
                  variant="outline"
                  onClick={() => mediaRef.current?.requestFullscreen?.()}
                  title="Fullscreen"
                >
                  <Maximize2 className="h-4 w-4" />
                </Button>
              </div>

              <div className="flex items-center gap-3">
                <div className="flex items-center gap-2 w-32">
                  <button
                    onClick={() => setVolume(volume > 0 ? 0 : 1)}
                    className="text-slate-400 hover:text-white"
                  >
                    {volume === 0 ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                  </button>
                  <Slider
                    value={[Math.round(volume * 100)]}
                    max={100}
                    step={2}
                    onValueChange={(v) => {
                      cancelFade();
                      setVolume((v[0] ?? 100) / 100);
                    }}
                  />
                </div>

                <Button
                  variant="cyan"
                  onClick={() => triggerAudioFadeOut(false)}
                  disabled={!activeTrack || isFadingOut}
                >
                  {isFadingOut ? 'Fading Out...' : `Fade Out Audio (${fadeDurationSec}s)`}
                </Button>
              </div>
            </div>

            {/* Fade Duration Config */}
            <div className="rounded-xl bg-[#0B0D14] border border-slate-800 p-3 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="text-xs text-slate-400">Durasi Fade Out:</span>
                <select
                  value={fadeDurationSec}
                  onChange={(e) => setFadeDurationSec(Number(e.target.value))}
                  className="h-8 rounded-lg border border-slate-700 bg-[#121521] px-2.5 text-xs"
                >
                  <option value={1}>1 detik</option>
                  <option value={2}>2 detik</option>
                  <option value={3}>3 detik</option>
                  <option value={5}>5 detik</option>
                  <option value={8}>8 detik</option>
                </select>
              </div>
              <p className="text-[11px] text-slate-400">
                Kompatibilitas Codec Windows: MP4 (H.264/AAC), WebM (VP9/Opus), MP3, WAV, FLAC didukung langsung. MKV/HEVC disarankan dikonversi atau menggunakan WebView2 Media Extension Windows.
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Playlist Queue */}
        <Card className="lg:col-span-4">
          <CardHeader>
            <CardTitle>Playlist Pemutar ({queue.length})</CardTitle>
            <CardDescription>Klik item untuk memutar atau tambahkan dari Media Library</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 max-h-[520px] overflow-y-auto">
            {queue.length === 0 ? (
              <p className="text-xs text-slate-500 py-8 text-center">
                Belum ada video/audio di antrean. Muat file dari komputer di tombol atas.
              </p>
            ) : (
              queue.map((item, i) => (
                <div
                  key={item.id}
                  onClick={() => {
                    cancelFade();
                    autoFadedForTrackRef.current = null;
                    setVolume(1);
                    setCurrentIdx(i);
                  }}
                  className={`p-3 rounded-xl border cursor-pointer flex items-center justify-between gap-2 ${
                    currentIdx === i
                      ? 'border-cyan-500 bg-cyan-950/20'
                      : 'border-slate-800 bg-[#0B0D14] hover:border-slate-700'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold truncate">{item.title}</p>
                    <p className="text-[11px] text-slate-400">{item.mediaType.toUpperCase()}</p>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setQueue(queue.filter((_, idx) => idx !== i));
                    }}
                    className="p-1 text-slate-400 hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

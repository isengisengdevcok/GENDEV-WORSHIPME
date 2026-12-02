import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  CalendarDays,
  ExternalLink,
  Film,
  Mic,
  MonitorPlay,
  Music2,
  Play,
  Send,
  Smartphone,
  Sparkles,
  Tv2,
} from 'lucide-react';
import { api } from '@/src/services/api';
import { useWorshipStore } from '@/src/stores/useWorshipStore';
import { SlideCanvas } from '@/src/components/SlideCanvas';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/src/components/ui/card';
import { openTauriOutputWindow } from '@/src/services/platform';
import type { WorshipService } from '@/src/types';

export function DashboardPage() {
  const { setActivePage, liveState, previewState, playlist, settings, takePreviewToLive, notify } =
    useWorshipStore();
  const [counts, setCounts] = useState({ songCount: 0, verseCount: 0, mediaCount: 0, serviceCount: 0 });
  const [services, setServices] = useState<WorshipService[]>([]);

  useEffect(() => {
    api.health().then((h) => setCounts(h.counts)).catch(() => {});
    api.getServices().then((s) => setServices(s.filter((item) => !item.isTemplate).slice(0, 3))).catch(() => {});
  }, []);

  const currentLiveSlide = liveState.item?.slides?.[liveState.slideIndex] ?? null;
  const currentPreviewSlide = previewState.item?.slides?.[previewState.slideIndex] ?? null;

  return (
    <div className="space-y-6">
      {/* Hero Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl md:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Selamat Datang di GENDEV WORSHIPME
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            {settings.general.churchName} · Mode Offline-First Siap Ibadah · Triple-View Presentation Engine
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <a
            href="/?view=projector"
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => {
              if (typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window) {
                e.preventDefault();
                void openTauriOutputWindow('projector', settings.display.projectorMonitorId);
              }
            }}
            className="inline-flex items-center gap-2 h-9 px-4 rounded-xl text-sm font-medium bg-gradient-to-r from-violet-600 to-blue-600 text-white hover:from-violet-500 hover:to-blue-500 whitespace-nowrap shrink-0"
          >
            <MonitorPlay className="h-4 w-4" /> Buka Layar Proyektor
            <ExternalLink className="h-3.5 w-3.5 opacity-80" />
          </a>

          <a
            href="/?view=stage"
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => {
              if (typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window) {
                e.preventDefault();
                void openTauriOutputWindow('stage', settings.display.stageMonitorId);
              }
            }}
            className="inline-flex items-center gap-2 h-9 px-4 rounded-xl text-sm font-medium border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Tv2 className="h-4 w-4 text-cyan-400" /> Buka Stage Display
          </a>
        </div>
      </div>

      {/* Quantitative Overview Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          onClick={() => setActivePage('lyrics')}
          className="text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121521] p-4 hover:border-violet-500/50 transition-colors"
        >
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Koleksi Lagu Ibadah</span>
            <Music2 className="h-4 w-4 text-violet-400" />
          </div>
          <p className="font-mono text-2xl font-bold mt-2 tabular-nums text-slate-900 dark:text-white">
            {counts.songCount}
          </p>
          <p className="text-xs text-slate-500 mt-1">Database FTS5 lokal siap offline</p>
        </button>

        <button
          onClick={() => setActivePage('bible')}
          className="text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121521] p-4 hover:border-blue-500/50 transition-colors"
        >
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Ayat Alkitab Lokal</span>
            <BookOpen className="h-4 w-4 text-blue-400" />
          </div>
          <p className="font-mono text-2xl font-bold mt-2 tabular-nums text-slate-900 dark:text-white">
            {counts.verseCount}
          </p>
          <p className="text-xs text-slate-500 mt-1">Multiversi &amp; Pencarian Suara</p>
        </button>

        <button
          onClick={() => setActivePage('media-library')}
          className="text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121521] p-4 hover:border-cyan-500/50 transition-colors"
        >
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Aset Media &amp; Latar</span>
            <Film className="h-4 w-4 text-cyan-400" />
          </div>
          <p className="font-mono text-2xl font-bold mt-2 tabular-nums text-slate-900 dark:text-white">
            {counts.mediaCount}
          </p>
          <p className="text-xs text-slate-500 mt-1">Gambar, Video, Audio &amp; AI Media</p>
        </button>

        <button
          onClick={() => setActivePage('worship-planner')}
          className="text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121521] p-4 hover:border-violet-500/50 transition-colors"
        >
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Susunan Ibadah</span>
            <CalendarDays className="h-4 w-4 text-violet-400" />
          </div>
          <p className="font-mono text-2xl font-bold mt-2 tabular-nums text-slate-900 dark:text-white">
            {counts.serviceCount}
          </p>
          <p className="text-xs text-slate-500 mt-1">Jadwal &amp; Template Liturgi</p>
        </button>
      </div>

      {/* Dual Monitor Live & Preview Strip */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Preview Monitor</CardTitle>
              <CardDescription>
                {previewState.item ? `${previewState.item.title} · Slide ${previewState.slideIndex + 1}` : 'Belum ada item di Preview'}
              </CardDescription>
            </div>
            <Button size="sm" variant="live" onClick={() => void takePreviewToLive()}>
              <Send className="h-3.5 w-3.5" /> Take Live
            </Button>
          </CardHeader>
          <CardContent>
            <div className="aspect-video rounded-xl overflow-hidden border border-slate-800 bg-black">
              <SlideCanvas
                slide={currentPreviewSlide}
                fallbackBackgroundUrl={previewState.item?.backgroundUrl}
                fallbackBackgroundType={previewState.item?.backgroundType}
                typography={previewState.typography}
                scale={0.28}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Live Output Proyektor</CardTitle>
              <CardDescription>
                {liveState.item ? `${liveState.item.title} · Slide ${liveState.slideIndex + 1}` : 'Menunggu tayangan dari Operator'}
              </CardDescription>
            </div>
            <Button size="sm" variant="outline" onClick={() => setActivePage('presentation')}>
              Buka Triple View
            </Button>
          </CardHeader>
          <CardContent>
            <div className="aspect-video rounded-xl overflow-hidden border border-slate-800 bg-black">
              <SlideCanvas
                slide={currentLiveSlide}
                fallbackBackgroundUrl={liveState.item?.backgroundUrl}
                fallbackBackgroundType={liveState.item?.backgroundType}
                typography={liveState.typography}
                isBlackScreen={liveState.isBlackScreen}
                isClearScreen={liveState.isClearScreen}
                isEmergencyScreen={liveState.isEmergencyScreen}
                emergencyMessage={liveState.emergencyMessage}
                scale={0.28}
              />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Quick Actions & Upcoming Services */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Akses Cepat Operator</CardTitle>
            <CardDescription>Alur kerja utama untuk persiapan dan pelaksanaan ibadah</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              onClick={() => setActivePage('presentation')}
              className="flex items-center gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 text-left transition-colors"
            >
              <MonitorPlay className="h-5 w-5 text-violet-400 shrink-0" />
              <div>
                <p className="text-sm font-semibold">Triple-View Presentation</p>
                <p className="text-xs text-slate-500">Editor, Preview, dan Live Output terpisah</p>
              </div>
            </button>

            <button
              onClick={() => setActivePage('bible')}
              className="flex items-center gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 text-left transition-colors"
            >
              <Mic className="h-5 w-5 text-cyan-400 shrink-0" />
              <div>
                <p className="text-sm font-semibold">Voice Search Alkitab Offline</p>
                <p className="text-xs text-slate-500">Sebutkan kitab atau tema dalam Bahasa Indonesia</p>
              </div>
            </button>

            <button
              onClick={() => setActivePage('ai-studio')}
              className="flex items-center gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 text-left transition-colors"
            >
              <Sparkles className="h-5 w-5 text-blue-400 shrink-0" />
              <div>
                <p className="text-sm font-semibold">AI Creative Studio</p>
                <p className="text-xs text-slate-500">Buat latar 16:9 &amp; susunan ibadah otomatis</p>
              </div>
            </button>

            <button
              onClick={() => setActivePage('remote-controller')}
              className="flex items-center gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 text-left transition-colors"
            >
              <Smartphone className="h-5 w-5 text-violet-400 shrink-0" />
              <div>
                <p className="text-sm font-semibold">Remote Controller Wi-Fi</p>
                <p className="text-xs text-slate-500">Kendalikan slide dari HP/Tablet di jaringan lokal</p>
              </div>
            </button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Playlist &amp; Jadwal</CardTitle>
              <CardDescription>{playlist.length} item di antrean presentasi</CardDescription>
            </div>
            <Button size="sm" variant="ghost" onClick={() => setActivePage('worship-planner')}>
              Kelola
            </Button>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {services.length === 0 ? (
              <p className="text-xs text-slate-500">Belum ada jadwal ibadah aktif.</p>
            ) : (
              services.map((srv) => (
                <div
                  key={srv.id}
                  className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-[#0B0D14] border border-slate-200 dark:border-slate-800/80"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{srv.title}</p>
                    <p className="text-xs text-slate-500">
                      {srv.serviceDate} · {srv.items.length} bagian
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setActivePage('worship-planner');
                      notify(`Membuka jadwal ${srv.title}`);
                    }}
                  >
                    <Play className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

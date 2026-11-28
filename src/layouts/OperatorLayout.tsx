import React, { useState } from 'react';
import {
  BookOpen,
  CalendarDays,
  ChevronRight,
  ExternalLink,
  Film,
  HelpCircle,
  LayoutDashboard,
  LayoutGrid,
  Menu,
  MonitorPlay,
  Music2,
  PlaySquare,
  Send,
  Settings,
  Smartphone,
  Sparkles,
  Tv2,
  X,
} from 'lucide-react';
import { useWorshipStore } from '@/src/stores/useWorshipStore';
import { Button } from '@/src/components/ui/button';
import type { AppPage } from '@/src/types';

const NAV_ITEMS: Array<{ id: AppPage; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'easyworship', label: 'Konsol Utama (EasyWorship)', icon: LayoutGrid },
  { id: 'dashboard', label: 'Ringkasan', icon: LayoutDashboard },
  { id: 'presentation', label: 'Live Presentation', icon: MonitorPlay },
  { id: 'lyrics', label: 'Lyrics Library', icon: Music2 },
  { id: 'bible', label: 'Bible & Voice Search', icon: BookOpen },
  { id: 'ai-studio', label: 'AI Creative Studio', icon: Sparkles },
  { id: 'media-library', label: 'Media Library', icon: Film },
  { id: 'worship-planner', label: 'Worship Planner', icon: CalendarDays },
  { id: 'media-player', label: 'Media Player', icon: PlaySquare },
  { id: 'stage-display', label: 'Stage Display', icon: Tv2 },
  { id: 'remote-controller', label: 'Remote Controller', icon: Smartphone },
  { id: 'settings', label: 'Settings', icon: Settings },
  { id: 'help', label: 'Help & About', icon: HelpCircle },
];

export function OperatorLayout({ children }: { children: React.ReactNode }) {
  const { activePage, setActivePage, liveState, takePreviewToLive, toastMessage } = useWorshipStore();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const currentNav = NAV_ITEMS.find((n) => n.id === activePage) ?? NAV_ITEMS[0];
  const isFullConsole = activePage === 'easyworship';

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] dark:bg-[#0B0D14] text-slate-900 dark:text-slate-100">
      {/* Sidebar Desktop (shown on classic dedicated pages; hidden in EasyWorship all-in-one mode for max canvas) */}
      {!isFullConsole && (
        <aside className="hidden lg:flex w-[240px] shrink-0 flex-col border-r border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0E111A]">
          <div className="px-4 py-4 border-b border-slate-200 dark:border-slate-800/80">
            <div className="flex items-center gap-2.5">
              <div className="h-8 w-8 rounded-xl bg-gradient-to-br from-violet-600 via-blue-600 to-cyan-500 flex items-center justify-center text-white font-display font-bold text-sm">
                GW
              </div>
              <div className="min-w-0">
                <p className="font-display text-sm font-bold tracking-tight truncate text-slate-900 dark:text-white">
                  GENDEV WORSHIPME
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  Worship Multimedia Suite
                </p>
              </div>
            </div>
          </div>

          <nav className="flex-1 p-2.5 space-y-1 overflow-y-auto">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activePage === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActivePage(item.id)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-gradient-to-r from-violet-600/20 to-blue-600/15 text-violet-600 dark:text-white border border-violet-500/30'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-cyan-400' : ''}`} />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="p-3 border-t border-slate-200 dark:border-slate-800/80 text-[11px] text-slate-500 dark:text-slate-400">
            <p className="font-medium text-slate-700 dark:text-slate-300 truncate">
              Live: {liveState.item?.title || 'Siap Tayang'}
            </p>
            <p>Mode Offline-First Aktif</p>
          </div>
        </aside>
      )}

      {/* Navigation Drawer (available from any mode including EasyWorship Console) */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex">
          <div className="fixed inset-0 bg-black/60" onClick={() => setDrawerOpen(false)} />
          <aside className="relative z-10 w-64 bg-white dark:bg-[#0E111A] border-r border-slate-800 flex flex-col p-3">
            <div className="flex items-center justify-between px-2 py-3 mb-2 border-b border-slate-800">
              <span className="font-display font-bold text-sm text-white">GENDEV WORSHIPME</span>
              <button onClick={() => setDrawerOpen(false)} className="p-1 text-slate-400 hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="space-y-1 overflow-y-auto">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      setActivePage(item.id);
                      setDrawerOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium ${
                      activePage === item.id
                        ? 'bg-violet-600/20 text-white border border-violet-500/30'
                        : 'text-slate-400 hover:bg-slate-800/60 hover:text-white'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-12 shrink-0 px-3 md:px-4 border-b border-slate-200 dark:border-slate-800/80 bg-white/80 dark:bg-[#0E111A]/95 backdrop-blur flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <button
              onClick={() => setDrawerOpen(true)}
              className={`p-1.5 rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white ${isFullConsole ? '' : 'lg:hidden'}`}
              aria-label="Buka semua menu modul"
              title="Buka Menu Modul Lengkap"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2 min-w-0">
              <div className="h-6 w-6 rounded-lg bg-gradient-to-br from-violet-600 via-blue-600 to-cyan-500 flex items-center justify-center text-white font-display font-bold text-[11px] shrink-0">
                GW
              </div>
              <span className="font-display text-xs font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
                GENDEV WORSHIPME
              </span>
              <ChevronRight className="h-3.5 w-3.5 text-slate-500 hidden sm:inline shrink-0" />
              <span className="text-xs font-medium text-cyan-400 truncate hidden sm:inline">
                {currentNav.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={() => setActivePage('easyworship')}
              className={`hidden md:inline-flex items-center gap-1 h-7 px-2.5 rounded-lg text-xs font-medium ${
                activePage === 'easyworship'
                  ? 'bg-violet-600/20 text-violet-300 border border-violet-500/30'
                  : 'text-slate-400 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" /> Konsol Utama
            </button>
            <button
              onClick={() => setActivePage('worship-planner')}
              className={`hidden md:inline-flex items-center gap-1 h-7 px-2.5 rounded-lg text-xs font-medium ${
                activePage === 'worship-planner'
                  ? 'bg-violet-600/20 text-violet-300 border border-violet-500/30'
                  : 'text-slate-400 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <CalendarDays className="h-3.5 w-3.5" /> Planner
            </button>
            <button
              onClick={() => setActivePage('settings')}
              className={`inline-flex items-center gap-1 h-7 px-2.5 rounded-lg text-xs font-medium ${
                activePage === 'settings'
                  ? 'bg-violet-600/20 text-violet-300 border border-violet-500/30'
                  : 'text-slate-400 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <Settings className="h-3.5 w-3.5" /> <span className="hidden sm:inline">Pengaturan</span>
            </button>
            <button
              onClick={() => setActivePage('help')}
              className={`inline-flex items-center gap-1 h-7 px-2 rounded-lg text-xs font-medium ${
                activePage === 'help'
                  ? 'bg-violet-600/20 text-violet-300 border border-violet-500/30'
                  : 'text-slate-400 hover:bg-slate-800 hover:text-white'
              }`}
              title="Bantuan & Pintasan"
            >
              <HelpCircle className="h-3.5 w-3.5" />
            </button>

            {!isFullConsole && (
              <>
                <a
                  href="/?view=projector"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hidden sm:inline-flex items-center gap-1 h-7 px-2.5 rounded-lg text-xs font-medium border border-slate-700 hover:bg-slate-800 whitespace-nowrap"
                >
                  Proyektor <ExternalLink className="h-3 w-3" />
                </a>
                <Button size="sm" variant="live" className="h-7 text-xs" onClick={() => void takePreviewToLive()}>
                  <Send className="h-3 w-3" /> Take Live
                </Button>
              </>
            )}
          </div>
        </header>

        <main className={`flex-1 w-full mx-auto overflow-y-auto ${isFullConsole ? 'p-3 max-w-none' : 'p-4 md:p-6 max-w-[1600px]'}`}>
          {children}
        </main>
      </div>

      {/* Non-intrusive Toast */}
      {toastMessage && (
        <div className="fixed bottom-4 right-4 z-50 rounded-xl border border-violet-500/40 bg-[#171B2B] px-4 py-2 text-xs font-medium text-white shadow-xl">
          {toastMessage}
        </div>
      )}
    </div>
  );
}

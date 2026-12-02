import React, { useEffect, useState } from 'react';
import {
  CalendarDays,
  ExternalLink,
  HelpCircle,
  LayoutGrid,
  MessageSquare,
  MonitorOff,
  Send,
  Settings,
} from 'lucide-react';
import { useWorshipStore } from '@/src/stores/useWorshipStore';
import {
  closeTauriOutputWindow,
  isTauriDesktop,
  isTauriOutputWindowOpen,
  openTauriOutputWindow,
} from '@/src/services/platform';
import { Button } from '@/src/components/ui/button';
import type { AppPage } from '@/src/types';

const PRIMARY_NAV: Array<{
  id: AppPage;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'easyworship', label: 'Konsol Live', icon: LayoutGrid },
  { id: 'worship-planner', label: 'Jadwal Ibadah', icon: CalendarDays },
  { id: 'ai-studio', label: 'Chatbot AI', icon: MessageSquare },
  { id: 'settings', label: 'Pengaturan', icon: Settings },
];

export function OperatorLayout({ children }: { children: React.ReactNode }) {
  const { activePage, setActivePage, takePreviewToLive, settings, notify, toastMessage } = useWorshipStore();
  const isFullConsole = activePage === 'easyworship';
  const desktopMode = isTauriDesktop();
  const [projectorOpen, setProjectorOpen] = useState(false);

  useEffect(() => {
    if (!desktopMode) return;
    let active = true;
    const pollStatus = async () => {
      const open = await isTauriOutputWindowOpen('projector');
      if (active) setProjectorOpen(open);
    };
    void pollStatus();
    const timer = window.setInterval(() => void pollStatus(), 1500);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [desktopMode]);

  const handleOpenDesktopProjector = async () => {
    const ok = await openTauriOutputWindow('projector', settings.display.projectorMonitorId || 'display-2');
    if (ok) {
      setProjectorOpen(true);
      notify('Jendela Proyektor dibuka. Tekan ESC atau klik Tutup Proyektor untuk menutup.');
    }
  };

  const handleCloseDesktopProjector = async () => {
    const ok = await closeTauriOutputWindow('projector');
    if (ok) {
      setProjectorOpen(false);
      notify('Jendela Proyektor ditutup.');
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-[#0B0D14] text-slate-900 dark:text-slate-100">
      {/* Crisp 3-Zone Top Bar: Brand | 4 Focused Nav Links | Output Action */}
      <header className="h-11 shrink-0 px-3 md:px-4 border-b border-slate-200 dark:border-slate-800/80 bg-white/95 dark:bg-[#0E111A]/95 backdrop-blur flex items-center justify-between gap-6">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => setActivePage('easyworship')}
          className="font-display text-sm font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0 hover:opacity-85 transition-opacity"
        >
          GENDEV WORSHIPME
        </button>

        {/* Zone 2: 4 Clean Single-Line Navigation Links */}
        <nav className="flex items-center gap-4 sm:gap-6 overflow-x-auto no-scrollbar">
          {PRIMARY_NAV.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActivePage(item.id)}
                className={`inline-flex items-center gap-1.5 h-11 text-xs font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                  active
                    ? 'border-violet-600 dark:border-violet-400 text-violet-700 dark:text-white'
                    : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Primary Action */}
        <div className="flex items-center gap-1.5 shrink-0">
          {!isFullConsole ? (
            <Button
              size="sm"
              variant="live"
              className="h-7 px-3 text-xs whitespace-nowrap shrink-0"
              onClick={() => void takePreviewToLive()}
            >
              <Send className="h-3 w-3" /> Go Live
            </Button>
          ) : desktopMode ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => void handleOpenDesktopProjector()}
                className="inline-flex items-center gap-1 h-7 px-3 rounded-md text-xs font-medium bg-cyan-600 hover:bg-cyan-500 text-white whitespace-nowrap shrink-0 transition-colors"
              >
                {projectorOpen ? 'Fokus Proyektor' : 'Proyektor'} <ExternalLink className="h-3 w-3" />
              </button>
              {projectorOpen && (
                <button
                  type="button"
                  onClick={() => void handleCloseDesktopProjector()}
                  className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md text-xs font-medium bg-rose-600 hover:bg-rose-500 text-white whitespace-nowrap shrink-0 transition-colors"
                  title="Tutup Jendela Proyektor"
                >
                  <MonitorOff className="h-3 w-3" /> Tutup
                </button>
              )}
            </div>
          ) : (
            <a
              href="/?view=projector"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 h-7 px-3 rounded-md text-xs font-medium bg-cyan-600 hover:bg-cyan-500 text-white whitespace-nowrap shrink-0 transition-colors"
            >
              Proyektor <ExternalLink className="h-3 w-3" />
            </a>
          )}
          <button
            type="button"
            onClick={() => setActivePage('help')}
            className={`inline-flex items-center justify-center h-7 w-7 rounded-md text-xs transition-colors shrink-0 ${
              activePage === 'help'
                ? 'bg-violet-600/15 text-violet-700 dark:text-violet-200'
                : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
            }`}
            title="Panduan & Pintasan Keyboard"
            aria-label="Panduan & Pintasan Keyboard"
          >
            <HelpCircle className="h-4 w-4" />
          </button>
        </div>
      </header>

      <main
        className={`flex-1 w-full mx-auto overflow-y-auto ${
          isFullConsole ? 'p-2 max-w-none' : 'p-4 md:p-6 max-w-[1440px]'
        }`}
      >
        {children}
      </main>

      {/* Non-intrusive Toast */}
      {toastMessage && (
        <div className="fixed bottom-4 right-4 z-50 rounded-lg border border-violet-500/40 bg-slate-900 dark:bg-[#171B2B] px-3.5 py-2 text-xs font-medium text-white shadow-xl">
          {toastMessage}
        </div>
      )}
    </div>
  );
}

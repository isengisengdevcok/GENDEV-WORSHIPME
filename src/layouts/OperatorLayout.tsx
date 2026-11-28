import React from 'react';
import {
  CalendarDays,
  ExternalLink,
  HelpCircle,
  LayoutGrid,
  Send,
  Settings,
  Sparkles,
} from 'lucide-react';
import { useWorshipStore } from '@/src/stores/useWorshipStore';
import { Button } from '@/src/components/ui/button';
import type { AppPage } from '@/src/types';

const PRIMARY_NAV: Array<{
  id: AppPage;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'easyworship', label: 'Konsol Live', icon: LayoutGrid },
  { id: 'worship-planner', label: 'Jadwal Ibadah', icon: CalendarDays },
  { id: 'ai-studio', label: 'Google AI Studio', icon: Sparkles },
  { id: 'settings', label: 'Pengaturan', icon: Settings },
];

export function OperatorLayout({ children }: { children: React.ReactNode }) {
  const { activePage, setActivePage, takePreviewToLive, toastMessage } = useWorshipStore();
  const isFullConsole = activePage === 'easyworship';

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-[#0B0D14] text-slate-900 dark:text-slate-100">
      {/* 3-Zone Top Bar: Brand | 4 Focused Nav Tabs | Output Actions */}
      <header className="h-12 shrink-0 px-3 md:px-4 border-b border-slate-200 dark:border-slate-800/80 bg-white/95 dark:bg-[#0E111A]/95 backdrop-blur flex items-center justify-between gap-3">
        {/* Zone 1: Brand */}
        <button
          type="button"
          onClick={() => setActivePage('easyworship')}
          className="flex items-center gap-2 shrink-0 text-left group"
        >
          <div className="h-7 w-7 rounded-lg bg-gradient-to-br from-violet-600 via-blue-600 to-cyan-500 flex items-center justify-center text-white font-display font-bold text-xs shrink-0">
            GW
          </div>
          <span className="font-display text-xs sm:text-sm font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
            GENDEV WORSHIPME
          </span>
        </button>

        {/* Zone 2: Primary Navigation (4 Focused Church Multimedia Views) */}
        <nav className="flex items-center gap-1 overflow-x-auto no-scrollbar">
          {PRIMARY_NAV.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActivePage(item.id)}
                className={`inline-flex items-center gap-1.5 h-8 px-2.5 sm:px-3 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-violet-600/15 dark:bg-violet-600/20 text-violet-700 dark:text-violet-200 border border-violet-500/30'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white border border-transparent'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Output Actions */}
        <div className="flex items-center gap-1.5 shrink-0">
          {!isFullConsole && (
            <>
              <a
                href="/?view=projector"
                target="_blank"
                rel="noopener noreferrer"
                className="hidden sm:inline-flex items-center gap-1 h-8 px-2.5 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                Proyektor <ExternalLink className="h-3 w-3" />
              </a>
              <Button size="sm" variant="live" className="h-8 text-xs whitespace-nowrap" onClick={() => void takePreviewToLive()}>
                <Send className="h-3 w-3" /> Go Live
              </Button>
            </>
          )}
          <button
            type="button"
            onClick={() => setActivePage('help')}
            className={`inline-flex items-center justify-center h-8 w-8 rounded-lg text-xs transition-colors ${
              activePage === 'help'
                ? 'bg-violet-600/15 text-violet-700 dark:text-violet-200 border border-violet-500/30'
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
          isFullConsole ? 'p-2.5 sm:p-3 max-w-none' : 'p-4 md:p-6 max-w-[1440px]'
        }`}
      >
        {children}
      </main>

      {/* Non-intrusive Toast */}
      {toastMessage && (
        <div className="fixed bottom-4 right-4 z-50 rounded-xl border border-violet-500/40 bg-slate-900 dark:bg-[#171B2B] px-4 py-2.5 text-xs font-medium text-white shadow-xl">
          {toastMessage}
        </div>
      )}
    </div>
  );
}

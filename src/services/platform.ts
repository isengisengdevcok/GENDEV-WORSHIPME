export interface DisplayMonitorInfo {
  id: string;
  name: string;
  width: number;
  height: number;
  isPrimary: boolean;
}

export type AppViewMode = 'operator' | 'projector' | 'stage' | 'remote';

interface TauriInternalsLike {
  invoke?: (cmd: string, args?: unknown) => Promise<unknown>;
  metadata?: {
    currentWindow?: {
      label?: string;
    };
  };
}

function getTauriInternals(): TauriInternalsLike | undefined {
  if (typeof window === 'undefined') return undefined;
  return (window as unknown as { __TAURI_INTERNALS__?: TauriInternalsLike }).__TAURI_INTERNALS__;
}

export function isTauriDesktop(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

/**
 * Resolves the active window view mode reliably across BOTH Web browsers (`/?view=projector`)
 * and Tauri v2 desktop windows (`window.__WORSHIPME_VIEW__` injected via initialization_script
 * or Tauri's native window label).
 */
export function getCurrentViewMode(): AppViewMode {
  if (typeof window === 'undefined') return 'operator';

  const params = new URLSearchParams(window.location.search);
  const queryView = params.get('view');
  if (queryView === 'projector' || queryView === 'stage' || queryView === 'remote') {
    return queryView;
  }

  const injectedView = (window as unknown as { __WORSHIPME_VIEW__?: string }).__WORSHIPME_VIEW__;
  if (injectedView === 'projector' || injectedView === 'stage' || injectedView === 'remote') {
    return injectedView;
  }

  const tauriLabel = getTauriInternals()?.metadata?.currentWindow?.label;
  if (tauriLabel === 'projector' || tauriLabel === 'stage') {
    return tauriLabel;
  }

  return 'operator';
}

export async function getAvailableMonitors(): Promise<DisplayMonitorInfo[]> {
  if (isTauriDesktop()) {
    try {
      const monitors = await getTauriInternals()?.invoke?.('list_monitors');
      if (Array.isArray(monitors) && monitors.length > 0) {
        return monitors as DisplayMonitorInfo[];
      }
    } catch {
      // Fallback to browser monitor metadata
    }
  }
  return [
    { id: 'display-1', name: 'Monitor Utama (Operator)', width: window.screen.width || 1920, height: window.screen.height || 1080, isPrimary: true },
    { id: 'display-2', name: 'Output Proyektor Jemaat (HDMI / Eksternal)', width: 1920, height: 1080, isPrimary: false },
    { id: 'display-3', name: 'Stage Display (Worship Leader)', width: 1280, height: 720, isPrimary: false },
  ];
}

export async function openTauriOutputWindow(kind: 'projector' | 'stage', monitorId: string): Promise<boolean> {
  if (!isTauriDesktop()) return false;
  try {
    await getTauriInternals()?.invoke?.('open_output_window', { kind, monitorId });
    return true;
  } catch {
    return false;
  }
}

export async function closeTauriOutputWindow(kind: 'projector' | 'stage'): Promise<boolean> {
  if (!isTauriDesktop()) return false;
  try {
    await getTauriInternals()?.invoke?.('close_output_window', { kind });
    return true;
  } catch {
    return false;
  }
}

export async function setTauriOutputFullscreen(kind: 'projector' | 'stage', fullscreen: boolean): Promise<boolean> {
  if (!isTauriDesktop()) return false;
  try {
    const res = await getTauriInternals()?.invoke?.('set_output_fullscreen', { kind, fullscreen });
    return Boolean(res);
  } catch {
    return false;
  }
}

export async function isTauriOutputFullscreen(kind: 'projector' | 'stage'): Promise<boolean> {
  if (!isTauriDesktop()) return false;
  try {
    const res = await getTauriInternals()?.invoke?.('is_output_fullscreen', { kind });
    return Boolean(res);
  } catch {
    return false;
  }
}

export async function isTauriOutputWindowOpen(kind: 'projector' | 'stage'): Promise<boolean> {
  if (!isTauriDesktop()) return false;
  try {
    const res = await getTauriInternals()?.invoke?.('is_output_window_open', { kind });
    return Boolean(res);
  } catch {
    return false;
  }
}

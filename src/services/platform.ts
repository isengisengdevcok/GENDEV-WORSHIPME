export interface DisplayMonitorInfo {
  id: string;
  name: string;
  width: number;
  height: number;
  isPrimary: boolean;
}

export function isTauriDesktop(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export async function getAvailableMonitors(): Promise<DisplayMonitorInfo[]> {
  if (isTauriDesktop()) {
    try {
      const win = window as unknown as {
        __TAURI_INTERNALS__?: { invoke: (cmd: string, args?: unknown) => Promise<unknown> };
      };
      const monitors = await win.__TAURI_INTERNALS__?.invoke('list_monitors');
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
    const win = window as unknown as {
      __TAURI_INTERNALS__?: { invoke: (cmd: string, args?: unknown) => Promise<unknown> };
    };
    await win.__TAURI_INTERNALS__?.invoke('open_output_window', { kind, monitorId });
    return true;
  } catch {
    return false;
  }
}

export async function closeTauriOutputWindow(kind: 'projector' | 'stage'): Promise<boolean> {
  if (!isTauriDesktop()) return false;
  try {
    const win = window as unknown as {
      __TAURI_INTERNALS__?: { invoke: (cmd: string, args?: unknown) => Promise<unknown> };
    };
    await win.__TAURI_INTERNALS__?.invoke('close_output_window', { kind });
    return true;
  } catch {
    return false;
  }
}

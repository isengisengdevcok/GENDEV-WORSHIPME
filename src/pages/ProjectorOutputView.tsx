import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Maximize2, Minimize2, X } from 'lucide-react';
import { SlideCanvas } from '@/src/components/SlideCanvas';
import { useWorshipStore } from '@/src/stores/useWorshipStore';
import {
  closeTauriOutputWindow,
  isTauriDesktop,
  isTauriOutputFullscreen,
  setTauriOutputFullscreen,
} from '@/src/services/platform';

/**
 * PURE PROJECTOR OUTPUT WINDOW
 * Zero persistent operator UI during projection.
 * - Double-click or press F / F11 to toggle fullscreen.
 * - Press ESC to exit fullscreen, or press ESC again (or click Tutup Proyektor) to close cleanly.
 * - Moving mouse briefly reveals auto-hiding Fullscreen & Close controls (works in both fullscreen and windowed mode).
 */
export function ProjectorOutputView() {
  const { liveState, settings } = useWorshipStore();
  const containerRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const idleTimerRef = useRef<number | null>(null);
  const desktopMode = isTauriDesktop();

  const [scale, setScale] = useState(() => {
    const w = typeof window !== 'undefined' ? window.innerWidth || 1280 : 1280;
    const h = typeof window !== 'undefined' ? window.innerHeight || 720 : 720;
    return Math.max(0.2, Math.min(w / 1920, h / 1080));
  });
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const [cursorHidden, setCursorHidden] = useState(false);

  const syncFullscreenState = useCallback(async () => {
    if (desktopMode) {
      const nativeFs = await isTauriOutputFullscreen('projector');
      setIsFullscreen(nativeFs || Boolean(document.fullscreenElement));
    } else {
      setIsFullscreen(Boolean(document.fullscreenElement));
    }
  }, [desktopMode]);

  useEffect(() => {
    // Ensure pure black page background so projector never flashes white
    document.documentElement.style.backgroundColor = '#000000';
    document.body.style.backgroundColor = '#000000';

    const updateScale = () => {
      const w = window.innerWidth || document.documentElement.clientWidth || 1280;
      const h = window.innerHeight || document.documentElement.clientHeight || 720;
      if (w > 0 && h > 0) {
        setScale(Math.max(0.2, Math.min(w / 1920, h / 1080)));
      }
      void syncFullscreenState();
    };

    updateScale();
    const rafId = window.requestAnimationFrame(updateScale);
    window.addEventListener('resize', updateScale);
    document.addEventListener('fullscreenchange', updateScale);

    // Auto-hide initial hint after 3 seconds so projection stays clean
    idleTimerRef.current = window.setTimeout(() => {
      setShowControls(false);
    }, 3000);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', updateScale);
      document.removeEventListener('fullscreenchange', updateScale);
      if (idleTimerRef.current) window.clearTimeout(idleTimerRef.current);
    };
  }, [syncFullscreenState]);

  const handleCloseProjector = useCallback(async () => {
    if (document.fullscreenElement) {
      await document.exitFullscreen?.().catch(() => {});
    }
    if (desktopMode) {
      const closed = await closeTauriOutputWindow('projector');
      if (!closed) {
        window.close();
      }
    } else {
      window.close();
    }
  }, [desktopMode]);

  const handleToggleFullscreen = useCallback(async () => {
    if (desktopMode) {
      const currentFs = await isTauriOutputFullscreen('projector');
      const nextFs = await setTauriOutputFullscreen('projector', !currentFs);
      setIsFullscreen(nextFs);
      return;
    }
    if (!document.fullscreenElement) {
      await containerRef.current?.requestFullscreen?.().catch(() => {});
    } else {
      await document.exitFullscreen?.().catch(() => {});
    }
  }, [desktopMode]);

  // Keyboard controls: F / F11 fullscreen toggle, ESC exit fullscreen or close, Ctrl+W close
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'f' || e.key === 'F' || e.key === 'F11') {
        e.preventDefault();
        void handleToggleFullscreen();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && (e.key === 'w' || e.key === 'W')) {
        e.preventDefault();
        void handleCloseProjector();
        return;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        if (desktopMode) {
          void (async () => {
            const currentFs = await isTauriOutputFullscreen('projector');
            if (currentFs) {
              await setTauriOutputFullscreen('projector', false);
              setIsFullscreen(false);
              setShowControls(true);
              setCursorHidden(false);
            } else {
              await handleCloseProjector();
            }
          })();
        } else if (document.fullscreenElement) {
          void document.exitFullscreen?.().catch(() => {});
        } else {
          void handleCloseProjector();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [desktopMode, handleCloseProjector, handleToggleFullscreen]);

  // Auto-hide cursor & floating top-right controls cleanly after 2.4s idle
  const handleMouseMove = () => {
    setCursorHidden(false);
    setShowControls(true);
    if (idleTimerRef.current) window.clearTimeout(idleTimerRef.current);
    idleTimerRef.current = window.setTimeout(() => {
      setShowControls(false);
      if (isFullscreen || document.fullscreenElement) {
        setCursorHidden(true);
      }
    }, 2400);
  };

  // Sync audio-only background tracks routed to projector
  useEffect(() => {
    const el = audioRef.current;
    if (!el || liveState.activeMediaType !== 'audio' || !liveState.activeMediaUrl) return;
    el.volume = Math.min(1, Math.max(0, liveState.mediaVolume));
    if (liveState.mediaIsPlaying) {
      void el.play().catch(() => {});
    } else {
      el.pause();
    }
  }, [liveState.activeMediaType, liveState.activeMediaUrl, liveState.mediaIsPlaying, liveState.mediaVolume]);

  const currentSlide = liveState.item?.slides?.[liveState.slideIndex] ?? null;
  const nextSlide = liveState.item?.slides?.[liveState.slideIndex + 1] ?? null;
  const standbyLogo =
    !currentSlide &&
    !liveState.activeMediaUrl &&
    !liveState.isBlackScreen &&
    !liveState.isClearScreen &&
    !liveState.isEmergencyScreen;

  return (
    <div
      ref={containerRef}
      onMouseMove={handleMouseMove}
      onDoubleClick={() => void handleToggleFullscreen()}
      className={`relative w-screen h-screen bg-black overflow-hidden select-none ${
        cursorHidden ? 'cursor-none' : 'cursor-default'
      }`}
    >
      {liveState.activeMediaType === 'audio' && liveState.activeMediaUrl && (
        <audio ref={audioRef} src={liveState.activeMediaUrl} loop />
      )}

      <SlideCanvas
        slide={currentSlide}
        nextSlideText={nextSlide?.text ?? null}
        fallbackBackgroundUrl={liveState.item?.backgroundUrl}
        fallbackBackgroundType={liveState.item?.backgroundType}
        typography={liveState.typography}
        isBlackScreen={liveState.isBlackScreen}
        isClearScreen={liveState.isClearScreen}
        isLogoScreen={liveState.isLogoScreen || standbyLogo}
        churchName={settings.general.churchName}
        isEmergencyScreen={liveState.isEmergencyScreen}
        emergencyMessage={liveState.emergencyMessage}
        alertMessage={liveState.alertMessage}
        alertVisible={liveState.alertVisible}
        activeMediaUrl={liveState.activeMediaUrl}
        activeMediaType={liveState.activeMediaType}
        mediaIsPlaying={liveState.mediaIsPlaying}
        mediaVolume={liveState.mediaVolume}
        scale={scale}
      />

      {/* Auto-hiding Floating Window Controls (visible only briefly on mouse movement) */}
      {showControls && (
        <div
          onDoubleClick={(e) => e.stopPropagation()}
          className="fixed top-4 right-4 z-50 flex items-center gap-2 rounded-xl bg-black/80 border border-white/15 p-1.5 shadow-2xl backdrop-blur-md"
        >
          <button
            type="button"
            onClick={() => void handleToggleFullscreen()}
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-white hover:bg-white/15 transition-colors cursor-pointer"
            title="Layar Penuh / Keluar Layar Penuh (F11)"
          >
            {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            <span>{isFullscreen ? 'Keluar Layar Penuh (F11)' : 'Layar Penuh (F11)'}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleCloseProjector()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 px-3 py-1.5 text-xs font-semibold text-white transition-colors cursor-pointer"
            title="Tutup Jendela Proyektor (ESC)"
          >
            <X className="h-3.5 w-3.5" />
            <span>Tutup Proyektor</span>
          </button>
        </div>
      )}
    </div>
  );
}

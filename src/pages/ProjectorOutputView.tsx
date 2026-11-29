import React, { useEffect, useRef, useState } from 'react';
import { SlideCanvas } from '@/src/components/SlideCanvas';
import { useWorshipStore } from '@/src/stores/useWorshipStore';

/**
 * PURE PROJECTOR OUTPUT WINDOW
 * Zero operator UI during projection. Supports Web second-window and Tauri multi-monitor fullscreen.
 * Double-click or press F / F11 to toggle fullscreen. Cursor auto-hides in fullscreen or after 2.5s idle.
 */
export function ProjectorOutputView() {
  const { liveState, settings } = useWorshipStore();
  const containerRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const idleTimerRef = useRef<number | null>(null);
  const [scale, setScale] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showWindowHint, setShowWindowHint] = useState(false);
  const [cursorHidden, setCursorHidden] = useState(false);

  useEffect(() => {
    const updateScale = () => {
      setScale(Math.min(window.innerWidth / 1920, window.innerHeight / 1080));
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    updateScale();
    window.addEventListener('resize', updateScale);
    document.addEventListener('fullscreenchange', updateScale);
    return () => {
      window.removeEventListener('resize', updateScale);
      document.removeEventListener('fullscreenchange', updateScale);
    };
  }, []);

  // Keyboard fullscreen toggle (F / F11)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'f' || e.key === 'F' || e.key === 'F11') {
        e.preventDefault();
        if (!document.fullscreenElement) {
          containerRef.current?.requestFullscreen?.().catch(() => {});
        } else {
          document.exitFullscreen?.().catch(() => {});
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Auto-hide cursor & floating fullscreen hint cleanly
  const handleMouseMove = () => {
    setCursorHidden(false);
    if (!document.fullscreenElement) {
      setShowWindowHint(true);
    }
    if (idleTimerRef.current) window.clearTimeout(idleTimerRef.current);
    idleTimerRef.current = window.setTimeout(() => {
      setShowWindowHint(false);
      if (document.fullscreenElement) {
        setCursorHidden(true);
      }
    }, 2400);
  };

  useEffect(() => {
    return () => {
      if (idleTimerRef.current) window.clearTimeout(idleTimerRef.current);
    };
  }, []);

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
  // When nothing is pushed Live yet (and operator hasn't turned on Black/Clear/Video), show clean church welcome logo
  const standbyLogo =
    !currentSlide &&
    !liveState.activeMediaUrl &&
    !liveState.isBlackScreen &&
    !liveState.isClearScreen &&
    !liveState.isEmergencyScreen;

  const handleToggleFullscreen = () => {
    if (!document.fullscreenElement) {
      containerRef.current?.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  return (
    <div
      ref={containerRef}
      onMouseMove={handleMouseMove}
      onDoubleClick={handleToggleFullscreen}
      className={`relative w-screen h-screen bg-black overflow-hidden ${cursorHidden || isFullscreen ? 'cursor-none' : 'cursor-default'}`}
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
      {!isFullscreen && showWindowHint && (
        <button
          type="button"
          onClick={handleToggleFullscreen}
          className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 rounded-lg bg-black/75 border border-white/20 px-3.5 py-1.5 text-xs font-medium text-white backdrop-blur hover:bg-black/90 transition-opacity"
        >
          Klik ganda atau tekan F11 untuk Layar Penuh Proyektor
        </button>
      )}
    </div>
  );
}

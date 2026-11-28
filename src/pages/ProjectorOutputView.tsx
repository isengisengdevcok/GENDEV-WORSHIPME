import React, { useEffect, useRef, useState } from 'react';
import { SlideCanvas } from '@/src/components/SlideCanvas';
import { useWorshipStore } from '@/src/stores/useWorshipStore';

/**
 * PURE PROJECTOR OUTPUT WINDOW
 * Zero operator UI, zero sidebars, zero toolbars, zero status indicators.
 * Double-click anywhere to toggle fullscreen on projector monitor.
 */
export function ProjectorOutputView() {
  const { liveState, settings } = useWorshipStore();
  const containerRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const updateScale = () => {
      setScale(Math.min(window.innerWidth / 1920, window.innerHeight / 1080));
    };
    updateScale();
    window.addEventListener('resize', updateScale);
    return () => window.removeEventListener('resize', updateScale);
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
      onDoubleClick={handleToggleFullscreen}
      className="w-screen h-screen bg-black overflow-hidden cursor-none"
    >
      {liveState.activeMediaType === 'audio' && liveState.activeMediaUrl && (
        <audio ref={audioRef} src={liveState.activeMediaUrl} loop />
      )}
      <SlideCanvas
        slide={currentSlide}
        fallbackBackgroundUrl={liveState.item?.backgroundUrl}
        fallbackBackgroundType={liveState.item?.backgroundType}
        typography={liveState.typography}
        isBlackScreen={liveState.isBlackScreen}
        isClearScreen={liveState.isClearScreen}
        isLogoScreen={liveState.isLogoScreen}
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
    </div>
  );
}

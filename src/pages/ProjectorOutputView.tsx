import React, { useEffect, useRef, useState } from 'react';
import { SlideCanvas } from '@/src/components/SlideCanvas';
import { useWorshipStore } from '@/src/stores/useWorshipStore';

/**
 * PURE PROJECTOR OUTPUT WINDOW
 * Zero operator UI, zero sidebars, zero toolbars, zero status indicators.
 * Double-click anywhere to toggle fullscreen on projector monitor.
 */
export function ProjectorOutputView() {
  const { liveState } = useWorshipStore();
  const containerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const updateScale = () => {
      setScale(Math.min(window.innerWidth / 1920, window.innerHeight / 1080));
    };
    updateScale();
    window.addEventListener('resize', updateScale);
    return () => window.removeEventListener('resize', updateScale);
  }, []);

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
      <SlideCanvas
        slide={currentSlide}
        fallbackBackgroundUrl={liveState.item?.backgroundUrl}
        fallbackBackgroundType={liveState.item?.backgroundType}
        typography={liveState.typography}
        isBlackScreen={liveState.isBlackScreen}
        isClearScreen={liveState.isClearScreen}
        isEmergencyScreen={liveState.isEmergencyScreen}
        emergencyMessage={liveState.emergencyMessage}
        activeMediaUrl={liveState.activeMediaUrl}
        activeMediaType={liveState.activeMediaType}
        scale={scale}
      />
    </div>
  );
}

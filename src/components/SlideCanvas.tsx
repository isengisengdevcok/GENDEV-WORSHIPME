import React, { useMemo } from 'react';
import type { SlideContent, TypographyConfig } from '@/src/types';
import { computeDynamicLayout } from '@/src/utils/dynamicLyrics';

interface SlideCanvasProps {
  slide?: SlideContent | null;
  fallbackBackgroundUrl?: string;
  fallbackBackgroundType?: 'image' | 'video' | 'color';
  typography: TypographyConfig;
  isBlackScreen?: boolean;
  isClearScreen?: boolean;
  isEmergencyScreen?: boolean;
  emergencyMessage?: string;
  scale?: number; // Scale factor relative to 1920x1080 virtual stage
  className?: string;
  activeMediaUrl?: string | null;
  activeMediaType?: 'video' | 'audio' | 'image' | null;
  mediaIsPlaying?: boolean;
  mediaVolume?: number;
}

export function SlideCanvas({
  slide,
  fallbackBackgroundUrl,
  fallbackBackgroundType = 'image',
  typography,
  isBlackScreen = false,
  isClearScreen = false,
  isEmergencyScreen = false,
  emergencyMessage = '',
  scale = 1,
  className = '',
  activeMediaUrl,
  activeMediaType,
  mediaIsPlaying = true,
  mediaVolume = 1,
}: SlideCanvasProps) {
  const videoRef = React.useRef<HTMLVideoElement | null>(null);
  const bgUrl = activeMediaUrl && activeMediaType !== 'audio'
    ? activeMediaUrl
    : slide?.backgroundUrl || fallbackBackgroundUrl || '/src/assets/images/bg_worship_light_rays_1795844114752.jpg';
  const bgType = activeMediaUrl && activeMediaType === 'video'
    ? 'video'
    : slide?.backgroundType || fallbackBackgroundType;
  const isRoutedVideo = Boolean(activeMediaUrl && activeMediaType === 'video');

  React.useEffect(() => {
    const vid = videoRef.current;
    if (!vid || bgType !== 'video') return;
    if (isRoutedVideo) {
      vid.volume = Math.min(1, Math.max(0, mediaVolume));
      vid.muted = mediaVolume <= 0.01;
      if (mediaIsPlaying) {
        void vid.play().catch(() => {});
      } else {
        vid.pause();
      }
    } else {
      vid.muted = true;
      void vid.play().catch(() => {});
    }
  }, [bgType, bgUrl, isRoutedVideo, mediaIsPlaying, mediaVolume]);

  const displayText = useMemo(() => {
    if (!slide) return '';
    if (typography.displayMode === 'progressive' && slide.lines?.length) {
      const idx = slide.progressiveIndex ?? slide.lines.length - 1;
      return slide.lines.slice(0, idx + 1).join('\n');
    }
    return slide.text || '';
  }, [slide, typography.displayMode]);

  const layout = useMemo(
    () => computeDynamicLayout(displayText, typography, 1920, 1080),
    [displayText, typography]
  );

  const scaledFontPx = Math.max(11, Math.round(layout.fontSize * scale));
  const safePadPct = typography.safeAreaPaddingPct ?? 8;

  const justifyContent =
    typography.verticalAlign === 'top'
      ? 'flex-start'
      : typography.verticalAlign === 'bottom'
      ? 'flex-end'
      : 'center';

  const textAlign = typography.textAlign || 'center';

  const transitionClass =
    typography.transition === 'fade'
      ? 'transition-opacity duration-300'
      : typography.transition === 'slide'
      ? 'transition-transform duration-300'
      : typography.transition === 'zoom'
      ? 'transition-all duration-300'
      : '';

  if (isBlackScreen) {
    return (
      <div
        className={`relative w-full h-full bg-black overflow-hidden select-none ${className}`}
        aria-label="Layar Hitam Proyektor"
      />
    );
  }

  return (
    <div
      className={`relative w-full h-full bg-[#070910] overflow-hidden select-none ${className}`}
      style={{ backgroundColor: slide?.backgroundColor || '#070910' }}
    >
      {/* Background layer */}
      {bgType === 'video' && bgUrl ? (
        <video
          ref={videoRef}
          key={bgUrl}
          src={bgUrl}
          autoPlay
          loop={!isRoutedVideo}
          muted={!isRoutedVideo}
          playsInline
          className="absolute inset-0 w-full h-full object-cover"
        />
      ) : bgType !== 'color' && bgUrl ? (
        <img
          src={bgUrl}
          alt={slide?.label || 'Latar Ibadah'}
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover"
        />
      ) : null}

      {/* Contrast Overlay Scrim */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          backgroundColor: `rgba(5, 7, 15, ${typography.backgroundOverlayOpacity ?? 0.35})`,
        }}
      />

      {/* Emergency Screen Banner */}
      {isEmergencyScreen ? (
        <div className="relative z-10 w-full h-full flex items-center justify-center p-8 bg-black/85">
          <div className="max-w-4xl text-center">
            <p
              className="font-display font-bold text-amber-300 leading-tight"
              style={{ fontSize: `${Math.max(16, Math.round(64 * scale))}px` }}
            >
              {emergencyMessage || 'Harap Tenang — Penyesuaian Teknis Ibadah'}
            </p>
          </div>
        </div>
      ) : !isClearScreen && slide ? (
        <div
          key={`${slide.id}-${displayText}`}
          className={`relative z-10 w-full h-full flex flex-col ${transitionClass}`}
          style={{
            justifyContent,
            padding: `${safePadPct}%`,
            textAlign,
          }}
        >
          <div
            className="w-full rounded-2xl px-4 py-2"
            style={{
              backgroundColor:
                typography.textBackgroundOpacity > 0
                  ? `rgba(0, 0, 0, ${typography.textBackgroundOpacity})`
                  : 'transparent',
            }}
          >
            {layout.lines.map((line, i) => {
              const isProgressivePrev =
                typography.displayMode === 'progressive' &&
                slide.progressiveIndex !== undefined &&
                i < slide.progressiveIndex;
              return (
                <p
                  key={i}
                  className="leading-[1.22] break-normal"
                  style={{
                    fontFamily: `"${typography.fontFamily}", "Plus Jakarta Sans", sans-serif`,
                    fontWeight: typography.fontWeight,
                    fontSize: `${scaledFontPx}px`,
                    color: typography.textColor,
                    opacity: isProgressivePrev ? 0.55 : 1,
                    textShadow: typography.textShadow
                      ? `0 ${Math.max(2, Math.round(4 * scale))}px ${Math.max(6, Math.round(18 * scale))}px rgba(0,0,0,0.85)`
                      : 'none',
                    WebkitTextStroke: typography.textOutline
                      ? `${Math.max(1, Math.round(2 * scale))}px ${typography.outlineColor}`
                      : undefined,
                    wordBreak: 'keep-all',
                  }}
                >
                  {line}
                </p>
              );
            })}

            {slide.reference && (
              <p
                className="mt-3 font-medium text-cyan-200/95 tracking-wide"
                style={{
                  fontSize: `${Math.max(10, Math.round(32 * scale))}px`,
                  textShadow: '0 2px 10px rgba(0,0,0,0.9)',
                }}
              >
                {slide.reference}
                {slide.bibleVersion ? ` (${slide.bibleVersion})` : ''}
              </p>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}

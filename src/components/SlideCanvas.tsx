import React, { useMemo, useState } from 'react';
import type { SlideContent, TypographyConfig } from '@/src/types';
import { computeDynamicLayout } from '@/src/utils/dynamicLyrics';

interface SlideCanvasProps {
  slide?: SlideContent | null;
  fallbackBackgroundUrl?: string;
  fallbackBackgroundType?: 'image' | 'video' | 'color';
  typography: TypographyConfig;
  isBlackScreen?: boolean;
  isClearScreen?: boolean;
  isLogoScreen?: boolean;
  isEmergencyScreen?: boolean;
  churchName?: string;
  emergencyMessage?: string;
  alertMessage?: string;
  alertVisible?: boolean;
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
  isLogoScreen = false,
  isEmergencyScreen = false,
  churchName = 'Gereja Kristen Modern',
  emergencyMessage = '',
  alertMessage = '',
  alertVisible = false,
  scale = 1,
  className = '',
  activeMediaUrl,
  activeMediaType,
  mediaIsPlaying = true,
  mediaVolume = 1,
}: SlideCanvasProps) {
  const videoRef = React.useRef<HTMLVideoElement | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  // Item-level background (fallbackBackgroundUrl) takes priority when slide doesn't define a custom override,
  // and routed active media always takes highest priority.
  const bgUrl =
    activeMediaUrl && activeMediaType !== 'audio'
      ? activeMediaUrl
      : fallbackBackgroundUrl || slide?.backgroundUrl || '/src/assets/images/bg_worship_light_rays_1795844114752.jpg';

  const bgType =
    activeMediaUrl && activeMediaType === 'video'
      ? 'video'
      : fallbackBackgroundUrl
      ? fallbackBackgroundType
      : slide?.backgroundType || fallbackBackgroundType;

  const isRoutedVideo = Boolean(activeMediaUrl && activeMediaType === 'video');

  React.useEffect(() => {
    setImgFailed(false);
  }, [bgUrl]);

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

  const scaledFontPx = Math.max(10, Math.round(layout.fontSize * scale));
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
      className={`relative w-full h-full bg-gradient-to-br from-[#0b1021] via-[#131a35] to-[#080b14] overflow-hidden select-none ${className}`}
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
      ) : bgType !== 'color' && bgUrl && !imgFailed ? (
        <img
          src={bgUrl}
          alt={slide?.label || 'Latar Ibadah'}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="absolute inset-0 w-full h-full object-cover"
        />
      ) : null}

      {/* Contrast Overlay Scrim */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          backgroundColor: `rgba(5, 7, 15, ${typography.backgroundOverlayOpacity ?? 0.38})`,
        }}
      />

      {/* EasyWorship Logo Screen or Emergency Screen */}
      {isLogoScreen || isEmergencyScreen ? (
        <div className="relative z-10 w-full h-full flex flex-col items-center justify-center p-6 bg-black/45 backdrop-blur-[2px]">
          <div className="max-w-4xl text-center space-y-2">
            <p
              className="font-display font-bold text-white tracking-tight leading-tight"
              style={{
                fontSize: `${Math.max(14, Math.round(76 * scale))}px`,
                textShadow: '0 4px 24px rgba(0,0,0,0.85)',
              }}
            >
              {isEmergencyScreen && emergencyMessage ? emergencyMessage : churchName}
            </p>
            {isLogoScreen && !isEmergencyScreen && (
              <p
                className="font-sans font-medium text-amber-200/90 tracking-wide"
                style={{
                  fontSize: `${Math.max(9, Math.round(30 * scale))}px`,
                  textShadow: '0 2px 12px rgba(0,0,0,0.85)',
                }}
              >
                Selamat Datang di Ibadah — Tuhan Yesus Memberkati
              </p>
            )}
          </div>
        </div>
      ) : !isClearScreen && slide ? (
        <div
          key={`${slide.id}-${displayText}`}
          className={`relative z-10 w-full h-full flex flex-col ${transitionClass}`}
          style={{
            justifyContent,
            padding: `${safePadPct}%`,
            paddingBottom: alertVisible && alertMessage ? `${Math.max(safePadPct, 12)}%` : `${safePadPct}%`,
            textAlign,
          }}
        >
          <div
            className="w-full rounded-xl px-4 py-2"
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
                      ? `0 ${Math.max(2, Math.round(4 * scale))}px ${Math.max(6, Math.round(18 * scale))}px rgba(0,0,0,0.9)`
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
                className="mt-3 font-medium text-amber-200/95 tracking-wide"
                style={{
                  fontSize: `${Math.max(9, Math.round(32 * scale))}px`,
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

      {/* EasyWorship Live Alert / Lower-Third Bar (overlays cleanly without interrupting lyrics) */}
      {alertVisible && alertMessage.trim() && (
        <div
          className="absolute inset-x-0 bottom-0 z-20 bg-slate-950/90 border-t border-amber-400/60 px-6 flex items-center justify-center"
          style={{
            paddingTop: `${Math.max(4, Math.round(16 * scale))}px`,
            paddingBottom: `${Math.max(4, Math.round(16 * scale))}px`,
          }}
        >
          <p
            className="font-display font-semibold text-amber-200 text-center truncate"
            style={{ fontSize: `${Math.max(9, Math.round(34 * scale))}px` }}
          >
            {alertMessage}
          </p>
        </div>
      )}
    </div>
  );
}

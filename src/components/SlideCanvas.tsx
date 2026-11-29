import React, { useMemo, useState } from 'react';
import type { SlideContent, TypographyConfig } from '@/src/types';
import { computeDynamicLayout } from '@/src/utils/dynamicLyrics';

interface SlideCanvasProps {
  slide?: SlideContent | null;
  nextSlideText?: string | null;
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
  nextSlideText,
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

  const applyCase = (val: string) => (typography.uppercaseLyrics ? val.toUpperCase() : val);

  const isProgressiveDualLine = typography.displayMode === 'progressive';

  const progressivePair = useMemo(() => {
    if (!slide) return { activeLine: '', previewLine: '' };
    const firstLine = (slide.text || slide.lines?.[0] || '').split('\n')[0]?.trim() || '';
    const explicitNext = slide.nextLinePreview?.trim() || '';
    const fallbackSecondFromSlide =
      !explicitNext && slide.lines && slide.lines.length > 1 ? slide.lines[1]?.trim() || '' : '';
    const fallbackFromNextSlide =
      !explicitNext && !fallbackSecondFromSlide && nextSlideText
        ? nextSlideText.split('\n')[0]?.trim() || ''
        : '';

    const rawNext = explicitNext || fallbackSecondFromSlide || fallbackFromNextSlide;
    const previewLine = rawNext && rawNext !== firstLine ? rawNext : '';

    return {
      activeLine: applyCase(firstLine),
      previewLine: applyCase(previewLine),
    };
  }, [slide, nextSlideText, typography.uppercaseLyrics]);

  const displayText = useMemo(() => {
    if (!slide) return '';
    if (isProgressiveDualLine) {
      return progressivePair.activeLine;
    }
    return applyCase(slide.text || '');
  }, [slide, isProgressiveDualLine, progressivePair.activeLine, typography.uppercaseLyrics]);

  const layout = useMemo(
    () =>
      computeDynamicLayout(
        displayText,
        isProgressiveDualLine
          ? { ...typography, maxFontSize: Math.min(typography.maxFontSize, 96) }
          : typography,
        1920,
        1080
      ),
    [displayText, typography, isProgressiveDualLine]
  );

  const previewLineLayout = useMemo(() => {
    if (!isProgressiveDualLine || !progressivePair.previewLine) return null;
    return computeDynamicLayout(
      progressivePair.previewLine,
      {
        ...typography,
        maxFontSize: Math.max(typography.minFontSize, Math.round(layout.fontSize * 0.68)),
        minFontSize: Math.max(24, Math.round(typography.minFontSize * 0.72)),
        manualFontSize: null,
      },
      1920,
      1080
    );
  }, [isProgressiveDualLine, progressivePair.previewLine, typography, layout.fontSize]);

  const scaledFontPx = Math.max(10, Math.round(layout.fontSize * scale));
  const scaledPreviewPx = previewLineLayout
    ? Math.max(9, Math.round(previewLineLayout.fontSize * scale))
    : Math.max(9, Math.round(scaledFontPx * 0.66));
  const safePadPct = typography.safeAreaPaddingPct ?? 8;

  const justifyContent =
    typography.verticalAlign === 'top'
      ? 'flex-start'
      : typography.verticalAlign === 'bottom'
      ? 'flex-end'
      : 'center';

  const textAlign = typography.textAlign || 'center';
  const dividerMarginClass =
    textAlign === 'left' ? 'mr-auto' : textAlign === 'right' ? 'ml-auto' : 'mx-auto';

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

  const textShadowStyle = typography.textShadow
    ? `0 ${Math.max(2, Math.round(4 * scale))}px ${Math.max(6, Math.round(18 * scale))}px rgba(0,0,0,0.9)`
    : 'none';
  const textOutlineStyle = typography.textOutline
    ? `${Math.max(1, Math.round(2 * scale))}px ${typography.outlineColor}`
    : undefined;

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
          className="relative z-10 w-full h-full flex flex-col"
          style={{
            justifyContent,
            padding: `${safePadPct}%`,
            paddingBottom: alertVisible && alertMessage ? `${Math.max(safePadPct, 12)}%` : `${safePadPct}%`,
            textAlign,
          }}
        >
          {isProgressiveDualLine ? (
            /* SINGLE-CONTAINER PROGRESSIVE LYRICS DISPLAY (DUAL-LINE PREVIEW) */
            <div
              className="w-full rounded-2xl border border-white/12 backdrop-blur-[2px] transition-all duration-300 ease-out"
              style={{
                backgroundColor: `rgba(6, 9, 18, ${Math.max(0.32, typography.textBackgroundOpacity || 0)})`,
                padding: `${Math.max(8, Math.round(32 * scale))}px ${Math.max(12, Math.round(44 * scale))}px`,
              }}
            >
              {/* Primary Active Lyric Line */}
              <div
                key={`prog-active-${slide.id}-${progressivePair.activeLine}`}
                className={`${transitionClass}`}
              >
                {layout.lines.map((line, i) => (
                  <p
                    key={i}
                    className="leading-[1.2] whitespace-pre-wrap break-words tracking-tight"
                    style={{
                      fontFamily: `"${typography.fontFamily}", "Plus Jakarta Sans", sans-serif`,
                      fontWeight: typography.fontWeight,
                      fontSize: `${scaledFontPx}px`,
                      color: typography.textColor,
                      textShadow: textShadowStyle,
                      WebkitTextStroke: textOutlineStyle,
                    }}
                  >
                    {line}
                  </p>
                ))}
              </div>

              {/* Dual-Line Preview: Upcoming Next Line Inside the Same Container */}
              {progressivePair.previewLine && (
                <>
                  <div
                    className={`${dividerMarginClass} bg-white/20`}
                    style={{
                      width: `${Math.max(24, Math.round(110 * scale))}px`,
                      height: `${Math.max(1, Math.round(2 * scale))}px`,
                      marginTop: `${Math.max(5, Math.round(22 * scale))}px`,
                      marginBottom: `${Math.max(5, Math.round(18 * scale))}px`,
                    }}
                  />
                  <div
                    key={`prog-next-${slide.id}-${progressivePair.previewLine}`}
                    className="transition-opacity duration-300 ease-out"
                  >
                    {(previewLineLayout?.lines ?? [progressivePair.previewLine]).map((nextLn, i) => (
                      <p
                        key={i}
                        className="leading-[1.26] whitespace-pre-wrap break-words"
                        style={{
                          fontFamily: `"${typography.fontFamily}", "Plus Jakarta Sans", sans-serif`,
                          fontWeight: Math.max(400, typography.fontWeight - 200),
                          fontSize: `${scaledPreviewPx}px`,
                          color: typography.textColor,
                          opacity: 0.56,
                          textShadow: textShadowStyle,
                        }}
                      >
                        {nextLn}
                      </p>
                    ))}
                  </div>
                </>
              )}

              {slide.reference && (
                <p
                  className="font-medium text-amber-200/95 tracking-wide"
                  style={{
                    marginTop: `${Math.max(6, Math.round(18 * scale))}px`,
                    fontSize: `${Math.max(9, Math.round(30 * scale))}px`,
                    textShadow: '0 2px 10px rgba(0,0,0,0.9)',
                  }}
                >
                  {slide.reference}
                  {slide.bibleVersion ? ` (${slide.bibleVersion})` : ''}
                </p>
              )}
            </div>
          ) : (
            /* STANDARD SINGLE-LINE / DOUBLE-LINE / PARAGRAPH DISPLAY */
            <div
              key={`${slide.id}-${displayText}`}
              className={`w-full rounded-xl px-4 py-2 ${transitionClass}`}
              style={{
                backgroundColor:
                  typography.textBackgroundOpacity > 0
                    ? `rgba(0, 0, 0, ${typography.textBackgroundOpacity})`
                    : 'transparent',
              }}
            >
              {layout.lines.map((line, i) => (
                <p
                  key={i}
                  className="leading-[1.22] whitespace-pre-wrap break-words"
                  style={{
                    fontFamily: `"${typography.fontFamily}", "Plus Jakarta Sans", sans-serif`,
                    fontWeight: typography.fontWeight,
                    fontSize: `${scaledFontPx}px`,
                    color: typography.textColor,
                    textShadow: textShadowStyle,
                    WebkitTextStroke: textOutlineStyle,
                  }}
                >
                  {line}
                </p>
              ))}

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
          )}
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

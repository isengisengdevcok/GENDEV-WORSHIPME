import React, { useMemo, useState } from 'react';
import type { SlideContent, TypographyConfig } from '@/src/types';
import { computeDynamicLayout } from '@/src/utils/dynamicLyrics';
import { isStructuredScheduleSlide, looksLikeRosterSlide, parseRosterContent } from '@/src/utils/scheduleSlides';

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

  const isRosterSlide = useMemo(() => looksLikeRosterSlide(slide), [slide]);
  const isPrayerOrStructuredSlide = useMemo(
    () => !isRosterSlide && isStructuredScheduleSlide(slide) && (slide?.lines?.length ?? 0) >= 2,
    [slide, isRosterSlide]
  );
  const parsedRoster = useMemo(
    () => (isRosterSlide && slide ? parseRosterContent(slide.text || '', slide.label || '') : null),
    [isRosterSlide, slide]
  );

  // Never split Jadwal Pelayanan (roster) or structured Doa/Pengumuman slides into progressive single-line lyric mode
  const isTwoWordsProgressive =
    typography.displayMode === 'two_words_progressive' && !isRosterSlide && !isStructuredScheduleSlide(slide);
  const isProgressiveDualLine =
    typography.displayMode === 'progressive' && !isRosterSlide && !isStructuredScheduleSlide(slide);

  const twoWordsData = useMemo(() => {
    if (!slide || !isTwoWordsProgressive) return { activeLines: [] as string[], previewLines: [] as string[] };
    const rawActive =
      slide.lines && slide.lines.length > 0
        ? slide.lines.slice(0, 2)
        : (slide.text || '')
            .split('\n')
            .map((l) => l.trim())
            .filter(Boolean)
            .slice(0, 2);

    const rawNextSource = slide.nextLinePreview || nextSlideText || '';
    const rawPreview = rawNextSource
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, 2);

    return {
      activeLines: rawActive.map(applyCase),
      previewLines: rawPreview.map(applyCase),
    };
  }, [slide, isTwoWordsProgressive, nextSlideText, typography.uppercaseLyrics]);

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
    if (isTwoWordsProgressive) {
      return twoWordsData.activeLines.join('\n');
    }
    if (isProgressiveDualLine) {
      return progressivePair.activeLine;
    }
    return applyCase(slide.text || '');
  }, [slide, isTwoWordsProgressive, twoWordsData.activeLines, isProgressiveDualLine, progressivePair.activeLine, typography.uppercaseLyrics]);

  const layout = useMemo(
    () =>
      computeDynamicLayout(
        displayText,
        isTwoWordsProgressive
          ? {
              ...typography,
              maxFontSize: typography.manualFontSize
                ? typography.manualFontSize
                : Math.max(typography.maxFontSize, 128),
              minFontSize: Math.max(typography.minFontSize, 58),
              safeAreaPaddingPct: Math.min(typography.safeAreaPaddingPct ?? 8, 5),
            }
          : isProgressiveDualLine
          ? {
              ...typography,
              maxFontSize: typography.manualFontSize
                ? typography.manualFontSize
                : Math.max(typography.maxFontSize, 116),
              minFontSize: Math.max(typography.minFontSize, 46),
              safeAreaPaddingPct: Math.min(typography.safeAreaPaddingPct ?? 8, 6),
            }
          : typography,
        1920,
        1080
      ),
    [displayText, typography, isTwoWordsProgressive, isProgressiveDualLine]
  );

  const previewLineLayout = useMemo(() => {
    if (!isProgressiveDualLine || !progressivePair.previewLine) return null;
    const targetNextMax = Math.max(44, Math.min(76, Math.round(layout.fontSize * 0.64)));
    return computeDynamicLayout(
      progressivePair.previewLine,
      {
        ...typography,
        maxFontSize: targetNextMax,
        minFontSize: Math.max(32, Math.round(targetNextMax * 0.68)),
        safeAreaPaddingPct: Math.min(typography.safeAreaPaddingPct ?? 8, 6),
        manualFontSize: null,
      },
      1920,
      1080
    );
  }, [isProgressiveDualLine, progressivePair.previewLine, typography, layout.fontSize]);

  const scaledFontPx = Math.max(11, Math.round(layout.fontSize * scale));
  const scaledPreviewPx = previewLineLayout
    ? Math.max(9, Math.round(previewLineLayout.fontSize * scale))
    : Math.max(9, Math.round(scaledFontPx * 0.6));
  const safePadPct =
    isProgressiveDualLine || isTwoWordsProgressive
      ? Math.min(typography.safeAreaPaddingPct ?? 8, 6)
      : typography.safeAreaPaddingPct ?? 8;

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

  const textShadowStyle = typography.textShadow
    ? `0 ${Math.max(2, Math.round(5 * scale))}px ${Math.max(8, Math.round(24 * scale))}px rgba(0,0,0,0.95), 0 ${Math.max(1, Math.round(2 * scale))}px ${Math.max(3, Math.round(8 * scale))}px rgba(0,0,0,0.88)`
    : 'none';
  const previewShadowStyle = typography.textShadow
    ? `0 ${Math.max(1, Math.round(3 * scale))}px ${Math.max(6, Math.round(16 * scale))}px rgba(0,0,0,0.88)`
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
          {isRosterSlide && parsedRoster ? (
            /* STRUCTURED JADWAL PELAYANAN / ROSTER PROJECTOR LAYOUT — LARGE, CRISP, ALIGNED COLONS */
            (() => {
              const rowCount = parsedRoster.rows.length;
              const useTwoCols = rowCount >= 12;
              const titlePx = Math.max(
                13,
                Math.round((rowCount <= 5 ? 76 : rowCount <= 8 ? 68 : rowCount <= 11 ? 60 : 54) * scale)
              );
              const rowPx = Math.max(
                10,
                Math.round((rowCount <= 5 ? 58 : rowCount <= 8 ? 50 : rowCount <= 11 ? 42 : 36) * scale)
              );
              const rowGapPx = Math.max(
                3,
                Math.round((rowCount <= 5 ? 18 : rowCount <= 8 ? 14 : rowCount <= 11 ? 10 : 8) * scale)
              );
              const colGapPx = Math.max(6, Math.round(22 * scale));

              return (
                <div
                  key={`roster-${slide.id}-${slide.text}`}
                  className={`w-full h-full flex flex-col items-center justify-center ${transitionClass}`}
                  style={{
                    backgroundColor:
                      typography.textBackgroundOpacity > 0
                        ? `rgba(0, 0, 0, ${typography.textBackgroundOpacity})`
                        : 'transparent',
                    borderRadius:
                      typography.textBackgroundOpacity > 0 ? `${Math.max(8, Math.round(20 * scale))}px` : undefined,
                  }}
                >
                  {parsedRoster.heading && (
                    <div
                      className="w-full text-center flex flex-col items-center"
                      style={{ marginBottom: `${Math.max(8, Math.round(30 * scale))}px` }}
                    >
                      <h2
                        className="font-display font-extrabold tracking-[0.04em] uppercase leading-[1.12]"
                        style={{
                          fontFamily: `"${typography.fontFamily}", "Plus Jakarta Sans", sans-serif`,
                          fontSize: `${titlePx}px`,
                          color: '#FEF08A',
                          textShadow: textShadowStyle,
                          WebkitTextStroke: textOutlineStyle,
                        }}
                      >
                        {parsedRoster.heading}
                      </h2>
                      <div
                        className="rounded-full bg-gradient-to-r from-transparent via-amber-300/90 to-transparent"
                        style={{
                          marginTop: `${Math.max(4, Math.round(14 * scale))}px`,
                          height: `${Math.max(1.5, Math.round(3.5 * scale))}px`,
                          width: '56%',
                        }}
                      />
                    </div>
                  )}

                  {useTwoCols ? (
                    <div
                      className="grid grid-cols-2 w-full max-w-[94%] mx-auto"
                      style={{ columnGap: `${Math.max(12, Math.round(48 * scale))}px`, rowGap: `${rowGapPx}px` }}
                    >
                      {parsedRoster.rows.map((r, idx) => (
                        <div
                          key={idx}
                          className="grid items-baseline text-left"
                          style={{
                            gridTemplateColumns: 'minmax(0, 44%) auto minmax(0, 56%)',
                            columnGap: `${Math.max(4, Math.round(14 * scale))}px`,
                            fontFamily: `"${typography.fontFamily}", "Plus Jakarta Sans", sans-serif`,
                            fontSize: `${rowPx}px`,
                            lineHeight: 1.2,
                            textShadow: textShadowStyle,
                          }}
                        >
                          <span className="font-bold text-amber-200 tracking-wide truncate">{r.role}</span>
                          <span className="font-bold text-amber-300/90">:</span>
                          <span className="font-extrabold text-white tracking-wide truncate">{r.person}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div
                      className="inline-grid max-w-[92%] mx-auto text-left"
                      style={{
                        gridTemplateColumns: 'max-content auto minmax(0, 1fr)',
                        columnGap: `${colGapPx}px`,
                        rowGap: `${rowGapPx}px`,
                        fontFamily: `"${typography.fontFamily}", "Plus Jakarta Sans", sans-serif`,
                        fontSize: `${rowPx}px`,
                        lineHeight: 1.22,
                        textShadow: textShadowStyle,
                        WebkitTextStroke: textOutlineStyle,
                      }}
                    >
                      {parsedRoster.rows.map((r, idx) => (
                        <React.Fragment key={idx}>
                          <span className="font-bold text-amber-200 tracking-[0.03em] whitespace-nowrap">
                            {r.role}
                          </span>
                          <span className="font-bold text-amber-300/95">:</span>
                          <span className="font-extrabold text-white tracking-[0.02em] break-words">
                            {r.person}
                          </span>
                        </React.Fragment>
                      ))}
                    </div>
                  )}

                  {parsedRoster.extraLines.length > 0 && (
                    <div
                      className="text-center max-w-[88%]"
                      style={{ marginTop: `${Math.max(6, Math.round(24 * scale))}px` }}
                    >
                      {parsedRoster.extraLines.map((ln, idx) => (
                        <p
                          key={idx}
                          className="font-semibold text-white/95 leading-snug"
                          style={{
                            fontSize: `${Math.max(10, Math.round(rowPx * 0.85))}px`,
                            textShadow: textShadowStyle,
                          }}
                        >
                          {ln}
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              );
            })()
          ) : isPrayerOrStructuredSlide ? (
            /* STRUCTURED DOA-DOA / PENGUMUMAN / POIN KHOTBAH LAYOUT — BIG HEADER + CRISP LIST */
            (() => {
              const allLines = (slide.text || '')
                .split('\n')
                .map((l) => l.trim())
                .filter(Boolean);
              const hasListBody = allLines.length >= 2 && allLines[0].length <= 48 && !/^\d+[.)]|^[•\-*]/.test(allLines[0]);
              const heading = hasListBody ? allLines[0] : slide.label || '';
              const bodyLines = hasListBody ? allLines.slice(1) : allLines;
              const isNumberedOrBulleted = bodyLines.some((l) => /^\d+[.)]|^[•\-*]/.test(l));
              const lineCount = bodyLines.length;
              const headingPx = Math.max(13, Math.round((lineCount <= 4 ? 72 : lineCount <= 7 ? 64 : 56) * scale));
              const bodyPx = Math.max(10, Math.round((lineCount <= 4 ? 56 : lineCount <= 6 ? 48 : lineCount <= 8 ? 42 : 36) * scale));

              return (
                <div
                  key={`structured-${slide.id}-${slide.text}`}
                  className={`w-full h-full flex flex-col items-center justify-center ${transitionClass}`}
                >
                  {heading && (
                    <div
                      className="w-full text-center flex flex-col items-center"
                      style={{ marginBottom: `${Math.max(8, Math.round(28 * scale))}px` }}
                    >
                      <h2
                        className="font-display font-extrabold tracking-[0.03em] uppercase leading-[1.15]"
                        style={{
                          fontFamily: `"${typography.fontFamily}", "Plus Jakarta Sans", sans-serif`,
                          fontSize: `${headingPx}px`,
                          color: '#FEF08A',
                          textShadow: textShadowStyle,
                          WebkitTextStroke: textOutlineStyle,
                        }}
                      >
                        {heading}
                      </h2>
                      <div
                        className="rounded-full bg-gradient-to-r from-transparent via-amber-300/85 to-transparent"
                        style={{
                          marginTop: `${Math.max(4, Math.round(14 * scale))}px`,
                          height: `${Math.max(1.5, Math.round(3 * scale))}px`,
                          width: '46%',
                        }}
                      />
                    </div>
                  )}

                  <div
                    className={`max-w-[90%] mx-auto flex flex-col ${isNumberedOrBulleted ? 'text-left' : 'text-center'}`}
                    style={{ rowGap: `${Math.max(5, Math.round(18 * scale))}px` }}
                  >
                    {bodyLines.map((ln, idx) => (
                      <p
                        key={idx}
                        className="leading-[1.28] whitespace-pre-wrap break-words"
                        style={{
                          fontFamily: `"${typography.fontFamily}", "Plus Jakarta Sans", sans-serif`,
                          fontWeight: Math.max(typography.fontWeight, 700),
                          fontSize: `${bodyPx}px`,
                          color: typography.textColor,
                          textShadow: textShadowStyle,
                          WebkitTextStroke: textOutlineStyle,
                        }}
                      >
                        {ln}
                      </p>
                    ))}
                  </div>
                </div>
              );
            })()
          ) : isTwoWordsProgressive ? (
            /* 2 KATA PER BARIS + 2 BARIS KEBAWAH + PROGRESIF LANJUTAN (FRAMELESS, ULTRA-LARGE) */
            (() => {
              const activePx = Math.max(13, Math.round(Math.min(layout.fontSize, 134) * scale));
              const nextPx = Math.max(10, Math.round(Math.max(46, Math.min(76, layout.fontSize * 0.56)) * scale));
              return (
                <div
                  className="w-full mx-auto flex flex-col justify-center transition-all duration-300 ease-out"
                  style={{
                    backgroundColor:
                      typography.textBackgroundOpacity > 0
                        ? `rgba(0, 0, 0, ${typography.textBackgroundOpacity})`
                        : 'transparent',
                    borderRadius:
                      typography.textBackgroundOpacity > 0 ? `${Math.max(8, Math.round(20 * scale))}px` : undefined,
                    padding:
                      typography.textBackgroundOpacity > 0
                        ? `${Math.max(6, Math.round(24 * scale))}px ${Math.max(10, Math.round(36 * scale))}px`
                        : '0',
                  }}
                >
                  {/* 2 Active Lines (2 words per line, stacked vertically) */}
                  <div
                    key={`twp-active-${slide.id}-${twoWordsData.activeLines.join('|')}`}
                    className={`flex flex-col ${transitionClass}`}
                    style={{ rowGap: `${Math.max(3, Math.round(12 * scale))}px` }}
                  >
                    {twoWordsData.activeLines.map((line, i) => (
                      <p
                        key={i}
                        className="leading-[1.12] whitespace-pre-wrap break-words tracking-[-0.015em]"
                        style={{
                          fontFamily: `"${typography.fontFamily}", "Plus Jakarta Sans", sans-serif`,
                          fontWeight: Math.max(typography.fontWeight, 800),
                          fontSize: `${activePx}px`,
                          color: typography.textColor,
                          textShadow: textShadowStyle,
                          WebkitTextStroke: textOutlineStyle,
                        }}
                      >
                        {line}
                      </p>
                    ))}
                  </div>

                  {/* Progressive Upcoming Continuation (2 words per line, softly dimmed below) */}
                  {twoWordsData.previewLines.length > 0 && (
                    <div
                      key={`twp-next-${slide.id}-${twoWordsData.previewLines.join('|')}`}
                      className="flex flex-col transition-opacity duration-300 ease-out"
                      style={{
                        marginTop: `${Math.max(8, Math.round(30 * scale))}px`,
                        rowGap: `${Math.max(2, Math.round(6 * scale))}px`,
                      }}
                    >
                      {twoWordsData.previewLines.map((nextLn, i) => (
                        <p
                          key={i}
                          className="leading-[1.2] whitespace-pre-wrap break-words"
                          style={{
                            fontFamily: `"${typography.fontFamily}", "Plus Jakarta Sans", sans-serif`,
                            fontWeight: Math.max(500, typography.fontWeight - 200),
                            fontSize: `${nextPx}px`,
                            color: typography.textColor,
                            opacity: 0.56,
                            textShadow: previewShadowStyle,
                          }}
                        >
                          {nextLn}
                        </p>
                      ))}
                    </div>
                  )}

                  {slide.reference && (
                    <p
                      className="font-medium text-amber-200/95 tracking-wide"
                      style={{
                        marginTop: `${Math.max(6, Math.round(20 * scale))}px`,
                        fontSize: `${Math.max(9, Math.round(32 * scale))}px`,
                        textShadow: '0 2px 12px rgba(0,0,0,0.92)',
                      }}
                    >
                      {slide.reference}
                      {slide.bibleVersion ? ` (${slide.bibleVersion})` : ''}
                    </p>
                  )}
                </div>
              );
            })()
          ) : isProgressiveDualLine ? (
            /* FRAMELESS MODERN SINGLE-CONTAINER PROGRESSIVE LYRICS DISPLAY (DUAL-LINE PREVIEW) */
            <div
              className="w-full mx-auto flex flex-col justify-center transition-all duration-300 ease-out"
              style={{
                backgroundColor:
                  typography.textBackgroundOpacity > 0
                    ? `rgba(0, 0, 0, ${typography.textBackgroundOpacity})`
                    : 'transparent',
                borderRadius: typography.textBackgroundOpacity > 0 ? `${Math.max(8, Math.round(20 * scale))}px` : undefined,
                padding:
                  typography.textBackgroundOpacity > 0
                    ? `${Math.max(6, Math.round(24 * scale))}px ${Math.max(10, Math.round(36 * scale))}px`
                    : '0',
              }}
            >
              {/* Primary Active Lyric Line — Huge, Crisp, Center-Focused for Far-Back Legibility */}
              <div
                key={`prog-active-${slide.id}-${progressivePair.activeLine}`}
                className={`${transitionClass}`}
              >
                {layout.lines.map((line, i) => (
                  <p
                    key={i}
                    className="leading-[1.15] whitespace-pre-wrap break-words tracking-[-0.01em]"
                    style={{
                      fontFamily: `"${typography.fontFamily}", "Plus Jakarta Sans", sans-serif`,
                      fontWeight: Math.max(typography.fontWeight, 700),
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

              {/* Dual-Line Preview — Clean Frameless Upcoming Line Directly Below */}
              {progressivePair.previewLine && (
                <div
                  key={`prog-next-${slide.id}-${progressivePair.previewLine}`}
                  className="transition-opacity duration-300 ease-out"
                  style={{
                    marginTop: `${Math.max(6, Math.round(26 * scale))}px`,
                  }}
                >
                  {(previewLineLayout?.lines ?? [progressivePair.previewLine]).map((nextLn, i) => (
                    <p
                      key={i}
                      className="leading-[1.24] whitespace-pre-wrap break-words"
                      style={{
                        fontFamily: `"${typography.fontFamily}", "Plus Jakarta Sans", sans-serif`,
                        fontWeight: Math.max(500, typography.fontWeight - 200),
                        fontSize: `${scaledPreviewPx}px`,
                        color: typography.textColor,
                        opacity: 0.62,
                        textShadow: previewShadowStyle,
                      }}
                    >
                      {nextLn}
                    </p>
                  ))}
                </div>
              )}

              {slide.reference && (
                <p
                  className="font-medium text-amber-200/95 tracking-wide"
                  style={{
                    marginTop: `${Math.max(6, Math.round(20 * scale))}px`,
                    fontSize: `${Math.max(9, Math.round(32 * scale))}px`,
                    textShadow: '0 2px 12px rgba(0,0,0,0.92)',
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

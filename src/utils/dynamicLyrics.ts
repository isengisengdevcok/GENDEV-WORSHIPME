import type {
  LongTextPolicy,
  LyricsDisplayMode,
  SlideContent,
  TypographyConfig,
} from '@/src/types';

export const DEFAULT_TYPOGRAPHY: TypographyConfig = {
  fontFamily: 'Plus Jakarta Sans',
  fontWeight: 700,
  maxFontSize: 108,
  minFontSize: 34,
  manualFontSize: null,
  textColor: '#FFFFFF',
  textAlign: 'center',
  verticalAlign: 'middle',
  textShadow: true,
  textOutline: false,
  outlineColor: '#000000',
  textBackgroundOpacity: 0,
  backgroundOverlayOpacity: 0.35,
  safeAreaPaddingPct: 8,
  displayMode: 'single_line',
  longTextPolicy: 'shrink_then_split',
  uppercaseLyrics: false,
  transition: 'fade',
  transitionDurationMs: 260,
};

function detectSectionType(label: string): SlideContent['sectionType'] {
  const lower = label.toLowerCase();
  if (lower.includes('chorus') || lower.includes('reff')) return 'chorus';
  if (lower.includes('pre-chorus') || lower.includes('pre chorus')) return 'pre-chorus';
  if (lower.includes('bridge')) return 'bridge';
  if (lower.includes('outro') || lower.includes('ending')) return 'outro';
  return 'verse';
}

/**
 * Splits a long single line cleanly at word boundaries without ever breaking words.
 */
export function splitLineAtWordBoundary(line: string, maxChars: number): string[] {
  const trimmed = line.trim();
  if (!trimmed) return [];
  if (trimmed.length <= maxChars) return [trimmed];

  const words = trimmed.split(/\s+/);
  const chunks: string[] = [];
  let current = '';

  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxChars) {
      current = `${current} ${word}`;
    } else {
      chunks.push(current);
      current = word;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

function isGuitarChordLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return false;
  // Matches lines consisting solely of guitar chords like "C  G/B  Am7  Fmaj7  Dm7  G"
  const tokens = trimmed.split(/\s+/);
  if (tokens.length === 0) return false;
  const chordToken = /^[A-G](#|b)?(m|maj|min|dim|aug|sus|add)?\d*(\/[A-G](#|b)?)?$/i;
  return tokens.every((tok) => chordToken.test(tok.replace(/[()|[\]-]/g, '')) && tok.replace(/[()|[\]-]/g, '').length > 0);
}

function normalizeForDedup(text: string): string {
  return text
    .toLowerCase()
    .replace(/\b\d+\s*x\b|\(\s*\d+\s*x\s*\)|x\s*\d+\b/gi, '')
    .replace(/[^a-z0-9\s]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Deduplicates song lyrics so repeated sections (e.g. repeated Chorus/Reff/Bait/Bridge),
 * chord-only lines, and consecutive identical lines never repeat in projection slides.
 */
export function deduplicateSongLyrics(rawLyrics: string): {
  cleanedLyrics: string;
  removedSections: number;
  removedLines: number;
} {
  const lines = rawLyrics.replace(/\r\n/g, '\n').split('\n');
  const sections: Array<{ label: string; lines: string[] }> = [];

  let currentLabel = 'Bait 1';
  let currentLines: string[] = [];
  let verseCounter = 1;
  let removedLines = 0;

  const pushCurrent = () => {
    const dedupedLines: string[] = [];
    let prevNorm = '';
    for (const raw of currentLines) {
      const cleanedLine = raw
        .replace(/\[[A-G](#|b)?(m|maj|min|dim|aug|sus|add)?\d*(\/[A-G](#|b)?)?\]/gi, '')
        .replace(/\(\s*\d+\s*x\s*\)|\(\s*x\s*\d+\s*\)/gi, '')
        .replace(/\s+/g, ' ')
        .trim();
      if (!cleanedLine || isGuitarChordLine(cleanedLine)) {
        removedLines += 1;
        continue;
      }
      if (/^(?:intro|musik|interlude|solo|outro\s*musik|ulangi\s+reff|kembali\s+ke\s+reff|back\s+to\s+chorus)\s*:?$/i.test(cleanedLine)) {
        removedLines += 1;
        continue;
      }
      const norm = normalizeForDedup(cleanedLine);
      if (!norm) continue;
      if (norm === prevNorm) {
        removedLines += 1;
        continue;
      }
      dedupedLines.push(cleanedLine);
      prevNorm = norm;
    }
    if (dedupedLines.length > 0) {
      sections.push({ label: currentLabel, lines: dedupedLines });
    }
    currentLines = [];
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    const headerMatch =
      line.match(/^\[([^\]]+)\]$/) ||
      line.match(/^(Bait\s*\d*|Verse\s*\d*|Chorus\s*\d*|Reff\s*\d*|Bridge\s*\d*|Pre-Chorus\s*\d*|Outro)\s*:?$/i);
    if (headerMatch) {
      pushCurrent();
      currentLabel = headerMatch[1].trim();
      continue;
    }
    if (line === '') {
      if (currentLines.length > 0) {
        pushCurrent();
        verseCounter += 1;
        currentLabel = `Bait ${verseCounter}`;
      }
      continue;
    }
    currentLines.push(line);
  }
  pushCurrent();

  const seenBodies = new Set<string>();
  const uniqueSections: Array<{ label: string; lines: string[] }> = [];
  let removedSections = 0;

  for (const sec of sections) {
    const bodyKey = normalizeForDedup(sec.lines.join(' '));
    if (!bodyKey) continue;
    if (seenBodies.has(bodyKey)) {
      removedSections += 1;
      continue;
    }
    seenBodies.add(bodyKey);
    uniqueSections.push(sec);
  }

  const cleanedLyrics = uniqueSections.map((s) => s.lines.join('\n')).join('\n\n');
  return { cleanedLyrics, removedSections, removedLines };
}

const STANDALONE_SECTION_MARKER_RE =
  /^(?:\[[^\]]+\]|\((?:bait|verse|chorus|reff|refrain|bridge|pre[\s-]*chorus|intro|outro|ending|coda|tag|interlude|instrumental|musik|music|solo|vamp)[^)]*\)|(?:bait|verse|chorus|reff|refrain|bridge|pre[\s-]*chorus|intro|outro|ending|coda|tag|interlude|instrumental)\s*\d*\s*[:\-–—.]*)$/i;

const INLINE_SECTION_PREFIX_RE =
  /^(?:(?:\[(?:bait|verse|chorus|reff|refrain|bridge|pre[\s-]*chorus|intro|outro|ending|coda|tag)[^\]]*\]|\((?:bait|verse|chorus|reff|refrain|bridge|pre[\s-]*chorus|intro|outro|ending|coda|tag)[^)]*\)|(?:bait|verse|chorus|reff|refrain|bridge|pre[\s-]*chorus|intro|outro|ending|coda|tag)\s*\d*)\s*[:\-–—]+\s*)+/i;

/**
 * Removes Chorus/Bait/Verse/Reff/Bridge structural cues from lyric lines so
 * ONLY clean singable worship lyrics ever appear on Preview or Projector screens.
 */
export function stripLyricStructuralMarkers(rawLine: string): string {
  const trimmed = rawLine.trim();
  if (!trimmed) return '';
  if (STANDALONE_SECTION_MARKER_RE.test(trimmed)) return '';
  return trimmed.replace(INLINE_SECTION_PREFIX_RE, '').trim();
}

/**
 * Splits a lyric line into crisp 2-word chunks for ultra-large far-back church legibility.
 */
export function splitLineIntoTwoWordChunks(line: string): string[] {
  const words = line.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  if (words.length <= 2) return [words.join(' ')];

  const chunks: string[] = [];
  for (let i = 0; i < words.length; i += 2) {
    chunks.push(words.slice(i, i + 2).join(' '));
  }
  return chunks;
}

/**
 * Auto Slide Generator: parses raw lyrics with [Bait 1], [Chorus], [Bridge], etc.
 * and creates slides optimized for Single Line, Double Line, Paragraph, or Progressive mode.
 */
export function generateSlidesFromLyrics(
  rawLyrics: string,
  mode: LyricsDisplayMode = 'single_line',
  longTextPolicy: LongTextPolicy = 'shrink_then_split',
  backgroundUrl?: string,
  backgroundType: 'image' | 'video' | 'color' = 'image'
): SlideContent[] {
  const lines = rawLyrics.replace(/\r\n/g, '\n').split('\n');
  const sections: Array<{ label: string; type: SlideContent['sectionType']; lines: string[] }> = [];

  let currentLabel = 'Bait 1';
  let currentLines: string[] = [];
  let verseCounter = 1;

  const pushCurrent = () => {
    const cleaned = currentLines.map((l) => l.trim()).filter(Boolean);
    if (cleaned.length > 0) {
      sections.push({
        label: currentLabel,
        type: detectSectionType(currentLabel),
        lines: cleaned,
      });
    }
    currentLines = [];
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    const headerMatch =
      line.match(/^\[([^\]]+)\]$/) ||
      line.match(/^\((Bait\s*\d*|Verse\s*\d*|Chorus\s*\d*|Reff\s*\d*|Refrain\s*\d*|Bridge\s*\d*|Pre[\s-]*Chorus\s*\d*|Intro|Outro|Ending|Coda|Tag|Interlude|Instrumental)\)$/i) ||
      line.match(/^(Bait\s*\d*|Verse\s*\d*|Chorus\s*\d*|Reff\s*\d*|Refrain\s*\d*|Bridge\s*\d*|Pre[\s-]*Chorus\s*\d*|Intro|Outro|Ending|Coda|Tag|Interlude|Instrumental)\s*[:\-–—.]*$/i);
    if (headerMatch) {
      pushCurrent();
      currentLabel = headerMatch[1].trim();
      continue;
    }
    if (line === '') {
      if (currentLines.length > 0) {
        pushCurrent();
        verseCounter += 1;
        currentLabel = `Bait ${verseCounter}`;
      }
      continue;
    }
    const cleanedLine = stripLyricStructuralMarkers(line);
    if (cleanedLine) {
      currentLines.push(cleanedLine);
    }
  }
  pushCurrent();

  if (sections.length === 0) return [];

  const slides: SlideContent[] = [];
  const maxSafeChars = longTextPolicy === 'auto_split' ? 42 : 68;

  if (mode === 'two_words_progressive') {
    // 2 Kata per Baris + 2 Baris Kebawah + Progresif Lirik:
    // Splits lyrics into ultra-clear 2-word lines, groups 2 lines vertically per slide,
    // and attaches the upcoming 2-word continuation lines as progressive preview below.
    const twoWordBlocks: Array<{
      label: string;
      type: SlideContent['sectionType'];
      activeLines: string[];
      idxInSec: number;
      totalInSec: number;
    }> = [];

    for (const sec of sections) {
      const twoWordLines: string[] = [];
      for (const ln of sec.lines) {
        twoWordLines.push(...splitLineIntoTwoWordChunks(ln));
      }
      const secPairs: string[][] = [];
      for (let i = 0; i < twoWordLines.length; i += 2) {
        secPairs.push(twoWordLines.slice(i, i + 2));
      }
      secPairs.forEach((pair, idxInSec) => {
        twoWordBlocks.push({
          label: sec.label,
          type: sec.type,
          activeLines: pair,
          idxInSec,
          totalInSec: secPairs.length,
        });
      });
    }

    twoWordBlocks.forEach((entry, i) => {
      const nextBlock = twoWordBlocks[i + 1];
      const nextPreview = nextBlock ? nextBlock.activeLines.join('\n') : undefined;
      slides.push({
        id: `slide-${i + 1}`,
        label: `Slide ${i + 1}`,
        sectionType: entry.type,
        text: entry.activeLines.join('\n'),
        lines: entry.activeLines,
        nextLinePreview: nextPreview,
        progressiveIndex: entry.idxInSec,
        backgroundUrl,
        backgroundType,
      });
    });

    return slides;
  }

  if (mode === 'progressive') {
    // Single-Container Progressive Lyrics Display (Dual-Line Preview):
    // Every slide displays the active line in crisp focus + previews the upcoming next line directly underneath.
    const flatLines: Array<{ label: string; type: SlideContent['sectionType']; line: string; idxInSec: number; totalInSec: number }> = [];
    for (const sec of sections) {
      const expanded: string[] = [];
      for (const ln of sec.lines) {
        const parts =
          longTextPolicy === 'auto_split' || (longTextPolicy === 'shrink_then_split' && ln.length > 68)
            ? splitLineAtWordBoundary(ln, maxSafeChars)
            : [ln];
        expanded.push(...parts);
      }
      expanded.forEach((piece, idxInSec) => {
        flatLines.push({
          label: sec.label,
          type: sec.type,
          line: piece,
          idxInSec,
          totalInSec: expanded.length,
        });
      });
    }

    flatLines.forEach((entry, i) => {
      const nextLine = flatLines[i + 1]?.line || '';
      slides.push({
        id: `slide-${i + 1}`,
        label: `${entry.label} (${entry.idxInSec + 1}/${entry.totalInSec})`,
        sectionType: entry.type,
        text: entry.line,
        lines: nextLine ? [entry.line, nextLine] : [entry.line],
        nextLinePreview: nextLine || undefined,
        progressiveIndex: entry.idxInSec,
        backgroundUrl,
        backgroundType,
      });
    });

    return slides;
  }

  for (const sec of sections) {
    if (mode === 'single_line') {
      sec.lines.forEach((ln) => {
        const splitLines =
          longTextPolicy === 'auto_split' || (longTextPolicy === 'shrink_then_split' && ln.length > 68)
            ? splitLineAtWordBoundary(ln, maxSafeChars)
            : [ln];
        splitLines.forEach((piece, idx) => {
          slides.push({
            id: `slide-${slides.length + 1}`,
            label: splitLines.length > 1 ? `${sec.label} (${idx + 1}/${splitLines.length})` : sec.label,
            sectionType: sec.type,
            text: piece,
            lines: [piece],
            backgroundUrl,
            backgroundType,
          });
        });
      });
    } else if (mode === 'double_line') {
      for (let i = 0; i < sec.lines.length; i += 2) {
        const pair = sec.lines.slice(i, i + 2);
        slides.push({
          id: `slide-${slides.length + 1}`,
          label: sec.label,
          sectionType: sec.type,
          text: pair.join('\n'),
          lines: pair,
          backgroundUrl,
          backgroundType,
        });
      }
    } else {
      // Paragraph mode: up to 4 lines per slide
      for (let i = 0; i < sec.lines.length; i += 4) {
        const block = sec.lines.slice(i, i + 4);
        slides.push({
          id: `slide-${slides.length + 1}`,
          label: sec.label,
          sectionType: sec.type,
          text: block.join('\n'),
          lines: block,
          backgroundUrl,
          backgroundType,
        });
      }
    }
  }

  return slides;
}

let measureCanvas: HTMLCanvasElement | null = null;

function measureLineWidthPx(text: string, fontSize: number, fontFamily: string, fontWeight: number): number {
  if (typeof document !== 'undefined') {
    if (!measureCanvas) {
      measureCanvas = document.createElement('canvas');
    }
    const ctx = measureCanvas.getContext('2d');
    if (ctx) {
      ctx.font = `${fontWeight} ${fontSize}px "${fontFamily}", sans-serif`;
      return ctx.measureText(text).width;
    }
  }
  // Deterministic fallback for Node/test environments
  return text.length * fontSize * 0.54;
}

export interface DynamicLayoutResult {
  fontSize: number;
  lines: string[];
  overflowsMinFont: boolean;
  suggestSplit: boolean;
}

/**
 * Computes optimal font size so lyrics are as large and readable as possible
 * inside the safe area without breaking words or overflowing the viewport.
 */
export function computeDynamicLayout(
  rawText: string,
  typography: TypographyConfig,
  viewportWidth = 1920,
  viewportHeight = 1080
): DynamicLayoutResult {
  const safeFactor = 1 - (typography.safeAreaPaddingPct * 2) / 100;
  const maxWidth = viewportWidth * safeFactor;
  const maxHeight = viewportHeight * safeFactor;

  const normalizedText = typography.uppercaseLyrics ? rawText.toUpperCase() : rawText;
  const inputLines = normalizedText
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  if (inputLines.length === 0) {
    return {
      fontSize: typography.maxFontSize,
      lines: [''],
      overflowsMinFont: false,
      suggestSplit: false,
    };
  }

  if (typography.manualFontSize && typography.manualFontSize > 0) {
    return {
      fontSize: typography.manualFontSize,
      lines: inputLines,
      overflowsMinFont: false,
      suggestSplit: false,
    };
  }

  const fits = (lines: string[], size: number): boolean => {
    const lineHeight = size * 1.24;
    if (lines.length * lineHeight > maxHeight) return false;
    for (const ln of lines) {
      if (measureLineWidthPx(ln, size, typography.fontFamily, typography.fontWeight) > maxWidth) {
        return false;
      }
    }
    return true;
  };

  const findMaxFittingSize = (lines: string[]): number => {
    let low = typography.minFontSize;
    let high = typography.maxFontSize;
    let best = -1;

    while (low <= high) {
      const mid = Math.floor((low + high) / 2);
      if (fits(lines, mid)) {
        best = mid;
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }
    return best;
  };

  let bestSize = findMaxFittingSize(inputLines);
  if (bestSize !== -1) {
    return {
      fontSize: bestSize,
      lines: inputLines,
      overflowsMinFont: false,
      suggestSplit: false,
    };
  }

  // Text doesn't fit on one line at minFontSize
  if (typography.displayMode === 'single_line' && typography.longTextPolicy === 'wrap_two_lines') {
    const wrapped = inputLines.flatMap((ln) => {
      const mid = Math.ceil(ln.length / 2);
      return splitLineAtWordBoundary(ln, Math.max(16, mid));
    });
    const wrappedSize = findMaxFittingSize(wrapped);
    if (wrappedSize !== -1) {
      return {
        fontSize: wrappedSize,
        lines: wrapped,
        overflowsMinFont: false,
        suggestSplit: false,
      };
    }
  }

  // Fallback: wrap cleanly at word boundaries and suggest splitting to next slide
  const safeWrapped = inputLines.flatMap((ln) => splitLineAtWordBoundary(ln, 38));
  const fallbackSize = Math.max(typography.minFontSize, findMaxFittingSize(safeWrapped));
  return {
    fontSize: fallbackSize === -1 ? typography.minFontSize : fallbackSize,
    lines: safeWrapped,
    overflowsMinFont: true,
    suggestSplit: true,
  };
}

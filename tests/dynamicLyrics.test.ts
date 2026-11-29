import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TYPOGRAPHY,
  computeDynamicLayout,
  deduplicateSongLyrics,
  generateSlidesFromLyrics,
  splitLineAtWordBoundary,
} from '../src/utils/dynamicLyrics';

const SAMPLE_LYRICS = `[Bait 1]
Saat badai menerpa hidupku
Ku tetap percaya kepadaMu Tuhan
[Chorus]
Engkaulah gunung batuku dan keselamatanku
Takkan goyah selamanya bersamaMu
[Bridge]
Haleluya kupuji namaMu`;

describe('Dynamic Lyrics Engine', () => {
  it('generates single-line slides by default with section metadata', () => {
    const slides = generateSlidesFromLyrics(SAMPLE_LYRICS, 'single_line');
    expect(slides.length).toBe(5);
    expect(slides[0].label).toBe('Bait 1');
    expect(slides[0].sectionType).toBe('verse');
    expect(slides[0].lines).toEqual(['Saat badai menerpa hidupku']);
    expect(slides[2].sectionType).toBe('chorus');
    expect(slides[4].sectionType).toBe('bridge');
  });

  it('supports double_line, paragraph, and progressive slide modes', () => {
    const doubleSlides = generateSlidesFromLyrics(SAMPLE_LYRICS, 'double_line');
    expect(doubleSlides).toHaveLength(3);
    expect(doubleSlides[0].lines).toHaveLength(2);

    const paragraphSlides = generateSlidesFromLyrics(SAMPLE_LYRICS, 'paragraph');
    expect(paragraphSlides).toHaveLength(3);

    const progressiveSlides = generateSlidesFromLyrics(SAMPLE_LYRICS, 'progressive');
    expect(progressiveSlides).toHaveLength(5);
    expect(progressiveSlides[0].text).toBe('Saat badai menerpa hidupku');
    expect(progressiveSlides[0].nextLinePreview).toBe('Ku tetap percaya kepadaMu Tuhan');
    expect(progressiveSlides[0].progressiveIndex).toBe(0);
    expect(progressiveSlides[1].progressiveIndex).toBe(1);
    expect(progressiveSlides[1].lines).toHaveLength(2);
    // Bridges seamlessly from Bait 1 into Chorus preview line
    expect(progressiveSlides[1].nextLinePreview).toBe('Engkaulah gunung batuku dan keselamatanku');
    expect(progressiveSlides[4].nextLinePreview).toBeUndefined();

    const capsLayout = computeDynamicLayout('Kasih Setia Tuhan', {
      ...DEFAULT_TYPOGRAPHY,
      uppercaseLyrics: true,
    });
    expect(capsLayout.lines).toEqual(['KASIH SETIA TUHAN']);
  });

  it('never breaks words mid-word when splitting long lines', () => {
    const longLine = 'Kasih setia Tuhan selalu baru setiap pagi dan menuntun langkah umatNya';
    const pieces = splitLineAtWordBoundary(longLine, 28);
    expect(pieces.length).toBeGreaterThan(1);
    for (const p of pieces) {
      expect(p.length).toBeLessThanOrEqual(28);
    }
    expect(pieces.join(' ')).toBe(longLine);
  });

  it('scales font size down smoothly within min/max bounds for long text', () => {
    const shortLayout = computeDynamicLayout('Haleluya', DEFAULT_TYPOGRAPHY, 1920, 1080);
    const mediumLayout = computeDynamicLayout(
      'Engkaulah gunung batuku dan tempat perlindunganku selamanya',
      DEFAULT_TYPOGRAPHY,
      1920,
      1080
    );
    expect(shortLayout.fontSize).toBe(DEFAULT_TYPOGRAPHY.maxFontSize);
    expect(mediumLayout.fontSize).toBeLessThan(shortLayout.fontSize);
    expect(mediumLayout.fontSize).toBeGreaterThanOrEqual(DEFAULT_TYPOGRAPHY.minFontSize);
    expect(mediumLayout.overflowsMinFont).toBe(false);
  });

  it('respects manual font size override and wrap_two_lines policy', () => {
    const manual = computeDynamicLayout('Puji Tuhan', {
      ...DEFAULT_TYPOGRAPHY,
      manualFontSize: 72,
    });
    expect(manual.fontSize).toBe(72);

    const veryLong =
      'Segala kemuliaan hormat dan kuasa hanya bagi Dia Sang Raja segala raja yang bertahta di tempat maha tinggi sampai selama-lamanya';
    const wrapped = computeDynamicLayout(veryLong, {
      ...DEFAULT_TYPOGRAPHY,
      longTextPolicy: 'wrap_two_lines',
      minFontSize: 44,
    });
    expect(wrapped.lines.length).toBeGreaterThanOrEqual(2);
  });

  it('deduplicates repeated sections, consecutive lines, guitar chords, and (2x) cues', () => {
    const dirtyLyrics = `[Bait 1]
G          D/F#      Em7
Saat ku masuk ke hadirat-Mu (2x)
Saat ku masuk ke hadirat-Mu
[Chorus]
[C]Kasih-Mu [G]tiada berkesudahan
Ulangi Reff
[Chorus]
Kasih-Mu tiada berkesudahan
[Bridge]
Haleluya kupuji nama-Mu`;

    const res = deduplicateSongLyrics(dirtyLyrics);
    expect(res.removedSections + res.removedLines).toBeGreaterThan(0);
    expect(res.cleanedLyrics).not.toContain('D/F#');
    expect(res.cleanedLyrics).not.toContain('(2x)');
    expect(res.cleanedLyrics).not.toContain('Ulangi Reff');
    expect(res.cleanedLyrics).not.toContain('[C]');
    // Chorus should appear exactly once
    const chorusMatches = res.cleanedLyrics.match(/Kasih-Mu tiada berkesudahan/g) ?? [];
    expect(chorusMatches).toHaveLength(1);
    expect(res.cleanedLyrics).toContain('Haleluya kupuji nama-Mu');
  });
});

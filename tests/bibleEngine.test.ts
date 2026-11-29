import { describe, expect, it } from 'vitest';
import {
  BIBLE_BOOKS,
  parseAndValidateBibleImport,
  parseIndonesianBibleVoiceQuery,
  replaceIndonesianSpokenNumbers,
} from '../src/utils/bibleEngine';

describe('Bible Engine & Indonesian Voice Search Parser', () => {
  it('contains all 66 canonical books with Indonesian & English aliases', () => {
    expect(BIBLE_BOOKS).toHaveLength(66);
    expect(BIBLE_BOOKS[0].nameId).toBe('Kejadian');
    expect(BIBLE_BOOKS[65].nameId).toBe('Wahyu');
  });

  it('converts spoken Indonesian number phrases accurately', () => {
    expect(replaceIndonesianSpokenNumbers('dua puluh tiga')).toBe('23');
    expect(replaceIndonesianSpokenNumbers('enam belas')).toBe('16');
    expect(replaceIndonesianSpokenNumbers('seratus sembilan belas')).toBe('119');
  });

  it('parses Indonesian Bible voice references, multi-chapter ranges, and thematic queries', () => {
    const ref1 = parseIndonesianBibleVoiceQuery('Yohanes tiga ayat enam belas');
    expect(ref1.intent).toBe('reference');
    expect(ref1.bookName).toBe('Yohanes');
    expect(ref1.chapter).toBe(3);
    expect(ref1.verse).toBe(16);

    const ref2 = parseIndonesianBibleVoiceQuery('Mazmur pasal dua puluh tiga');
    expect(ref2.intent).toBe('reference');
    expect(ref2.bookName).toBe('Mazmur');
    expect(ref2.chapter).toBe(23);
    expect(ref2.verse).toBeUndefined();

    const chRange1 = parseIndonesianBibleVoiceQuery('Yohanes pasal 1-10');
    expect(chRange1.intent).toBe('reference');
    expect(chRange1.bookName).toBe('Yohanes');
    expect(chRange1.chapter).toBe(1);
    expect(chRange1.chapterEnd).toBe(10);
    expect(chRange1.verse).toBeUndefined();

    const chRangeSpoken = parseIndonesianBibleVoiceQuery('Tampilkan Yohanes pasal satu sampai sepuluh');
    expect(chRangeSpoken.intent).toBe('reference');
    expect(chRangeSpoken.bookName).toBe('Yohanes');
    expect(chRangeSpoken.chapter).toBe(1);
    expect(chRangeSpoken.chapterEnd).toBe(10);

    const verseRange = parseIndonesianBibleVoiceQuery('Yohanes pasal 1 ayat 1-10');
    expect(verseRange.intent).toBe('reference');
    expect(verseRange.bookName).toBe('Yohanes');
    expect(verseRange.chapter).toBe(1);
    expect(verseRange.verse).toBe(1);
    expect(verseRange.verseEnd).toBe(10);

    const crossChapter = parseIndonesianBibleVoiceQuery('Yohanes 1:1-2:5');
    expect(crossChapter.intent).toBe('reference');
    expect(crossChapter.bookName).toBe('Yohanes');
    expect(crossChapter.chapter).toBe(1);
    expect(crossChapter.verse).toBe(1);
    expect(crossChapter.chapterEnd).toBe(2);
    expect(crossChapter.verseEnd).toBe(5);

    const numberedBook = parseIndonesianBibleVoiceQuery('1 Yohanes pasal 1-3');
    expect(numberedBook.intent).toBe('reference');
    expect(numberedBook.bookName).toBe('1 Yohanes');
    expect(numberedBook.chapter).toBe(1);
    expect(numberedBook.chapterEnd).toBe(3);

    const theme1 = parseIndonesianBibleVoiceQuery('Cari ayat tentang kasih');
    expect(theme1.intent).toBe('thematic');
    expect(theme1.searchQuery).toBe('kasih');

    const theme2 = parseIndonesianBibleVoiceQuery('Ayat tentang Tuhan sebagai gembala');
    expect(theme2.intent).toBe('thematic');
    expect(theme2.searchQuery).toBe('tuhan sebagai gembala');
  });

  it('imports and validates USFM, OSIS XML, Zefania XML, JSON, CSV, and TXT formats', () => {
    const usfm = `\\id JHN\n\\c 3\n\\v 16 Karena begitu besar kasih Allah akan dunia ini.`;
    const usfmRes = parseAndValidateBibleImport('john.usfm', usfm);
    expect(usfmRes.report.detectedFormat).toBe('usfm');
    expect(usfmRes.verses).toHaveLength(1);
    expect(usfmRes.verses[0].bookName).toBe('Yohanes');

    const osis = `<osis><osisText><verse osisID="John.3.16">For God so loved the world</verse></osisText></osis>`;
    const osisRes = parseAndValidateBibleImport('kjv.osis.xml', osis);
    expect(osisRes.report.detectedFormat).toBe('osis');
    expect(osisRes.verses[0].chapter).toBe(3);
    expect(osisRes.verses[0].verse).toBe(16);

    const zefania = `<XMLBIBLE><BIBLEBOOK bnumber="19" bname="Mazmur"><CHAPTER cnumber="23"><VERS vnumber="1">TUHAN adalah gembalaku</VERS></CHAPTER></BIBLEBOOK></XMLBIBLE>`;
    const zefRes = parseAndValidateBibleImport('tb.xml', zefania);
    expect(zefRes.report.detectedFormat).toBe('zefania');
    expect(zefRes.verses[0].bookName).toBe('Mazmur');

    const json = JSON.stringify([
      { book: 'Roma', chapter: 8, verse: 28, text: 'Allah turut bekerja dalam segala sesuatu.' },
    ]);
    const jsonRes = parseAndValidateBibleImport('verses.json', json);
    expect(jsonRes.report.detectedFormat).toBe('json');
    expect(jsonRes.verses[0].verse).toBe(28);

    const csv = `Book,Chapter,Verse,Text\nFilipi,4,13,"Segala perkara dapat kutanggung di dalam Dia."`;
    const csvRes = parseAndValidateBibleImport('verses.csv', csv);
    expect(csvRes.report.detectedFormat).toBe('csv');
    expect(csvRes.verses[0].bookName).toBe('Filipi');

    const txt = `Amsal 3:5 | Percayalah kepada TUHAN dengan segenap hatimu.\nAmsal 3:5 | Duplikat baris.\nAmsal 3:7 | Janganlah engkau menganggap dirimu sendiri bijak.`;
    const txtRes = parseAndValidateBibleImport('amsal.txt', txt);
    expect(txtRes.report.detectedFormat).toBe('txt');
    expect(txtRes.report.duplicateCount).toBe(1);
    expect(txtRes.report.missingSequenceWarnings.length).toBeGreaterThan(0);
    expect(txtRes.verses).toHaveLength(2);
  });
});

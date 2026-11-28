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

  it('parses Indonesian Bible voice references and thematic queries', () => {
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

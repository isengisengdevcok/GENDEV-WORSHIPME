import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { PresentationHub } from './realtime.js';
import { resolveGeminiApiKey } from './aiRoutes.js';
import { DEFAULT_SETTINGS, hashToken } from './db.js';
import { generateSlidesFromLyrics } from '../src/utils/dynamicLyrics.js';
import {
  BIBLE_BOOKS,
  parseAndValidateBibleImport,
  parseIndonesianBibleVoiceQuery,
} from '../src/utils/bibleEngine.js';
import {
  ensureChapterCachedFromAlkitabApi,
  syncEntireBookFromAlkitabApi,
} from './alkitabApi.js';
import type { AppSettings, PlaylistItem } from '../src/types/index.js';

function getLocalLanIps(): string[] {
  const nets = os.networkInterfaces();
  const ips: string[] = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] ?? []) {
      if (net.family === 'IPv4' && !net.internal) {
        ips.push(net.address);
      }
    }
  }
  return ips.length > 0 ? ips : ['127.0.0.1'];
}

function safeResolveInDir(baseDir: string, unsafeFilename: string): string | null {
  const cleanName = path.basename(unsafeFilename).replace(/[^a-zA-Z0-9._-]/g, '_');
  if (!cleanName) return null;
  const resolved = path.resolve(baseDir, cleanName);
  if (!resolved.startsWith(baseDir + path.sep)) return null;
  return resolved;
}

export function createApiRouter(db: DatabaseSync, hub: PresentationHub): express.Router {
  const router = express.Router();

  const mediaUploadDir = path.resolve(process.cwd(), 'public/uploads');
  const backupDir = path.resolve(process.cwd(), 'data/backups');
  fs.mkdirSync(mediaUploadDir, { recursive: true });
  fs.mkdirSync(backupDir, { recursive: true });

  router.get('/health', (_req, res) => {
    const songCount = (db.prepare('SELECT COUNT(*) as c FROM songs').get() as { c: number }).c;
    const verseCount = (db.prepare('SELECT COUNT(*) as c FROM bible_verses').get() as { c: number }).c;
    const mediaCount = (db.prepare('SELECT COUNT(*) as c FROM media_items').get() as { c: number }).c;
    const serviceCount = (db.prepare('SELECT COUNT(*) as c FROM worship_services').get() as { c: number }).c;
    res.json({
      status: 'ok',
      offlineReady: true,
      counts: { songCount, verseCount, mediaCount, serviceCount },
      geminiConfigured: Boolean(resolveGeminiApiKey()),
    });
  });

  // ==================== SONGS & SMART LYRICS SEARCH ====================
  router.get('/songs', (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';

    let rows: Array<Record<string, unknown>> = [];
    if (q) {
      // Build safe FTS5 prefix query
      const tokens = q
        .replace(/[^\w\s-]/g, ' ')
        .split(/\s+/)
        .filter(Boolean)
        .map((t) => `"${t}"*`);

      if (tokens.length > 0) {
        try {
          rows = db
            .prepare(
              `SELECT s.* FROM songs s
               JOIN songs_fts f ON s.rowid = f.rowid
               WHERE songs_fts MATCH ?
               ORDER BY rank LIMIT 100`
            )
            .all(tokens.join(' AND ')) as Array<Record<string, unknown>>;
        } catch {
          rows = [];
        }
      }
      if (rows.length === 0) {
        const like = `%${q}%`;
        rows = db
          .prepare(
            `SELECT * FROM songs
             WHERE title LIKE ? OR artist LIKE ? OR theme LIKE ? OR raw_lyrics LIKE ?
             ORDER BY updated_at DESC LIMIT 100`
          )
          .all(like, like, like, like) as Array<Record<string, unknown>>;
      }
    } else if (category && category !== 'Semua') {
      rows = db
        .prepare('SELECT * FROM songs WHERE category = ? ORDER BY updated_at DESC')
        .all(category) as Array<Record<string, unknown>>;
    } else {
      rows = db.prepare('SELECT * FROM songs ORDER BY updated_at DESC').all() as Array<Record<string, unknown>>;
    }

    res.json(
      rows.map((r) => ({
        id: r.id,
        title: r.title,
        artist: r.artist,
        author: r.author,
        year: r.year,
        language: r.language,
        category: r.category,
        theme: r.theme,
        notes: r.notes,
        rawLyrics: r.raw_lyrics,
        slides: JSON.parse(String(r.slides_json || '[]')),
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      }))
    );
  });

  router.post('/songs', (req, res) => {
    const body = req.body ?? {};
    if (!body.title || !body.rawLyrics) {
      res.status(400).json({ error: 'Judul lagu dan lirik wajib diisi.' });
      return;
    }
    const id = body.id || `song-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    const slides = Array.isArray(body.slides) && body.slides.length > 0
      ? body.slides
      : generateSlidesFromLyrics(String(body.rawLyrics), body.displayMode || 'single_line');

    db.prepare(
      `INSERT INTO songs (id, title, artist, author, year, language, category, theme, notes, raw_lyrics, slides_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      String(body.title),
      String(body.artist || ''),
      String(body.author || ''),
      body.year ? Number(body.year) : null,
      String(body.language || 'Indonesia'),
      String(body.category || 'Pujian & Penyembahan'),
      String(body.theme || ''),
      String(body.notes || ''),
      String(body.rawLyrics),
      JSON.stringify(slides),
      now,
      now
    );
    res.status(201).json({ id, createdAt: now, updatedAt: now, slides });
  });

  router.put('/songs/:id', (req, res) => {
    const { id } = req.params;
    const body = req.body ?? {};
    const existing = db.prepare('SELECT id FROM songs WHERE id = ?').get(id);
    if (!existing) {
      res.status(404).json({ error: 'Lagu tidak ditemukan.' });
      return;
    }
    const now = new Date().toISOString();
    const slides = Array.isArray(body.slides) && body.slides.length > 0
      ? body.slides
      : generateSlidesFromLyrics(String(body.rawLyrics || ''), body.displayMode || 'single_line');

    db.prepare(
      `UPDATE songs SET
        title = ?, artist = ?, author = ?, year = ?, language = ?,
        category = ?, theme = ?, notes = ?, raw_lyrics = ?, slides_json = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      String(body.title || ''),
      String(body.artist || ''),
      String(body.author || ''),
      body.year ? Number(body.year) : null,
      String(body.language || 'Indonesia'),
      String(body.category || 'Pujian & Penyembahan'),
      String(body.theme || ''),
      String(body.notes || ''),
      String(body.rawLyrics || ''),
      JSON.stringify(slides),
      now,
      id
    );
    res.json({ id, updatedAt: now, slides });
  });

  router.delete('/songs/:id', (req, res) => {
    db.prepare('DELETE FROM songs WHERE id = ?').run(req.params.id);
    res.json({ ok: true });
  });

  // ==================== BIBLE SYSTEM ====================
  router.get('/bible/versions', (_req, res) => {
    const rows = db
      .prepare(
        `SELECT v.*, (SELECT COUNT(*) FROM bible_verses bv WHERE bv.version_id = v.id) as verse_count
         FROM bible_versions v ORDER BY v.is_default DESC, v.created_at ASC`
      )
      .all() as Array<Record<string, unknown>>;

    res.json(
      rows.map((r) => ({
        id: r.id,
        code: r.code,
        name: r.name,
        language: r.language,
        copyright: r.copyright,
        sourceInfo: r.source_info,
        isDefault: Boolean(r.is_default),
        verseCount: Number(r.verse_count || 0),
        createdAt: r.created_at,
      }))
    );
  });

  router.post('/bible/versions/default', (req, res) => {
    const { versionId } = req.body ?? {};
    if (!versionId) {
      res.status(400).json({ error: 'versionId wajib diisi.' });
      return;
    }
    db.prepare('UPDATE bible_versions SET is_default = 0').run();
    db.prepare('UPDATE bible_versions SET is_default = 1 WHERE id = ?').run(String(versionId));
    res.json({ ok: true });
  });

  router.delete('/bible/versions/:id', (req, res) => {
    const { id } = req.params;
    const version = db.prepare('SELECT is_default FROM bible_versions WHERE id = ?').get(id) as
      | { is_default: number }
      | undefined;
    if (!version) {
      res.status(404).json({ error: 'Versi Alkitab tidak ditemukan.' });
      return;
    }
    const total = (db.prepare('SELECT COUNT(*) as c FROM bible_versions').get() as { c: number }).c;
    if (total <= 1) {
      res.status(400).json({ error: 'Minimal satu versi Alkitab harus tetap tersedia.' });
      return;
    }
    db.prepare('DELETE FROM bible_versions WHERE id = ?').run(id);
    if (version.is_default) {
      db.prepare('UPDATE bible_versions SET is_default = 1 WHERE id = (SELECT id FROM bible_versions LIMIT 1)').run();
    }
    res.json({ ok: true });
  });

  router.get('/bible/verses', async (req, res) => {
    const versionId = String(req.query.versionId || 'tb-id');
    const bookName = req.query.bookName ? String(req.query.bookName) : '';
    const chapter = req.query.chapter ? Number(req.query.chapter) : null;

    if (bookName && chapter && Number.isInteger(chapter) && chapter > 0) {
      await ensureChapterCachedFromAlkitabApi(db, versionId, bookName, chapter);
    }

    let rows: Array<Record<string, unknown>> = [];
    if (bookName && chapter) {
      rows = db
        .prepare(
          `SELECT bv.*, ver.code as version_code FROM bible_verses bv
           JOIN bible_versions ver ON bv.version_id = ver.id
           WHERE bv.version_id = ? AND bv.book_name = ? AND bv.chapter = ?
           ORDER BY bv.verse ASC`
        )
        .all(versionId, bookName, chapter) as Array<Record<string, unknown>>;
    } else if (bookName) {
      rows = db
        .prepare(
          `SELECT bv.*, ver.code as version_code FROM bible_verses bv
           JOIN bible_versions ver ON bv.version_id = ver.id
           WHERE bv.version_id = ? AND bv.book_name = ?
           ORDER BY bv.chapter ASC, bv.verse ASC`
        )
        .all(versionId, bookName) as Array<Record<string, unknown>>;
    } else {
      rows = db
        .prepare(
          `SELECT bv.*, ver.code as version_code FROM bible_verses bv
           JOIN bible_versions ver ON bv.version_id = ver.id
           WHERE bv.version_id = ?
           ORDER BY bv.book_number ASC, bv.chapter ASC, bv.verse ASC LIMIT 200`
        )
        .all(versionId) as Array<Record<string, unknown>>;
    }

    res.json(
      rows.map((r) => ({
        id: r.id,
        versionId: r.version_id,
        versionCode: r.version_code,
        testament: r.testament,
        bookNumber: r.book_number,
        bookName: r.book_name,
        chapter: r.chapter,
        verse: r.verse,
        text: r.text,
      }))
    );
  });

  router.post('/bible/sync-book', async (req, res) => {
    const versionId = String(req.body?.versionId || 'tb-id');
    const bookName = String(req.body?.bookName || '').trim();
    if (!bookName) {
      res.status(400).json({ error: 'Nama kitab wajib diisi.' });
      return;
    }
    const result = await syncEntireBookFromAlkitabApi(db, versionId, bookName);
    if (result.chaptersTotal === 0) {
      res.status(400).json({ error: `Kitab "${bookName}" tidak dikenal.` });
      return;
    }
    res.json({
      ok: true,
      versionId,
      ...result,
      source: 'sonnylazuardi/alkitab-api (alkitab.mobi)',
    });
  });

  router.get('/bible/compare', async (req, res) => {
    const bookName = String(req.query.bookName || 'Yohanes');
    const chapter = Number(req.query.chapter || 3);
    const verse = Number(req.query.verse || 16);

    // Ensure TB, BIS, and KJV are hydrated for side-by-side comparison
    await Promise.all([
      ensureChapterCachedFromAlkitabApi(db, 'tb-id', bookName, chapter),
      ensureChapterCachedFromAlkitabApi(db, 'bis-id', bookName, chapter),
      ensureChapterCachedFromAlkitabApi(db, 'kjv-en', bookName, chapter),
    ]);

    const rows = db
      .prepare(
        `SELECT bv.*, ver.code as version_code, ver.name as version_name
         FROM bible_verses bv
         JOIN bible_versions ver ON bv.version_id = ver.id
         WHERE bv.book_name = ? AND bv.chapter = ? AND bv.verse = ?`
      )
      .all(bookName, chapter, verse) as Array<Record<string, unknown>>;

    res.json(
      rows.map((r) => ({
        id: r.id,
        versionId: r.version_id,
        versionCode: r.version_code,
        versionName: r.version_name,
        bookName: r.book_name,
        chapter: r.chapter,
        verse: r.verse,
        text: r.text,
      }))
    );
  });

  router.get('/bible/search', async (req, res) => {
    const q = String(req.query.q || '').trim();
    const versionId = req.query.versionId ? String(req.query.versionId) : '';
    if (!q) {
      res.json([]);
      return;
    }

    const parsed = parseIndonesianBibleVoiceQuery(q);
    let rows: Array<Record<string, unknown>> = [];

    if (parsed.intent === 'reference' && parsed.bookName && parsed.chapter) {
      const refBookName = parsed.bookName;
      const refChapter = parsed.chapter;
      const refVerse = parsed.verse;
      const refVerseEnd = parsed.verseEnd;

      const queryRefRows = () => {
        if (refVerse && refVerseEnd && refVerseEnd >= refVerse) {
          return db
            .prepare(
              `SELECT bv.*, ver.code as version_code FROM bible_verses bv
               JOIN bible_versions ver ON bv.version_id = ver.id
               WHERE (? = '' OR bv.version_id = ?) AND bv.book_name = ? AND bv.chapter = ? AND bv.verse BETWEEN ? AND ?
               ORDER BY bv.verse ASC`
            )
            .all(versionId, versionId, refBookName, refChapter, refVerse, refVerseEnd) as Array<
            Record<string, unknown>
          >;
        }
        if (refVerse) {
          return db
            .prepare(
              `SELECT bv.*, ver.code as version_code FROM bible_verses bv
               JOIN bible_versions ver ON bv.version_id = ver.id
               WHERE (? = '' OR bv.version_id = ?) AND bv.book_name = ? AND bv.chapter = ? AND bv.verse = ?
               ORDER BY bv.verse ASC`
            )
            .all(versionId, versionId, refBookName, refChapter, refVerse) as Array<Record<string, unknown>>;
        }
        return db
          .prepare(
            `SELECT bv.*, ver.code as version_code FROM bible_verses bv
             JOIN bible_versions ver ON bv.version_id = ver.id
             WHERE (? = '' OR bv.version_id = ?) AND bv.book_name = ? AND bv.chapter = ?
             ORDER BY bv.verse ASC`
          )
          .all(versionId, versionId, refBookName, refChapter) as Array<Record<string, unknown>>;
      };

      const needsFullChapter = !refVerse;
      rows = needsFullChapter ? [] : queryRefRows();
      const expectedRangeCount =
        refVerse && refVerseEnd && refVerseEnd >= refVerse ? refVerseEnd - refVerse + 1 : 1;

      if (needsFullChapter || rows.length < expectedRangeCount) {
        const synced = await ensureChapterCachedFromAlkitabApi(
          db,
          versionId || 'tb-id',
          refBookName,
          refChapter
        );
        if (synced || rows.length === 0) {
          rows = queryRefRows();
        }
      }
    }

    if (rows.length === 0) {
      const tokens = parsed.searchQuery
        .replace(/[^\w\s-]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 2 && !['sebagai', 'yang', 'dalam', 'tentang', 'pada'].includes(w))
        .map((t) => `"${t}"*`);

      if (tokens.length > 0) {
        try {
          rows = db
            .prepare(
              `SELECT bv.*, ver.code as version_code FROM bible_verses bv
               JOIN bible_verses_fts f ON bv.id = f.rowid
               JOIN bible_versions ver ON bv.version_id = ver.id
               WHERE bible_verses_fts MATCH ? ${versionId ? 'AND bv.version_id = ?' : ''}
               ORDER BY rank LIMIT 50`
            )
            .all(...(versionId ? [tokens.join(' OR '), versionId] : [tokens.join(' OR ')])) as Array<
            Record<string, unknown>
          >;
        } catch {
          rows = [];
        }
      }
      if (rows.length === 0) {
        const like = `%${parsed.searchQuery}%`;
        rows = db
          .prepare(
            `SELECT bv.*, ver.code as version_code FROM bible_verses bv
             JOIN bible_versions ver ON bv.version_id = ver.id
             WHERE (bv.text LIKE ? OR bv.book_name LIKE ?) ${versionId ? 'AND bv.version_id = ?' : ''}
             LIMIT 50`
          )
          .all(...(versionId ? [like, like, versionId] : [like, like])) as Array<Record<string, unknown>>;
      }
    }

    res.json(
      rows.map((r) => ({
        id: r.id,
        versionId: r.version_id,
        versionCode: r.version_code,
        testament: r.testament,
        bookNumber: r.book_number,
        bookName: r.book_name,
        chapter: r.chapter,
        verse: r.verse,
        text: r.text,
      }))
    );
  });

  // Bible Import Wizard — Step 1: Validate & Preview
  router.post('/bible/import/validate', (req, res) => {
    const { filename = 'bible.txt', content = '' } = req.body ?? {};
    if (!content || typeof content !== 'string') {
      res.status(400).json({ error: 'Konten file Alkitab kosong.' });
      return;
    }
    const { report } = parseAndValidateBibleImport(String(filename), content);
    res.json(report);
  });

  // Bible Import Wizard — Step 2: Commit non-destructively to SQLite
  router.post('/bible/import/commit', (req, res) => {
    const { filename = 'bible.txt', content = '', code, name, language, copyright, sourceInfo } = req.body ?? {};
    if (!content || !code || !name || !language) {
      res.status(400).json({ error: 'Kode, nama terjemahan, bahasa, dan konten file wajib diisi.' });
      return;
    }
    const { report, verses } = parseAndValidateBibleImport(String(filename), String(content));
    if (verses.length === 0) {
      res.status(400).json({ error: 'Tidak ada ayat valid yang dapat diimpor dari file ini.', report });
      return;
    }

    const versionId = `ver-${String(code).toLowerCase().replace(/[^a-z0-9]/g, '')}-${crypto.randomUUID().slice(0, 4)}`;
    const now = new Date().toISOString();

    db.exec('BEGIN');
    try {
      db.prepare(
        `INSERT INTO bible_versions (id, code, name, language, copyright, source_info, is_default, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 0, ?)`
      ).run(
        versionId,
        String(code).toUpperCase().slice(0, 16),
        String(name),
        String(language),
        String(copyright || ''),
        String(sourceInfo || 'Manual User Import'),
        now
      );

      const insertStmt = db.prepare(
        `INSERT INTO bible_verses (version_id, testament, book_number, book_name, chapter, verse, text)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      );
      for (const v of verses) {
        insertStmt.run(versionId, v.testament, v.bookNumber, v.bookName, v.chapter, v.verse, v.text);
      }
      db.exec('COMMIT');
      res.status(201).json({ versionId, importedVerses: verses.length, report });
    } catch (err) {
      db.exec('ROLLBACK');
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal menyimpan impor Alkitab.' });
    }
  });

  router.get('/bible/bookmarks', (_req, res) => {
    const rows = db
      .prepare(
        `SELECT bm.*, bv.text FROM bible_bookmarks bm
         LEFT JOIN bible_verses bv ON bv.version_id = bm.version_id AND bv.book_name = bm.book_name AND bv.chapter = bm.chapter AND bv.verse = bm.verse
         ORDER BY bm.created_at DESC`
      )
      .all() as Array<Record<string, unknown>>;
    res.json(
      rows.map((r) => ({
        id: r.id,
        versionId: r.version_id,
        bookName: r.book_name,
        chapter: r.chapter,
        verse: r.verse,
        highlightColor: r.highlight_color,
        note: r.note,
        text: r.text || '',
        createdAt: r.created_at,
      }))
    );
  });

  router.post('/bible/bookmarks', (req, res) => {
    const { versionId = 'tb-id', bookName, chapter, verse, highlightColor = '#7c3aed', note = '' } = req.body ?? {};
    if (!bookName || !chapter || !verse) {
      res.status(400).json({ error: 'Kitab, pasal, dan ayat wajib diisi.' });
      return;
    }
    const id = `bm-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO bible_bookmarks (id, version_id, book_name, chapter, verse, highlight_color, note, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id, String(versionId), String(bookName), Number(chapter), Number(verse), String(highlightColor), String(note), now);
    res.status(201).json({ id, createdAt: now });
  });

  router.delete('/bible/bookmarks/:id', (req, res) => {
    db.prepare('DELETE FROM bible_bookmarks WHERE id = ?').run(req.params.id);
    res.json({ ok: true });
  });

  router.get('/bible/history', (_req, res) => {
    const rows = db.prepare('SELECT * FROM bible_history ORDER BY viewed_at DESC LIMIT 30').all() as Array<
      Record<string, unknown>
    >;
    res.json(
      rows.map((r) => ({
        id: r.id,
        versionId: r.version_id,
        bookName: r.book_name,
        chapter: r.chapter,
        verse: r.verse,
        viewedAt: r.viewed_at,
      }))
    );
  });

  router.post('/bible/history', (req, res) => {
    const { versionId = 'tb-id', bookName, chapter, verse = 1 } = req.body ?? {};
    if (!bookName || !chapter) {
      res.status(400).json({ error: 'bookName dan chapter wajib diisi.' });
      return;
    }
    const id = `hist-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO bible_history (id, version_id, book_name, chapter, verse, viewed_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(id, String(versionId), String(bookName), Number(chapter), Number(verse), now);
    res.status(201).json({ id });
  });

  router.get('/bible/books', (_req, res) => {
    res.json(BIBLE_BOOKS);
  });

  // ==================== OFFLINE VOICE SEARCH & MODEL MANAGEMENT ====================
  router.get('/voice/models', (_req, res) => {
    const rows = db.prepare('SELECT * FROM voice_models ORDER BY size_mb ASC').all() as Array<Record<string, unknown>>;
    res.json(
      rows.map((r) => ({
        id: r.id,
        name: r.name,
        engine: r.engine,
        language: r.language,
        sizeMb: r.size_mb,
        status: r.status,
        description: r.description,
        localPath: r.local_path,
        installedAt: r.installed_at,
      }))
    );
  });

  router.post('/voice/models/:id/install', (req, res) => {
    const { id } = req.params;
    const model = db.prepare('SELECT * FROM voice_models WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!model) {
      res.status(404).json({ error: 'Model suara tidak ditemukan.' });
      return;
    }
    const localDir = path.resolve(process.cwd(), 'data/models');
    fs.mkdirSync(localDir, { recursive: true });
    const manifestPath = path.join(localDir, `${id}.manifest.json`);
    const now = new Date().toISOString();
    fs.writeFileSync(
      manifestPath,
      JSON.stringify({ id, engine: model.engine, language: model.language, installedAt: now }, null, 2)
    );
    db.prepare('UPDATE voice_models SET status = ?, installed_at = ? WHERE id = ?').run('installed', now, id);
    res.json({ ok: true, status: 'installed', installedAt: now });
  });

  router.delete('/voice/models/:id', (req, res) => {
    const { id } = req.params;
    db.prepare('UPDATE voice_models SET status = ?, installed_at = NULL WHERE id = ?').run('not_installed', id);
    res.json({ ok: true, status: 'not_installed' });
  });

  router.post('/voice/search', async (req, res) => {
    const { transcript, versionId = 'tb-id', engineUsed = 'Offline Indonesian NLU + SQLite FTS5' } = req.body ?? {};
    if (!transcript || typeof transcript !== 'string') {
      res.status(400).json({ error: 'Teks ucapan (transcript) wajib diisi.' });
      return;
    }

    const parsed = parseIndonesianBibleVoiceQuery(transcript);
    let rows: Array<Record<string, unknown>> = [];

    if (parsed.intent === 'reference' && parsed.bookName && parsed.chapter) {
      const refBookName = parsed.bookName;
      const refChapter = parsed.chapter;
      const refVerse = parsed.verse;
      const refVerseEnd = parsed.verseEnd;

      const queryVoiceRefRows = () => {
        if (refVerse && refVerseEnd && refVerseEnd >= refVerse) {
          return db
            .prepare(
              `SELECT bv.*, ver.code as version_code FROM bible_verses bv
               JOIN bible_versions ver ON bv.version_id = ver.id
               WHERE bv.version_id = ? AND bv.book_name = ? AND bv.chapter = ? AND bv.verse BETWEEN ? AND ?
               ORDER BY bv.verse ASC`
            )
            .all(String(versionId), refBookName, refChapter, refVerse, refVerseEnd) as Array<
            Record<string, unknown>
          >;
        }
        if (refVerse) {
          return db
            .prepare(
              `SELECT bv.*, ver.code as version_code FROM bible_verses bv
               JOIN bible_versions ver ON bv.version_id = ver.id
               WHERE bv.version_id = ? AND bv.book_name = ? AND bv.chapter = ? AND bv.verse = ?`
            )
            .all(String(versionId), refBookName, refChapter, refVerse) as Array<Record<string, unknown>>;
        }
        return db
          .prepare(
            `SELECT bv.*, ver.code as version_code FROM bible_verses bv
             JOIN bible_versions ver ON bv.version_id = ver.id
             WHERE bv.version_id = ? AND bv.book_name = ? AND bv.chapter = ?
             ORDER BY bv.verse ASC`
          )
          .all(String(versionId), refBookName, refChapter) as Array<Record<string, unknown>>;
      };

      const needsFullChapter = !refVerse;
      rows = needsFullChapter ? [] : queryVoiceRefRows();
      const expectedRangeCount =
        refVerse && refVerseEnd && refVerseEnd >= refVerse ? refVerseEnd - refVerse + 1 : 1;

      if (needsFullChapter || rows.length < expectedRangeCount) {
        const synced = await ensureChapterCachedFromAlkitabApi(
          db,
          String(versionId),
          refBookName,
          refChapter
        );
        if (synced || rows.length === 0) {
          rows = queryVoiceRefRows();
        }
      }
    }

    if (rows.length === 0) {
      const stopWords = new Set(['tentang', 'mengenai', 'sebagai', 'untuk', 'yang', 'dalam', 'ayat', 'cari']);
      const tokens = parsed.searchQuery
        .toLowerCase()
        .replace(/[^\w\s-]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 2 && !stopWords.has(w))
        .map((t) => `"${t}"*`);

      if (tokens.length > 0) {
        try {
          rows = db
            .prepare(
              `SELECT bv.*, ver.code as version_code FROM bible_verses bv
               JOIN bible_verses_fts f ON bv.id = f.rowid
               JOIN bible_versions ver ON bv.version_id = ver.id
               WHERE bible_verses_fts MATCH ? AND bv.version_id = ?
               ORDER BY rank LIMIT 20`
            )
            .all(tokens.join(' OR '), String(versionId)) as Array<Record<string, unknown>>;
        } catch {
          rows = [];
        }
      }

      if (rows.length === 0) {
        const like = `%${parsed.searchQuery}%`;
        rows = db
          .prepare(
            `SELECT bv.*, ver.code as version_code FROM bible_verses bv
             JOIN bible_versions ver ON bv.version_id = ver.id
             WHERE bv.version_id = ? AND (bv.text LIKE ? OR bv.book_name LIKE ?)
             LIMIT 20`
          )
          .all(String(versionId), like, like) as Array<Record<string, unknown>>;
      }
    }

    res.json({
      transcript,
      intent: parsed.intent,
      parsedReference: parsed.bookName
        ? { bookName: parsed.bookName, chapter: parsed.chapter, verse: parsed.verse }
        : undefined,
      verses: rows.map((r) => ({
        id: r.id,
        versionId: r.version_id,
        versionCode: r.version_code,
        testament: r.testament,
        bookNumber: r.book_number,
        bookName: r.book_name,
        chapter: r.chapter,
        verse: r.verse,
        text: r.text,
      })),
      engineUsed,
      offline: true,
    });
  });

  // ==================== MEDIA LIBRARY ====================
  router.get('/media', (req, res) => {
    const category = typeof req.query.category === 'string' ? req.query.category : '';
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const sort = req.query.sort === 'name' ? 'title ASC' : 'created_at DESC';

    const clauses: string[] = [];
    const params: Array<string> = [];
    if (category && category !== 'Semua') {
      clauses.push('category = ?');
      params.push(category);
    }
    if (q) {
      clauses.push('(title LIKE ? OR folder LIKE ?)');
      params.push(`%${q}%`, `%${q}%`);
    }
    const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = db.prepare(`SELECT * FROM media_items ${where} ORDER BY ${sort}`).all(...params) as Array<
      Record<string, unknown>
    >;

    res.json(
      rows.map((r) => ({
        id: r.id,
        title: r.title,
        category: r.category,
        mediaType: r.media_type,
        filePath: r.file_path,
        url: r.url,
        mimeType: r.mime_type,
        fileSize: Number(r.file_size || 0),
        durationSec: Number(r.duration_sec || 0),
        thumbnailUrl: r.thumbnail_url,
        isFavorite: Boolean(r.is_favorite),
        folder: r.folder,
        metadata: JSON.parse(String(r.metadata_json || '{}')),
        createdAt: r.created_at,
      }))
    );
  });

  router.post('/media/upload', (req, res) => {
    const { filename, title, category = 'Imported Media', mediaType = 'image', mimeType = 'image/png', dataBase64, folder = 'Impor Lokal', durationSec = 0 } = req.body ?? {};
    if (!filename || !dataBase64) {
      res.status(400).json({ error: 'File media dan dataBase64 wajib diisi.' });
      return;
    }

    const safeTarget = safeResolveInDir(mediaUploadDir, `${Date.now()}_${String(filename)}`);
    if (!safeTarget) {
      res.status(400).json({ error: 'Nama file tidak valid.' });
      return;
    }

    const cleanB64 = String(dataBase64).replace(/^data:[^;]+;base64,/, '');
    const buf = Buffer.from(cleanB64, 'base64');
    fs.writeFileSync(safeTarget, buf);

    const savedFilename = path.basename(safeTarget);
    const url = `/uploads/${savedFilename}`;
    const id = `media-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO media_items (id, title, category, media_type, file_path, url, mime_type, file_size, duration_sec, thumbnail_url, is_favorite, folder, metadata_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`
    ).run(
      id,
      String(title || filename),
      String(category),
      String(mediaType),
      safeTarget,
      url,
      String(mimeType),
      buf.length,
      Number(durationSec || 0),
      mediaType === 'image' ? url : '',
      String(folder),
      JSON.stringify({ importedFilename: filename }),
      now
    );

    res.status(201).json({ id, url, fileSize: buf.length, createdAt: now });
  });

  router.patch('/media/:id', (req, res) => {
    const { id } = req.params;
    const { title, isFavorite, folder, category } = req.body ?? {};
    const existing = db.prepare('SELECT * FROM media_items WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Media tidak ditemukan.' });
      return;
    }
    db.prepare(
      `UPDATE media_items SET title = ?, is_favorite = ?, folder = ?, category = ? WHERE id = ?`
    ).run(
      title !== undefined ? String(title) : String(existing.title),
      isFavorite !== undefined ? (isFavorite ? 1 : 0) : Number(existing.is_favorite),
      folder !== undefined ? String(folder) : String(existing.folder),
      category !== undefined ? String(category) : String(existing.category),
      id
    );
    res.json({ ok: true });
  });

  router.delete('/media/:id', (req, res) => {
    const { id } = req.params;
    const existing = db.prepare('SELECT file_path FROM media_items WHERE id = ?').get(id) as
      | { file_path: string }
      | undefined;
    if (existing?.file_path && existing.file_path.startsWith(mediaUploadDir + path.sep) && fs.existsSync(existing.file_path)) {
      fs.unlinkSync(existing.file_path);
    }
    db.prepare('DELETE FROM media_items WHERE id = ?').run(id);
    res.json({ ok: true });
  });

  // ==================== WORSHIP PLANNER ====================
  router.get('/services', (_req, res) => {
    const rows = db.prepare('SELECT * FROM worship_services ORDER BY is_template ASC, service_date DESC').all() as Array<
      Record<string, unknown>
    >;
    res.json(
      rows.map((r) => ({
        id: r.id,
        title: r.title,
        serviceDate: r.service_date,
        theme: r.theme,
        isTemplate: Boolean(r.is_template),
        notes: r.notes,
        items: JSON.parse(String(r.items_json || '[]')),
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      }))
    );
  });

  router.post('/services', (req, res) => {
    const body = req.body ?? {};
    if (!body.title) {
      res.status(400).json({ error: 'Judul ibadah wajib diisi.' });
      return;
    }
    const id = `srv-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO worship_services (id, title, service_date, theme, is_template, notes, items_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      String(body.title),
      String(body.serviceDate || now.slice(0, 10)),
      String(body.theme || ''),
      body.isTemplate ? 1 : 0,
      String(body.notes || ''),
      JSON.stringify(body.items || []),
      now,
      now
    );
    res.status(201).json({ id, createdAt: now, updatedAt: now });
  });

  router.put('/services/:id', (req, res) => {
    const { id } = req.params;
    const body = req.body ?? {};
    const now = new Date().toISOString();
    const info = db
      .prepare(
        `UPDATE worship_services SET title = ?, service_date = ?, theme = ?, is_template = ?, notes = ?, items_json = ?, updated_at = ?
         WHERE id = ?`
      )
      .run(
        String(body.title || ''),
        String(body.serviceDate || now.slice(0, 10)),
        String(body.theme || ''),
        body.isTemplate ? 1 : 0,
        String(body.notes || ''),
        JSON.stringify(body.items || []),
        now,
        id
      );
    if (info.changes === 0) {
      res.status(404).json({ error: 'Jadwal ibadah tidak ditemukan.' });
      return;
    }
    res.json({ id, updatedAt: now });
  });

  router.post('/services/:id/duplicate', (req, res) => {
    const existing = db.prepare('SELECT * FROM worship_services WHERE id = ?').get(req.params.id) as
      | Record<string, unknown>
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Jadwal ibadah tidak ditemukan.' });
      return;
    }
    const id = `srv-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    const asTemplate = req.body?.asTemplate ? 1 : 0;
    const title = req.body?.title || `${String(existing.title)} (Salinan)`;
    db.prepare(
      `INSERT INTO worship_services (id, title, service_date, theme, is_template, notes, items_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      String(title),
      now.slice(0, 10),
      String(existing.theme),
      asTemplate,
      String(existing.notes),
      String(existing.items_json),
      now,
      now
    );
    res.status(201).json({ id, title, isTemplate: Boolean(asTemplate) });
  });

  router.delete('/services/:id', (req, res) => {
    db.prepare('DELETE FROM worship_services WHERE id = ?').run(req.params.id);
    res.json({ ok: true });
  });

  // ==================== PRESENTATION & STAGE STATE ====================
  router.get('/presentation/state', (_req, res) => {
    res.json({
      liveState: hub.getLiveState(),
      stageState: hub.getStageState(),
      playlist: hub.getPlaylist(),
    });
  });

  router.post('/presentation/live', (req, res) => {
    const patch = req.body ?? {};
    const current = hub.getLiveState();

    // Enforce Live Lock unless explicitly unlocking
    if (current.isLiveLocked && patch.isLiveLocked !== false) {
      res.status(423).json({
        error: 'Live Display sedang terkunci (Live Lock aktif). Buka kunci terlebih dahulu untuk mengubah tayangan.',
        liveState: current,
      });
      return;
    }

    const updated = hub.updateLiveState((prev) => ({
      ...prev,
      ...patch,
      typography: patch.typography ? { ...prev.typography, ...patch.typography } : prev.typography,
    }));
    res.json(updated);
  });

  router.post('/presentation/stage', (req, res) => {
    const patch = req.body ?? {};
    const updated = hub.updateStageState((prev) => ({ ...prev, ...patch }));
    res.json(updated);
  });

  router.post('/presentation/playlist', (req, res) => {
    const items = Array.isArray(req.body?.items) ? (req.body.items as PlaylistItem[]) : [];
    const saved = hub.setPlaylist(items);
    res.json(saved);
  });

  // ==================== REMOTE CONTROLLER (LAN + PAIRING AUTH) ====================
  router.get('/remote/info', (_req, res) => {
    const settingsRow = db.prepare('SELECT value_json FROM app_settings WHERE key = ?').get('app_config') as
      | { value_json: string }
      | undefined;
    const settings: AppSettings = settingsRow ? JSON.parse(settingsRow.value_json) : DEFAULT_SETTINGS;
    res.json({
      pairingCode: hub.getPairingCode(),
      lanIps: getLocalLanIps(),
      port: settings.network.remotePort || 3000,
      bindLocalOnly: settings.network.bindLocalOnly,
      enabled: settings.network.remoteServerEnabled,
    });
  });

  router.post('/remote/pairing/regenerate', (_req, res) => {
    res.json({ pairingCode: hub.regeneratePairingCode() });
  });

  router.post('/remote/pair', (req, res) => {
    const { pairingCode, deviceName = 'Perangkat Remote' } = req.body ?? {};
    if (String(pairingCode || '').trim() !== hub.getPairingCode()) {
      res.status(401).json({ error: 'Kode pairing salah. Periksa kode 6 digit di layar operator.' });
      return;
    }
    const token = crypto.randomBytes(24).toString('hex');
    const tokenHash = hashToken(token);
    const id = `dev-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO remote_devices (id, device_name, token_hash, last_seen, is_authorized, created_at)
       VALUES (?, ?, ?, ?, 1, ?)`
    ).run(id, String(deviceName).slice(0, 60), tokenHash, now, now);

    res.status(201).json({ id, deviceName, token });
  });

  router.get('/remote/devices', (_req, res) => {
    const rows = db
      .prepare('SELECT id, device_name, last_seen, is_authorized, created_at FROM remote_devices ORDER BY last_seen DESC')
      .all() as Array<Record<string, unknown>>;
    res.json(
      rows.map((r) => ({
        id: r.id,
        deviceName: r.device_name,
        lastSeen: r.last_seen,
        isAuthorized: Boolean(r.is_authorized),
        createdAt: r.created_at,
      }))
    );
  });

  router.delete('/remote/devices/:id', (req, res) => {
    db.prepare('DELETE FROM remote_devices WHERE id = ?').run(req.params.id);
    res.json({ ok: true });
  });

  router.post('/remote/command', (req, res) => {
    if (!hub.verifyRemoteToken(req.headers.authorization)) {
      res.status(401).json({ error: 'Perangkat belum terotorisasi atau token tidak valid.' });
      return;
    }
    const { action, payload } = req.body ?? {};
    const live = hub.getLiveState();
    const playlist = hub.getPlaylist();

    if (live.isLiveLocked && action !== 'unlock') {
      res.status(423).json({ error: 'Live Display terkunci oleh operator.' });
      return;
    }

    switch (action) {
      case 'next_slide': {
        const slides = live.item?.slides ?? [];
        const nextIdx = Math.min(Math.max(0, slides.length - 1), live.slideIndex + 1);
        const updated = hub.updateLiveState((prev) => ({
          ...prev,
          slideIndex: nextIdx,
          isBlackScreen: false,
          isClearScreen: false,
        }));
        res.json({ ok: true, liveState: updated });
        return;
      }
      case 'prev_slide': {
        const prevIdx = Math.max(0, live.slideIndex - 1);
        const updated = hub.updateLiveState((prev) => ({
          ...prev,
          slideIndex: prevIdx,
          isBlackScreen: false,
          isClearScreen: false,
        }));
        res.json({ ok: true, liveState: updated });
        return;
      }
      case 'toggle_black': {
        const updated = hub.updateLiveState((prev) => ({ ...prev, isBlackScreen: !prev.isBlackScreen }));
        res.json({ ok: true, liveState: updated });
        return;
      }
      case 'toggle_clear': {
        const updated = hub.updateLiveState((prev) => ({ ...prev, isClearScreen: !prev.isClearScreen }));
        res.json({ ok: true, liveState: updated });
        return;
      }
      case 'select_playlist_item': {
        const item = playlist.find((p) => p.id === payload?.itemId);
        if (!item) {
          res.status(404).json({ error: 'Item playlist tidak ditemukan.' });
          return;
        }
        const updated = hub.updateLiveState((prev) => ({
          ...prev,
          item,
          slideIndex: 0,
          isBlackScreen: false,
          isClearScreen: false,
        }));
        res.json({ ok: true, liveState: updated });
        return;
      }
      case 'media_play_pause': {
        const updated = hub.updateLiveState((prev) => ({ ...prev, mediaIsPlaying: !prev.mediaIsPlaying }));
        res.json({ ok: true, liveState: updated });
        return;
      }
      case 'set_volume': {
        const vol = Math.min(1, Math.max(0, Number(payload?.volume ?? 1)));
        const updated = hub.updateLiveState((prev) => ({ ...prev, mediaVolume: vol }));
        res.json({ ok: true, liveState: updated });
        return;
      }
      case 'take_live': {
        if (playlist.length > 0 && !live.item) {
          const updated = hub.updateLiveState((prev) => ({
            ...prev,
            item: playlist[0],
            slideIndex: 0,
            isBlackScreen: false,
            isClearScreen: false,
          }));
          res.json({ ok: true, liveState: updated });
          return;
        }
        const updated = hub.updateLiveState((prev) => ({
          ...prev,
          isBlackScreen: false,
          isClearScreen: false,
        }));
        res.json({ ok: true, liveState: updated });
        return;
      }
      default:
        res.status(400).json({ error: `Aksi remote tidak dikenal: ${String(action)}` });
    }
  });

  // ==================== SETTINGS & BACKUP / RESTORE ====================
  router.get('/settings', (_req, res) => {
    const row = db.prepare('SELECT value_json FROM app_settings WHERE key = ?').get('app_config') as
      | { value_json: string }
      | undefined;
    res.json(row ? JSON.parse(row.value_json) : DEFAULT_SETTINGS);
  });

  router.put('/settings', (req, res) => {
    const newSettings = req.body;
    if (!newSettings || typeof newSettings !== 'object') {
      res.status(400).json({ error: 'Payload pengaturan tidak valid.' });
      return;
    }
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO app_settings (key, value_json, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
    ).run('app_config', JSON.stringify(newSettings), now);
    res.json({ ok: true, updatedAt: now });
  });

  router.get('/backup/export', (_req, res) => {
    const snapshot = {
      exportedAt: new Date().toISOString(),
      appVersion: '1.0.0',
      bible_versions: db.prepare('SELECT * FROM bible_versions').all(),
      bible_verses: db.prepare('SELECT * FROM bible_verses').all(),
      bible_bookmarks: db.prepare('SELECT * FROM bible_bookmarks').all(),
      songs: db.prepare('SELECT * FROM songs').all(),
      media_items: db.prepare('SELECT * FROM media_items').all(),
      worship_services: db.prepare('SELECT * FROM worship_services').all(),
      app_settings: db.prepare('SELECT * FROM app_settings').all(),
      ai_providers: db.prepare('SELECT * FROM ai_providers').all(),
    };
    res.json(snapshot);
  });

  router.post('/backup/snapshot', (_req, res) => {
    const filename = `worshipme_backup_${Date.now()}.json`;
    const target = path.join(backupDir, filename);
    const snapshot = {
      exportedAt: new Date().toISOString(),
      songs: db.prepare('SELECT * FROM songs').all(),
      worship_services: db.prepare('SELECT * FROM worship_services').all(),
      bible_bookmarks: db.prepare('SELECT * FROM bible_bookmarks').all(),
      app_settings: db.prepare('SELECT * FROM app_settings').all(),
    };
    fs.writeFileSync(target, JSON.stringify(snapshot, null, 2));
    res.status(201).json({ filename, path: target, exportedAt: snapshot.exportedAt });
  });

  router.post('/backup/restore', (req, res) => {
    const data = req.body;
    if (!data || !data.exportedAt) {
      res.status(400).json({ error: 'Format file backup tidak valid.' });
      return;
    }

    db.exec('BEGIN');
    try {
      if (Array.isArray(data.songs)) {
        const stmt = db.prepare(
          `INSERT INTO songs (id, title, artist, author, year, language, category, theme, notes, raw_lyrics, slides_json, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             title = excluded.title, artist = excluded.artist, raw_lyrics = excluded.raw_lyrics,
             slides_json = excluded.slides_json, updated_at = excluded.updated_at`
        );
        for (const s of data.songs) {
          stmt.run(
            s.id, s.title, s.artist || '', s.author || '', s.year ?? null, s.language || 'Indonesia',
            s.category || 'Pujian & Penyembahan', s.theme || '', s.notes || '', s.raw_lyrics,
            s.slides_json, s.created_at, s.updated_at
          );
        }
      }
      if (Array.isArray(data.worship_services)) {
        const stmt = db.prepare(
          `INSERT INTO worship_services (id, title, service_date, theme, is_template, notes, items_json, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             title = excluded.title, items_json = excluded.items_json, updated_at = excluded.updated_at`
        );
        for (const srv of data.worship_services) {
          stmt.run(
            srv.id, srv.title, srv.service_date, srv.theme || '', srv.is_template ? 1 : 0,
            srv.notes || '', srv.items_json, srv.created_at, srv.updated_at
          );
        }
      }
      if (Array.isArray(data.app_settings)) {
        const stmt = db.prepare(
          `INSERT INTO app_settings (key, value_json, updated_at) VALUES (?, ?, ?)
           ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
        );
        for (const st of data.app_settings) {
          stmt.run(st.key, st.value_json, st.updated_at);
        }
      }
      db.exec('COMMIT');
      res.json({ ok: true, restoredAt: new Date().toISOString() });
    } catch (err) {
      db.exec('ROLLBACK');
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal me-restore backup.' });
    }
  });

  return router;
}

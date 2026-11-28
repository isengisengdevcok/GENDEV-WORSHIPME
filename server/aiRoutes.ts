import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { GoogleGenAI, Type } from '@google/genai';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function formatAiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID') || raw.includes('403')) {
    return {
      status: 403,
      message: 'API key Gemini tidak valid atau belum diatur. Silakan periksa Settings > Secrets (GEMINI_API_KEY).',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message: 'Kuota API Gemini tercapai atau model ini memerlukan API key berbayar di Settings > Secrets.',
    };
  }
  return { status: 500, message: raw };
}

function validateSafeCustomEndpoint(endpoint: string): boolean {
  try {
    const parsed = new URL(endpoint);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function createAiRouter(db: DatabaseSync): express.Router {
  const router = express.Router();
  const generatedDir = path.resolve(process.cwd(), 'public/generated');
  fs.mkdirSync(generatedDir, { recursive: true });

  // List & manage modular AI providers
  router.get('/providers', (_req, res) => {
    const rows = db.prepare('SELECT * FROM ai_providers ORDER BY is_default DESC, created_at ASC').all() as Array<
      Record<string, unknown>
    >;
    res.json(
      rows.map((r) => ({
        id: r.id,
        name: r.name,
        providerType: r.provider_type,
        endpoint: r.endpoint,
        model: r.model,
        parameters: JSON.parse(String(r.parameters_json || '{}')),
        isDefault: Boolean(r.is_default),
        requiresInternet: Boolean(r.requires_internet),
        createdAt: r.created_at,
      }))
    );
  });

  router.post('/providers', (req, res) => {
    const { name, providerType, endpoint, model, parameters, isDefault, requiresInternet } = req.body ?? {};
    if (!name || !providerType || !endpoint || !model) {
      res.status(400).json({ error: 'Nama, tipe provider, endpoint, dan model wajib diisi.' });
      return;
    }
    if (providerType !== 'gemini' && !validateSafeCustomEndpoint(String(endpoint))) {
      res.status(400).json({ error: 'Endpoint harus berupa URL http:// atau https:// yang valid.' });
      return;
    }
    const id = `prov-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    if (isDefault) {
      db.prepare('UPDATE ai_providers SET is_default = 0').run();
    }
    db.prepare(
      `INSERT INTO ai_providers (id, name, provider_type, endpoint, model, parameters_json, is_default, requires_internet, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      String(name),
      String(providerType),
      String(endpoint),
      String(model),
      JSON.stringify(parameters ?? {}),
      isDefault ? 1 : 0,
      requiresInternet === false ? 0 : 1,
      now
    );
    res.status(201).json({ id, ok: true });
  });

  router.post('/providers/:id/default', (req, res) => {
    const { id } = req.params;
    db.prepare('UPDATE ai_providers SET is_default = 0').run();
    const info = db.prepare('UPDATE ai_providers SET is_default = 1 WHERE id = ?').run(id);
    if (info.changes === 0) {
      res.status(404).json({ error: 'Provider tidak ditemukan.' });
      return;
    }
    res.json({ ok: true });
  });

  router.delete('/providers/:id', (req, res) => {
    const { id } = req.params;
    if (id === 'prov-gemini') {
      res.status(400).json({ error: 'Provider bawaan Gemini Studio tidak dapat dihapus.' });
      return;
    }
    db.prepare('DELETE FROM ai_providers WHERE id = ?').run(id);
    res.json({ ok: true });
  });

  // AI Design Assistant (Background ideas, colors, typography, announcements, scripture visual)
  router.post('/design-assistant', async (req, res) => {
    const { topic, mode = 'worship_theme', providerId } = req.body ?? {};
    if (!topic || typeof topic !== 'string') {
      res.status(400).json({ error: 'Topik atau tema khotbah wajib diisi.' });
      return;
    }

    const provider = providerId
      ? (db.prepare('SELECT * FROM ai_providers WHERE id = ?').get(providerId) as Record<string, unknown> | undefined)
      : (db.prepare('SELECT * FROM ai_providers WHERE is_default = 1').get() as Record<string, unknown> | undefined);

    // Support local Ollama if selected
    if (provider && provider.provider_type === 'ollama') {
      try {
        const resp = await fetch(`${String(provider.endpoint)}/api/generate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: String(provider.model),
            prompt: `Berikan saran desain visual ibadah Kristen dalam JSON (themeTitle, imagePrompt, paletteHex[], recommendedFont, announcementDraft, scriptureVisualIdea) untuk tema: ${topic}`,
            stream: false,
            format: 'json',
          }),
        });
        if (!resp.ok) throw new Error(`Ollama HTTP ${resp.status}`);
        const data = (await resp.json()) as { response?: string };
        res.json({ provider: provider.name, offline: true, result: JSON.parse(data.response || '{}') });
        return;
      } catch (err) {
        res.status(502).json({
          error: `Gagal menghubungi Ollama lokal di ${String(provider.endpoint)}: ${err instanceof Error ? err.message : String(err)}`,
        });
        return;
      }
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY belum dikonfigurasi pada server. Atur di Settings > Secrets atau pilih provider Ollama lokal.',
      });
      return;
    }

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Anda adalah AI Design Assistant untuk multimedia ibadah gereja modern GENDEV WORSHIPME.
Mode permintaan: ${mode}.
Tema / Input operator: "${topic}".
Berikan saran kreatif dalam bahasa Indonesia yang rapi, aplikatif untuk proyektor LED gereja 16:9.`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              themeTitle: { type: Type.STRING },
              imagePrompt: { type: Type.STRING, description: 'Prompt siap pakai untuk Text-to-Image 16:9 tanpa tulisan' },
              paletteHex: { type: Type.ARRAY, items: { type: Type.STRING } },
              recommendedFont: { type: Type.STRING },
              typographyAdvice: { type: Type.STRING },
              announcementDraft: { type: Type.STRING },
              scriptureVisualIdea: { type: Type.STRING },
            },
          },
        },
      });
      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({ provider: 'Gemini AI Studio', offline: false, result: parsed });
    } catch (err) {
      const { status, message } = formatAiError(err);
      res.status(status).json({ error: message });
    }
  });

  // Text-to-Image and Image-to-Image
  router.post('/generate-image', async (req, res) => {
    const { prompt, aspectRatio = '16:9', sourceImageBase64, sourceMimeType, title, model = 'gemini-3.1-flash-lite-image' } = req.body ?? {};
    if (!prompt || typeof prompt !== 'string') {
      res.status(400).json({ error: 'Prompt gambar wajib diisi.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY belum tersedia di server untuk generasi gambar.',
      });
      return;
    }

    try {
      const parts: Array<Record<string, unknown>> = [];
      if (sourceImageBase64 && typeof sourceImageBase64 === 'string') {
        const cleanB64 = sourceImageBase64.replace(/^data:image\/\w+;base64,/, '');
        parts.push({
          inlineData: {
            data: cleanB64,
            mimeType: sourceMimeType || 'image/png',
          },
        });
      }
      parts.push({ text: prompt });

      const response = await ai.models.generateContent({
        model: model === 'gemini-nano-banana-2.1' ? 'gemini-nano-banana-2.1' : 'gemini-3.1-flash-lite-image',
        contents: { parts },
        config: {
          imageConfig: {
            aspectRatio: ['16:9', '4:3', '1:1', '9:16', '3:4'].includes(aspectRatio) ? aspectRatio : '16:9',
          },
        },
      });

      let savedUrl = '';
      let savedPath = '';
      let mime = 'image/png';
      let byteLength = 0;

      for (const part of response.candidates?.[0]?.content?.parts ?? []) {
        if (part.inlineData?.data) {
          mime = part.inlineData.mimeType ?? 'image/png';
          const ext = mime.includes('jpeg') ? 'jpg' : 'png';
          const filename = `ai_bg_${Date.now()}_${crypto.randomBytes(3).toString('hex')}.${ext}`;
          savedPath = path.join(generatedDir, filename);
          const buf = Buffer.from(part.inlineData.data, 'base64');
          byteLength = buf.length;
          fs.writeFileSync(savedPath, buf);
          savedUrl = `/generated/${filename}`;
          break;
        }
      }

      if (!savedUrl) {
        res.status(502).json({ error: 'Model tidak mengembalikan data gambar. Coba perjelas prompt Anda.' });
        return;
      }

      const id = `media-ai-${crypto.randomUUID().slice(0, 8)}`;
      const now = new Date().toISOString();
      db.prepare(
        `INSERT INTO media_items (id, title, category, media_type, file_path, url, mime_type, file_size, duration_sec, thumbnail_url, is_favorite, folder, metadata_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        title || prompt.slice(0, 48),
        'Generated AI Media',
        'image',
        savedPath,
        savedUrl,
        mime,
        byteLength,
        0,
        savedUrl,
        0,
        'AI Studio',
        JSON.stringify({ prompt, aspectRatio, model }),
        now
      );

      res.status(201).json({ id, url: savedUrl, title: title || prompt.slice(0, 48) });
    } catch (err) {
      const { status, message } = formatAiError(err);
      res.status(status).json({ error: message });
    }
  });

  // Text-to-Video & Image-to-Video (Gemini Omni Flash via Interactions API)
  router.post('/generate-video', async (req, res) => {
    const { prompt, aspectRatio = '16:9', duration = '5s', sourceImageBase64, sourceMimeType, title } = req.body ?? {};
    if (!prompt || typeof prompt !== 'string') {
      res.status(400).json({ error: 'Prompt video wajib diisi.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY belum tersedia di server untuk generasi video.',
      });
      return;
    }

    try {
      const input: unknown = sourceImageBase64
        ? [
            {
              type: 'image',
              mime_type: sourceMimeType || 'image/png',
              data: String(sourceImageBase64).replace(/^data:image\/\w+;base64,/, ''),
            },
            { type: 'text', text: prompt },
          ]
        : prompt;

      const interaction = await ai.interactions.create(
        {
          model: 'gemini-omni-1.2-flash',
          input: input as string,
          background: false,
          store: false,
          stream: false,
          response_format: {
            type: 'video',
            aspect_ratio: aspectRatio === '9:16' ? '9:16' : '16:9',
            duration,
            resolution: '720p',
          },
        },
        { timeout: 300000 }
      );

      const videoPart = interaction.output_video;
      if (!videoPart?.data) {
        res.status(502).json({ error: 'Generasi video belum mengembalikan file video.' });
        return;
      }

      const filename = `ai_vid_${Date.now()}_${crypto.randomBytes(3).toString('hex')}.mp4`;
      const savedPath = path.join(generatedDir, filename);
      const buf = Buffer.from(videoPart.data, 'base64');
      fs.writeFileSync(savedPath, buf);
      const savedUrl = `/generated/${filename}`;

      const id = `media-vid-${crypto.randomUUID().slice(0, 8)}`;
      const now = new Date().toISOString();
      db.prepare(
        `INSERT INTO media_items (id, title, category, media_type, file_path, url, mime_type, file_size, duration_sec, thumbnail_url, is_favorite, folder, metadata_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        title || prompt.slice(0, 48),
        'Generated AI Media',
        'video',
        savedPath,
        savedUrl,
        videoPart.mime_type || 'video/mp4',
        buf.length,
        Number.parseInt(duration, 10) || 5,
        '',
        0,
        'AI Video',
        JSON.stringify({ prompt, aspectRatio, duration }),
        now
      );

      res.status(201).json({ id, url: savedUrl, title: title || prompt.slice(0, 48) });
    } catch (err) {
      const { status, message } = formatAiError(err);
      res.status(status).json({ error: message });
    }
  });

  // AI Worship Assistant: Grounded strictly in local SQLite Bible + Local Songs + Generative liturgy planning
  router.post('/worship-assistant', async (req, res) => {
    const { prompt } = req.body ?? {};
    if (!prompt || typeof prompt !== 'string') {
      res.status(400).json({ error: 'Permintaan asisten ibadah wajib diisi.' });
      return;
    }

    // 1. Always query real local SQLite Bible & Lyrics first!
    const keywords = prompt
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 4 && !['buat', 'siapkan', 'persiapkan', 'presentasi', 'ibadah', 'dengan', 'tema', 'tentang', 'untuk', 'yang'].includes(w));

    const matchedSongs: Array<{ id: string; title: string; artist: string; theme: string }> = [];
    const matchedVerses: Array<{
      book_name: string;
      chapter: number;
      verse: number;
      text: string;
      version_code: string;
    }> = [];

    for (const kw of keywords.slice(0, 4)) {
      const safeToken = kw.replace(/[^a-z0-9]/gi, '');
      if (!safeToken) continue;
      const songsFound = db
        .prepare(
          `SELECT s.id, s.title, s.artist, s.theme FROM songs s
           JOIN songs_fts f ON s.rowid = f.rowid
           WHERE songs_fts MATCH ? LIMIT 4`
        )
        .all(`${safeToken}*`) as Array<{ id: string; title: string; artist: string; theme: string }>;
      for (const sf of songsFound) {
        if (!matchedSongs.some((m) => m.id === sf.id)) matchedSongs.push(sf);
      }

      const versesFound = db
        .prepare(
          `SELECT bv.book_name, bv.chapter, bv.verse, bv.text, ver.code as version_code
           FROM bible_verses bv
           JOIN bible_verses_fts f ON bv.id = f.rowid
           JOIN bible_versions ver ON bv.version_id = ver.id
           WHERE bible_verses_fts MATCH ? LIMIT 5`
        )
        .all(`${safeToken}*`) as Array<{
        book_name: string;
        chapter: number;
        verse: number;
        text: string;
        version_code: string;
      }>;
      for (const vf of versesFound) {
        if (!matchedVerses.some((m) => m.book_name === vf.book_name && m.chapter === vf.chapter && m.verse === vf.verse)) {
          matchedVerses.push(vf);
        }
      }
    }

    // If no specific keyword matched, return top local worship assets so results remain grounded
    if (matchedSongs.length === 0) {
      matchedSongs.push(
        ...(db.prepare('SELECT id, title, artist, theme FROM songs LIMIT 3').all() as Array<{
          id: string;
          title: string;
          artist: string;
          theme: string;
        }>)
      );
    }

    const ai = getGeminiClient();
    if (!ai) {
      // Honest offline-capable structured response without hallucinated Bible quotes
      res.json({
        offlineFallback: true,
        verifiedDatabaseVerses: matchedVerses,
        verifiedLocalSongs: matchedSongs,
        generativePlan: {
          serviceTitle: `Ibadah Bertema: ${prompt}`,
          backgroundIdeas: [
            'Gunakan background Sanctuary Light Rays dengan overlay gelap 35% agar lirik Single Line terbaca jelas.',
          ],
          announcementDraft: 'Selamat beribadah. Mari kita siapkan hati untuk memuji dan menyembah Tuhan.',
          sermonOutline: [
            'Pendahuluan: Relevansi tema dalam kehidupan jemaat',
            'Pendalaman Firman dari ayat database lokal terpilih',
            'Aplikasi praktis dan doa penutup',
          ],
          note: 'Mode offline aktif: seluruh ayat berasal langsung dari database SQLite lokal tanpa mengarang kutipan.',
        },
      });
      return;
    }

    try {
      const dbVerseContext = matchedVerses
        .map((v) => `${v.book_name} ${v.chapter}:${v.verse} (${v.version_code}): "${v.text}"`)
        .join('\n');
      const dbSongContext = matchedSongs.map((s) => `- ${s.title} (${s.theme})`).join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Anda adalah AI Worship Assistant di GENDEV WORSHIPME.
Permintaan operator: "${prompt}".

ATURAN KETAT:
1. JANGAN PERNAH mengarang atau menulis kutipan teks ayat Alkitab sendiri! Anda hanya boleh merekomendasikan tema, susunan liturgi, ide background, draf pengumuman, dan poin slide khotbah.
2. Ayat terverifikasi yang ditemukan di database lokal saat ini:
${dbVerseContext || '(Belum ada kecocokan langsung di korpus lokal — operator dapat mencari lewat Bible Reader.)'}
3. Lagu terverifikasi di koleksi lokal:
${dbSongContext || '(Koleksi lagu lokal tersedia di Lyrics Library.)'}`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              serviceTitle: { type: Type.STRING },
              liturgySummary: { type: Type.ARRAY, items: { type: Type.STRING } },
              backgroundIdeas: { type: Type.ARRAY, items: { type: Type.STRING } },
              announcementDraft: { type: Type.STRING },
              sermonOutline: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
          },
        },
      });

      const generativePlan = JSON.parse((response.text ?? '{}').trim());
      res.json({
        offlineFallback: false,
        verifiedDatabaseVerses: matchedVerses,
        verifiedLocalSongs: matchedSongs,
        generativePlan,
      });
    } catch (err) {
      const { status, message } = formatAiError(err);
      res.status(status).json({ error: message });
    }
  });

  // Cloud Speech Transcription fallback (when online & user requests Gemini transcribe)
  router.post('/transcribe', async (req, res) => {
    const { audioBase64, mimeType = 'audio/webm' } = req.body ?? {};
    if (!audioBase64) {
      res.status(400).json({ error: 'Data audio wajib disertakan.' });
      return;
    }
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ error: 'GEMINI_API_KEY belum tersedia untuk transkripsi cloud.' });
      return;
    }
    try {
      const response = await ai.models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: {
          parts: [
            { inlineData: { mimeType, data: String(audioBase64) } },
            { text: 'Transkripsikan perintah pencarian Alkitab Bahasa Indonesia ini secara tepat.' },
          ],
        },
      });
      res.json({ transcript: (response.text ?? '').trim() });
    } catch (err) {
      const { status, message } = formatAiError(err);
      res.status(status).json({ error: message });
    }
  });

  return router;
}

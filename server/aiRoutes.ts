import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import dotenv from 'dotenv';
import type { DatabaseSync } from 'node:sqlite';
import { GoogleGenAI, Type } from '@google/genai';
import { convertImageBufferToWebp, convertVideoBufferToWebm } from './mediaTranscoder.js';

export function resolveGeminiApiKey(): string | null {
  const envKey = process.env.GEMINI_API_KEY?.trim();
  if (envKey && envKey !== 'MY_GEMINI_API_KEY') {
    return envKey;
  }
  try {
    const envPath = path.resolve(process.cwd(), '.env');
    if (fs.existsSync(envPath)) {
      const parsed = dotenv.parse(fs.readFileSync(envPath, 'utf-8'));
      const fileKey = parsed.GEMINI_API_KEY?.trim();
      if (fileKey && fileKey !== 'MY_GEMINI_API_KEY') {
        process.env.GEMINI_API_KEY = fileKey;
        return fileKey;
      }
    }
  } catch {
    // Ignore local .env read failures
  }
  return null;
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = resolveGeminiApiKey();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function formatAiError(err: unknown): { status: number; message: string; requiresPaidKey?: boolean } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID') || raw.includes('403')) {
    return {
      status: 403,
      requiresPaidKey: true,
      message:
        'API key Gemini tidak valid atau belum diatur. Pilih kunci API manual/berbayar lewat AI Studio Settings > Secrets (GEMINI_API_KEY) atau file .env server.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      requiresPaidKey: true,
      message:
        'Kuota API Gemini tercapai atau model gambar/video ini memerlukan API key berbayar di AI Studio Settings > Secrets (GEMINI_API_KEY).',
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

    // Support local OpenAI-compatible LAN endpoint (LM Studio, LocalAI, vLLM) if selected
    if (provider && provider.provider_type === 'openai_compatible') {
      try {
        const base = String(provider.endpoint).replace(/\/+$/, '');
        const url = base.endsWith('/v1') ? `${base}/chat/completions` : `${base}/v1/chat/completions`;
        const customToken = process.env.OPENAI_COMPATIBLE_API_KEY?.trim();
        const resp = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(customToken ? { Authorization: `Bearer ${customToken}` } : {}),
          },
          body: JSON.stringify({
            model: String(provider.model),
            response_format: { type: 'json_object' },
            messages: [
              {
                role: 'system',
                content:
                  'Anda adalah AI Design Assistant multimedia ibadah gereja. Balas JSON valid dengan field: themeTitle, imagePrompt, paletteHex[], recommendedFont, typographyAdvice, announcementDraft, scriptureVisualIdea.',
              },
              { role: 'user', content: `Mode: ${mode}. Tema: ${topic}` },
            ],
          }),
        });
        if (!resp.ok) throw new Error(`OpenAI-compatible HTTP ${resp.status}`);
        const data = (await resp.json()) as { choices?: Array<{ message?: { content?: string } }> };
        const text = data.choices?.[0]?.message?.content || '{}';
        res.json({ provider: provider.name, offline: !provider.requires_internet, result: JSON.parse(text) });
        return;
      } catch (err) {
        res.status(502).json({
          error: `Gagal menghubungi provider OpenAI-compatible di ${String(provider.endpoint)}: ${err instanceof Error ? err.message : String(err)}`,
        });
        return;
      }
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        requiresPaidKey: true,
        error: 'GEMINI_API_KEY belum dikonfigurasi pada server. Atur di AI Studio Settings > Secrets atau pilih provider Ollama lokal.',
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
      const { status, message, requiresPaidKey } = formatAiError(err);
      res.status(status).json({ error: message, requiresPaidKey });
    }
  });

  // Google AI Interactions Workflow for Image Generation & Iterative Editing (Always saves .webp)
  router.post('/generate-image', async (req, res) => {
    const {
      prompt,
      aspectRatio = '16:9',
      sourceImageBase64,
      sourceMimeType,
      previousInteractionId,
      title,
      model = 'gemini-3.1-flash-lite-image',
      imageSize = '1K',
      enhancePrompt = true,
      providerId,
    } = req.body ?? {};
    if (!prompt || typeof prompt !== 'string') {
      res.status(400).json({ error: 'Prompt gambar wajib diisi.' });
      return;
    }

    const safeAspectRatio = ['16:9', '4:3', '1:1', '9:16', '3:4'].includes(String(aspectRatio))
      ? String(aspectRatio)
      : '16:9';

    const provider = providerId
      ? (db.prepare('SELECT * FROM ai_providers WHERE id = ?').get(providerId) as Record<string, unknown> | undefined)
      : (db.prepare('SELECT * FROM ai_providers WHERE is_default = 1').get() as Record<string, unknown> | undefined);

    const workflowSteps: Array<{
      id: string;
      name: string;
      model: string;
      status: 'completed' | 'skipped';
      detail: string;
      interactionId?: string;
    }> = [];

    // Support offline Stable Diffusion WebUI (Automatic1111) if selected as default or explicit provider
    if (provider && provider.provider_type === 'stable_diffusion') {
      try {
        const endpoint = String(provider.endpoint).replace(/\/+$/, '');
        const width = safeAspectRatio === '9:16' ? 720 : safeAspectRatio === '1:1' ? 1024 : 1280;
        const height = safeAspectRatio === '9:16' ? 1280 : safeAspectRatio === '1:1' ? 1024 : 720;
        const sdResp = await fetch(`${endpoint}/sdapi/v1/txt2img`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt, width, height, steps: 24, cfg_scale: 7 }),
        });
        if (!sdResp.ok) throw new Error(`Stable Diffusion HTTP ${sdResp.status}`);
        const sdJson = (await sdResp.json()) as { images?: string[] };
        const rawB64 = sdJson.images?.[0];
        if (!rawB64) throw new Error('Stable Diffusion tidak mengembalikan gambar.');

        const webpBuf = await convertImageBufferToWebp(Buffer.from(rawB64, 'base64'), 'png');
        const filename = `ai_bg_${Date.now()}_${crypto.randomBytes(3).toString('hex')}.webp`;
        const savedPath = path.join(generatedDir, filename);
        fs.writeFileSync(savedPath, webpBuf);
        const savedUrl = `/generated/${filename}`;

        workflowSteps.push({
          id: 'sd-local',
          name: 'Local Stable Diffusion + Konversi .WEBP',
          model: String(provider.model),
          status: 'completed',
          detail: 'Gambar lokal dikonversi ke WebP terkompresi.',
        });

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
          'image/webp',
          webpBuf.length,
          0,
          savedUrl,
          0,
          'AI Studio',
          JSON.stringify({ prompt, aspectRatio: safeAspectRatio, model: provider.model, format: 'webp', workflowSteps }),
          now
        );

        res.status(201).json({
          id,
          url: savedUrl,
          title: title || prompt.slice(0, 48),
          mimeType: 'image/webp',
          format: 'webp',
          refinedPrompt: prompt,
          workflowSteps,
        });
        return;
      } catch (err) {
        res.status(502).json({
          error: `Gagal menghubungi Stable Diffusion lokal di ${String(provider.endpoint)}: ${err instanceof Error ? err.message : String(err)}`,
        });
        return;
      }
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        requiresPaidKey: true,
        error:
          'GEMINI_API_KEY belum tersedia di server. Silakan pilih kunci API berbayar/manual di AI Studio Settings > Secrets atau atur GEMINI_API_KEY pada .env server.',
      });
      return;
    }

    const selectedModel = model === 'gemini-nano-banana-2.1' ? 'gemini-nano-banana-2.1' : 'gemini-3.1-flash-lite-image';

    try {
      let finalPrompt = prompt.trim();

      // Workflow Step 1: Google Interactions Prompt Art-Direction Refinement (when creating fresh visual)
      if (enhancePrompt !== false && !previousInteractionId && !sourceImageBase64) {
        const promptStep = await ai.interactions.create({
          model: 'gemini-4-hydrogen',
          store: false,
          system_instruction:
            'Anda adalah Art Director visual gereja modern. Sempurnakan permintaan operator menjadi 1 paragraf prompt visual sinematik berkelas proyektor LED ibadah (rasio ' +
            safeAspectRatio +
            '), area tengah/bawah tenang dan cukup gelap untuk keterbacaan lirik putih, pencahayaan lembut, TANPA teks/huruf/angka/watermark apa pun. Balas HANYA teks prompt final.',
          input: `Permintaan visual operator: ${prompt}`,
          generation_config: { thinking_level: 'low' },
        });
        const refined = promptStep.output_text?.trim();
        if (refined) {
          finalPrompt = refined;
          workflowSteps.push({
            id: 'wf-prompt',
            name: 'Workflow Step 1: Penyempurnaan Art Direction',
            model: 'gemini-4-hydrogen',
            status: 'completed',
            detail: refined,
            interactionId: promptStep.id,
          });
        }
      } else {
        workflowSteps.push({
          id: 'wf-prompt',
          name: 'Workflow Step 1: Prompt Operator Langsung / Iterasi Lanjutan',
          model: 'direct',
          status: 'skipped',
          detail: finalPrompt,
        });
      }

      // Workflow Step 2: Google Interactions Image Generation / Multi-Turn Edit
      const interactionInput: unknown =
        sourceImageBase64 && typeof sourceImageBase64 === 'string'
          ? [
              {
                type: 'image',
                data: sourceImageBase64.replace(/^data:image\/\w+;base64,/, ''),
                mime_type: sourceMimeType || 'image/png',
              },
              { type: 'text', text: finalPrompt },
            ]
          : finalPrompt;

      const imageInteraction = await ai.interactions.create({
        model: selectedModel,
        input: interactionInput as string,
        previous_interaction_id:
          typeof previousInteractionId === 'string' && previousInteractionId.trim()
            ? previousInteractionId.trim()
            : undefined,
        store: true,
        response_modalities: ['image', 'text'],
        generation_config: {
          image_config: {
            aspect_ratio: safeAspectRatio,
            ...(selectedModel === 'gemini-nano-banana-2.1'
              ? { image_size: ['1K', '2K', '4K'].includes(String(imageSize)) ? String(imageSize) : '1K' }
              : {}),
          },
        },
      });

      let rawBase64 = imageInteraction.output_image?.data ?? '';
      let rawMime = imageInteraction.output_image?.mime_type ?? 'image/png';
      let modelNote = '';

      for (const step of imageInteraction.steps ?? []) {
        if (step.type === 'model_output' && Array.isArray(step.content)) {
          for (const part of step.content) {
            if (!rawBase64 && part.type === 'image' && part.data) {
              rawBase64 = part.data;
              rawMime = part.mime_type || 'image/png';
            }
            if (part.type === 'text' && part.text) {
              modelNote = `${modelNote} ${part.text}`.trim();
            }
          }
        }
      }

      if (!rawBase64) {
        res.status(502).json({ error: 'Google Workflow AI tidak mengembalikan data gambar. Coba perjelas prompt Anda.' });
        return;
      }

      workflowSteps.push({
        id: 'wf-image',
        name: 'Workflow Step 2: Generasi Visual (Google Interactions API)',
        model: selectedModel,
        status: 'completed',
        detail: modelNote || `Generated via Google Interactions API (${safeAspectRatio})`,
        interactionId: imageInteraction.id,
      });

      // Workflow Step 3: Deterministic .WEBP Conversion & SQLite Media Persistence
      const sourceExt = rawMime.includes('jpeg') ? 'jpg' : rawMime.includes('webp') ? 'webp' : 'png';
      const rawBuf = Buffer.from(rawBase64, 'base64');
      const webpBuf = await convertImageBufferToWebp(rawBuf, sourceExt);
      const filename = `ai_bg_${Date.now()}_${crypto.randomBytes(3).toString('hex')}.webp`;
      const savedPath = path.join(generatedDir, filename);
      fs.writeFileSync(savedPath, webpBuf);
      const savedUrl = `/generated/${filename}`;

      workflowSteps.push({
        id: 'wf-webp',
        name: 'Workflow Step 3: Konversi & Optimasi .WEBP',
        model: 'libwebp',
        status: 'completed',
        detail: `Disimpan sebagai ${filename} (${Math.round(webpBuf.length / 1024)} KB)`,
      });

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
        'image/webp',
        webpBuf.length,
        0,
        savedUrl,
        0,
        'AI Studio',
        JSON.stringify({
          prompt,
          refinedPrompt: finalPrompt,
          aspectRatio: safeAspectRatio,
          model: selectedModel,
          format: 'webp',
          interactionId: imageInteraction.id,
          previousInteractionId: previousInteractionId || null,
          workflowSteps,
        }),
        now
      );

      res.status(201).json({
        id,
        url: savedUrl,
        title: title || prompt.slice(0, 48),
        mimeType: 'image/webp',
        format: 'webp',
        interactionId: imageInteraction.id,
        refinedPrompt: finalPrompt,
        workflowSteps,
      });
    } catch (err) {
      const { status, message, requiresPaidKey } = formatAiError(err);
      res.status(status).json({ error: message, requiresPaidKey });
    }
  });

  // Text-to-Video, Image-to-Video & Workflow Chaining (Gemini Omni Flash -> Always saves .webm)
  router.post('/generate-video', async (req, res) => {
    const {
      prompt,
      aspectRatio = '16:9',
      duration = '5s',
      sourceImageBase64,
      sourceMimeType,
      previousInteractionId,
      title,
    } = req.body ?? {};
    if (!prompt || typeof prompt !== 'string') {
      res.status(400).json({ error: 'Prompt video wajib diisi.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        requiresPaidKey: true,
        error:
          'GEMINI_API_KEY belum tersedia di server untuk generasi video. Atur lewat AI Studio Settings > Secrets atau .env server.',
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
          previous_interaction_id:
            typeof previousInteractionId === 'string' && previousInteractionId.trim()
              ? previousInteractionId.trim()
              : undefined,
          background: false,
          store: true,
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

      let videoData = interaction.output_video?.data ?? '';
      let videoMime = interaction.output_video?.mime_type ?? 'video/mp4';

      if (!videoData) {
        for (const step of interaction.steps ?? []) {
          if (step.type === 'model_output' && Array.isArray(step.content)) {
            const vidPart = step.content.find((c) => c.type === 'video' && c.data);
            if (vidPart && 'data' in vidPart && vidPart.data) {
              videoData = vidPart.data;
              videoMime = ('mime_type' in vidPart && vidPart.mime_type) || 'video/mp4';
              break;
            }
          }
        }
      }

      if (!videoData) {
        res.status(502).json({ error: 'Generasi video belum mengembalikan file video.' });
        return;
      }

      const sourceExt = videoMime.includes('webm') ? 'webm' : 'mp4';
      const rawBuf = Buffer.from(videoData, 'base64');
      const webmBuf = await convertVideoBufferToWebm(rawBuf, sourceExt, videoMime);

      const filename = `ai_vid_${Date.now()}_${crypto.randomBytes(3).toString('hex')}.webm`;
      const savedPath = path.join(generatedDir, filename);
      fs.writeFileSync(savedPath, webmBuf);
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
        'video/webm',
        webmBuf.length,
        Number.parseInt(duration, 10) || 5,
        '',
        0,
        'AI Video',
        JSON.stringify({
          prompt,
          aspectRatio,
          duration,
          format: 'webm',
          interactionId: interaction.id,
          previousInteractionId: previousInteractionId || null,
        }),
        now
      );

      res.status(201).json({
        id,
        url: savedUrl,
        title: title || prompt.slice(0, 48),
        mimeType: 'video/webm',
        format: 'webm',
        interactionId: interaction.id,
      });
    } catch (err) {
      const { status, message, requiresPaidKey } = formatAiError(err);
      res.status(status).json({ error: message, requiresPaidKey });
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

  // AI Lyrics Auto-Formatter & Semantic Library Search
  router.post('/lyrics-assist', async (req, res) => {
    const { mode = 'format', rawLyrics = '', query = '' } = req.body ?? {};
    const ai = getGeminiClient();

    if (mode === 'semantic_search') {
      const q = String(query || '').trim();
      if (!q) {
        res.status(400).json({ error: 'Kata kunci atau tema pencarian wajib diisi.' });
        return;
      }
      const allSongs = db
        .prepare('SELECT id, title, artist, category, theme, raw_lyrics, slides_json, notes FROM songs')
        .all() as Array<Record<string, unknown>>;

      const offlineMatches = allSongs
        .filter((s) => {
          const hay = `${s.title} ${s.theme} ${s.category} ${s.raw_lyrics}`.toLowerCase();
          return q
            .toLowerCase()
            .split(/\s+/)
            .filter((t) => t.length >= 3)
            .some((t) => hay.includes(t));
        })
        .slice(0, 6);

      if (!ai) {
        res.json({
          offlineFallback: true,
          matches: (offlineMatches.length > 0 ? offlineMatches : allSongs.slice(0, 4)).map((s) => ({
            songId: String(s.id),
            title: String(s.title),
            reason: `Cocok secara offline dengan tema/kata kunci "${q}"`,
          })),
        });
        return;
      }

      try {
        const catalog = allSongs
          .map((s) => `ID=${s.id} | Judul="${s.title}" | Tema="${s.theme}" | Potongan="${String(s.raw_lyrics).slice(0, 140).replace(/\n/g, ' ')}"`)
          .join('\n');
        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `Anda adalah pustakawan lagu ibadah gereja. Pilih maksimal 5 lagu yang PALING cocok dari daftar katalog SQLite di bawah untuk tema: "${q}".
JANGAN mengarang lagu di luar katalog. Gunakan songId persis seperti di katalog.

KATALOG LAGU:
${catalog}`,
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                matches: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      songId: { type: Type.STRING },
                      title: { type: Type.STRING },
                      reason: { type: Type.STRING },
                    },
                  },
                },
              },
            },
          },
        });
        const parsed = JSON.parse((response.text ?? '{"matches":[]}').trim());
        res.json({ offlineFallback: false, matches: parsed.matches ?? [] });
        return;
      } catch {
        res.json({
          offlineFallback: true,
          matches: (offlineMatches.length > 0 ? offlineMatches : allSongs.slice(0, 4)).map((s) => ({
            songId: String(s.id),
            title: String(s.title),
            reason: `Fallback pencarian lokal untuk "${q}"`,
          })),
        });
        return;
      }
    }

    // Mode: 'format' (auto-structure raw lyrics into clean [Bait 1], [Chorus], [Bridge] sections)
    const raw = String(rawLyrics || '').trim();
    if (!raw) {
      res.status(400).json({ error: 'Teks lirik mentah wajib diisi.' });
      return;
    }

    const offlineFormat = () => {
      const blocks = raw
        .replace(/\r\n/g, '\n')
        .split(/\n{2,}/)
        .map((b) => b.trim())
        .filter(Boolean);
      const formatted = blocks
        .map((blk, i) => {
          if (/^\[.+\]/.test(blk)) return blk;
          const label = i === 1 && blocks.length >= 2 ? '[Chorus]' : `[Bait ${i === 0 ? 1 : i}]`;
          return `${label}\n${blk}`;
        })
        .join('\n\n');
      return {
        suggestedTitle: blocks[0]?.split('\n')[0]?.slice(0, 42) || 'Lagu Ibadah Baru',
        suggestedTheme: 'Pujian & Penyembahan',
        suggestedCategory: 'Pujian & Penyembahan',
        suggestedNotes: 'Struktur dirapikan otomatis untuk mode Single Line.',
        formattedLyrics: formatted,
      };
    };

    if (!ai) {
      res.json({ offlineFallback: true, ...offlineFormat() });
      return;
    }

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Rapikan lirik lagu rohani berikut agar siap diproyeksikan di layar gereja (Single Line / EasyWorship style).
Aturan:
- Pisahkan seksi menggunakan tag [Bait 1], [Bait 2], [Chorus], [Pre-Chorus], atau [Bridge].
- Setiap baris maksimal ~7-9 kata agar nyaman dibaca jemaat dalam ukuran huruf besar.
- Jangan ubah makna lirik.

Lirik mentah:
${raw}`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              suggestedTitle: { type: Type.STRING },
              suggestedTheme: { type: Type.STRING },
              suggestedCategory: { type: Type.STRING },
              suggestedNotes: { type: Type.STRING },
              formattedLyrics: { type: Type.STRING },
            },
          },
        },
      });
      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({ offlineFallback: false, ...parsed });
    } catch {
      res.json({ offlineFallback: true, ...offlineFormat() });
    }
  });

  // AI Grounded Semantic Bible Finder (strictly selects from verified SQLite bible_verses)
  router.post('/bible-assist', async (req, res) => {
    const { query = '', versionId = 'tb-id' } = req.body ?? {};
    const q = String(query || '').trim();
    if (!q) {
      res.status(400).json({ error: 'Topik atau pertanyaan pencarian Alkitab wajib diisi.' });
      return;
    }

    const candidates = db
      .prepare(
        `SELECT bv.id, bv.version_id, ver.code as version_code, bv.testament, bv.book_number, bv.book_name, bv.chapter, bv.verse, bv.text
         FROM bible_verses bv
         JOIN bible_versions ver ON bv.version_id = ver.id
         WHERE bv.version_id = ?
         LIMIT 120`
      )
      .all(String(versionId)) as Array<Record<string, unknown>>;

    const keywords = q
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3);

    const scoredOffline = candidates
      .map((c) => {
        const txt = `${c.book_name} ${c.text}`.toLowerCase();
        const score = keywords.reduce((acc, kw) => (txt.includes(kw) ? acc + 1 : acc), 0);
        return { row: c, score };
      })
      .sort((a, b) => b.score - a.score)
      .filter((x) => x.score > 0)
      .slice(0, 6)
      .map((x) => x.row);

    const formatVerse = (r: Record<string, unknown>) => ({
      id: r.id,
      versionId: r.version_id,
      versionCode: r.version_code,
      testament: r.testament,
      bookNumber: r.book_number,
      bookName: r.book_name,
      chapter: r.chapter,
      verse: r.verse,
      text: r.text,
    });

    const ai = getGeminiClient();
    if (!ai || candidates.length === 0) {
      const list = scoredOffline.length > 0 ? scoredOffline : candidates.slice(0, 4);
      res.json({
        offlineFallback: true,
        pastoralSummary:
          scoredOffline.length > 0
            ? `Ditemukan ${scoredOffline.length} ayat terverifikasi dari database lokal untuk "${q}".`
            : `Menampilkan ayat pilihan dari database lokal (pencarian kata kunci offline untuk "${q}").`,
        verses: list.map(formatVerse),
      });
      return;
    }

    try {
      const catalog = candidates
        .map((c) => `ID=${c.id} | ${c.book_name} ${c.chapter}:${c.verse} -> "${String(c.text)}"`)
        .join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Anda adalah asisten studi Alkitab gereja. Pilih maksimal 5 ID ayat yang PALING relevan dari daftar AYAT TERVERIFIKASI DI DATABASE berikut untuk topik/pertanyaan: "${q}".
ATURAN KERAS: JANGAN PERNAH mengarang ayat baru! Hanya pilih verseIds yang ada dalam daftar di bawah.

AYAT TERVERIFIKASI:
${catalog}`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              pastoralSummary: { type: Type.STRING },
              verseIds: { type: Type.ARRAY, items: { type: Type.NUMBER } },
            },
          },
        },
      });
      const parsed = JSON.parse((response.text ?? '{}').trim()) as {
        pastoralSummary?: string;
        verseIds?: number[];
      };
      const idSet = new Set(parsed.verseIds ?? []);
      const selected = candidates.filter((c) => idSet.has(Number(c.id)));
      const finalRows = selected.length > 0 ? selected : scoredOffline.slice(0, 5);
      res.json({
        offlineFallback: false,
        pastoralSummary: parsed.pastoralSummary || `Ayat terverifikasi untuk "${q}".`,
        verses: finalRows.map(formatVerse),
      });
    } catch {
      res.json({
        offlineFallback: true,
        pastoralSummary: `Pencarian offline untuk "${q}".`,
        verses: (scoredOffline.length > 0 ? scoredOffline : candidates.slice(0, 4)).map(formatVerse),
      });
    }
  });

  // AI Smart Liturgy Builder: generates ready-to-use 10-part Worship Service from real DB assets
  router.post('/liturgy-build', async (req, res) => {
    const { theme = 'Pengharapan dan Kasih Tuhan', serviceTitle = 'Ibadah Raya Minggu' } = req.body ?? {};
    const songs = db.prepare('SELECT id, title, artist, theme FROM songs LIMIT 20').all() as Array<{
      id: string;
      title: string;
      artist: string;
      theme: string;
    }>;
    const verses = db
      .prepare("SELECT book_name, chapter, verse, text FROM bible_verses WHERE version_id = 'tb-id' LIMIT 30")
      .all() as Array<{ book_name: string; chapter: number; verse: number; text: string }>;

    const fallbackItems: Array<Record<string, unknown>> = [
      { id: `ai-1`, orderType: 'countdown', title: 'Countdown Ibadah Dimulai', durationMin: 5, contentText: `${serviceTitle} akan segera dimulai.` },
      { id: `ai-2`, orderType: 'opening', title: 'Saat Teduh & Panggilan Beribadah', durationMin: 3, bibleRef: verses[0] ? `${verses[0].book_name} ${verses[0].chapter}:${verses[0].verse}` : 'Mazmur 23:1', contentText: verses[0]?.text || 'TUHAN adalah gembalaku.' },
      { id: `ai-3`, orderType: 'praise', title: songs[1]?.title || songs[0]?.title || 'Pujian Pembuka', durationMin: 6, songId: songs[1]?.id || songs[0]?.id },
      { id: `ai-4`, orderType: 'worship', title: songs[0]?.title || 'Penyembahan Inti', durationMin: 8, songId: songs[0]?.id },
      { id: `ai-5`, orderType: 'prayer', title: 'Doa Syafaat Jemaat', durationMin: 5, contentText: `Doa syafaat untuk tema: ${theme}` },
      { id: `ai-6`, orderType: 'bible', title: `Pembacaan Firman: ${verses[2] ? `${verses[2].book_name} ${verses[2].chapter}:${verses[2].verse}` : 'Yohanes 3:16'}`, durationMin: 4, bibleRef: verses[2] ? `${verses[2].book_name} ${verses[2].chapter}:${verses[2].verse}` : 'Yohanes 3:16', contentText: verses[2]?.text || '' },
      { id: `ai-7`, orderType: 'sermon', title: `Khotbah: ${theme}`, durationMin: 35, contentText: `1. Pengantar Tema ${theme}\n2. Makna Firman Tuhan\n3. Penerapan dalam Hidup Jemaat` },
      { id: `ai-8`, orderType: 'offering', title: songs[2]?.title || 'Persembahan Syukur', durationMin: 5, songId: songs[2]?.id || songs[0]?.id },
      { id: `ai-9`, orderType: 'announcement', title: 'Warta Jemaat', durationMin: 4, contentText: 'Informasi kegiatan doa dan persekutuan minggu ini.' },
      { id: `ai-10`, orderType: 'closing', title: songs[3]?.title || 'Lagu Penutup & Berkat', durationMin: 4, songId: songs[3]?.id || songs[0]?.id },
    ];

    const ai = getGeminiClient();
    if (!ai) {
      res.json({ offlineFallback: true, serviceTitle, theme, items: fallbackItems });
      return;
    }

    try {
      const songList = songs.map((s) => `${s.id}: ${s.title} (${s.theme})`).join('\n');
      const verseList = verses.slice(0, 15).map((v) => `${v.book_name} ${v.chapter}:${v.verse} - ${v.text}`).join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Susun urutan liturgi ibadah lengkap (6-10 bagian) untuk "${serviceTitle}" bertema "${theme}".
Gunakan songId HANYA dari daftar lagu berikut dan bibleRef HANYA dari daftar ayat berikut:
LAGU:
${songList}

AYAT:
${verseList}`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              items: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    orderType: { type: Type.STRING },
                    title: { type: Type.STRING },
                    durationMin: { type: Type.NUMBER },
                    songId: { type: Type.STRING },
                    bibleRef: { type: Type.STRING },
                    contentText: { type: Type.STRING },
                    notes: { type: Type.STRING },
                  },
                },
              },
            },
          },
        },
      });
      const parsed = JSON.parse((response.text ?? '{}').trim()) as { items?: Array<Record<string, unknown>> };
      const items = (parsed.items && parsed.items.length > 0 ? parsed.items : fallbackItems).map((it, idx) => ({
        id: `ai-srv-${idx + 1}`,
        orderType: String(it.orderType || 'worship'),
        title: String(it.title || `Bagian ${idx + 1}`),
        durationMin: Number(it.durationMin || 5),
        songId: it.songId ? String(it.songId) : undefined,
        bibleRef: it.bibleRef ? String(it.bibleRef) : undefined,
        contentText: it.contentText ? String(it.contentText) : undefined,
        notes: it.notes ? String(it.notes) : undefined,
      }));
      res.json({ offlineFallback: false, serviceTitle, theme, items });
    } catch {
      res.json({ offlineFallback: true, serviceTitle, theme, items: fallbackItems });
    }
  });

  return router;
}

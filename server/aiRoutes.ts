import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import dotenv from 'dotenv';
import type { DatabaseSync } from 'node:sqlite';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { convertImageBufferToWebp, convertVideoBufferToWebm } from './mediaTranscoder.js';
import { resolveBibleReferenceFromDbOrApi } from './alkitabApi.js';
import {
  formatIndonesianBibleRefVerbose,
  formatParsedBibleRef,
  parseIndonesianBibleVoiceQuery,
} from '../src/utils/bibleEngine.js';
import { deduplicateSongLyrics } from '../src/utils/dynamicLyrics.js';

// Free-tier Google AI models (zero paid key required)
const FREE_TEXT_MODEL = 'gemini-4-hydrogen';
const FREE_TRANSCRIBE_MODEL = 'gemini-3.5-transcribe';

const MODEL_ID_REGEX = /^[a-zA-Z0-9._-]{3,80}$/;

const PAID_ONLY_GEMINI_MODELS = new Set([
  'gemini-4-carbon',
  'gemini-4-neon',
  'gemini-4-argon',
  'gemini-3-pro-image',
  'gemini-nano-banana-2.1',
  'gemini-3.1-flash-lite-image',
  'gemini-omni-1.2-flash',
  'genie-4',
  'lyria-3-clip-preview',
  'lyria-3-pro-preview',
]);

interface FreeGeminiModelCatalogItem {
  id: string;
  name: string;
  displayName: string;
  description: string;
  supportedActions: string[];
  inputTokenLimit: number | null;
  outputTokenLimit: number | null;
  supportsGenerateContent: boolean;
  isFreeTier: boolean;
}

const BUILT_IN_FREE_GEMINI_MODELS: FreeGeminiModelCatalogItem[] = [
  {
    id: 'gemini-4-hydrogen',
    name: 'models/gemini-4-hydrogen',
    displayName: 'Gemini 4 Flash (Hydrogen) — Rekomendasi Gratis',
    description:
      'Model teks & chat gratis utama untuk mencari lirik lagu, ayat Alkitab, slide khotbah, warta jemaat, dan percakapan ibadah.',
    supportedActions: ['generateContent'],
    inputTokenLimit: 1048576,
    outputTokenLimit: 65536,
    supportsGenerateContent: true,
    isFreeTier: true,
  },
  {
    id: 'gemini-3.1-flash-lite',
    name: 'models/gemini-3.1-flash-lite',
    displayName: 'Gemini 3.1 Flash Lite — Cepat & Ringan',
    description:
      'Model gratis super cepat dan hemat kuota untuk pencarian cepat lirik, ayat Alkitab, dan respons chatbot instan.',
    supportedActions: ['generateContent'],
    inputTokenLimit: 1048576,
    outputTokenLimit: 65536,
    supportsGenerateContent: true,
    isFreeTier: true,
  },
  {
    id: 'gemini-3.5-transcribe',
    name: 'models/gemini-3.5-transcribe',
    displayName: 'Gemini 3.5 Transcribe — Audio ke Teks',
    description: 'Model gratis untuk transkripsi rekaman suara khotbah atau pujian menjadi teks.',
    supportedActions: ['generateContent'],
    inputTokenLimit: 1048576,
    outputTokenLimit: 8192,
    supportsGenerateContent: false,
    isFreeTier: true,
  },
  {
    id: 'gemini-3.8-flash-lite-tts',
    name: 'models/gemini-3.8-flash-lite-tts',
    displayName: 'Gemini 3.8 Flash Lite TTS — Suara Ringan',
    description: 'Model Text-to-Speech gratis yang ringan untuk pembacaan pengumuman dan teks ibadah.',
    supportedActions: ['generateContent'],
    inputTokenLimit: 65536,
    outputTokenLimit: 8192,
    supportsGenerateContent: false,
    isFreeTier: true,
  },
  {
    id: 'gemini-3.8-flash-tts',
    name: 'models/gemini-3.8-flash-tts',
    displayName: 'Gemini 3.8 Flash TTS — Suara Ekspresif',
    description: 'Model Text-to-Speech gratis dengan intonasi ekspresif untuk narasi dan renungan.',
    supportedActions: ['generateContent'],
    inputTokenLimit: 65536,
    outputTokenLimit: 8192,
    supportsGenerateContent: false,
    isFreeTier: true,
  },
  {
    id: 'gemini-embedding-2',
    name: 'models/gemini-embedding-2',
    displayName: 'Gemini Embedding 2 — Pencarian Semantik',
    description: 'Model embedding gratis untuk pencocokan makna tema lagu dan ayat Alkitab.',
    supportedActions: ['embedContent'],
    inputTokenLimit: 8192,
    outputTokenLimit: null,
    supportsGenerateContent: false,
    isFreeTier: true,
  },
];

function isDeprecatedGeminiModel(modelId: string): boolean {
  const norm = modelId.trim().toLowerCase().replace(/^models\//, '');
  return (
    norm === 'gemini-pro' ||
    norm === 'gemini-pro-vision' ||
    norm.startsWith('gemini-1.0') ||
    norm.startsWith('gemini-1.5') ||
    norm.startsWith('gemini-2.0')
  );
}

function isPaidOnlyGeminiModel(modelId: string): boolean {
  const norm = modelId.trim().toLowerCase().replace(/^models\//, '');
  if (PAID_ONLY_GEMINI_MODELS.has(norm)) return true;
  if (
    norm.includes('nano-banana') ||
    norm.includes('-image') ||
    norm.startsWith('imagen-') ||
    norm.startsWith('veo-') ||
    norm.startsWith('lyria-') ||
    norm.startsWith('genie-') ||
    norm.includes('omni') ||
    norm.includes('gemini-4-neon') ||
    norm.includes('gemini-4-carbon') ||
    norm.includes('gemini-4-argon') ||
    norm.includes('-ultra') ||
    norm.includes('-pro')
  ) {
    return true;
  }
  return false;
}

function getActiveGeminiModel(db: DatabaseSync): string {
  try {
    const row = db
      .prepare("SELECT model FROM ai_providers WHERE id = 'prov-gemini'")
      .get() as { model?: string } | undefined;
    const saved = String(row?.model || '').trim().replace(/^models\//, '');
    if (saved && MODEL_ID_REGEX.test(saved) && !isDeprecatedGeminiModel(saved) && !isPaidOnlyGeminiModel(saved)) {
      return saved;
    }
  } catch {
    // Fall back to default free model
  }
  return FREE_TEXT_MODEL;
}

function buildLowThinkingConfig(modelId: string): { thinkingConfig?: { thinkingLevel: ThinkingLevel } } {
  // thinkingLevel is only supported on Gemini 3 and Gemini 4 series models
  if (/^gemini-(?:3|4)/i.test(modelId)) {
    return { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } };
  }
  return {};
}

interface OnlineLyricsCandidate {
  title: string;
  artist: string;
  rawLyrics: string;
  sourceTitle: string;
  sourceUrl: string;
}

function autoSectionizePlainLyrics(raw: string): string {
  const cleaned = raw.replace(/\r\n/g, '\n').trim();
  if (!cleaned) return '';
  if (/^\s*\[.+\]\s*$/m.test(cleaned)) {
    return cleaned;
  }
  const blocks = cleaned
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);
  if (blocks.length <= 1) {
    return `[Bait 1]\n${cleaned}`;
  }
  return blocks.map((b, idx) => `[Bait ${idx + 1}]\n${b}`).join('\n\n');
}

function stripLrcTimestamps(synced: string): string {
  return synced
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.replace(/^\s*\[\d{1,2}:\d{2}(?:\.\d{1,3})?\]\s*/g, '').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

async function fetchOnlineLyricsFromLrclib(
  query: string,
  artistHint = ''
): Promise<OnlineLyricsCandidate | null> {
  const searchTerm = artistHint ? `${query} ${artistHint}`.trim() : query.trim();
  const url = `https://lrclib.net/api/search?q=${encodeURIComponent(searchTerm)}`;
  try {
    const resp = await fetch(url, {
      headers: {
        'User-Agent': 'GENDEV-WORSHIPME/1.0 (church presentation lyrics search)',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(5500),
    });
    if (!resp.ok) return null;
    const rows = (await resp.json()) as Array<{
      id?: number;
      trackName?: string;
      name?: string;
      artistName?: string;
      instrumental?: boolean;
      plainLyrics?: string | null;
      syncedLyrics?: string | null;
    }>;
    if (!Array.isArray(rows) || rows.length === 0) return null;

    const qLower = query.toLowerCase();
    const artistLower = artistHint.toLowerCase();
    const scored = rows
      .filter((r) => !r.instrumental && (Boolean(r.plainLyrics?.trim()) || Boolean(r.syncedLyrics?.trim())))
      .map((r) => {
        const title = String(r.trackName || r.name || '').trim();
        const artist = String(r.artistName || '').trim();
        const plain = String(r.plainLyrics || '').trim() || stripLrcTimestamps(String(r.syncedLyrics || ''));
        let score = 0;
        if (title.toLowerCase() === qLower) score += 100;
        else if (title.toLowerCase().includes(qLower)) score += 60;
        if (artistLower && artist.toLowerCase().includes(artistLower)) score += 40;
        if (plain.length >= 80) score += 20;
        return { title, artist, plain, score };
      })
      .filter((x) => x.plain.length > 20)
      .sort((a, b) => b.score - a.score);

    const best = scored[0];
    if (!best) return null;
    return {
      title: best.title || query,
      artist: best.artist || artistHint || 'Tim Pujian',
      rawLyrics: autoSectionizePlainLyrics(best.plain),
      sourceTitle: `LRCLIB (${best.artist || 'Online'})`,
      sourceUrl: 'https://lrclib.net',
    };
  } catch {
    return null;
  }
}

function parseDelimitedLyricsOutput(text: string): {
  title?: string;
  artist?: string;
  category?: string;
  theme?: string;
  rawLyrics?: string;
} {
  const cleaned = text
    .trim()
    .replace(/^```(?:[a-z]+)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  // First try JSON parse if the model returned valid JSON
  if (cleaned.startsWith('{')) {
    const asJson = safeJsonParse<{
      title?: string;
      artist?: string;
      category?: string;
      theme?: string;
      rawLyrics?: string;
    }>(cleaned, {});
    if (asJson.rawLyrics && asJson.rawLyrics.trim().length > 15) {
      return asJson;
    }
  }

  // Otherwise parse delimiter-based output (immune to unescaped newlines)
  const titleMatch = cleaned.match(/^TITLE\s*:\s*(.+)$/im);
  const artistMatch = cleaned.match(/^ARTIST\s*:\s*(.+)$/im);
  const categoryMatch = cleaned.match(/^CATEGORY\s*:\s*(.+)$/im);
  const themeMatch = cleaned.match(/^THEME\s*:\s*(.+)$/im);
  const lyricsMarker = cleaned.match(/^LYRICS\s*:\s*([\s\S]+)$/im);

  if (lyricsMarker && lyricsMarker[1].trim().length > 15) {
    return {
      title: titleMatch?.[1]?.trim(),
      artist: artistMatch?.[1]?.trim(),
      category: categoryMatch?.[1]?.trim(),
      theme: themeMatch?.[1]?.trim(),
      rawLyrics: lyricsMarker[1].trim(),
    };
  }

  // If the text already has [Bait 1] / [Verse] / [Chorus] headers, extract from first header
  const sectionIdx = cleaned.search(/^\s*\[(?:Bait|Verse|Chorus|Reff|Bridge|Pre-Chorus)/im);
  if (sectionIdx >= 0) {
    return {
      title: titleMatch?.[1]?.trim(),
      artist: artistMatch?.[1]?.trim(),
      category: categoryMatch?.[1]?.trim(),
      theme: themeMatch?.[1]?.trim(),
      rawLyrics: cleaned.slice(sectionIdx).trim(),
    };
  }

  return {};
}

export function resolveGeminiApiKey(): string | null {
  const envKey = process.env.GEMINI_API_KEY?.trim();
  if (envKey && envKey !== 'MY_GEMINI_API_KEY') {
    return envKey;
  }
  const candidateFiles = ['.env.local', '.env'];
  for (const filename of candidateFiles) {
    try {
      const envPath = path.resolve(process.cwd(), filename);
      if (fs.existsSync(envPath)) {
        const parsed = dotenv.parse(fs.readFileSync(envPath, 'utf-8'));
        const fileKey = parsed.GEMINI_API_KEY?.trim();
        if (fileKey && fileKey !== 'MY_GEMINI_API_KEY') {
          process.env.GEMINI_API_KEY = fileKey;
          return fileKey;
        }
      }
    } catch {
      // Ignore local env file read failures
    }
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

function safeJsonParse<T>(raw: string | undefined, fallback: T): T {
  if (!raw) return fallback;
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1)) as T;
      } catch {
        return fallback;
      }
    }
    return fallback;
  }
}

function formatAiError(err: unknown): { status: number; message: string; requiresPaidKey?: boolean } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID') || raw.includes('403')) {
    return {
      status: 403,
      message:
        'API key Gemini tidak valid atau belum aktif. Periksa pengaturan GEMINI_API_KEY di AI Studio Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      requiresPaidKey: true,
      message:
        'Batas kuota API Gemini sementara tercapai. Tunggu beberapa saat atau gunakan fitur AI Gratis (gemini-4-hydrogen).',
    };
  }
  if (raw.includes('NOT_FOUND') || raw.includes('404')) {
    return {
      status: 404,
      message: 'Model AI yang diminta tidak tersedia pada kunci API saat ini. Gunakan fitur Google AI Gratis (gemini-4-hydrogen).',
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

function sanitizeHexColor(hex: string | undefined, fallback: string): string {
  if (hex && /^#[0-9a-fA-F]{6}$/.test(hex.trim())) {
    return hex.trim();
  }
  return fallback;
}

/**
 * Generates a crisp 1920x1080 SVG worship sanctuary backdrop from AI-designed palette, lighting, and motif.
 * Always keeps the center/lower reading zone calm and dark enough for high-contrast white lyrics.
 */
function buildSanctuarySvg(spec: {
  bgTop: string;
  bgMid: string;
  bgBottom: string;
  glowPrimary: string;
  glowSecondary: string;
  motif: 'light_rays' | 'aurora_waves' | 'starlight_sanctuary' | 'golden_horizon' | 'cross_glow';
}): string {
  const bgTop = sanitizeHexColor(spec.bgTop, '#081024');
  const bgMid = sanitizeHexColor(spec.bgMid, '#121b3a');
  const bgBottom = sanitizeHexColor(spec.bgBottom, '#060812');
  const glowPrimary = sanitizeHexColor(spec.glowPrimary, '#f59e0b');
  const glowSecondary = sanitizeHexColor(spec.glowSecondary, '#38bdf8');

  let motifSvg = '';
  if (spec.motif === 'light_rays') {
    motifSvg = `
      <g opacity="0.28" filter="url(#blurLg)">
        <polygon points="960,-80 420,1080 680,1080" fill="url(#rayGrad)" />
        <polygon points="960,-80 840,1080 1120,1080" fill="url(#rayGrad)" />
        <polygon points="960,-80 1240,1080 1560,1080" fill="url(#rayGrad)" />
      </g>`;
  } else if (spec.motif === 'aurora_waves') {
    motifSvg = `
      <g opacity="0.32" filter="url(#blurLg)">
        <path d="M-100,420 C380,180 780,620 1320,340 C1620,190 1840,320 2020,260 L2020,680 C1620,540 1220,760 720,620 C320,510 100,660 -100,580 Z" fill="url(#waveGrad1)" />
        <path d="M-100,680 C440,520 960,820 1480,580 C1720,470 1900,560 2020,520 L2020,960 L-100,960 Z" fill="url(#waveGrad2)" />
      </g>`;
  } else if (spec.motif === 'cross_glow') {
    motifSvg = `
      <g opacity="0.22" filter="url(#blurMd)">
        <rect x="938" y="130" width="44" height="680" rx="22" fill="${glowPrimary}" />
        <rect x="740" y="310" width="440" height="40" rx="20" fill="${glowPrimary}" />
      </g>
      <circle cx="960" cy="330" r="320" fill="url(#orb1)" opacity="0.32" />`;
  } else if (spec.motif === 'golden_horizon') {
    motifSvg = `
      <ellipse cx="960" cy="960" rx="1100" ry="380" fill="url(#orb1)" opacity="0.38" filter="url(#blurLg)" />
      <path d="M0,780 Q480,680 960,760 T1920,730 L1920,1080 L0,1080 Z" fill="${bgBottom}" opacity="0.65" />`;
  } else {
    // starlight_sanctuary
    const stars = [
      [180, 140, 2.5], [420, 210, 1.8], [680, 110, 2.2], [1180, 160, 2.6],
      [1480, 220, 2.0], [1740, 130, 2.4], [290, 340, 1.6], [1610, 380, 1.8],
      [880, 180, 2.1], [1050, 260, 1.5], [1340, 95, 2.3], [540, 95, 1.7],
    ];
    motifSvg = `
      <g fill="#ffffff" opacity="0.55">
        ${stars.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" />`).join('\n        ')}
      </g>
      <circle cx="1520" cy="240" r="360" fill="url(#orb2)" opacity="0.3" />`;
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1080" width="1920" height="1080">
  <defs>
    <linearGradient id="sky" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${bgTop}" />
      <stop offset="52%" stop-color="${bgMid}" />
      <stop offset="100%" stop-color="${bgBottom}" />
    </linearGradient>
    <radialGradient id="orb1" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="${glowPrimary}" stop-opacity="0.85" />
      <stop offset="100%" stop-color="${glowPrimary}" stop-opacity="0" />
    </radialGradient>
    <radialGradient id="orb2" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="${glowSecondary}" stop-opacity="0.7" />
      <stop offset="100%" stop-color="${glowSecondary}" stop-opacity="0" />
    </radialGradient>
    <linearGradient id="rayGrad" x1="50%" y1="0%" x2="50%" y2="100%">
      <stop offset="0%" stop-color="${glowPrimary}" stop-opacity="0.9" />
      <stop offset="100%" stop-color="${glowSecondary}" stop-opacity="0" />
    </linearGradient>
    <linearGradient id="waveGrad1" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="${glowSecondary}" stop-opacity="0.65" />
      <stop offset="50%" stop-color="${glowPrimary}" stop-opacity="0.55" />
      <stop offset="100%" stop-color="${glowSecondary}" stop-opacity="0.45" />
    </linearGradient>
    <linearGradient id="waveGrad2" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="${glowPrimary}" stop-opacity="0.4" />
      <stop offset="100%" stop-color="${glowSecondary}" stop-opacity="0.2" />
    </linearGradient>
    <radialGradient id="safeCenterScrim" cx="50%" cy="50%" r="58%">
      <stop offset="0%" stop-color="#050711" stop-opacity="0.45" />
      <stop offset="100%" stop-color="#050711" stop-opacity="0.18" />
    </radialGradient>
    <filter id="blurLg" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur stdDeviation="42" />
    </filter>
    <filter id="blurMd" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur stdDeviation="18" />
    </filter>
  </defs>
  <rect width="1920" height="1080" fill="url(#sky)" />
  <circle cx="380" cy="220" r="520" fill="url(#orb2)" opacity="0.34" />
  <circle cx="1480" cy="780" r="580" fill="url(#orb1)" opacity="0.26" />
  ${motifSvg}
  <rect width="1920" height="1080" fill="url(#safeCenterScrim)" />
</svg>`;
}

export function createAiRouter(db: DatabaseSync): express.Router {
  const router = express.Router();
  const generatedDir = path.resolve(process.cwd(), 'public/generated');
  fs.mkdirSync(generatedDir, { recursive: true });

  // ==================== FREE-TIER GEMINI AI MODELS DISCOVERY & SELECTION ====================
  router.get('/models', async (_req, res) => {
    const activeModel = getActiveGeminiModel(db);
    const ai = getGeminiClient();
    const sortFreeModels = (list: FreeGeminiModelCatalogItem[]) => {
      list.sort((a, b) => {
        if (a.id === activeModel) return -1;
        if (b.id === activeModel) return 1;
        if (a.supportsGenerateContent !== b.supportsGenerateContent) {
          return a.supportsGenerateContent ? -1 : 1;
        }
        const rank = (id: string) => {
          if (id === 'gemini-4-hydrogen') return 0;
          if (id === 'gemini-3.1-flash-lite') return 1;
          if (id.startsWith('gemini-4')) return 2;
          if (id.startsWith('gemini-3')) return 3;
          if (id.startsWith('gemini-2.5')) return 4;
          if (id.startsWith('gemini-')) return 5;
          return 6;
        };
        const ra = rank(a.id);
        const rb = rank(b.id);
        if (ra !== rb) return ra - rb;
        return a.id.localeCompare(b.id);
      });
      return list;
    };

    if (!ai) {
      const fallbackModels = sortFreeModels([...BUILT_IN_FREE_GEMINI_MODELS]);
      res.json({
        configured: false,
        freeOnly: true,
        activeModel,
        total: fallbackModels.length,
        models: fallbackModels,
        source: 'catalog',
        message: 'Menampilkan daftar model Gemini gratis yang didukung. Pasang kunci API gratis (GEMINI_API_KEY) untuk sinkronisasi live dari server.',
      });
      return;
    }

    try {
      const pager = await ai.models.list({ config: { pageSize: 100 } });
      const byId = new Map<string, FreeGeminiModelCatalogItem>();

      for await (const m of pager) {
        const rawName = String(m.name || '');
        const id = rawName.replace(/^models\//, '').trim();
        if (!id || isDeprecatedGeminiModel(id) || isPaidOnlyGeminiModel(id)) continue;

        const supportedActions = Array.isArray(m.supportedActions)
          ? m.supportedActions.map((a) => String(a))
          : [];
        const isSpecializedNonChat =
          id.includes('transcribe') || id.includes('-tts') || id.includes('embedding') || id.includes('aqa');
        const supportsGenerateContent =
          !isSpecializedNonChat &&
          supportedActions.some((a) => a.toLowerCase() === 'generatecontent');

        byId.set(id, {
          id,
          name: rawName || `models/${id}`,
          displayName: String(m.displayName || id),
          description: String(m.description || ''),
          supportedActions,
          inputTokenLimit: typeof m.inputTokenLimit === 'number' ? m.inputTokenLimit : null,
          outputTokenLimit: typeof m.outputTokenLimit === 'number' ? m.outputTokenLimit : null,
          supportsGenerateContent,
          isFreeTier: true,
        });
        if (byId.size >= 150) break;
      }

      // Ensure core free-tier models are always present even if API paging truncates
      for (const baseModel of BUILT_IN_FREE_GEMINI_MODELS) {
        if (!byId.has(baseModel.id)) {
          byId.set(baseModel.id, baseModel);
        }
      }

      const models = sortFreeModels(Array.from(byId.values()));

      res.json({
        configured: true,
        freeOnly: true,
        activeModel,
        total: models.length,
        models,
        source: 'live',
      });
    } catch (err) {
      const { message } = formatAiError(err);
      const fallbackModels = sortFreeModels([...BUILT_IN_FREE_GEMINI_MODELS]);
      res.json({
        configured: true,
        freeOnly: true,
        activeModel,
        total: fallbackModels.length,
        models: fallbackModels,
        source: 'catalog',
        message: `Daftar live belum dapat dimuat (${message}). Menampilkan katalog model Gemini gratis bawaan.`,
      });
    }
  });

  router.post('/active-model', (req, res) => {
    const rawModel = String(req.body?.model ?? '').trim().replace(/^models\//, '');
    if (!rawModel || !MODEL_ID_REGEX.test(rawModel)) {
      res.status(400).json({ error: 'Nama model Gemini tidak valid.' });
      return;
    }
    if (isDeprecatedGeminiModel(rawModel)) {
      res.status(400).json({
        error: `Model "${rawModel}" sudah tidak didukung (deprecated). Pilih model Gemini gratis terbaru seperti gemini-4-hydrogen atau gemini-3.1-flash-lite.`,
      });
      return;
    }
    if (isPaidOnlyGeminiModel(rawModel)) {
      res.status(400).json({
        error: `Model "${rawModel}" memerlukan paket berbayar. Mode aplikasi saat ini dikunci khusus untuk model Gemini gratis (mis. gemini-4-hydrogen atau gemini-3.1-flash-lite).`,
      });
      return;
    }

    const updated = db
      .prepare("UPDATE ai_providers SET model = ? WHERE id = 'prov-gemini'")
      .run(rawModel);
    if (updated.changes === 0) {
      db.prepare(
        `INSERT INTO ai_providers (id, name, provider_type, endpoint, model, parameters_json, is_default, requires_internet, created_at)
         VALUES ('prov-gemini', 'Google AI Studio (Gemini Gratis)', 'gemini', 'server://gemini', ?, '{}', 1, 1, ?)`
      ).run(rawModel, new Date().toISOString());
    }
    res.json({ ok: true, activeModel: rawModel });
  });

  // Live server-side Gemini connection test (verifies active free-tier model)
  router.post('/test-connection', async (req, res) => {
    const requestedModel = String(req.body?.model ?? '').trim().replace(/^models\//, '');
    const activeModel =
      requestedModel &&
      MODEL_ID_REGEX.test(requestedModel) &&
      !isDeprecatedGeminiModel(requestedModel) &&
      !isPaidOnlyGeminiModel(requestedModel)
        ? requestedModel
        : getActiveGeminiModel(db);

    const startedAt = Date.now();
    const ai = getGeminiClient();
    if (!ai) {
      res.json({
        ok: false,
        configured: false,
        activeModel,
        latencyMs: Date.now() - startedAt,
        message: 'Mode gratis siap digunakan (model aktif: ' + activeModel + '), namun kunci API server GEMINI_API_KEY belum aktif di lingkungan saat ini.',
      });
      return;
    }

    try {
      const response = await ai.models.generateContent({
        model: activeModel,
        contents: 'Balas tepat satu kata: OK',
        config: {
          ...buildLowThinkingConfig(activeModel),
        },
      });
      const replyPreview = (response.text ?? '').trim().slice(0, 80) || 'OK';
      res.json({
        ok: true,
        configured: true,
        activeModel,
        latencyMs: Date.now() - startedAt,
        replyPreview,
        message: `Koneksi model gratis ${activeModel} berhasil (${Date.now() - startedAt} ms).`,
      });
    } catch (err) {
      const { status, message } = formatAiError(err);
      res.status(status).json({
        ok: false,
        configured: true,
        activeModel,
        latencyMs: Date.now() - startedAt,
        message,
      });
    }
  });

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

  // ==================== FREE GOOGLE AI: SANCTUARY BACKDROP DESIGNER (100% Free Tier!) ====================
  router.post('/free-backdrop', async (req, res) => {
    const { prompt, title, mood = 'worship' } = req.body ?? {};
    if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
      res.status(400).json({ error: 'Deskripsi suasana latar ibadah wajib diisi.' });
      return;
    }

    const ai = getGeminiClient();
    let spec: {
      title: string;
      bgTop: string;
      bgMid: string;
      bgBottom: string;
      glowPrimary: string;
      glowSecondary: string;
      motif: 'light_rays' | 'aurora_waves' | 'starlight_sanctuary' | 'golden_horizon' | 'cross_glow';
      recommendedTextColor: string;
      designNote: string;
    } = {
      title: title || prompt.trim().slice(0, 46),
      bgTop: '#081024',
      bgMid: '#132043',
      bgBottom: '#060913',
      glowPrimary: '#f59e0b',
      glowSecondary: '#38bdf8',
      motif: 'light_rays',
      recommendedTextColor: '#FFFFFF',
      designNote: 'Latar ibadah 16:9 dengan kontras tinggi untuk lirik putih.',
    };

    let offlineFallback = false;

    if (!ai) {
      offlineFallback = true;
      const lower = `${prompt} ${mood}`.toLowerCase();
      if (lower.includes('salib') || lower.includes('paskah') || lower.includes('jumat agung') || lower.includes('communion')) {
        spec = { ...spec, bgTop: '#160a1e', bgMid: '#2a1236', bgBottom: '#090611', glowPrimary: '#fbbf24', glowSecondary: '#a855f7', motif: 'cross_glow' };
      } else if (lower.includes('laut') || lower.includes('tenang') || lower.includes('damai') || lower.includes('biru') || lower.includes('scripture')) {
        spec = { ...spec, bgTop: '#071526', bgMid: '#0f2942', bgBottom: '#050b14', glowPrimary: '#38bdf8', glowSecondary: '#2dd4bf', motif: 'aurora_waves' };
      } else if (lower.includes('fajar') || lower.includes('emas') || lower.includes('harapan') || lower.includes('sukacita') || lower.includes('praise')) {
        spec = { ...spec, bgTop: '#141024', bgMid: '#2c1f3a', bgBottom: '#0c0914', glowPrimary: '#f59e0b', glowSecondary: '#fb7185', motif: 'golden_horizon' };
      } else if (lower.includes('malam') || lower.includes('doa') || lower.includes('bintang') || lower.includes('sermon')) {
        spec = { ...spec, bgTop: '#040814', bgMid: '#0d1630', bgBottom: '#03050c', glowPrimary: '#818cf8', glowSecondary: '#38bdf8', motif: 'starlight_sanctuary' };
      }
    } else {
      try {
        const activeModel = getActiveGeminiModel(db);
        const response = await ai.models.generateContent({
          model: activeModel,
          contents: `Anda adalah Art Director visual multimedia gereja (EasyWorship).
Rancang parameter palet warna dan motif latar ibadah 16:9 untuk permintaan: "${prompt.trim()}" (suasana: ${String(mood)}).
Pastikan warna dasar (bgTop, bgMid, bgBottom) cukup gelap dan teduh agar teks lirik putih terbaca sangat jelas di proyektor LED gereja.
Pilih motif terbaik dari: "light_rays", "aurora_waves", "starlight_sanctuary", "golden_horizon", atau "cross_glow".`,
          config: {
            ...buildLowThinkingConfig(activeModel),
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                bgTop: { type: Type.STRING, description: 'Hex color 6 digit gelap mis. #0a1428' },
                bgMid: { type: Type.STRING, description: 'Hex color 6 digit gelap mis. #172554' },
                bgBottom: { type: Type.STRING, description: 'Hex color 6 digit sangat gelap mis. #050814' },
                glowPrimary: { type: Type.STRING, description: 'Hex warna cahaya aksen utama mis. #f59e0b' },
                glowSecondary: { type: Type.STRING, description: 'Hex warna cahaya aksen kedua mis. #38bdf8' },
                motif: {
                  type: Type.STRING,
                  description: 'Salah satu dari: light_rays, aurora_waves, starlight_sanctuary, golden_horizon, cross_glow',
                },
                recommendedTextColor: { type: Type.STRING },
                designNote: { type: Type.STRING },
              },
            },
          },
        });
        const parsed = safeJsonParse<Partial<typeof spec>>(response.text, {});
        const validMotifs = ['light_rays', 'aurora_waves', 'starlight_sanctuary', 'golden_horizon', 'cross_glow'] as const;
        const chosenMotif = validMotifs.includes(parsed.motif as (typeof validMotifs)[number])
          ? (parsed.motif as (typeof validMotifs)[number])
          : 'light_rays';

        spec = {
          title: title || parsed.title || prompt.trim().slice(0, 46),
          bgTop: sanitizeHexColor(parsed.bgTop, spec.bgTop),
          bgMid: sanitizeHexColor(parsed.bgMid, spec.bgMid),
          bgBottom: sanitizeHexColor(parsed.bgBottom, spec.bgBottom),
          glowPrimary: sanitizeHexColor(parsed.glowPrimary, spec.glowPrimary),
          glowSecondary: sanitizeHexColor(parsed.glowSecondary, spec.glowSecondary),
          motif: chosenMotif,
          recommendedTextColor: sanitizeHexColor(parsed.recommendedTextColor, '#FFFFFF'),
          designNote: parsed.designNote || 'Dirancang otomatis oleh Google AI (gemini-4-hydrogen).',
        };
      } catch (err) {
        const { status, message, requiresPaidKey } = formatAiError(err);
        res.status(status).json({ error: message, requiresPaidKey });
        return;
      }
    }

    const svgContent = buildSanctuarySvg(spec);
    const filename = `ai_backdrop_${Date.now()}_${crypto.randomBytes(3).toString('hex')}.svg`;
    const savedPath = path.join(generatedDir, filename);
    fs.writeFileSync(savedPath, svgContent, 'utf-8');
    const savedUrl = `/generated/${filename}`;

    const id = `media-ai-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO media_items (id, title, category, media_type, file_path, url, mime_type, file_size, duration_sec, thumbnail_url, is_favorite, folder, metadata_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      spec.title,
      'Generated AI Media',
      'image',
      savedPath,
      savedUrl,
      'image/svg+xml',
      Buffer.byteLength(svgContent, 'utf-8'),
      0,
      savedUrl,
      0,
      'AI Backdrop',
      JSON.stringify({ prompt, ...spec, model: offlineFallback ? 'offline-preset' : getActiveGeminiModel(db) }),
      now
    );

    res.status(201).json({
      id,
      url: savedUrl,
      title: spec.title,
      mimeType: 'image/svg+xml',
      offlineFallback,
      designNote: spec.designNote,
      palette: [spec.bgTop, spec.bgMid, spec.glowPrimary, spec.glowSecondary],
      motif: spec.motif,
    });
  });

  // ==================== FREE GOOGLE AI: SERMON NOTES TO EASYWORSHIP SLIDES ====================
  router.post('/sermon-slides', async (req, res) => {
    const { rawNotes = '', sermonTitle = '', preacher = '' } = req.body ?? {};
    const notes = String(rawNotes || '').trim();
    if (!notes) {
      res.status(400).json({ error: 'Catatan atau garis besar khotbah wajib diisi.' });
      return;
    }

    const resolveRefFromDbOrApi = async (refStr: string) => {
      const parsedRef = parseIndonesianBibleVoiceQuery(refStr);
      if (parsedRef.intent !== 'reference' || !parsedRef.bookName || !parsedRef.chapter) return [];
      const { rows } = await resolveBibleReferenceFromDbOrApi(db, parsedRef, 'tb-id');
      return rows;
    };

    const extractInlineRefs = (text: string): string[] => {
      const m = text.match(/(?:[1-3]\s*)?[A-Za-zÀ-ÿ-]+\s+\d+:\d+(?:-\d+)?/g);
      return m ? Array.from(new Set(m)) : [];
    };

    const buildOfflineSlides = async () => {
      const lines = notes
        .replace(/\r\n/g, '\n')
        .split(/\n+/)
        .map((l) => l.trim())
        .filter(Boolean);
      const title = sermonTitle.trim() || lines[0]?.slice(0, 60) || 'Khotbah Ibadah';
      const verifiedVerses: Array<{ bookName: string; chapter: number; verse: number; text: string; versionCode: string }> = [];
      for (const ref of extractInlineRefs(notes).slice(0, 4)) {
        const rows = await resolveRefFromDbOrApi(ref);
        for (const r of rows) {
          verifiedVerses.push({
            bookName: r.book_name,
            chapter: r.chapter,
            verse: r.verse,
            text: r.text,
            versionCode: r.version_code || 'TB',
          });
        }
      }
      const slides = [
        {
          id: `sermon-sl-0-${Date.now()}`,
          label: 'Judul Khotbah',
          sectionType: 'sermon' as const,
          text: preacher ? `${title}\n${preacher}` : title,
          lines: preacher ? [title, preacher] : [title],
        },
        ...lines.slice(0, 12).map((ln, idx) => ({
          id: `sermon-sl-${idx + 1}-${Date.now()}`,
          label: `Poin ${idx + 1}`,
          sectionType: 'sermon' as const,
          text: ln,
          lines: [ln],
        })),
      ];
      return { title, summary: 'Disusun dari catatan khotbah operator.', slides, verifiedVerses };
    };

    const ai = getGeminiClient();
    if (!ai) {
      res.json({ offlineFallback: true, ...(await buildOfflineSlides()) });
      return;
    }

    try {
      const activeModel = getActiveGeminiModel(db);
      const response = await ai.models.generateContent({
        model: activeModel,
        contents: `Anda adalah operator multimedia EasyWorship gereja profesional.
Ubah catatan khotbah berikut menjadi rangkaian slide proyektor yang singkat, tajam, dan mudah dibaca jemaat (maksimal 2-3 baris pendek per slide, mulai dengan slide Judul Khotbah, lalu poin-poin utama, hingga Kesimpulan/Aplikasi).
JANGAN mengarang isi teks ayat Alkitab sendiri; jika khotbah menyebut referensi ayat, cantumkan referensinya di field "bibleRef" (format mis. "Yohanes 3:16" atau "Mazmur 23:1-3").

Judul (opsional): ${sermonTitle || '-'}
Pengkhotbah (opsional): ${preacher || '-'}
Catatan Khotbah:
${notes}`,
        config: {
          ...buildLowThinkingConfig(activeModel),
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              summary: { type: Type.STRING },
              slides: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    label: { type: Type.STRING },
                    text: { type: Type.STRING },
                    bibleRef: { type: Type.STRING },
                    notes: { type: Type.STRING },
                  },
                },
              },
            },
          },
        },
      });

      const parsed = safeJsonParse<{
        title?: string;
        summary?: string;
        slides?: Array<{ label?: string; text?: string; bibleRef?: string; notes?: string }>;
      }>(response.text, {});

      const verifiedVerses: Array<{ bookName: string; chapter: number; verse: number; text: string; versionCode: string }> = [];
      const rawSlides = parsed.slides && parsed.slides.length > 0 ? parsed.slides : [];
      if (rawSlides.length === 0) {
        res.json({ offlineFallback: false, ...(await buildOfflineSlides()) });
        return;
      }

      const slides = [];
      for (let idx = 0; idx < rawSlides.length; idx++) {
        const sl = rawSlides[idx];
        let finalText = String(sl.text || '').trim();
        const ref = sl.bibleRef?.trim();
        if (ref) {
          const rows = await resolveRefFromDbOrApi(ref);
          for (const r of rows) {
            if (!verifiedVerses.some((v) => v.bookName === r.book_name && v.chapter === r.chapter && v.verse === r.verse)) {
              verifiedVerses.push({
                bookName: r.book_name,
                chapter: r.chapter,
                verse: r.verse,
                text: r.text,
                versionCode: r.version_code || 'TB',
              });
            }
          }
          if (!finalText && rows.length > 0) {
            finalText = rows.map((r) => `${r.verse}. ${r.text}`).join(' ');
          }
        }
        const safeText = finalText || `Poin ${idx + 1}`;
        slides.push({
          id: `sermon-ai-${idx}-${Date.now()}`,
          label: String(sl.label || `Slide ${idx + 1}`),
          sectionType: ref ? ('scripture' as const) : ('sermon' as const),
          text: safeText,
          lines: safeText.split('\n').filter(Boolean),
          reference: ref || undefined,
          bibleVersion: ref ? 'TB' : undefined,
        });
      }

      res.json({
        offlineFallback: false,
        title: parsed.title || sermonTitle || 'Slide Khotbah',
        summary: parsed.summary || 'Slide khotbah berhasil disusun oleh Google AI.',
        slides,
        verifiedVerses,
      });
    } catch (err) {
      const { status, message, requiresPaidKey } = formatAiError(err);
      res.status(status).json({ error: message, requiresPaidKey });
    }
  });

  // ==================== FREE GOOGLE AI: ANNOUNCEMENT & ALERT WRITER ====================
  router.post('/announcement-slides', async (req, res) => {
    const { rawText = '' } = req.body ?? {};
    const input = String(rawText || '').trim();
    if (!input) {
      res.status(400).json({ error: 'Isi warta atau pengumuman mentah wajib diisi.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      const lines = input.split(/\n+/).map((l) => l.trim()).filter(Boolean);
      res.json({
        offlineFallback: true,
        title: 'Warta Jemaat',
        slides: lines.map((ln, idx) => ({
          id: `ann-sl-${idx}-${Date.now()}`,
          label: `Warta ${idx + 1}`,
          sectionType: 'announcement' as const,
          text: ln,
          lines: [ln],
        })),
        shortAlert: lines[0]?.slice(0, 90) || input.slice(0, 90),
      });
      return;
    }

    try {
      const activeModel = getActiveGeminiModel(db);
      const response = await ai.models.generateContent({
        model: activeModel,
        contents: `Rapikan info warta jemaat berikut menjadi slide pengumuman layar proyektor gereja yang singkat, ramah, jelas (maksimal 3 baris per slide), serta buat 1 kalimat singkat (maks 85 karakter) untuk Live Alert bar bawah proyektor.

Warta mentah:
${input}`,
        config: {
          ...buildLowThinkingConfig(activeModel),
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              slides: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    label: { type: Type.STRING },
                    text: { type: Type.STRING },
                  },
                },
              },
              shortAlert: { type: Type.STRING },
            },
          },
        },
      });
      const parsed = safeJsonParse<{
        title?: string;
        slides?: Array<{ label: string; text: string }>;
        shortAlert?: string;
      }>(response.text, {});
      const rawSlides =
        parsed.slides && parsed.slides.length > 0 ? parsed.slides : [{ label: 'Warta Jemaat', text: input }];
      res.json({
        offlineFallback: false,
        title: parsed.title || 'Warta Jemaat',
        slides: rawSlides.map((sl, idx) => {
          const text = String(sl.text || '').trim();
          return {
            id: `ann-ai-${idx}-${Date.now()}`,
            label: String(sl.label || `Warta ${idx + 1}`),
            sectionType: 'announcement' as const,
            text,
            lines: text.split('\n').filter(Boolean),
          };
        }),
        shortAlert: parsed.shortAlert || input.slice(0, 85),
      });
    } catch (err) {
      const { status, message, requiresPaidKey } = formatAiError(err);
      res.status(status).json({ error: message, requiresPaidKey });
    }
  });

  // ==================== AI DESIGN ASSISTANT (FREE GEMINI 4 HYDROGEN) ====================
  router.post('/design-assistant', async (req, res) => {
    const { topic, mode = 'worship_theme', providerId } = req.body ?? {};
    if (!topic || typeof topic !== 'string') {
      res.status(400).json({ error: 'Topik atau tema khotbah wajib diisi.' });
      return;
    }

    const provider = providerId
      ? (db.prepare('SELECT * FROM ai_providers WHERE id = ?').get(providerId) as Record<string, unknown> | undefined)
      : (db.prepare('SELECT * FROM ai_providers WHERE is_default = 1').get() as Record<string, unknown> | undefined);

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
        res.json({ provider: provider.name, offline: true, result: safeJsonParse(data.response, {}) });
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
        error: 'GEMINI_API_KEY belum aktif pada server. Periksa Settings > Secrets atau pilih provider Ollama lokal.',
      });
      return;
    }

    try {
      const activeModel = getActiveGeminiModel(db);
      const response = await ai.models.generateContent({
        model: activeModel,
        contents: `Anda adalah AI Design Assistant untuk multimedia ibadah gereja modern GENDEV WORSHIPME.
Mode permintaan: ${mode}.
Tema / Input operator: "${topic}".
Berikan saran kreatif dalam bahasa Indonesia yang rapi, aplikatif untuk proyektor LED gereja 16:9.`,
        config: {
          ...buildLowThinkingConfig(activeModel),
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              themeTitle: { type: Type.STRING },
              imagePrompt: { type: Type.STRING, description: 'Deskripsi latar ibadah 16:9 tanpa tulisan' },
              paletteHex: { type: Type.ARRAY, items: { type: Type.STRING } },
              recommendedFont: { type: Type.STRING },
              typographyAdvice: { type: Type.STRING },
              announcementDraft: { type: Type.STRING },
              scriptureVisualIdea: { type: Type.STRING },
            },
          },
        },
      });
      const parsed = safeJsonParse(response.text, {});
      res.json({ provider: `Google AI (${activeModel})`, offline: false, result: parsed });
    } catch (err) {
      const { status, message, requiresPaidKey } = formatAiError(err);
      res.status(status).json({ error: message, requiresPaidKey });
    }
  });

  // Legacy / Advanced Image Endpoint (routes to Free AI Backdrop if free tier, or local Stable Diffusion)
  router.post('/generate-image', async (req, res) => {
    const { prompt, aspectRatio = '16:9', title, providerId } = req.body ?? {};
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
          JSON.stringify({ prompt, aspectRatio: safeAspectRatio, model: provider.model, format: 'webp' }),
          now
        );

        res.status(201).json({ id, url: savedUrl, title: title || prompt.slice(0, 48), mimeType: 'image/webp', format: 'webp' });
        return;
      } catch (err) {
        res.status(502).json({
          error: `Gagal menghubungi Stable Diffusion lokal di ${String(provider.endpoint)}: ${err instanceof Error ? err.message : String(err)}`,
        });
        return;
      }
    }

    // Use Free Google AI Sanctuary Backdrop pipeline so free tier keys never crash with 429/403
    const ai = getGeminiClient();
    let spec = {
      title: title || prompt.slice(0, 48),
      bgTop: '#091229',
      bgMid: '#152246',
      bgBottom: '#060913',
      glowPrimary: '#f59e0b',
      glowSecondary: '#38bdf8',
      motif: 'light_rays' as 'light_rays' | 'aurora_waves' | 'starlight_sanctuary' | 'golden_horizon' | 'cross_glow',
    };

    if (ai) {
      try {
        const activeModel = getActiveGeminiModel(db);
        const resp = await ai.models.generateContent({
          model: activeModel,
          contents: `Pilih palet warna gelap elegan & motif latar proyektor gereja 16:9 untuk prompt: "${prompt}". Motif: light_rays | aurora_waves | starlight_sanctuary | golden_horizon | cross_glow.`,
          config: {
            ...buildLowThinkingConfig(activeModel),
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                bgTop: { type: Type.STRING },
                bgMid: { type: Type.STRING },
                bgBottom: { type: Type.STRING },
                glowPrimary: { type: Type.STRING },
                glowSecondary: { type: Type.STRING },
                motif: { type: Type.STRING },
              },
            },
          },
        });
        const p = safeJsonParse<Partial<typeof spec>>(resp.text, {});
        const valid = ['light_rays', 'aurora_waves', 'starlight_sanctuary', 'golden_horizon', 'cross_glow'] as const;
        spec = {
          ...spec,
          bgTop: sanitizeHexColor(p.bgTop, spec.bgTop),
          bgMid: sanitizeHexColor(p.bgMid, spec.bgMid),
          bgBottom: sanitizeHexColor(p.bgBottom, spec.bgBottom),
          glowPrimary: sanitizeHexColor(p.glowPrimary, spec.glowPrimary),
          glowSecondary: sanitizeHexColor(p.glowSecondary, spec.glowSecondary),
          motif: valid.includes(p.motif as (typeof valid)[number]) ? (p.motif as (typeof valid)[number]) : 'light_rays',
        };
      } catch (err) {
        const { status, message, requiresPaidKey } = formatAiError(err);
        res.status(status).json({ error: message, requiresPaidKey });
        return;
      }
    }

    const svg = buildSanctuarySvg(spec);
    const filename = `ai_bg_${Date.now()}_${crypto.randomBytes(3).toString('hex')}.svg`;
    const savedPath = path.join(generatedDir, filename);
    fs.writeFileSync(savedPath, svg, 'utf-8');
    const savedUrl = `/generated/${filename}`;

    const id = `media-ai-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO media_items (id, title, category, media_type, file_path, url, mime_type, file_size, duration_sec, thumbnail_url, is_favorite, folder, metadata_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      spec.title,
      'Generated AI Media',
      'image',
      savedPath,
      savedUrl,
      'image/svg+xml',
      Buffer.byteLength(svg, 'utf-8'),
      0,
      savedUrl,
      0,
      'AI Studio',
      JSON.stringify({ prompt, aspectRatio: safeAspectRatio, model: getActiveGeminiModel(db), format: 'svg' }),
      now
    );

    res.status(201).json({
      id,
      url: savedUrl,
      title: spec.title,
      mimeType: 'image/svg+xml',
      format: 'webp',
      refinedPrompt: prompt,
      workflowSteps: [
        {
          id: 'free-ai-backdrop',
          name: 'Google AI — Desain Latar 16:9',
          model: getActiveGeminiModel(db),
          status: 'completed',
          detail: `Motif ${spec.motif} tersimpan ke Media Library.`,
        },
      ],
    });
  });

  // Video endpoint: validates request & clearly reports if paid video model isn't enabled
  router.post('/generate-video', async (req, res) => {
    const { prompt } = req.body ?? {};
    if (!prompt || typeof prompt !== 'string') {
      res.status(400).json({ error: 'Prompt video wajib diisi.' });
      return;
    }
    // Keep convertVideoBufferToWebm referenced cleanly for transcoder parity
    void convertVideoBufferToWebm;
    res.status(400).json({
      error:
        'Pembuatan video AI memerlukan model berbayar (Veo/Omni). Untuk mode Google AI Gratis tanpa biaya, gunakan "Desain Latar AI 16:9 Gratis" atau unggah video MP4/WebM lokal di tab Media.',
    });
  });

  // ==================== AI WORSHIP ASSISTANT (GROUNDED IN SQLITE) ====================
  router.post('/worship-assistant', async (req, res) => {
    const { prompt } = req.body ?? {};
    if (!prompt || typeof prompt !== 'string') {
      res.status(400).json({ error: 'Permintaan asisten ibadah wajib diisi.' });
      return;
    }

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
      try {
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
      } catch {
        // ignore FTS syntax edge cases
      }

      try {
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
      } catch {
        // ignore FTS syntax edge cases
      }
    }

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
      res.json({
        offlineFallback: true,
        verifiedDatabaseVerses: matchedVerses,
        verifiedLocalSongs: matchedSongs,
        generativePlan: {
          serviceTitle: `Ibadah Bertema: ${prompt}`,
          backgroundIdeas: [
            'Gunakan latar gelap Sanctuary Light Rays dengan overlay 40% agar lirik putih terbaca tajam.',
          ],
          announcementDraft: 'Selamat beribadah. Mari kita siapkan hati untuk memuji dan menyembah Tuhan.',
          sermonOutline: [
            'Pendahuluan: Relevansi tema dalam kehidupan jemaat',
            'Pendalaman Firman dari ayat database lokal terpilih',
            'Aplikasi praktis dan doa penutup',
          ],
          note: 'Mode offline aktif: seluruh ayat berasal langsung dari database SQLite lokal.',
        },
      });
      return;
    }

    try {
      const dbVerseContext = matchedVerses
        .map((v) => `${v.book_name} ${v.chapter}:${v.verse} (${v.version_code}): "${v.text}"`)
        .join('\n');
      const dbSongContext = matchedSongs.map((s) => `- ${s.title} (${s.theme})`).join('\n');

      const activeModel = getActiveGeminiModel(db);
      const response = await ai.models.generateContent({
        model: activeModel,
        contents: `Anda adalah AI Worship Assistant di GENDEV WORSHIPME (mirip EasyWorship).
Permintaan operator: "${prompt}".

ATURAN KETAT:
1. JANGAN mengarang kutipan teks ayat Alkitab sendiri. Berikan susunan liturgi, ide background, draf warta, dan poin slide khotbah.
2. Ayat terverifikasi di database lokal saat ini:
${dbVerseContext || '(Operator dapat mencari ayat lewat tab Alkitab.)'}
3. Lagu terverifikasi di koleksi lokal:
${dbSongContext || '(Koleksi lagu lokal tersedia di tab Lagu.)'}`,
        config: {
          ...buildLowThinkingConfig(activeModel),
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

      const generativePlan = safeJsonParse(response.text, {
        serviceTitle: `Ibadah: ${prompt}`,
        liturgySummary: [],
        backgroundIdeas: [],
        announcementDraft: '',
        sermonOutline: [],
      });
      res.json({
        offlineFallback: false,
        verifiedDatabaseVerses: matchedVerses,
        verifiedLocalSongs: matchedSongs,
        generativePlan,
      });
    } catch (err) {
      const { status, message, requiresPaidKey } = formatAiError(err);
      res.status(status).json({ error: message, requiresPaidKey });
    }
  });

  // ==================== FREE CLOUD SPEECH TRANSCRIPTION ====================
  router.post('/transcribe', async (req, res) => {
    const { audioBase64, mimeType = 'audio/webm' } = req.body ?? {};
    if (!audioBase64) {
      res.status(400).json({ error: 'Data audio wajib disertakan.' });
      return;
    }
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ error: 'GEMINI_API_KEY belum tersedia untuk transkripsi suara.' });
      return;
    }
    try {
      const response = await ai.models.generateContent({
        model: FREE_TRANSCRIBE_MODEL,
        contents: {
          parts: [
            { inlineData: { mimeType, data: String(audioBase64) } },
            { text: 'Transkripsikan perintah pencarian Alkitab Bahasa Indonesia ini secara tepat (misal: "Yohanes 3 ayat 16"). Balas hanya teks transkrip.' },
          ],
        },
      });
      res.json({ transcript: (response.text ?? '').trim() });
    } catch (err) {
      const { status, message } = formatAiError(err);
      res.status(status).json({ error: message });
    }
  });

  // ==================== FREE GOOGLE AI: LYRICS FORMATTER, BILINGUAL TRANSLATOR & SEMANTIC SEARCH ====================
  router.post('/lyrics-assist', async (req, res) => {
    const { mode = 'format', rawLyrics = '', query = '', targetLang = 'Bilingual Indonesia - English' } = req.body ?? {};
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
        const activeModel = getActiveGeminiModel(db);
        const response = await ai.models.generateContent({
          model: activeModel,
          contents: `Anda adalah pustakawan lagu ibadah gereja. Pilih maksimal 5 lagu yang PALING cocok dari daftar katalog SQLite di bawah untuk tema: "${q}".
JANGAN mengarang lagu di luar katalog. Gunakan songId persis seperti di katalog.

KATALOG LAGU:
${catalog}`,
          config: {
            ...buildLowThinkingConfig(activeModel),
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
        const parsed = safeJsonParse<{ matches?: Array<{ songId: string; title: string; reason: string }> }>(
          response.text,
          { matches: [] }
        );
        res.json({ offlineFallback: false, matches: parsed.matches ?? [] });
        return;
      } catch (err) {
        const { status, message } = formatAiError(err);
        res.status(status).json({ error: message });
        return;
      }
    }

    const raw = String(rawLyrics || '').trim();
    if (!raw) {
      res.status(400).json({ error: 'Teks lirik mentah wajib diisi.' });
      return;
    }

    if (mode === 'translate') {
      if (!ai) {
        res.status(503).json({ error: 'Terjemahan bilingual memerlukan koneksi Google AI (GEMINI_API_KEY).' });
        return;
      }
      try {
        const activeModel = getActiveGeminiModel(db);
        const response = await ai.models.generateContent({
          model: activeModel,
          contents: `Ubah lirik lagu pujian berikut menjadi format Dwibahasa (${targetLang}) untuk proyektor gereja EasyWorship.
Pertahankan tag seksi seperti [Bait 1], [Chorus], [Bridge].
Untuk setiap baris asli, tuliskan baris aslinya lalu terjemahannya di baris tepat di bawahnya (pasangan 2 baris agar cocok di mode Double Line). Jangan tambahkan komentar lain.

Lirik:
${raw}`,
          config: {
            ...buildLowThinkingConfig(activeModel),
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                formattedLyrics: { type: Type.STRING },
                suggestedNotes: { type: Type.STRING },
              },
            },
          },
        });
        const parsed = safeJsonParse<{ formattedLyrics?: string; suggestedNotes?: string }>(response.text, {});
        res.json({
          offlineFallback: false,
          formattedLyrics: parsed.formattedLyrics || raw,
          suggestedNotes: parsed.suggestedNotes || 'Format dwibahasa siap untuk mode Double Line.',
        });
        return;
      } catch (err) {
        const { status, message } = formatAiError(err);
        res.status(status).json({ error: message });
        return;
      }
    }

    // Mode: 'format' (always strips chords & removes repeated sections/lines!)
    const offlineFormat = () => {
      const dedup = deduplicateSongLyrics(raw);
      const cleaned = dedup.cleanedLyrics || raw;
      const firstLine = cleaned.split('\n').find((l) => l.trim() && !/^\[.+\]$/.test(l.trim())) || 'Lagu Ibadah Baru';
      return {
        suggestedTitle: firstLine.slice(0, 42),
        suggestedTheme: 'Pujian & Penyembahan',
        suggestedCategory: 'Pujian & Penyembahan',
        suggestedNotes: 'Struktur dirapikan & pengulangan bait/reff dibersihkan otomatis.',
        formattedLyrics: cleaned,
        removedDuplicates: dedup.removedSections + dedup.removedLines,
      };
    };

    if (!ai) {
      res.json({ offlineFallback: true, ...offlineFormat() });
      return;
    }

    try {
      const activeModel = getActiveGeminiModel(db);
      const response = await ai.models.generateContent({
        model: activeModel,
        contents: `Rapikan lirik lagu rohani berikut agar siap diproyeksikan di layar gereja (EasyWorship).
Aturan WAJIB:
- Pisahkan seksi menggunakan tag [Bait 1], [Bait 2], [Pre-Chorus], [Chorus], atau [Bridge].
- Hapus chord gitar (seperti C, G, Am, F/C) dan tanda pengulangan seperti (2x) atau "Ulangi Reff".
- JANGAN ADA PENGULANGAN seksi (jika Chorus/Bait muncul lebih dari sekali, tuliskan cukup SATU kali saja!).
- Setiap baris maksimal ~7-9 kata agar terbaca jelas oleh jemaat.
- Jangan ubah makna lirik.

Lirik mentah:
${raw}`,
        config: {
          ...buildLowThinkingConfig(activeModel),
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
      const parsed = safeJsonParse(response.text, offlineFormat());
      const dedup = deduplicateSongLyrics(parsed.formattedLyrics || raw);
      res.json({
        offlineFallback: false,
        ...parsed,
        formattedLyrics: dedup.cleanedLyrics || parsed.formattedLyrics || raw,
        removedDuplicates: dedup.removedSections + dedup.removedLines,
      });
    } catch (err) {
      const { status, message } = formatAiError(err);
      res.status(status).json({ error: message });
    }
  });

  // ==================== ONLINE WORSHIP LYRICS FINDER (LRCLIB + GEMINI AI + ZERO REPETITION) ====================
  router.post('/lyrics-online-search', async (req, res) => {
    const { query = '', artist = '' } = req.body ?? {};
    const q = String(query || '').trim();
    const artistHint = String(artist || '').trim();
    if (!q) {
      res.status(400).json({ error: 'Judul atau potongan lirik lagu wajib diisi.' });
      return;
    }

    const ai = getGeminiClient();
    const activeModel = getActiveGeminiModel(db);

    // Stage 1: Fast real online lyrics search via LRCLIB (works reliably for Indonesian & international worship songs)
    const lrclibMatch = await fetchOnlineLyricsFromLrclib(q, artistHint);

    // Stage 2A: If LRCLIB found real online lyrics, optionally let Gemini AI structure sections cleanly (zero repetition)
    if (lrclibMatch) {
      let finalTitle = lrclibMatch.title;
      let finalArtist = lrclibMatch.artist;
      let finalCategory = 'Pujian & Penyembahan';
      let finalTheme = 'Pujian & Penyembahan';
      let finalRaw = lrclibMatch.rawLyrics;

      if (ai) {
        try {
          const polishResp = await ai.models.generateContent({
            model: activeModel,
            contents: `Rapikan lirik lagu rohani berikut untuk layar proyektor gereja EasyWorship:
Judul: ${lrclibMatch.title}
Artis: ${lrclibMatch.artist}

ATURAN WAJIB:
1. Pisahkan bagian dengan tag [Bait 1], [Bait 2], [Pre-Chorus], [Chorus], [Bridge].
2. JANGAN ADA PENGULANGAN! Tuliskan setiap bait, chorus/reff, atau bridge cukup SATU KALI SAJA.
3. Hapus chord gitar atau tanda pengulangan seperti (2x) / "Ulangi Reff".
4. Pertahankan keaslian kata-kata lirik.

Lirik mentah:
${lrclibMatch.rawLyrics}`,
            config: {
              ...buildLowThinkingConfig(activeModel),
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  artist: { type: Type.STRING },
                  category: { type: Type.STRING },
                  theme: { type: Type.STRING },
                  rawLyrics: { type: Type.STRING },
                },
              },
            },
          });
          const polished = safeJsonParse<{
            title?: string;
            artist?: string;
            category?: string;
            theme?: string;
            rawLyrics?: string;
          }>(polishResp.text, {});
          if (polished.rawLyrics && polished.rawLyrics.trim().length > 20) {
            finalTitle = polished.title?.trim() || finalTitle;
            finalArtist = polished.artist?.trim() || finalArtist;
            finalCategory = polished.category?.trim() || finalCategory;
            finalTheme = polished.theme?.trim() || finalTheme;
            finalRaw = polished.rawLyrics.trim();
          }
        } catch {
          // Keep verified LRCLIB online lyrics even if Gemini polishing hits quota/network issue
        }
      }

      const dedup = deduplicateSongLyrics(finalRaw);
      res.json({
        offlineFallback: false,
        title: finalTitle,
        artist: finalArtist,
        category: finalCategory,
        theme: finalTheme,
        rawLyrics: dedup.cleanedLyrics || finalRaw,
        removedDuplicates: dedup.removedSections + dedup.removedLines,
        sources: [{ title: lrclibMatch.sourceTitle, url: lrclibMatch.sourceUrl }],
      });
      return;
    }

    // Stage 2B: If LRCLIB had no result, use Gemini AI (Google Search grounding first, then structured fallback)
    if (ai) {
      const searchTarget = artistHint ? `${q} - ${artistHint}` : q;
      const sources: Array<{ title: string; url: string }> = [];
      let parsed: {
        title?: string;
        artist?: string;
        category?: string;
        theme?: string;
        rawLyrics?: string;
      } = {};
      let lastError: unknown = null;

      // Attempt 1: Gemini + Google Search Grounding using newline-safe delimiter format
      try {
        const searchResp = await ai.models.generateContent({
          model: activeModel,
          contents: `Cari lirik lagu rohani / pujian penyembahan Kristen secara online untuk: "${searchTarget}".
Gunakan Google Search agar liriknya akurat sesuai lagu aslinya.

FORMAT OUTPUT WAJIB (tulis persis dengan header berikut, tanpa markdown code fence):
TITLE: <Judul Lagu Resmi>
ARTIST: <Nama Penyanyi / Tim Pujian / Kidung>
CATEGORY: Pujian & Penyembahan
THEME: <Tema singkat, mis. Kasih, Syukur, Pengharapan>
LYRICS:
[Bait 1]
<baris lirik singkat rapi>

[Chorus]
<baris chorus>

ATURAN KETAT:
- JANGAN ADA PENGULANGAN seksi! Tuliskan setiap Bait, Pre-Chorus, Chorus, atau Bridge cukup SATU KALI SAJA.
- Hapus chord gitar, intro, interlude, tanda (2x), dan keterangan "Ulangi Reff".
- Setiap baris singkat siap diproyeksikan di layar gereja EasyWorship.`,
          config: {
            tools: [{ googleSearch: {} }],
          },
        });

        const groundingChunks =
          (
            searchResp.candidates?.[0]?.groundingMetadata as
              | { groundingChunks?: Array<{ web?: { title?: string; uri?: string } }> }
              | undefined
          )?.groundingChunks ?? [];
        for (const c of groundingChunks) {
          if (c.web?.uri && sources.length < 4) {
            sources.push({
              title: c.web.title || 'Sumber Web',
              url: c.web.uri,
            });
          }
        }
        parsed = parseDelimitedLyricsOutput(searchResp.text || '');
      } catch (err) {
        lastError = err;
      }

      // Attempt 2: Fallback structured JSON call (handles models without Google Search grounding or empty search result)
      if (!parsed.rawLyrics || parsed.rawLyrics.trim().length < 20) {
        try {
          const fallbackModel = activeModel;
          const jsonResp = await ai.models.generateContent({
            model: fallbackModel,
            contents: `Tuliskan lirik lengkap lagu rohani / pujian Kristen "${searchTarget}" dalam Bahasa aslinya yang rapi untuk proyektor gereja EasyWorship.
ATURAN WAJIB:
- Gunakan tag seksi [Bait 1], [Bait 2], [Pre-Chorus], [Chorus], [Bridge].
- JANGAN ADA PENGULANGAN seksi (tuliskan Chorus/Bait cukup SATU KALI saja, tanpa "2x" atau "Ulangi Reff").
- Hapus semua chord gitar.
- Jika lagu benar-benar tidak dikenal, kosongkan field "rawLyrics".`,
            config: {
              ...buildLowThinkingConfig(fallbackModel),
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  artist: { type: Type.STRING },
                  category: { type: Type.STRING },
                  theme: { type: Type.STRING },
                  rawLyrics: { type: Type.STRING },
                },
              },
            },
          });
          const fallbackParsed = safeJsonParse<typeof parsed>(jsonResp.text, {});
          if (fallbackParsed.rawLyrics && fallbackParsed.rawLyrics.trim().length >= 20) {
            parsed = fallbackParsed;
          }
        } catch (err) {
          lastError = err;
        }
      }

      if (parsed.rawLyrics && parsed.rawLyrics.trim().length >= 15) {
        const dedup = deduplicateSongLyrics(autoSectionizePlainLyrics(parsed.rawLyrics));
        res.json({
          offlineFallback: false,
          title: parsed.title?.trim() || q,
          artist: parsed.artist?.trim() || artistHint || 'Tim Pujian',
          category: parsed.category?.trim() || 'Pujian & Penyembahan',
          theme: parsed.theme?.trim() || 'Pujian & Penyembahan',
          rawLyrics: dedup.cleanedLyrics || parsed.rawLyrics.trim(),
          removedDuplicates: dedup.removedSections + dedup.removedLines,
          sources: sources.length > 0 ? sources : [{ title: `Google AI (${activeModel})`, url: '' }],
        });
        return;
      }

      if (lastError) {
        const { status, message, requiresPaidKey } = formatAiError(lastError);
        res.status(status).json({ error: message, requiresPaidKey });
        return;
      }
    }

    // Stage 3: Local SQLite song library fallback (works offline for songs already saved)
    const localMatch = db
      .prepare(
        `SELECT title, artist, category, theme, raw_lyrics
         FROM songs
         WHERE LOWER(title) LIKE ? OR LOWER(raw_lyrics) LIKE ?
         LIMIT 1`
      )
      .get(`%${q.toLowerCase()}%`, `%${q.toLowerCase()}%`) as
      | { title: string; artist: string; category: string; theme: string; raw_lyrics: string }
      | undefined;

    if (localMatch) {
      const dedup = deduplicateSongLyrics(localMatch.raw_lyrics);
      res.json({
        offlineFallback: true,
        title: localMatch.title,
        artist: localMatch.artist || 'Tim Pujian',
        category: localMatch.category || 'Pujian & Penyembahan',
        theme: localMatch.theme || 'Pujian & Penyembahan',
        rawLyrics: dedup.cleanedLyrics || localMatch.raw_lyrics,
        removedDuplicates: dedup.removedSections + dedup.removedLines,
        sources: [{ title: 'Database Lagu Lokal', url: '' }],
      });
      return;
    }

    res.status(404).json({
      error: ai
        ? `Lirik untuk "${q}" tidak ditemukan secara online. Coba tambahkan nama penyanyi/tim pujian (mis. "S'bab Kau Besar True Worshippers").`
        : `Lirik "${q}" belum ditemukan di katalog online gratis. Coba judul lebih spesifik atau pastikan GEMINI_API_KEY aktif di Settings > Secrets untuk pencarian AI Google Search.`,
    });
  });

  // ==================== FREE GOOGLE AI: GROUNDED BIBLE FINDER (SUPPORTS CHAPTER RANGES + FULL 66-BOOK HYDRATION) ====================
  router.post('/bible-assist', async (req, res) => {
    const { query = '', versionId = 'tb-id' } = req.body ?? {};
    const q = String(query || '').trim();
    const safeVersionId = String(versionId || 'tb-id');
    if (!q) {
      res.status(400).json({ error: 'Topik atau referensi Alkitab wajib diisi.' });
      return;
    }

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

    // 1. Direct structured reference match (e.g. "Yohanes pasal 1-10", "Tampilkan Yohanes 1-10", "Mazmur 23:1-6", "Yohanes tiga ayat enam belas")
    const parsedDirect = parseIndonesianBibleVoiceQuery(q);
    if (parsedDirect.intent === 'reference' && parsedDirect.bookName && parsedDirect.chapter) {
      const { rows } = await resolveBibleReferenceFromDbOrApi(db, parsedDirect, safeVersionId);
      const refLabel = formatParsedBibleRef(parsedDirect);
      if (rows.length > 0) {
        const verCode = rows[0].version_code || 'TB';
        res.json({
          offlineFallback: false,
          pastoralSummary: `Menampilkan ${refLabel} (${verCode}) — ${rows.length} ayat terverifikasi siap diproyeksikan.`,
          verses: rows.map((r) => formatVerse(r as unknown as Record<string, unknown>)),
        });
        return;
      }
    }

    // 2. Gather local candidates for offline fallback & grounding
    const candidates = db
      .prepare(
        `SELECT bv.id, bv.version_id, ver.code as version_code, bv.testament, bv.book_number, bv.book_name, bv.chapter, bv.verse, bv.text
         FROM bible_verses bv
         JOIN bible_versions ver ON bv.version_id = ver.id
         WHERE bv.version_id = ?
         LIMIT 160`
      )
      .all(safeVersionId) as Array<Record<string, unknown>>;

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
      .slice(0, 8)
      .map((x) => x.row);

    const ai = getGeminiClient();
    if (!ai) {
      const list = scoredOffline.length > 0 ? scoredOffline : candidates.slice(0, 4);
      res.json({
        offlineFallback: true,
        pastoralSummary:
          scoredOffline.length > 0
            ? `Ditemukan ${scoredOffline.length} ayat terverifikasi dari database lokal untuk "${q}".`
            : `Menampilkan ayat pilihan dari database lokal untuk "${q}".`,
        verses: list.map(formatVerse),
      });
      return;
    }

    try {
      const activeModel = getActiveGeminiModel(db);
      const response = await ai.models.generateContent({
        model: activeModel,
        contents: `Anda adalah asisten Alkitab gereja Indonesia yang sangat akurat.
Permintaan operator: "${q}".
Tentukan referensi ayat/pasal Alkitab Bahasa Indonesia (TB) yang PALING tepat untuk permintaan ini.
ATURAN KERAS:
- JANGAN mengarang teks ayat sendiri! Cukup kembalikan daftar referensi Alkitab standar di field "bibleRefs".
- Gunakan nama kitab bahasa Indonesia (contoh: "Yohanes 3:16", "Yohanes pasal 1-10", "Mazmur 23:1-6", "Matius 6:9-13", "1 Korintus 13:4-8").
- Jika permintaan meminta rentang pasal (mis. Yohanes pasal 1-10), kembalikan langsung rentang tersebut di "bibleRefs".
- Jika permintaan berupa tema/topik/kisah Alkitab, kembalikan 2 sampai 5 referensi paling relevan.`,
        config: {
          ...buildLowThinkingConfig(activeModel),
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              pastoralSummary: { type: Type.STRING },
              bibleRefs: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
          },
        },
      });

      const parsed = safeJsonParse<{ pastoralSummary?: string; bibleRefs?: string[] }>(response.text, {});
      const hydratedRows: Array<Record<string, unknown>> = [];
      const seenKeys = new Set<string>();

      for (const refStr of (parsed.bibleRefs ?? []).slice(0, 6)) {
        const refParsed = parseIndonesianBibleVoiceQuery(String(refStr));
        if (refParsed.intent === 'reference' && refParsed.bookName && refParsed.chapter) {
          const { rows } = await resolveBibleReferenceFromDbOrApi(db, refParsed, safeVersionId);
          for (const r of rows) {
            const key = `${r.version_id}:${r.book_number}:${r.chapter}:${r.verse}`;
            if (!seenKeys.has(key)) {
              seenKeys.add(key);
              hydratedRows.push(r as unknown as Record<string, unknown>);
            }
          }
        }
      }

      const finalRows = hydratedRows.length > 0 ? hydratedRows : scoredOffline.slice(0, 6);
      res.json({
        offlineFallback: false,
        pastoralSummary:
          parsed.pastoralSummary ||
          `Ditemukan ${finalRows.length} ayat terverifikasi untuk "${q}".`,
        verses: finalRows.map(formatVerse),
      });
    } catch (err) {
      const { status, message } = formatAiError(err);
      res.status(status).json({ error: message });
    }
  });

  // ==================== FREE GOOGLE AI: SMART LITURGY BUILDER (VALIDATED & HYDRATED) ====================
  router.post('/liturgy-build', async (req, res) => {
    const { theme = 'Pengharapan dan Kasih Tuhan', serviceTitle = 'Ibadah Raya Minggu' } = req.body ?? {};
    const songs = db.prepare('SELECT id, title, artist, theme FROM songs LIMIT 30').all() as Array<{
      id: string;
      title: string;
      artist: string;
      theme: string;
    }>;
    const verses = db
      .prepare("SELECT book_name, chapter, verse, text FROM bible_verses WHERE version_id = 'tb-id' LIMIT 40")
      .all() as Array<{ book_name: string; chapter: number; verse: number; text: string }>;

    const validSongIds = new Set(songs.map((s) => s.id));
    const verseByRef = new Map(
      verses.map((v) => [`${v.book_name} ${v.chapter}:${v.verse}`.toLowerCase(), v])
    );

    const fallbackItems: Array<Record<string, unknown>> = [
      { id: 'ai-1', orderType: 'countdown', title: 'Countdown Ibadah Dimulai', durationMin: 5, contentText: `${serviceTitle} akan segera dimulai.` },
      { id: 'ai-2', orderType: 'opening', title: 'Saat Teduh & Panggilan Beribadah', durationMin: 3, bibleRef: verses[0] ? `${verses[0].book_name} ${verses[0].chapter}:${verses[0].verse}` : 'Mazmur 23:1', contentText: verses[0]?.text || 'TUHAN adalah gembalaku.' },
      { id: 'ai-3', orderType: 'praise', title: songs[1]?.title || songs[0]?.title || 'Pujian Pembuka', durationMin: 6, songId: songs[1]?.id || songs[0]?.id },
      { id: 'ai-4', orderType: 'worship', title: songs[0]?.title || 'Penyembahan Inti', durationMin: 8, songId: songs[0]?.id },
      { id: 'ai-5', orderType: 'prayer', title: 'Doa Syafaat Jemaat', durationMin: 5, contentText: `Doa syafaat untuk tema: ${theme}` },
      { id: 'ai-6', orderType: 'bible', title: `Pembacaan Firman: ${verses[2] ? `${verses[2].book_name} ${verses[2].chapter}:${verses[2].verse}` : 'Yohanes 3:16'}`, durationMin: 4, bibleRef: verses[2] ? `${verses[2].book_name} ${verses[2].chapter}:${verses[2].verse}` : 'Yohanes 3:16', contentText: verses[2]?.text || '' },
      { id: 'ai-7', orderType: 'sermon', title: `Khotbah: ${theme}`, durationMin: 35, contentText: `1. Pengantar Tema ${theme}\n2. Makna Firman Tuhan\n3. Penerapan dalam Hidup Jemaat` },
      { id: 'ai-8', orderType: 'offering', title: songs[2]?.title || 'Persembahan Syukur', durationMin: 5, songId: songs[2]?.id || songs[0]?.id },
      { id: 'ai-9', orderType: 'announcement', title: 'Warta Jemaat', durationMin: 4, contentText: 'Informasi kegiatan doa dan persekutuan minggu ini.' },
      { id: 'ai-10', orderType: 'closing', title: songs[3]?.title || 'Lagu Penutup & Berkat', durationMin: 4, songId: songs[3]?.id || songs[0]?.id },
    ];

    const ai = getGeminiClient();
    if (!ai) {
      res.json({ offlineFallback: true, serviceTitle, theme, items: fallbackItems });
      return;
    }

    try {
      const songList = songs.map((s) => `${s.id}: ${s.title} (${s.theme})`).join('\n');
      const verseList = verses.slice(0, 20).map((v) => `${v.book_name} ${v.chapter}:${v.verse} - ${v.text}`).join('\n');

      const activeModel = getActiveGeminiModel(db);
      const response = await ai.models.generateContent({
        model: activeModel,
        contents: `Susun urutan liturgi ibadah lengkap (7-10 bagian) untuk "${serviceTitle}" bertema "${theme}".
Gunakan songId HANYA dari daftar lagu berikut dan bibleRef HANYA dari daftar ayat berikut:
LAGU:
${songList}

AYAT:
${verseList}`,
        config: {
          ...buildLowThinkingConfig(activeModel),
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
      const parsed = safeJsonParse<{ items?: Array<Record<string, unknown>> }>(response.text, {});
      const rawItems = parsed.items && parsed.items.length > 0 ? parsed.items : fallbackItems;
      const items = rawItems.map((it, idx) => {
        const rawSongId = it.songId ? String(it.songId).trim() : '';
        const verifiedSongId = rawSongId && validSongIds.has(rawSongId) ? rawSongId : undefined;
        const rawBibleRef = it.bibleRef ? String(it.bibleRef).trim() : '';
        const matchedVerse = rawBibleRef ? verseByRef.get(rawBibleRef.toLowerCase()) : undefined;
        const contentText = matchedVerse
          ? `${matchedVerse.verse}. ${matchedVerse.text}`
          : it.contentText
          ? String(it.contentText)
          : undefined;

        return {
          id: `ai-srv-${idx + 1}`,
          orderType: String(it.orderType || 'worship'),
          title: String(it.title || `Bagian ${idx + 1}`),
          durationMin: Number(it.durationMin || 5),
          songId: verifiedSongId,
          bibleRef: rawBibleRef || undefined,
          contentText,
          notes: it.notes ? String(it.notes) : undefined,
        };
      });
      res.json({ offlineFallback: false, serviceTitle, theme, items });
    } catch (err) {
      const { status, message } = formatAiError(err);
      res.status(status).json({ error: message });
    }
  });

  // ==================== FREE GOOGLE AI: AUTO-STYLE & MATCHING BACKDROP ====================
  router.post('/auto-style', async (req, res) => {
    const { title = '', text = '', itemType = 'song' } = req.body ?? {};
    const sample = String(text || title || '').trim();
    if (!sample) {
      res.status(400).json({ error: 'Judul atau teks slide wajib diisi untuk AI Auto-Style.' });
      return;
    }

    const ALLOWED_FONTS = [
      'Plus Jakarta Sans',
      'DM Sans',
      'Montserrat',
      'Oswald',
      'Playfair Display',
      'Merriweather',
      'Georgia',
      'Arial',
    ];

    type StyleResult = {
      fontFamily: string;
      fontWeight: number;
      maxFontSize: number;
      textColor: string;
      textAlign: 'left' | 'center' | 'right';
      verticalAlign: 'top' | 'middle' | 'bottom';
      textShadow: boolean;
      textOutline: boolean;
      backgroundOverlayOpacity: number;
      bgTop: string;
      bgMid: string;
      bgBottom: string;
      glowPrimary: string;
      glowSecondary: string;
      motif: 'light_rays' | 'aurora_waves' | 'starlight_sanctuary' | 'golden_horizon' | 'cross_glow';
      designNote: string;
    };

    const lower = `${title} ${sample} ${itemType}`.toLowerCase();
    let style: StyleResult =
      itemType === 'bible'
        ? {
            fontFamily: 'Merriweather',
            fontWeight: 700,
            maxFontSize: 78,
            textColor: '#FEF3C7',
            textAlign: 'center',
            verticalAlign: 'middle',
            textShadow: true,
            textOutline: false,
            backgroundOverlayOpacity: 0.48,
            bgTop: '#071526',
            bgMid: '#0f2942',
            bgBottom: '#050b14',
            glowPrimary: '#38bdf8',
            glowSecondary: '#f59e0b',
            motif: 'aurora_waves',
            designNote: 'Serif hangat keemasan untuk pembacaan Alkitab yang teduh dan mudah dibaca.',
          }
        : itemType === 'sermon' || itemType === 'announcement'
        ? {
            fontFamily: 'Montserrat',
            fontWeight: 700,
            maxFontSize: 82,
            textColor: '#FFFFFF',
            textAlign: 'center',
            verticalAlign: 'middle',
            textShadow: true,
            textOutline: false,
            backgroundOverlayOpacity: 0.5,
            bgTop: '#090d1c',
            bgMid: '#161e38',
            bgBottom: '#060812',
            glowPrimary: '#6366f1',
            glowSecondary: '#38bdf8',
            motif: 'starlight_sanctuary',
            designNote: 'Tipografi bersih kontras tinggi agar poin khotbah/warta terbaca dari jarak jauh.',
          }
        : lower.includes('salib') || lower.includes('darah') || lower.includes('korban')
        ? {
            fontFamily: 'Playfair Display',
            fontWeight: 700,
            maxFontSize: 96,
            textColor: '#FEF3C7',
            textAlign: 'center',
            verticalAlign: 'middle',
            textShadow: true,
            textOutline: false,
            backgroundOverlayOpacity: 0.45,
            bgTop: '#160a1e',
            bgMid: '#2a1236',
            bgBottom: '#090611',
            glowPrimary: '#f59e0b',
            glowSecondary: '#a855f7',
            motif: 'cross_glow',
            designNote: 'Nuansa penyembahan khidmat dengan kilau salib keemasan.',
          }
        : {
            fontFamily: 'Plus Jakarta Sans',
            fontWeight: 800,
            maxFontSize: 104,
            textColor: '#FFFFFF',
            textAlign: 'center',
            verticalAlign: 'middle',
            textShadow: true,
            textOutline: true,
            backgroundOverlayOpacity: 0.42,
            bgTop: '#0a1428',
            bgMid: '#16254a',
            bgBottom: '#060913',
            glowPrimary: '#f59e0b',
            glowSecondary: '#38bdf8',
            motif: 'light_rays',
            designNote: 'Lirik pujian kontras tinggi dengan sorot cahaya hangat.',
          };

    let offlineFallback = false;
    const ai = getGeminiClient();

    if (!ai) {
      offlineFallback = true;
    } else {
      try {
        const activeModel = getActiveGeminiModel(db);
        const response = await ai.models.generateContent({
          model: activeModel,
          contents: `Anda adalah Art Director EasyWorship gereja.
Analisis judul dan teks berikut, lalu tentukan gaya tipografi (fontFamily, fontWeight, maxFontSize, textColor, textAlign, verticalAlign) dan palet latar 16:9 gelap yang paling serasi agar teks terbaca jelas di proyektor LED gereja.
fontFamily HARUS salah satu dari: ${ALLOWED_FONTS.join(', ')}.
motif HARUS salah satu dari: light_rays, aurora_waves, starlight_sanctuary, golden_horizon, cross_glow.
Tipe item: ${String(itemType)}
Judul: ${String(title)}
Isi: ${sample.slice(0, 600)}`,
          config: {
            ...buildLowThinkingConfig(activeModel),
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                fontFamily: { type: Type.STRING },
                fontWeight: { type: Type.NUMBER },
                maxFontSize: { type: Type.NUMBER },
                textColor: { type: Type.STRING },
                textAlign: { type: Type.STRING },
                verticalAlign: { type: Type.STRING },
                textShadow: { type: Type.BOOLEAN },
                textOutline: { type: Type.BOOLEAN },
                backgroundOverlayOpacity: { type: Type.NUMBER },
                bgTop: { type: Type.STRING },
                bgMid: { type: Type.STRING },
                bgBottom: { type: Type.STRING },
                glowPrimary: { type: Type.STRING },
                glowSecondary: { type: Type.STRING },
                motif: { type: Type.STRING },
                designNote: { type: Type.STRING },
              },
            },
          },
        });
        const p = safeJsonParse<Partial<StyleResult>>(response.text, {});
        const validMotifs = ['light_rays', 'aurora_waves', 'starlight_sanctuary', 'golden_horizon', 'cross_glow'] as const;
        style = {
          fontFamily: p.fontFamily && ALLOWED_FONTS.includes(p.fontFamily) ? p.fontFamily : style.fontFamily,
          fontWeight: [400, 600, 700, 800].includes(Number(p.fontWeight)) ? Number(p.fontWeight) : style.fontWeight,
          maxFontSize: Math.min(128, Math.max(58, Number(p.maxFontSize) || style.maxFontSize)),
          textColor: sanitizeHexColor(p.textColor, style.textColor),
          textAlign: p.textAlign === 'left' || p.textAlign === 'right' ? p.textAlign : 'center',
          verticalAlign: p.verticalAlign === 'top' || p.verticalAlign === 'bottom' ? p.verticalAlign : 'middle',
          textShadow: p.textShadow !== undefined ? Boolean(p.textShadow) : true,
          textOutline: p.textOutline !== undefined ? Boolean(p.textOutline) : style.textOutline,
          backgroundOverlayOpacity: Math.min(0.7, Math.max(0.25, Number(p.backgroundOverlayOpacity) || style.backgroundOverlayOpacity)),
          bgTop: sanitizeHexColor(p.bgTop, style.bgTop),
          bgMid: sanitizeHexColor(p.bgMid, style.bgMid),
          bgBottom: sanitizeHexColor(p.bgBottom, style.bgBottom),
          glowPrimary: sanitizeHexColor(p.glowPrimary, style.glowPrimary),
          glowSecondary: sanitizeHexColor(p.glowSecondary, style.glowSecondary),
          motif: validMotifs.includes(p.motif as (typeof validMotifs)[number])
            ? (p.motif as (typeof validMotifs)[number])
            : style.motif,
          designNote: p.designNote || 'Gaya font & latar belakang dipadukan otomatis oleh Google AI.',
        };
      } catch (err) {
        const { status, message, requiresPaidKey } = formatAiError(err);
        res.status(status).json({ error: message, requiresPaidKey });
        return;
      }
    }

    const svgContent = buildSanctuarySvg(style);
    const filename = `ai_style_${Date.now()}_${crypto.randomBytes(3).toString('hex')}.svg`;
    const savedPath = path.join(generatedDir, filename);
    fs.writeFileSync(savedPath, svgContent, 'utf-8');
    const savedUrl = `/generated/${filename}`;

    const id = `media-ai-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO media_items (id, title, category, media_type, file_path, url, mime_type, file_size, duration_sec, thumbnail_url, is_favorite, folder, metadata_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      `AI Tema: ${String(title || 'Ibadah').slice(0, 42)}`,
      'Generated AI Media',
      'image',
      savedPath,
      savedUrl,
      'image/svg+xml',
      Buffer.byteLength(svgContent, 'utf-8'),
      0,
      savedUrl,
      0,
      'AI Auto-Style',
      JSON.stringify({ title, itemType, ...style }),
      now
    );

    res.json({
      offlineFallback,
      backgroundUrl: savedUrl,
      designNote: style.designNote,
      typography: {
        fontFamily: style.fontFamily,
        fontWeight: style.fontWeight,
        maxFontSize: style.maxFontSize,
        manualFontSize: null,
        textColor: style.textColor,
        textAlign: style.textAlign,
        verticalAlign: style.verticalAlign,
        textShadow: style.textShadow,
        textOutline: style.textOutline,
        backgroundOverlayOpacity: style.backgroundOverlayOpacity,
      },
    });
  });

  // ==================== FREE GOOGLE AI: UNIFIED EASYWORSHIP QUICK COMMAND ====================
  router.post('/quick-command', async (req, res) => {
    const { prompt = '' } = req.body ?? {};
    const query = String(prompt || '').trim();
    if (!query) {
      res.status(400).json({ error: 'Ketik perintah untuk Google AI terlebih dahulu.' });
      return;
    }

    // 1. Check if the operator directly mentioned a Bible reference (single verse, range, chapter, or multi-chapter like "Yohanes pasal 1-10")
    const parsedRef = parseIndonesianBibleVoiceQuery(query);
    if (parsedRef.intent === 'reference' && parsedRef.bookName && parsedRef.chapter) {
      const { rows: refRows } = await resolveBibleReferenceFromDbOrApi(db, parsedRef, 'tb-id');

      if (refRows.length > 0) {
        const refLabel = formatParsedBibleRef(parsedRef);
        const verCode = refRows[0].version_code || 'TB';
        res.json({
          offlineFallback: false,
          actionType: 'slides',
          itemType: 'bible',
          title: `${refLabel} (${verCode})`,
          summary: `${refLabel} (${verCode}) terverifikasi — ${refRows.length} slide ayat siap tayang.`,
          backgroundUrl: '/src/assets/images/bg_worship_ocean_calm_1795844116168.jpg',
          slides: refRows.map((r, i) => ({
            id: `qc-bible-${r.chapter}-${r.verse}-${i}-${Date.now()}`,
            label: `${r.book_name} ${r.chapter}:${r.verse}`,
            sectionType: 'scripture',
            text: `${r.verse}. ${r.text}`,
            lines: [r.text],
            reference: `${r.book_name} ${r.chapter}:${r.verse}`,
            bibleVersion: r.version_code || 'TB',
          })),
        });
        return;
      }
    }

    const ai = getGeminiClient();
    if (!ai) {
      // Offline helpful fallback: turn the prompt into clean slides
      const lines = query
        .split(/[\n;.]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      res.json({
        offlineFallback: true,
        actionType: 'slides',
        itemType: 'announcement',
        title: lines[0]?.slice(0, 48) || 'Slide Cepat',
        summary: 'Mode offline aktif: perintah diubah langsung menjadi slide siap tayang.',
        backgroundUrl: '/src/assets/images/bg_worship_light_rays_1795844114752.jpg',
        slides: lines.map((ln, idx) => ({
          id: `qc-off-${idx}-${Date.now()}`,
          label: `Slide ${idx + 1}`,
          sectionType: 'announcement',
          text: ln,
          lines: [ln],
        })),
      });
      return;
    }

    try {
      const activeModel = getActiveGeminiModel(db);
      const response = await ai.models.generateContent({
        model: activeModel,
        contents: `Anda adalah asisten operator multimedia gereja EasyWorship (GENDEV WORSHIPME).
Operator mengetik perintah cepat: "${query}".
Hasilkan rangkaian slide siap tayang proyektor gereja dalam Bahasa Indonesia yang rapi, singkat, dan penuh hormat (maksimal 2-3 baris per slide).
Jika perintah menyebut atau cocok dengan referensi ayat Alkitab, cantumkan referensinya di field "bibleRef" (mis. "Yohanes 3:16" atau "Mazmur 23:1-3") agar sistem mengambil teks Alkitab Terjemahan Baru resmi dari database.
Jika perintah meminta pengumuman/alert singkat, isi juga "shortAlert" (maks 85 karakter).`,
        config: {
          ...buildLowThinkingConfig(activeModel),
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              itemType: {
                type: Type.STRING,
                description: 'Salah satu dari: sermon, announcement, bible, song',
              },
              title: { type: Type.STRING },
              summary: { type: Type.STRING },
              shortAlert: { type: Type.STRING },
              slides: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    label: { type: Type.STRING },
                    text: { type: Type.STRING },
                    bibleRef: { type: Type.STRING },
                  },
                },
              },
            },
          },
        },
      });

      const parsed = safeJsonParse<{
        itemType?: 'sermon' | 'announcement' | 'bible' | 'song';
        title?: string;
        summary?: string;
        shortAlert?: string;
        slides?: Array<{ label?: string; text?: string; bibleRef?: string }>;
      }>(response.text, {});

      const builtSlides = [];
      for (let i = 0; i < (parsed.slides?.length || 0); i++) {
        const sl = parsed.slides![i];
        const ref = sl.bibleRef?.trim();
        let text = String(sl.text || '').trim();
        if (ref) {
          const rParsed = parseIndonesianBibleVoiceQuery(ref);
          if (rParsed.intent === 'reference' && rParsed.bookName && rParsed.chapter) {
            const { rows: vRows } = await resolveBibleReferenceFromDbOrApi(db, rParsed, 'tb-id');
            if (vRows.length > 0) {
              if (parsed.itemType === 'bible' && vRows.length > 1) {
                for (let j = 0; j < vRows.length; j++) {
                  const vr = vRows[j];
                  builtSlides.push({
                    id: `qc-ai-${i}-${j}-${Date.now()}`,
                    label: `${vr.book_name} ${vr.chapter}:${vr.verse}`,
                    sectionType: 'scripture',
                    text: `${vr.verse}. ${vr.text}`,
                    lines: [vr.text],
                    reference: `${vr.book_name} ${vr.chapter}:${vr.verse}`,
                    bibleVersion: vr.version_code || 'TB',
                  });
                }
                continue;
              }
              text = vRows.map((v) => `${v.verse}. ${v.text}`).join(' ');
            }
          }
        }
        if (text) {
          builtSlides.push({
            id: `qc-ai-${i}-${Date.now()}`,
            label: String(sl.label || `Slide ${i + 1}`),
            sectionType: ref ? 'scripture' : parsed.itemType === 'sermon' ? 'sermon' : 'announcement',
            text,
            lines: text.split('\n').filter(Boolean),
            reference: ref || undefined,
            bibleVersion: ref ? 'TB' : undefined,
          });
        }
      }

      const finalSlides =
        builtSlides.length > 0
          ? builtSlides
          : [
              {
                id: `qc-fallback-${Date.now()}`,
                label: 'Slide 1',
                sectionType: 'announcement',
                text: query,
                lines: [query],
              },
            ];

      res.json({
        offlineFallback: false,
        actionType: 'slides',
        itemType: parsed.itemType || 'sermon',
        title: parsed.title || query.slice(0, 48),
        summary: parsed.summary || 'Slide berhasil disiapkan oleh Google AI.',
        shortAlert: parsed.shortAlert?.trim() || undefined,
        backgroundUrl:
          parsed.itemType === 'bible'
            ? '/src/assets/images/bg_worship_ocean_calm_1795844116168.jpg'
            : '/src/assets/images/bg_worship_light_rays_1795844114752.jpg',
        slides: finalSlides,
      });
    } catch (err) {
      const { status, message, requiresPaidKey } = formatAiError(err);
      res.status(status).json({ error: message, requiresPaidKey });
    }
  });

  // ==================== UNIFIED CHATBOT AI (ALL-IN-ONE WORSHIP & GENERAL ASSISTANT) ====================
  router.post('/chat', async (req, res) => {
    const body = req.body ?? {};
    const rawMessage = String(body.message || '').trim().slice(0, 4000);
    if (!rawMessage) {
      res.status(400).json({ error: 'Pesan tidak boleh kosong.' });
      return;
    }

    const allowedModes = new Set(['auto', 'lyrics', 'bible', 'sermon', 'announcement', 'backdrop', 'general']);
    const requestedMode = allowedModes.has(String(body.mode || 'auto'))
      ? (String(body.mode || 'auto') as 'auto' | 'lyrics' | 'bible' | 'sermon' | 'announcement' | 'backdrop' | 'general')
      : 'auto';

    const versionId = String(body.versionId || 'tb-id').trim() || 'tb-id';
    const rawHistory = Array.isArray(body.history) ? body.history : [];
    const safeHistory: Array<{ role: 'user' | 'assistant'; text: string }> = rawHistory
      .slice(-10)
      .map((item: unknown): { role: 'user' | 'assistant'; text: string } => {
        const obj = (item && typeof item === 'object' ? item : {}) as { role?: unknown; text?: unknown };
        const role: 'user' | 'assistant' = obj.role === 'assistant' ? 'assistant' : 'user';
        const text = String(obj.text || '').trim().slice(0, 1200);
        return { role, text };
      })
      .filter((h: { role: 'user' | 'assistant'; text: string }) => h.text.length > 0);

    const activeModel = getActiveGeminiModel(db);
    const ai = getGeminiClient();
    const lower = rawMessage.toLowerCase();

    // Auto-detect intent cleanly
    const parsedBible = parseIndonesianBibleVoiceQuery(rawMessage);
    let intent: 'lyrics' | 'bible' | 'sermon' | 'announcement' | 'backdrop' | 'general' =
      requestedMode === 'auto' ? 'general' : requestedMode;

    if (requestedMode === 'auto') {
      if (
        /\b(lirik|lyrics|cari\s+lagu|carikan\s+lagu|lagu\s+rohani|lagu\s+pujian|lagu\s+penyembahan|kidung|nyanyian)\b/i.test(
          lower
        )
      ) {
        intent = 'lyrics';
      } else if (
        (parsedBible.intent === 'reference' && parsedBible.bookName && parsedBible.chapter) ||
        /\b(ayat|alkitab|firman|kitab|pasal|bible|scripture)\b/i.test(lower)
      ) {
        intent = 'bible';
      } else if (/\b(latar\s+belakang|desain\s+latar|background|backdrop|wallpaper\s+ibadah)\b/i.test(lower)) {
        intent = 'backdrop';
      } else if (/\b(warta\s+jemaat|pengumuman\s+gereja|live\s+alert|alert\s+proyektor)\b/i.test(lower)) {
        intent = 'announcement';
      } else if (/\b(slide\s+khotbah|buat(?:kan)?\s+slide|poin\s+khotbah|catatan\s+khotbah)\b/i.test(lower)) {
        intent = 'sermon';
      } else {
        intent = 'general';
      }
    }

    // ---------- INTENT 1: SONG LYRICS SEARCH (ONLINE LRCLIB + GEMINI + LOCAL DB, ZERO REPETITION) ----------
    if (intent === 'lyrics') {
      const cleanedQuery = rawMessage
        .replace(
          /^(?:tolong\s+)?(?:cari(?:kan)?|tampilkan|tunjukan|tunjukkan|berikan|kasih|minta|carilah)\s+(?:saya\s+)?(?:lirik\s+lagu|lirik|lagu\s+rohani|lagu\s+pujian|lagu\s+penyembahan|lagu|lyrics)\s*/i,
          ''
        )
        .replace(/^(?:lirik\s+lagu|lirik|lyrics|lagu)\s*[:\-]?\s*/i, '')
        .replace(/^["'“”]+|["'“”]+$/g, '')
        .trim();
      const searchQ = cleanedQuery || rawMessage;

      const checkExistingSong = (title: string) => {
        const row = db
          .prepare('SELECT id FROM songs WHERE LOWER(title) = LOWER(?) LIMIT 1')
          .get(title) as { id?: string } | undefined;
        return row?.id || null;
      };

      const lrclibMatch = await fetchOnlineLyricsFromLrclib(searchQ, '');
      if (lrclibMatch) {
        let finalTitle = lrclibMatch.title;
        let finalArtist = lrclibMatch.artist;
        let finalCategory = 'Pujian & Penyembahan';
        let finalTheme = 'Pujian & Penyembahan';
        let finalRaw = lrclibMatch.rawLyrics;

        if (ai) {
          try {
            const polishResp = await ai.models.generateContent({
              model: activeModel,
              contents: `Rapikan lirik lagu rohani berikut untuk layar proyektor gereja EasyWorship:
Judul: ${lrclibMatch.title}
Artis: ${lrclibMatch.artist}
ATURAN WAJIB:
1. Pisahkan bagian dengan tag [Bait 1], [Bait 2], [Pre-Chorus], [Chorus], [Bridge].
2. JANGAN ADA PENGULANGAN! Tuliskan setiap bait, chorus/reff, atau bridge cukup SATU KALI SAJA.
3. Hapus chord gitar atau tanda pengulangan seperti (2x) / "Ulangi Reff".
4. Pertahankan keaslian kata-kata lirik.

Lirik mentah:
${lrclibMatch.rawLyrics}`,
              config: {
                ...buildLowThinkingConfig(activeModel),
                responseMimeType: 'application/json',
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    artist: { type: Type.STRING },
                    category: { type: Type.STRING },
                    theme: { type: Type.STRING },
                    rawLyrics: { type: Type.STRING },
                  },
                },
              },
            });
            const polished = safeJsonParse<{
              title?: string;
              artist?: string;
              category?: string;
              theme?: string;
              rawLyrics?: string;
            }>(polishResp.text, {});
            if (polished.rawLyrics && polished.rawLyrics.trim().length > 20) {
              finalTitle = polished.title?.trim() || finalTitle;
              finalArtist = polished.artist?.trim() || finalArtist;
              finalCategory = polished.category?.trim() || finalCategory;
              finalTheme = polished.theme?.trim() || finalTheme;
              finalRaw = polished.rawLyrics.trim();
            }
          } catch {
            // Keep verified LRCLIB lyrics
          }
        }

        const dedup = deduplicateSongLyrics(finalRaw);
        res.json({
          reply: `Lirik lagu "${finalTitle}" (${finalArtist}) ditemukan online dan sudah dirapikan tanpa pengulangan. Anda bisa langsung klik "Tampilkan di Preview" tanpa harus menyimpan, atau klik "Simpan ke Lagu Baru".`,
          intent: 'lyrics',
          offlineFallback: false,
          activeModel,
          songResult: {
            title: finalTitle,
            artist: finalArtist,
            category: finalCategory,
            theme: finalTheme,
            rawLyrics: dedup.cleanedLyrics || finalRaw,
            removedDuplicates: dedup.removedSections + dedup.removedLines,
            sources: [{ title: lrclibMatch.sourceTitle, url: lrclibMatch.sourceUrl }],
            existingSongId: checkExistingSong(finalTitle),
          },
        });
        return;
      }

      if (ai) {
        const sources: Array<{ title: string; url: string }> = [];
        let parsed: { title?: string; artist?: string; category?: string; theme?: string; rawLyrics?: string } = {};
        try {
          const searchResp = await ai.models.generateContent({
            model: activeModel,
            contents: `Cari lirik lagu rohani / pujian penyembahan Kristen secara online untuk: "${searchQ}".
FORMAT OUTPUT WAJIB (tulis persis dengan header berikut, tanpa markdown code fence):
TITLE: <Judul Lagu Resmi>
ARTIST: <Nama Penyanyi / Tim Pujian / Kidung>
CATEGORY: Pujian & Penyembahan
THEME: <Tema singkat>
LYRICS:
[Bait 1]
<baris lirik>

[Chorus]
<baris chorus>

ATURAN KETAT:
- JANGAN ADA PENGULANGAN seksi! Setiap Bait/Chorus/Bridge ditulis SATU KALI SAJA.
- Hapus chord gitar, tanda (2x), dan "Ulangi Reff".`,
            config: {
              tools: [{ googleSearch: {} }],
            },
          });
          const groundingChunks =
            (
              searchResp.candidates?.[0]?.groundingMetadata as
                | { groundingChunks?: Array<{ web?: { title?: string; uri?: string } }> }
                | undefined
            )?.groundingChunks ?? [];
          for (const c of groundingChunks) {
            if (c.web?.uri && sources.length < 4) {
              sources.push({ title: c.web.title || 'Sumber Web', url: c.web.uri });
            }
          }
          parsed = parseDelimitedLyricsOutput(searchResp.text || '');
        } catch {
          // Fall through to structured fallback
        }

        if (!parsed.rawLyrics || parsed.rawLyrics.trim().length < 20) {
          try {
            const jsonResp = await ai.models.generateContent({
              model: activeModel,
              contents: `Tuliskan lirik lengkap lagu rohani / pujian Kristen "${searchQ}" untuk proyektor gereja EasyWorship.
Gunakan tag [Bait 1], [Bait 2], [Chorus], [Bridge]. Jangan ada pengulangan seksi dan tanpa chord gitar.`,
              config: {
                ...buildLowThinkingConfig(activeModel),
                responseMimeType: 'application/json',
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    artist: { type: Type.STRING },
                    category: { type: Type.STRING },
                    theme: { type: Type.STRING },
                    rawLyrics: { type: Type.STRING },
                  },
                },
              },
            });
            const fb = safeJsonParse<typeof parsed>(jsonResp.text, {});
            if (fb.rawLyrics && fb.rawLyrics.trim().length >= 20) parsed = fb;
          } catch {
            // Fall through to local DB
          }
        }

        if (parsed.rawLyrics && parsed.rawLyrics.trim().length >= 15) {
          const dedup = deduplicateSongLyrics(autoSectionizePlainLyrics(parsed.rawLyrics));
          const finalTitle = parsed.title?.trim() || searchQ;
          const finalArtist = parsed.artist?.trim() || 'Tim Pujian';
          res.json({
            reply: `Lirik lagu "${finalTitle}" (${finalArtist}) ditemukan dan siap ditampilkan di Preview atau disimpan ke Database Lagu.`,
            intent: 'lyrics',
            offlineFallback: false,
            activeModel,
            songResult: {
              title: finalTitle,
              artist: finalArtist,
              category: parsed.category?.trim() || 'Pujian & Penyembahan',
              theme: parsed.theme?.trim() || 'Pujian & Penyembahan',
              rawLyrics: dedup.cleanedLyrics || parsed.rawLyrics.trim(),
              removedDuplicates: dedup.removedSections + dedup.removedLines,
              sources: sources.length > 0 ? sources : [{ title: `Google AI (${activeModel})`, url: '' }],
              existingSongId: checkExistingSong(finalTitle),
            },
          });
          return;
        }
      }

      const localMatch = db
        .prepare(
          `SELECT id, title, artist, category, theme, raw_lyrics
           FROM songs
           WHERE LOWER(title) LIKE ? OR LOWER(raw_lyrics) LIKE ?
           LIMIT 1`
        )
        .get(`%${searchQ.toLowerCase()}%`, `%${searchQ.toLowerCase()}%`) as
        | { id: string; title: string; artist: string; category: string; theme: string; raw_lyrics: string }
        | undefined;

      if (localMatch) {
        const dedup = deduplicateSongLyrics(localMatch.raw_lyrics);
        res.json({
          reply: `Lagu "${localMatch.title}" ditemukan di Database Lokal Anda. Klik "Tampilkan di Preview" untuk langsung melihatnya di layar Preview.`,
          intent: 'lyrics',
          offlineFallback: true,
          activeModel,
          songResult: {
            title: localMatch.title,
            artist: localMatch.artist,
            category: localMatch.category,
            theme: localMatch.theme,
            rawLyrics: dedup.cleanedLyrics || localMatch.raw_lyrics,
            removedDuplicates: dedup.removedSections + dedup.removedLines,
            sources: [{ title: 'Database Lagu Lokal', url: '' }],
            existingSongId: localMatch.id,
          },
        });
        return;
      }

      res.json({
        reply: `Maaf, lirik untuk "${searchQ}" belum ditemukan di katalog online LRCLIB maupun database lokal.${
          !ai
            ? ' Pasang GEMINI_API_KEY di panel Settings > Secrets agar Chatbot AI juga bisa mencari lewat Google Search.'
            : ' Coba sebutkan judul lengkap atau nama penyanyi/tim pujiannya.'
        }`,
        intent: 'lyrics',
        offlineFallback: !ai,
        activeModel,
      });
      return;
    }

    // ---------- INTENT 2: BIBLE SEARCH (SHORTHAND, MULTI-CHAPTER, OR THEMATIC AI) ----------
    if (intent === 'bible') {
      if (parsedBible.intent === 'reference' && parsedBible.bookName && parsedBible.chapter) {
        const { rows: exactRows, chaptersHydrated } = await resolveBibleReferenceFromDbOrApi(
          db,
          parsedBible,
          versionId
        );
        const verboseRef =
          formatIndonesianBibleRefVerbose(parsedBible) || formatParsedBibleRef(parsedBible) || rawMessage;
        const verses = exactRows.map((r) => ({
          id: String(r.id),
          versionId: r.version_id,
          versionCode: r.version_code,
          bookNumber: r.book_number,
          bookName: r.book_name,
          chapter: r.chapter,
          verse: r.verse,
          text: r.text,
        }));

        if (verses.length > 0) {
          res.json({
            reply: `Menampilkan ${verses.length} ayat untuk ${verboseRef}${
              chaptersHydrated > 0 ? ' (tersinkron otomatis dari alkitab.mobi)' : ''
            }. Klik "Tampilkan di Preview" atau klik ayat mana saja untuk menayangkannya.`,
            intent: 'bible',
            offlineFallback: !ai,
            activeModel,
            bibleResult: {
              referenceLabel: verboseRef,
              pastoralSummary: `${verboseRef} · ${verses.length} ayat siap ditayangkan ke Preview atau Live Proyektor.`,
              verses,
            },
          });
          return;
        }
      }

      // Thematic search in local SQLite + optional Gemini pastoral assist
      const cleanTheme = rawMessage
        .replace(
          /^(?:tolong\s+)?(?:cari(?:kan)?|tampilkan|berikan)\s+(?:saya\s+)?(?:ayat\s+alkitab|ayat|firman)\s*(?:tentang|mengenai|soal)?\s*/i,
          ''
        )
        .trim();
      const keywords = (cleanTheme || rawMessage)
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 3)
        .slice(0, 6);

      const likeTerms = keywords.length > 0 ? keywords : ['kasih'];
      const whereClause = likeTerms.map(() => 'LOWER(v.text) LIKE ?').join(' OR ');
      const likeParams = likeTerms.map((w) => `%${w}%`);
      const localRows = db
        .prepare(
          `SELECT v.id, v.version_id, bv.code as version_code, v.book_number, v.book_name, v.chapter, v.verse, v.text
           FROM bible_verses v JOIN bible_versions bv ON bv.id = v.version_id
           WHERE v.version_id = ? AND (${whereClause})
           ORDER BY v.book_number, v.chapter, v.verse
           LIMIT 12`
        )
        .all(versionId, ...likeParams) as Array<{
        id: string;
        version_id: string;
        version_code: string;
        book_number: number;
        book_name: string;
        chapter: number;
        verse: number;
        text: string;
      }>;

      let pastoralSummary =
        localRows.length > 0
          ? `Ditemukan ${localRows.length} ayat relevan di database Alkitab lokal untuk tema "${cleanTheme || rawMessage}".`
          : `Belum ditemukan ayat dengan kata kunci "${cleanTheme || rawMessage}". Coba ketik referensi langsung seperti "maz 1 1-10" atau "Yohanes 3:16".`;
      let finalVerses = localRows.map((r) => ({
        id: r.id,
        versionId: r.version_id,
        versionCode: r.version_code,
        bookNumber: r.book_number,
        bookName: r.book_name,
        chapter: r.chapter,
        verse: r.verse,
        text: r.text,
      }));

      if (ai) {
        try {
          const resp = await ai.models.generateContent({
            model: activeModel,
            contents: `Anda asisten Alkitab untuk operator proyektor gereja Indonesia.
Pertanyaan jemaat/operator: "${rawMessage}".
Berikan ringkasan pastoral singkat (1-2 kalimat) dan daftar 3-5 referensi ayat Alkitab Indonesia yang paling relevan (format mis. "Mazmur 23:1-3", "Yohanes 3:16", "Filipi 4:13").`,
            config: {
              ...buildLowThinkingConfig(activeModel),
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  pastoralSummary: { type: Type.STRING },
                  references: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
              },
            },
          });
          const aiBible = safeJsonParse<{ pastoralSummary?: string; references?: string[] }>(resp.text, {});
          if (aiBible.pastoralSummary) pastoralSummary = aiBible.pastoralSummary;
          const aiCollected: typeof finalVerses = [];
          for (const ref of (aiBible.references || []).slice(0, 5)) {
            const p = parseIndonesianBibleVoiceQuery(ref);
            if (p.intent === 'reference' && p.bookName && p.chapter) {
              const { rows } = await resolveBibleReferenceFromDbOrApi(db, p, versionId);
              for (const r of rows) {
                if (!aiCollected.some((x) => x.bookName === r.book_name && x.chapter === r.chapter && x.verse === r.verse)) {
                  aiCollected.push({
                    id: String(r.id),
                    versionId: r.version_id,
                    versionCode: r.version_code,
                    bookNumber: r.book_number,
                    bookName: r.book_name,
                    chapter: r.chapter,
                    verse: r.verse,
                    text: r.text,
                  });
                }
              }
            }
          }
          if (aiCollected.length > 0) finalVerses = aiCollected;
        } catch {
          // Keep local matches
        }
      }

      res.json({
        reply: pastoralSummary,
        intent: 'bible',
        offlineFallback: !ai,
        activeModel,
        bibleResult: {
          referenceLabel: cleanTheme || rawMessage,
          pastoralSummary,
          verses: finalVerses,
        },
      });
      return;
    }

    // ---------- INTENT 3: 16:9 WORSHIP BACKDROP DESIGN ----------
    if (intent === 'backdrop') {
      let spec: {
        title: string;
        bgTop: string;
        bgMid: string;
        bgBottom: string;
        glowPrimary: string;
        glowSecondary: string;
        motif: 'light_rays' | 'aurora_waves' | 'starlight_sanctuary' | 'golden_horizon' | 'cross_glow';
        recommendedTextColor: string;
        designNote: string;
      } = {
        title: rawMessage.slice(0, 46),
        bgTop: '#081024',
        bgMid: '#132043',
        bgBottom: '#060913',
        glowPrimary: '#f59e0b',
        glowSecondary: '#38bdf8',
        motif: 'light_rays',
        recommendedTextColor: '#FFFFFF',
        designNote: 'Latar ibadah 16:9 dengan kontras gelap ideal untuk lirik proyektor.',
      };

      let offlineFallback = !ai;
      if (ai) {
        try {
          const resp = await ai.models.generateContent({
            model: activeModel,
            contents: `Rancang parameter warna dan motif latar ibadah 16:9 untuk: "${rawMessage}". Pastikan dasar gelap agar teks putih sangat jelas. Motif: light_rays, aurora_waves, starlight_sanctuary, golden_horizon, atau cross_glow.`,
            config: {
              ...buildLowThinkingConfig(activeModel),
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  bgTop: { type: Type.STRING },
                  bgMid: { type: Type.STRING },
                  bgBottom: { type: Type.STRING },
                  glowPrimary: { type: Type.STRING },
                  glowSecondary: { type: Type.STRING },
                  motif: { type: Type.STRING },
                  recommendedTextColor: { type: Type.STRING },
                  designNote: { type: Type.STRING },
                },
              },
            },
          });
          const p = safeJsonParse<Partial<typeof spec>>(resp.text, {});
          const validMotifs = ['light_rays', 'aurora_waves', 'starlight_sanctuary', 'golden_horizon', 'cross_glow'] as const;
          spec = {
            title: p.title?.trim() || spec.title,
            bgTop: sanitizeHexColor(p.bgTop, spec.bgTop),
            bgMid: sanitizeHexColor(p.bgMid, spec.bgMid),
            bgBottom: sanitizeHexColor(p.bgBottom, spec.bgBottom),
            glowPrimary: sanitizeHexColor(p.glowPrimary, spec.glowPrimary),
            glowSecondary: sanitizeHexColor(p.glowSecondary, spec.glowSecondary),
            motif: validMotifs.includes(p.motif as (typeof validMotifs)[number])
              ? (p.motif as (typeof validMotifs)[number])
              : 'light_rays',
            recommendedTextColor: sanitizeHexColor(p.recommendedTextColor, '#FFFFFF'),
            designNote: p.designNote?.trim() || spec.designNote,
          };
        } catch {
          offlineFallback = true;
        }
      } else {
        if (lower.includes('salib') || lower.includes('paskah') || lower.includes('perjamuan')) {
          spec = { ...spec, bgTop: '#160a1e', bgMid: '#2a1236', bgBottom: '#090611', glowPrimary: '#fbbf24', glowSecondary: '#a855f7', motif: 'cross_glow' };
        } else if (lower.includes('laut') || lower.includes('biru') || lower.includes('damai')) {
          spec = { ...spec, bgTop: '#071526', bgMid: '#0f2942', bgBottom: '#050b14', glowPrimary: '#38bdf8', glowSecondary: '#2dd4bf', motif: 'aurora_waves' };
        } else if (lower.includes('emas') || lower.includes('fajar') || lower.includes('sukacita')) {
          spec = { ...spec, bgTop: '#141024', bgMid: '#2c1f3a', bgBottom: '#0c0914', glowPrimary: '#f59e0b', glowSecondary: '#fb7185', motif: 'golden_horizon' };
        }
      }

      const svgContent = buildSanctuarySvg(spec);
      const filename = `ai_backdrop_${Date.now()}_${crypto.randomBytes(3).toString('hex')}.svg`;
      const savedPath = path.join(generatedDir, filename);
      fs.writeFileSync(savedPath, svgContent, 'utf-8');
      const savedUrl = `/generated/${filename}`;
      const id = `media-ai-${crypto.randomUUID().slice(0, 8)}`;
      const now = new Date().toISOString();
      db.prepare(
        `INSERT INTO media_items (id, title, category, media_type, file_path, url, mime_type, file_size, duration_sec, thumbnail_url, is_favorite, folder, metadata_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        spec.title,
        'Generated AI Media',
        'image',
        savedPath,
        savedUrl,
        'image/svg+xml',
        Buffer.byteLength(svgContent, 'utf-8'),
        0,
        savedUrl,
        0,
        'AI Backdrop',
        JSON.stringify({ prompt: rawMessage, ...spec, model: offlineFallback ? 'offline-preset' : activeModel }),
        now
      );

      res.json({
        reply: `Latar ibadah 16:9 "${spec.title}" berhasil dibuat & disimpan ke Media Library. Anda bisa langsung memasangnya ke Preview, Live Proyektor, atau seluruh Schedule.`,
        intent: 'backdrop',
        offlineFallback,
        activeModel,
        backdropResult: {
          id,
          url: savedUrl,
          title: spec.title,
          designNote: spec.designNote,
          palette: [spec.bgTop, spec.bgMid, spec.glowPrimary, spec.glowSecondary],
        },
      });
      return;
    }

    // ---------- INTENT 4: ANNOUNCEMENT & LIVE ALERT ----------
    if (intent === 'announcement') {
      const lines = rawMessage
        .split(/\n+/)
        .map((l) => l.trim())
        .filter(Boolean);
      let title = 'Warta Jemaat';
      let slides = lines.map((ln, idx) => ({
        id: `chat-ann-${idx}-${Date.now()}`,
        label: `Warta ${idx + 1}`,
        sectionType: 'announcement' as const,
        text: ln,
        lines: [ln],
      }));
      let shortAlert = lines[0]?.slice(0, 85) || rawMessage.slice(0, 85);
      let offlineFallback = !ai;

      if (ai) {
        try {
          const resp = await ai.models.generateContent({
            model: activeModel,
            contents: `Rapikan warta/pengumuman berikut menjadi slide proyektor gereja singkat (maks 3 baris/slide) dan 1 kalimat Live Alert (maks 85 karakter):\n\n${rawMessage}`,
            config: {
              ...buildLowThinkingConfig(activeModel),
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  shortAlert: { type: Type.STRING },
                  slides: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: { label: { type: Type.STRING }, text: { type: Type.STRING } },
                    },
                  },
                },
              },
            },
          });
          const p = safeJsonParse<{
            title?: string;
            shortAlert?: string;
            slides?: Array<{ label?: string; text?: string }>;
          }>(resp.text, {});
          if (p.slides && p.slides.length > 0) {
            title = p.title?.trim() || title;
            shortAlert = p.shortAlert?.trim() || shortAlert;
            slides = p.slides.map((sl, idx) => {
              const t = String(sl.text || '').trim();
              return {
                id: `chat-ann-ai-${idx}-${Date.now()}`,
                label: String(sl.label || `Warta ${idx + 1}`),
                sectionType: 'announcement' as const,
                text: t,
                lines: t.split('\n').filter(Boolean),
              };
            });
          }
        } catch {
          offlineFallback = true;
        }
      }

      res.json({
        reply: `Warta "${title}" (${slides.length} slide) + saran teks Live Alert sudah siap. Klik "Tampilkan di Preview" atau langsung tayangkan Live Alert.`,
        intent: 'announcement',
        offlineFallback,
        activeModel,
        announcementResult: { title, slides, shortAlert },
      });
      return;
    }

    // ---------- INTENT 5: SERMON SLIDES ----------
    if (intent === 'sermon') {
      const lines = rawMessage
        .split(/\n+/)
        .map((l) => l.trim())
        .filter(Boolean);
      let title = lines[0]?.slice(0, 56) || 'Slide Khotbah';
      let summary = 'Slide khotbah siap ditayangkan ke Preview atau Schedule.';
      let slides: Array<{
        id: string;
        label: string;
        sectionType: 'sermon' | 'scripture';
        text: string;
        lines: string[];
        reference?: string;
      }> = lines.slice(0, 12).map((ln, idx) => ({
        id: `chat-sermon-${idx}-${Date.now()}`,
        label: idx === 0 ? 'Judul Khotbah' : `Poin ${idx}`,
        sectionType: 'sermon',
        text: ln,
        lines: [ln],
      }));
      let offlineFallback = !ai;

      if (ai) {
        try {
          const resp = await ai.models.generateContent({
            model: activeModel,
            contents: `Ubah permintaan/catatan khotbah berikut menjadi rangkaian slide proyektor gereja EasyWorship yang ringkas (maks 2-3 baris per slide, mulai dari Judul hingga Aplikasi):\n\n${rawMessage}`,
            config: {
              ...buildLowThinkingConfig(activeModel),
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  summary: { type: Type.STRING },
                  slides: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        label: { type: Type.STRING },
                        text: { type: Type.STRING },
                        bibleRef: { type: Type.STRING },
                      },
                    },
                  },
                },
              },
            },
          });
          const p = safeJsonParse<{
            title?: string;
            summary?: string;
            slides?: Array<{ label?: string; text?: string; bibleRef?: string }>;
          }>(resp.text, {});
          if (p.slides && p.slides.length > 0) {
            title = p.title?.trim() || title;
            summary = p.summary?.trim() || summary;
            slides = p.slides.map((sl, idx) => {
              const t = String(sl.text || '').trim();
              return {
                id: `chat-sermon-ai-${idx}-${Date.now()}`,
                label: String(sl.label || `Slide ${idx + 1}`),
                sectionType: sl.bibleRef ? ('scripture' as const) : ('sermon' as const),
                text: t,
                lines: t.split('\n').filter(Boolean),
                reference: sl.bibleRef?.trim() || undefined,
              };
            });
          }
        } catch {
          offlineFallback = true;
        }
      }

      res.json({
        reply: `Slide khotbah "${title}" (${slides.length} slide) berhasil disusun. Klik "Tampilkan di Preview" untuk mengeceknya langsung.`,
        intent: 'sermon',
        offlineFallback,
        activeModel,
        sermonResult: { title, summary, slides },
      });
      return;
    }

    // ---------- INTENT 6: GENERAL CONVERSATIONAL CHAT (MULTI-TURN GEMINI AI) ----------
    if (!ai) {
      res.json({
        reply:
          'Chatbot AI sedang berjalan dalam mode lokal (GEMINI_API_KEY belum terpasang di Settings > Secrets).\n\n' +
          'Fitur yang sudah langsung aktif sekarang tanpa API Key:\n' +
          '• Cari Lirik Lagu Online — ketik: "Carikan lirik lagu Bapa Engkau Sungguh Baik"\n' +
          '• Cari Ayat Alkitab Cepat — ketik: "maz 1 1-10" atau "Yohanes pasal 1-3"\n' +
          '• Buat Slide Khotbah, Warta Jemaat, dan Latar 16:9 Gratis\n\n' +
          'Untuk chat umum cerdas dan menampilkan seluruh daftar model Google Gemini, pasang GEMINI_API_KEY di panel Settings > Secrets lalu buka tab "Pengaturan & Model" di sebelah kanan.',
        intent: 'general',
        offlineFallback: true,
        activeModel,
      });
      return;
    }

    try {
      const historyBlock = safeHistory
        .map((h) => `${h.role === 'user' ? 'Pengguna' : 'Chatbot AI'}: ${h.text}`)
        .join('\n');

      const promptWithContext = `${
        historyBlock ? `Riwayat percakapan sebelumnya:\n${historyBlock}\n\n` : ''
      }Pengguna: ${rawMessage}`;

      const resp = await ai.models.generateContent({
        model: activeModel,
        contents: promptWithContext,
        config: {
          ...buildLowThinkingConfig(activeModel),
          systemInstruction:
            'Anda adalah Chatbot AI terpadu di dalam aplikasi presentasi gereja GENDEV WORSHIPME (seperti EasyWorship). Jawablah dalam Bahasa Indonesia yang hangat, jelas, ringkas, dan praktis. Anda bisa membantu chat umum apa saja, menyusun liturgi ibadah, renungan, ide pujian penyembahan, tips operator multimedia proyektor, terjemahan, maupun menjawab pertanyaan teologi/Alkitab. Jika pengguna ingin menayangkan lirik atau ayat, beri tahu bahwa mereka juga dapat langsung mengetik "lirik <judul>" atau referensi singkat seperti "maz 1 1-10".',
        },
      });

      const replyText =
        resp.text?.trim() || 'Maaf, saya belum mendapat jawaban. Coba ulangi pertanyaan Anda dengan lebih spesifik.';
      res.json({
        reply: replyText,
        intent: 'general',
        offlineFallback: false,
        activeModel,
      });
    } catch (err) {
      const { status, message, requiresPaidKey } = formatAiError(err);
      res.status(status).json({ error: message, requiresPaidKey });
    }
  });

  return router;
}

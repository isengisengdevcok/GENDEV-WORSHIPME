import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Cpu, Loader2, PlugZap, RefreshCw, Search, Sparkles, XCircle } from 'lucide-react';
import { api } from '@/src/services/api';
import { useWorshipStore } from '@/src/stores/useWorshipStore';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/src/components/ui/card';
import { Input } from '@/src/components/ui/input';
import type { GeminiConnectionTestResponse, GeminiModelInfo } from '@/src/types';

interface GeminiModelsPanelProps {
  compact?: boolean;
  onModelChanged?: (modelId: string) => void;
}

export function GeminiModelsPanel({ compact = false, onModelChanged }: GeminiModelsPanelProps) {
  const { notify } = useWorshipStore();
  const [loading, setLoading] = useState(true);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<GeminiConnectionTestResponse | null>(null);
  const [savingModel, setSavingModel] = useState<string | null>(null);
  const [configured, setConfigured] = useState(false);
  const [source, setSource] = useState<'live' | 'catalog'>('catalog');
  const [activeModel, setActiveModel] = useState('gemini-4-hydrogen');
  const [models, setModels] = useState<GeminiModelInfo[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [filterText, setFilterText] = useState('');
  const [onlyTextModels, setOnlyTextModels] = useState(true);

  const loadModels = useCallback(async (showToast = false) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await api.getGeminiModels();
      setConfigured(res.configured);
      setSource(res.source || (res.configured ? 'live' : 'catalog'));
      setActiveModel(res.activeModel || 'gemini-4-hydrogen');
      setModels(res.models || []);
      setMessage(res.message || null);
      if (showToast) {
        notify(`Daftar model AI gratis diperbarui (${(res.models || []).length} model didukung).`);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memuat daftar model Gemini AI gratis.');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void loadModels(false);
  }, [loadModels]);

  const handleTestConnection = async () => {
    setTesting(true);
    setErrorMsg(null);
    setTestResult(null);
    try {
      const res = await api.testGeminiConnection(activeModel);
      setTestResult(res);
      notify(res.message);
      await loadModels(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Tes koneksi Gemini AI gagal.';
      setTestResult({
        ok: false,
        configured,
        activeModel,
        latencyMs: 0,
        message: msg,
      });
      setErrorMsg(msg);
      notify(msg);
    } finally {
      setTesting(false);
    }
  };

  const filteredModels = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    return models.filter((m) => {
      if (onlyTextModels && !m.supportsGenerateContent) return false;
      if (!q) return true;
      return (
        m.id.toLowerCase().includes(q) ||
        m.displayName.toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q) ||
        m.supportedActions.some((a) => a.toLowerCase().includes(q))
      );
    });
  }, [filterText, models, onlyTextModels]);

  const handleSelectModel = async (modelId: string) => {
    setSavingModel(modelId);
    setErrorMsg(null);
    try {
      const res = await api.setActiveGeminiModel(modelId);
      setActiveModel(res.activeModel);
      setTestResult(null);
      onModelChanged?.(res.activeModel);
      notify(`Model AI gratis aktif diubah ke ${res.activeModel}.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memilih model Gemini gratis.';
      setErrorMsg(msg);
      notify(msg);
    } finally {
      setSavingModel(null);
    }
  };

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Sparkles className="h-4 w-4 text-emerald-500 shrink-0" />
              Model Google Gemini AI Gratis (Free Tier)
            </CardTitle>
            <CardDescription className="mt-0.5">
              Khusus model Gemini gratis yang didukung tanpa biaya berlangganan — klik Update Model untuk menyinkronkan daftar terbaru
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              type="button"
              size="sm"
              variant="live"
              disabled={testing || loading}
              onClick={() => void handleTestConnection()}
              className="whitespace-nowrap"
            >
              {testing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <PlugZap className="h-3.5 w-3.5" />}
              Tes Koneksi
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={loading || testing}
              onClick={() => void loadModels(true)}
              className="whitespace-nowrap"
            >
              {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
              Update Model Gratis
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-3 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0D14] px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Cpu className="h-4 w-4 text-emerald-500 shrink-0" />
            <span className="text-slate-600 dark:text-slate-300">Model Gratis Aktif:</span>
            <code className="font-mono font-semibold text-violet-700 dark:text-violet-300 truncate">
              {activeModel}
            </code>
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            {models.length} model gratis didukung ({source === 'live' ? 'Sinkron Live' : 'Katalog Bawaan'})
          </span>
        </div>

        {testResult && (
          <div
            className={`rounded-xl border px-3 py-2.5 flex items-start gap-2 leading-relaxed ${
              testResult.ok
                ? 'border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/25 text-emerald-800 dark:text-emerald-200'
                : 'border-amber-500/40 bg-amber-50 dark:bg-amber-950/25 text-amber-900 dark:text-amber-200'
            }`}
          >
            {testResult.ok ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
            ) : (
              <XCircle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
            )}
            <div className="min-w-0">
              <p className="font-semibold">
                {testResult.ok ? 'Koneksi Model Gratis Terhubung' : 'Status Koneksi Server AI'}
              </p>
              <p className="text-[11px] opacity-90">{testResult.message}</p>
            </div>
          </div>
        )}

        {errorMsg && !testResult && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 text-rose-700 dark:text-rose-200">
            {errorMsg}
          </div>
        )}

        {!loading && message && !testResult && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0D14] px-3 py-2 text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
            {message}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[180px]">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            <Input
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Cari model gratis (mis. gemini-4-hydrogen, flash-lite, tts)..."
              className="pl-8 h-8 text-xs"
            />
          </div>
          <div className="flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-800 p-0.5 bg-slate-100 dark:bg-[#0B0D14]">
            <button
              type="button"
              onClick={() => setOnlyTextModels(true)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
                onlyTextModels
                  ? 'bg-violet-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Chat &amp; Teks ({models.filter((m) => m.supportsGenerateContent).length})
            </button>
            <button
              type="button"
              onClick={() => setOnlyTextModels(false)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
                !onlyTextModels
                  ? 'bg-violet-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Semua Gratis ({models.length})
            </button>
          </div>
        </div>

        {loading ? (
          <div className="py-8 flex items-center justify-center gap-2 text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin text-violet-500" />
            Memperbarui daftar model Gemini AI gratis...
          </div>
        ) : filteredModels.length === 0 ? (
          <p className="py-6 text-center text-slate-500">
            Tidak ada model gratis yang cocok dengan filter &quot;{filterText}&quot;.
          </p>
        ) : (
          <div
            className={`grid grid-cols-1 ${compact ? '' : 'md:grid-cols-2'} gap-2.5 overflow-y-auto pr-1 ${
              compact ? 'max-h-[280px]' : 'max-h-[380px]'
            }`}
          >
            {filteredModels.map((m) => {
              const isActive = m.id === activeModel;
              const isSaving = savingModel === m.id;
              return (
                <div
                  key={m.id}
                  className={`rounded-xl border p-3 flex flex-col justify-between gap-2 transition-colors ${
                    isActive
                      ? 'border-violet-500 bg-violet-50/70 dark:bg-violet-950/25'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0D14]'
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 dark:text-white truncate">
                          {m.displayName}
                        </p>
                        <p className="font-mono text-[11px] text-cyan-700 dark:text-cyan-400 truncate">
                          {m.id}
                        </p>
                      </div>
                      {isActive ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Aktif
                        </span>
                      ) : (
                        <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                          Gratis
                        </span>
                      )}
                    </div>
                    {m.description && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
                        {m.description}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-200/70 dark:border-slate-800/80">
                    <div className="flex flex-wrap items-center gap-1 text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                      {m.inputTokenLimit ? <span>In {(m.inputTokenLimit / 1000).toFixed(0)}k</span> : null}
                      {m.outputTokenLimit ? <span>· Out {(m.outputTokenLimit / 1000).toFixed(0)}k</span> : null}
                      {m.supportedActions.length > 0 && (
                        <span>· {m.supportedActions.slice(0, 2).join(', ')}</span>
                      )}
                    </div>
                    {m.supportsGenerateContent && !isActive && (
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        disabled={Boolean(savingModel)}
                        onClick={() => void handleSelectModel(m.id)}
                        className="h-7 px-2.5 text-[11px] whitespace-nowrap"
                      >
                        {isSaving ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
                        Gunakan Model
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

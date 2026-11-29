import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Cpu, Loader2, RefreshCw, Search, Sparkles } from 'lucide-react';
import { api } from '@/src/services/api';
import { useWorshipStore } from '@/src/stores/useWorshipStore';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/src/components/ui/card';
import { Input } from '@/src/components/ui/input';
import type { GeminiModelInfo } from '@/src/types';

interface GeminiModelsPanelProps {
  compact?: boolean;
  onModelChanged?: (modelId: string) => void;
}

export function GeminiModelsPanel({ compact = false, onModelChanged }: GeminiModelsPanelProps) {
  const { notify } = useWorshipStore();
  const [loading, setLoading] = useState(true);
  const [savingModel, setSavingModel] = useState<string | null>(null);
  const [configured, setConfigured] = useState(false);
  const [activeModel, setActiveModel] = useState('gemini-4-hydrogen');
  const [models, setModels] = useState<GeminiModelInfo[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [filterText, setFilterText] = useState('');
  const [onlyTextModels, setOnlyTextModels] = useState(false);

  const loadModels = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await api.getGeminiModels();
      setConfigured(res.configured);
      setActiveModel(res.activeModel || 'gemini-4-hydrogen');
      setModels(res.models || []);
      setMessage(res.message || null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memuat daftar model Gemini AI.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadModels();
  }, [loadModels]);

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
      onModelChanged?.(res.activeModel);
      notify(`Model Google AI aktif diubah ke ${res.activeModel}.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memilih model Gemini.';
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
              <Sparkles className="h-4 w-4 text-violet-500 shrink-0" />
              Model Google Gemini AI Didukung Kunci API
            </CardTitle>
            <CardDescription className="mt-0.5">
              Menampilkan seluruh model Gemini yang aktif langsung dari kunci API server Anda (dikelola melalui Settings &gt; Secrets)
            </CardDescription>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={loading}
            onClick={() => void loadModels()}
            className="whitespace-nowrap shrink-0"
          >
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            Muat Ulang
          </Button>
        </div>
      </CardHeader>

      <CardContent className="space-y-3 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0D14] px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Cpu className="h-4 w-4 text-cyan-500 shrink-0" />
            <span className="text-slate-600 dark:text-slate-300">Model Aktif:</span>
            <code className="font-mono font-semibold text-violet-700 dark:text-violet-300 truncate">
              {activeModel}
            </code>
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            {configured ? `${models.length} model tersedia` : 'Menunggu kunci API di Settings > Secrets'}
          </span>
        </div>

        {errorMsg && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 text-rose-700 dark:text-rose-200">
            {errorMsg}
          </div>
        )}

        {!loading && !configured && (
          <div className="rounded-xl border border-amber-500/35 bg-amber-50 dark:bg-amber-950/20 px-3.5 py-3 text-amber-900 dark:text-amber-200 leading-relaxed">
            {message || 'GEMINI_API_KEY belum terpasang pada server.'} Pasang kunci API Gemini Anda pada panel{' '}
            <strong>Settings &gt; Secrets</strong>, lalu klik <strong>Muat Ulang</strong> untuk melihat dan memilih semua model Gemini yang didukung.
          </div>
        )}

        {configured && (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[180px]">
                <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                <Input
                  value={filterText}
                  onChange={(e) => setFilterText(e.target.value)}
                  placeholder="Cari nama model (mis. gemini-4, gemini-3, flash, pro, transcribe)..."
                  className="pl-8 h-8 text-xs"
                />
              </div>
              <div className="flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-800 p-0.5 bg-slate-100 dark:bg-[#0B0D14]">
                <button
                  type="button"
                  onClick={() => setOnlyTextModels(false)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
                    !onlyTextModels
                      ? 'bg-violet-600 text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Semua ({models.length})
                </button>
                <button
                  type="button"
                  onClick={() => setOnlyTextModels(true)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
                    onlyTextModels
                      ? 'bg-violet-600 text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Generate Text ({models.filter((m) => m.supportsGenerateContent).length})
                </button>
              </div>
            </div>

            {loading ? (
              <div className="py-8 flex items-center justify-center gap-2 text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin text-violet-500" />
                Mengambil daftar seluruh model Gemini dari kunci API...
              </div>
            ) : filteredModels.length === 0 ? (
              <p className="py-6 text-center text-slate-500">
                Tidak ada model yang cocok dengan filter &quot;{filterText}&quot;.
              </p>
            ) : (
              <div
                className={`grid grid-cols-1 ${compact ? '' : 'md:grid-cols-2'} gap-2.5 overflow-y-auto pr-1 ${
                  compact ? 'max-h-[260px]' : 'max-h-[380px]'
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
                          {isActive && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                              <CheckCircle2 className="h-3.5 w-3.5" /> Aktif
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
          </>
        )}
      </CardContent>
    </Card>
  );
}

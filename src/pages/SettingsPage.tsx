import React, { useEffect, useState } from 'react';
import { Download, HardDrive, MessageSquare, Monitor, Save, Sparkles, Upload } from 'lucide-react';
import { api } from '@/src/services/api';
import { useWorshipStore } from '@/src/stores/useWorshipStore';
import { getAvailableMonitors, type DisplayMonitorInfo } from '@/src/services/platform';
import { GeminiModelsPanel } from '@/src/components/GeminiModelsPanel';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/src/components/ui/card';
import { Switch } from '@/src/components/ui/controls';
import { Input } from '@/src/components/ui/input';
import type { AppSettings, BibleVersion, VoiceModelInfo } from '@/src/types';

export function SettingsPage() {
  const { settings, updateSettings, setActivePage, notify } = useWorshipStore();
  const [draft, setDraft] = useState<AppSettings>(settings);
  const [monitors, setMonitors] = useState<DisplayMonitorInfo[]>([]);
  const [versions, setVersions] = useState<BibleVersion[]>([]);
  const [voiceModels, setVoiceModels] = useState<VoiceModelInfo[]>([]);
  const [activeSection, setActiveSection] = useState<
    'general' | 'ai_gemini' | 'display' | 'bible_voice' | 'media_storage' | 'network_shortcuts' | 'backup'
  >('general');

  const selectCls =
    'w-full h-9 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0E111B] text-slate-900 dark:text-slate-100 px-3 text-xs mt-1';
  const inlineSelectCls =
    'h-9 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0E111B] text-slate-900 dark:text-slate-100 px-3 text-xs';

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  useEffect(() => {
    getAvailableMonitors().then(setMonitors).catch(() => {});
    api.getBibleVersions().then(setVersions).catch(() => {});
    api.getVoiceModels().then(setVoiceModels).catch(() => {});
  }, []);

  const handleSave = async () => {
    await updateSettings(draft);
  };

  const handleExportBackup = async () => {
    const data = await api.exportBackup();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gendev-worshipme-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify('Backup database SQLite berhasil diunduh.');
  };

  const handleRestoreFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        await api.restoreBackup(parsed);
        notify('Database berhasil di-restore dari file backup.');
      } catch (err) {
        notify(err instanceof Error ? err.message : 'File backup tidak valid');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Settings &amp; Konfigurasi Sistem
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Seluruh pengaturan disimpan persisten ke database SQLite lokal
          </p>
        </div>

        <Button variant="live" onClick={() => void handleSave()}>
          <Save className="h-4 w-4" /> Simpan Semua Pengaturan
        </Button>
      </div>

      {/* Category Tabs */}
      <div className="flex flex-wrap gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-[#121521] border border-slate-200 dark:border-slate-800 w-fit">
        {(
          [
            ['general', 'General & Tema'],
            ['ai_gemini', 'AI Gratis & Model'],
            ['display', 'Monitor, Proyektor & Tipografi'],
            ['bible_voice', 'Alkitab & Pencarian Suara'],
            ['media_storage', 'Media, Fade & Storage'],
            ['network_shortcuts', 'Network, Remote & Shortcuts'],
            ['backup', 'Backup, Restore & Updates'],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            onClick={() => setActiveSection(k)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
              activeSection === k
                ? 'bg-violet-600 text-white'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Section 1: General, Appearance, Theme, Language & Server AI Key Info */}
      {activeSection === 'general' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
          <Card>
            <CardHeader>
              <CardTitle>General &amp; Profil Performa</CardTitle>
              <CardDescription>Optimasi untuk perangkat spesifikasi rendah hingga menengah (RAM 4GB)</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div>
                <label className="text-xs text-slate-500 dark:text-slate-400">Nama Gereja / Organisasi</label>
                <Input
                  value={draft.general.churchName}
                  onChange={(e) => setDraft({ ...draft, general: { ...draft.general, churchName: e.target.value } })}
                  className="mt-1"
                />
              </div>

              <div>
                <label className="text-xs text-slate-500 dark:text-slate-400">Profil Instalasi</label>
                <select
                  value={draft.general.installationProfile}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      general: {
                        ...draft.general,
                        installationProfile: e.target.value as AppSettings['general']['installationProfile'],
                      },
                    })
                  }
                  className={selectCls}
                >
                  <option value="minimal">Minimal Installation (Ringan, tanpa model AI lokal)</option>
                  <option value="standard">Standard Installation (Direkomendasikan + Vosk Kecil)</option>
                  <option value="full">Full Installation (Lengkap dengan Whisper.cpp Base)</option>
                </select>
              </div>

              <label className="flex items-center justify-between pt-2">
                <span className="text-xs text-slate-700 dark:text-slate-200">Mode Hemat RAM (Celeron N4020 / 4GB)</span>
                <Switch
                  checked={draft.general.lowSpecMode}
                  onCheckedChange={(v) => setDraft({ ...draft, general: { ...draft.general, lowSpecMode: v } })}
                />
              </label>

              <label className="flex items-center justify-between">
                <span className="text-xs text-slate-700 dark:text-slate-200">Crash Recovery &amp; Auto-Save Presentasi</span>
                <Switch
                  checked={draft.general.crashRecoveryEnabled}
                  onCheckedChange={(v) =>
                    setDraft({ ...draft, general: { ...draft.general, crashRecoveryEnabled: v } })
                  }
                />
              </label>
            </CardContent>
          </Card>

          <div className="space-y-5">
            <Card>
              <CardHeader>
                <CardTitle>Appearance, Theme &amp; Language</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs text-slate-700 dark:text-slate-200">Tema Utama (Dark Mode Direkomendasikan)</span>
                  <select
                    value={draft.appearance.theme}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        appearance: { ...draft.appearance, theme: e.target.value as 'dark' | 'light' },
                      })
                    }
                    className={inlineSelectCls}
                  >
                    <option value="dark">Dark Mode</option>
                    <option value="light">Light Mode</option>
                  </select>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs text-slate-700 dark:text-slate-200">Bahasa Antarmuka</span>
                  <select
                    value={draft.appearance.language}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        appearance: { ...draft.appearance, language: e.target.value as 'id' | 'en' },
                      })
                    }
                    className={inlineSelectCls}
                  >
                    <option value="id">Bahasa Indonesia</option>
                    <option value="en">English</option>
                  </select>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>AI Gratis &amp; Pilihan Model Gemini</CardTitle>
                <CardDescription>
                  Aplikasi berjalan pada mode Gemini gratis (Free Tier). Anda dapat menguji koneksi serta memperbarui dan memilih model AI gratis yang didukung.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-2">
                <Button variant="live" size="sm" onClick={() => setActiveSection('ai_gemini')}>
                  <Sparkles className="h-4 w-4" /> Buka AI Gratis &amp; Model
                </Button>
                <Button variant="outline" size="sm" onClick={() => setActivePage('ai-studio')}>
                  <MessageSquare className="h-4 w-4" /> Buka Chatbot AI
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* Section 1B: AI Gratis & Model Gemini (Tes Koneksi + Update Model Gratis) */}
      {activeSection === 'ai_gemini' && (
        <div className="space-y-4">
          <GeminiModelsPanel />
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#121521] px-4 py-3 text-xs">
            <p className="text-slate-600 dark:text-slate-300">
              Mode aktif: <strong>Gemini Free Tier (Gratis)</strong> — model berbayar otomatis disaring agar tidak menimbulkan biaya atau error kuota.
            </p>
            <Button variant="outline" size="sm" onClick={() => setActivePage('ai-studio')}>
              <MessageSquare className="h-4 w-4" /> Buka Chatbot AI
            </Button>
          </div>
        </div>
      )}

      {/* Section 2: Display, Projector, Stage Display, Typography, Lyrics */}
      {activeSection === 'display' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Monitor className="h-4 w-4 text-cyan-500" /> Pemilihan Monitor Proyektor &amp; Stage
              </CardTitle>
              <CardDescription>
                Pada aplikasi desktop Windows (.exe), tombol Proyektor akan membuka layar penuh langsung di monitor pilihan
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div>
                <label className="text-slate-500 dark:text-slate-400">Monitor Output Proyektor Jemaat</label>
                <select
                  value={draft.display.projectorMonitorId}
                  onChange={(e) =>
                    setDraft({ ...draft, display: { ...draft.display, projectorMonitorId: e.target.value } })
                  }
                  className={selectCls}
                >
                  {monitors.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.width}x{m.height})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-slate-500 dark:text-slate-400">Monitor Stage Display</label>
                <select
                  value={draft.display.stageMonitorId}
                  onChange={(e) => setDraft({ ...draft, display: { ...draft.display, stageMonitorId: e.target.value } })}
                  className={selectCls}
                >
                  {monitors.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.width}x{m.height})
                    </option>
                  ))}
                </select>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Default Typography &amp; Dynamic Lyrics</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-500 dark:text-slate-400">Mode Default</label>
                  <select
                    value={draft.typography.displayMode}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        typography: {
                          ...draft.typography,
                          displayMode: e.target.value as AppSettings['typography']['displayMode'],
                        },
                      })
                    }
                    className={selectCls}
                  >
                    <option value="single_line">Single Line (Default)</option>
                    <option value="double_line">Double Line</option>
                    <option value="paragraph">Paragraph</option>
                    <option value="progressive">Single-Container Progressive (Dual-Line Preview)</option>
                  </select>
                </div>

                <div>
                  <label className="text-slate-500 dark:text-slate-400">Kebijakan Teks Panjang</label>
                  <select
                    value={draft.typography.longTextPolicy}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        typography: {
                          ...draft.typography,
                          longTextPolicy: e.target.value as AppSettings['typography']['longTextPolicy'],
                        },
                      })
                    }
                    className={selectCls}
                  >
                    <option value="shrink_then_split">Kecilkan Proporsional lalu Pecah Slide</option>
                    <option value="auto_split">Pecah Slide Otomatis Tanpa Memotong Kata</option>
                    <option value="wrap_two_lines">Bungkus Maksimal 2 Baris</option>
                  </select>
                </div>
              </div>

              <label className="flex items-center justify-between pt-2">
                <span className="text-slate-700 dark:text-slate-200">Lirik Huruf Kapital Semua (ALL CAPS)</span>
                <Switch
                  checked={Boolean(draft.typography.uppercaseLyrics)}
                  onCheckedChange={(v) =>
                    setDraft({
                      ...draft,
                      typography: { ...draft.typography, uppercaseLyrics: v },
                    })
                  }
                />
              </label>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Section 3: Bible & Voice Recognition */}
      {activeSection === 'bible_voice' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
          <Card>
            <CardHeader>
              <CardTitle>Pengaturan Alkitab</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div>
                <label className="text-slate-500 dark:text-slate-400">Versi Alkitab Default</label>
                <select
                  value={draft.bible.defaultVersionId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setDraft({ ...draft, bible: { ...draft.bible, defaultVersionId: id } });
                    void api.setDefaultBibleVersion(id);
                  }}
                  className={selectCls}
                >
                  {versions.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.code} — {v.name}
                    </option>
                  ))}
                </select>
              </div>

              <label className="flex items-center justify-between pt-1">
                <span className="text-slate-700 dark:text-slate-200">Tampilkan Nomor Ayat di Proyektor</span>
                <Switch
                  checked={draft.bible.showVerseNumbers}
                  onCheckedChange={(v) => setDraft({ ...draft, bible: { ...draft.bible, showVerseNumbers: v } })}
                />
              </label>
              <label className="flex items-center justify-between">
                <span className="text-slate-700 dark:text-slate-200">Tampilkan Kode Versi (mis. TB) di Proyektor</span>
                <Switch
                  checked={draft.bible.showVersionOnProjector}
                  onCheckedChange={(v) =>
                    setDraft({ ...draft, bible: { ...draft.bible, showVersionOnProjector: v } })
                  }
                />
              </label>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Voice Recognition Offline</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div>
                <label className="text-slate-500 dark:text-slate-400">Model Aktif</label>
                <select
                  value={draft.voice.activeModelId}
                  onChange={(e) => setDraft({ ...draft, voice: { ...draft.voice, activeModelId: e.target.value } })}
                  className={selectCls}
                >
                  {voiceModels.map((vm) => (
                    <option key={vm.id} value={vm.id}>
                      {vm.name} ({vm.status})
                    </option>
                  ))}
                </select>
              </div>
              <label className="flex items-center justify-between pt-1">
                <span className="text-slate-700 dark:text-slate-200">Mode Offline-Only (Jangan kirim audio ke cloud)</span>
                <Switch
                  checked={draft.voice.offlineOnlyMode}
                  onCheckedChange={(v) => setDraft({ ...draft, voice: { ...draft.voice, offlineOnlyMode: v } })}
                />
              </label>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Section 4: Media & Storage Paths */}
      {activeSection === 'media_storage' && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <HardDrive className="h-4 w-4 text-violet-500" /> Media, Audio Fade &amp; Direktori Penyimpanan
            </CardTitle>
            <CardDescription>Pengguna dapat mengatur folder Media Library, Import, Cache, AI Output, dan Backup secara manual</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="text-slate-500 dark:text-slate-400">Media Library Location</label>
              <Input
                value={draft.storage.mediaLibraryLocation}
                onChange={(e) =>
                  setDraft({ ...draft, storage: { ...draft.storage, mediaLibraryLocation: e.target.value } })
                }
                className="mt-1"
              />
            </div>
            <div>
              <label className="text-slate-500 dark:text-slate-400">Import Folder</label>
              <Input
                value={draft.storage.importFolder}
                onChange={(e) => setDraft({ ...draft, storage: { ...draft.storage, importFolder: e.target.value } })}
                className="mt-1"
              />
            </div>
            <div>
              <label className="text-slate-500 dark:text-slate-400">Cache Location</label>
              <Input
                value={draft.storage.cacheLocation}
                onChange={(e) => setDraft({ ...draft, storage: { ...draft.storage, cacheLocation: e.target.value } })}
                className="mt-1"
              />
            </div>
            <div>
              <label className="text-slate-500 dark:text-slate-400">AI Output Location</label>
              <Input
                value={draft.storage.aiOutputLocation}
                onChange={(e) =>
                  setDraft({ ...draft, storage: { ...draft.storage, aiOutputLocation: e.target.value } })
                }
                className="mt-1"
              />
            </div>
            <div>
              <label className="text-slate-500 dark:text-slate-400">Backup Location</label>
              <Input
                value={draft.storage.backupLocation}
                onChange={(e) => setDraft({ ...draft, storage: { ...draft.storage, backupLocation: e.target.value } })}
                className="mt-1"
              />
            </div>
            <div>
              <label className="text-slate-500 dark:text-slate-400">Durasi Default Audio Fade Out (detik)</label>
              <Input
                type="number"
                min={1}
                max={15}
                value={draft.media.fadeDurationSec}
                onChange={(e) =>
                  setDraft({ ...draft, media: { ...draft.media, fadeDurationSec: Number(e.target.value) } })
                }
                className="mt-1"
              />
            </div>
          </CardContent>
        </Card>
      )}

      {/* Section 5: Network, Remote & Keyboard Shortcuts */}
      {activeSection === 'network_shortcuts' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
          <Card>
            <CardHeader>
              <CardTitle>Network &amp; Remote Controller</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <label className="flex items-center justify-between">
                <span className="text-slate-700 dark:text-slate-200">Aktifkan Remote Controller LAN Server</span>
                <Switch
                  checked={draft.network.remoteServerEnabled}
                  onCheckedChange={(v) =>
                    setDraft({ ...draft, network: { ...draft.network, remoteServerEnabled: v } })
                  }
                />
              </label>
              <label className="flex items-center justify-between">
                <span className="text-slate-700 dark:text-slate-200">Batasi Hanya Jaringan Lokal (Tidak ke Publik)</span>
                <Switch
                  checked={draft.network.bindLocalOnly}
                  onCheckedChange={(v) => setDraft({ ...draft, network: { ...draft.network, bindLocalOnly: v } })}
                />
              </label>
              <div>
                <label className="text-slate-500 dark:text-slate-400">Port Server LAN</label>
                <Input
                  type="number"
                  value={draft.network.remotePort}
                  onChange={(e) =>
                    setDraft({ ...draft, network: { ...draft.network, remotePort: Number(e.target.value) } })
                  }
                  className="mt-1"
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Keyboard Shortcuts</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="text-slate-500 dark:text-slate-400">Slide Berikutnya</label>
                <Input
                  value={draft.shortcuts.nextSlide}
                  onChange={(e) =>
                    setDraft({ ...draft, shortcuts: { ...draft.shortcuts, nextSlide: e.target.value } })
                  }
                  className="mt-1"
                />
              </div>
              <div>
                <label className="text-slate-500 dark:text-slate-400">Slide Sebelumnya</label>
                <Input
                  value={draft.shortcuts.prevSlide}
                  onChange={(e) =>
                    setDraft({ ...draft, shortcuts: { ...draft.shortcuts, prevSlide: e.target.value } })
                  }
                  className="mt-1"
                />
              </div>
              <div>
                <label className="text-slate-500 dark:text-slate-400">Black Screen</label>
                <Input
                  value={draft.shortcuts.blackScreen}
                  onChange={(e) =>
                    setDraft({ ...draft, shortcuts: { ...draft.shortcuts, blackScreen: e.target.value } })
                  }
                  className="mt-1"
                />
              </div>
              <div>
                <label className="text-slate-500 dark:text-slate-400">Clear Screen</label>
                <Input
                  value={draft.shortcuts.clearScreen}
                  onChange={(e) =>
                    setDraft({ ...draft, shortcuts: { ...draft.shortcuts, clearScreen: e.target.value } })
                  }
                  className="mt-1"
                />
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Section 6: Backup, Restore & Updates */}
      {activeSection === 'backup' && (
        <Card>
          <CardHeader>
            <CardTitle>Backup, Restore &amp; Pembaruan Aplikasi</CardTitle>
            <CardDescription>
              Versi Saat Ini: <span className="font-mono">{draft.updates.currentVersion}</span> · Channel:{' '}
              {draft.updates.channel}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-3">
            <Button onClick={() => void handleExportBackup()}>
              <Download className="h-4 w-4" /> Unduh Backup Lengkap (.json)
            </Button>

            <Button
              variant="secondary"
              onClick={async () => {
                const snap = await api.createServerSnapshot();
                notify(`Snapshot tersimpan di server: ${snap.filename}`);
              }}
            >
              Simpan Snapshot Lokal
            </Button>

            <label className="inline-flex items-center gap-2 h-9 px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800">
              <Upload className="h-4 w-4 text-cyan-500" /> Restore dari File Backup
              <input type="file" accept=".json" onChange={handleRestoreFile} className="hidden" />
            </label>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

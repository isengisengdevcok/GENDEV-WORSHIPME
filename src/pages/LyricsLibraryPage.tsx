import React, { useCallback, useEffect, useState } from 'react';
import {
  Edit3,
  FileUp,
  ListPlus,
  Music2,
  Play,
  Plus,
  Search,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { api } from '@/src/services/api';
import { useWorshipStore } from '@/src/stores/useWorshipStore';
import { generateSlidesFromLyrics } from '@/src/utils/dynamicLyrics';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/src/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/src/components/ui/controls';
import { Input, Textarea } from '@/src/components/ui/input';
import type { Song } from '@/src/types';

const CATEGORIES = ['Semua', 'Pujian & Penyembahan', 'Penyembahan', 'Pujian Pembuka', 'Hymn', 'Sekolah Minggu'];

export function LyricsLibraryPage() {
  const {
    loadSongIntoEditor,
    setActivePage,
    sendPlaylistItemToPreview,
    sendItemDirectlyToLive,
    addToPlaylist,
    settings,
    notify,
  } = useWorshipStore();

  const [songs, setSongs] = useState<Song[]>([]);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('Semua');
  const [selectedSong, setSelectedSong] = useState<Song | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [aiTip, setAiTip] = useState<string | null>(null);

  const [form, setForm] = useState({
    id: '',
    title: '',
    artist: '',
    author: '',
    year: '',
    language: 'Indonesia',
    category: 'Pujian & Penyembahan',
    theme: '',
    notes: '',
    rawLyrics: '',
  });

  const loadSongs = useCallback(async (q = query, cat = category) => {
    try {
      const list = await api.getSongs(q, cat);
      setSongs(list);
      setSelectedSong((prev) => list.find((s) => s.id === prev?.id) ?? list[0] ?? null);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal memuat daftar lagu');
    }
  }, [category, notify, query]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadSongs(query, category);
    }, 180);
    return () => window.clearTimeout(t);
  }, [query, category, loadSongs]);

  const openCreateModal = () => {
    setForm({
      id: '',
      title: '',
      artist: '',
      author: '',
      year: String(new Date().getFullYear()),
      language: 'Indonesia',
      category: 'Pujian & Penyembahan',
      theme: '',
      notes: '',
      rawLyrics: '[Bait 1]\n\n[Chorus]\n',
    });
    setModalOpen(true);
  };

  const openEditModal = (song: Song) => {
    setForm({
      id: song.id,
      title: song.title,
      artist: song.artist,
      author: song.author,
      year: song.year ? String(song.year) : '',
      language: song.language,
      category: song.category,
      theme: song.theme,
      notes: song.notes,
      rawLyrics: song.rawLyrics,
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const slides = generateSlidesFromLyrics(
        form.rawLyrics,
        settings.typography.displayMode,
        settings.typography.longTextPolicy
      );
      if (form.id) {
        await api.updateSong(form.id, {
          ...form,
          year: form.year ? Number(form.year) : null,
          slides,
        });
        notify(`Lagu "${form.title}" berhasil diperbarui.`);
      } else {
        await api.createSong({
          ...form,
          year: form.year ? Number(form.year) : null,
          slides,
        });
        notify(`Lagu "${form.title}" ditambahkan ke database.`);
      }
      setModalOpen(false);
      await loadSongs();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menyimpan lagu');
    }
  };

  const handleImportTxt = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const text = String(reader.result || '');
      const title = file.name.replace(/\.(txt|usr|cho)$/i, '');
      await api.createSong({
        title,
        artist: 'Impor Lokal Pengguna',
        category: 'Pujian & Penyembahan',
        language: 'Indonesia',
        rawLyrics: text,
      });
      notify(`Berhasil mengimpor lirik "${title}".`);
      await loadSongs();
    };
    reader.readAsText(file);
  };

  const handleAiThemeSearch = async () => {
    if (!query.trim()) {
      notify('Ketik tema atau konteks pencarian terlebih dahulu.');
      return;
    }
    try {
      const res = await api.runWorshipAssistant(query);
      const localMatches = res.verifiedLocalSongs.map((s) => s.title).join(', ');
      setAiTip(
        localMatches
          ? `Rekomendasi koleksi lokal untuk "${query}": ${localMatches}`
          : `Tema "${query}": ${res.generativePlan.serviceTitle}`
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menjalankan AI Lyrics Search');
    }
  };

  const toPlaylistItem = (song: Song) => ({
    id: `pl-${song.id}-${Date.now()}`,
    type: 'song' as const,
    sourceId: song.id,
    title: song.title,
    subtitle: song.artist,
    slides: song.slides?.length
      ? song.slides
      : generateSlidesFromLyrics(song.rawLyrics, settings.typography.displayMode),
    backgroundUrl: '/src/assets/images/bg_worship_light_rays_1795844114752.jpg',
    backgroundType: 'image' as const,
    operatorNotes: song.notes,
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Lyrics Library &amp; Smart Search
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Pencarian potongan lirik instan (mis. &quot;Bagaikan bahtera&quot;), Auto Slide Generator, dan koleksi lokal SQLite
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-2 h-9 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800">
            <FileUp className="h-4 w-4 text-cyan-400" />
            Impor File Lirik (.txt)
            <input type="file" accept=".txt,.usr,.cho" onChange={handleImportTxt} className="hidden" />
          </label>
          <Button onClick={openCreateModal}>
            <Plus className="h-4 w-4" /> Tambah Lagu
          </Button>
        </div>
      </div>

      {/* Smart Search + Category Filter */}
      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1 flex gap-2">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder='Cari judul, artis, tema, atau potongan lirik (contoh: "Bagaikan bahtera")...'
              className="pl-9"
            />
          </div>
          <Button variant="secondary" onClick={() => void handleAiThemeSearch()}>
            <Sparkles className="h-4 w-4 text-violet-400" /> AI Tema
          </Button>
        </div>

        <div className="flex items-center gap-1 overflow-x-auto pb-1">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              onClick={() => setCategory(cat)}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap transition-colors ${
                category === cat
                  ? 'bg-violet-600 text-white'
                  : 'bg-slate-100 dark:bg-[#121521] text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {aiTip && (
        <div className="rounded-xl border border-violet-500/30 bg-violet-950/20 px-4 py-2.5 text-xs text-violet-200 flex items-center justify-between">
          <span>{aiTip}</span>
          <button onClick={() => setAiTip(null)} className="text-slate-400 hover:text-white ml-4">
            Tutup
          </button>
        </div>
      )}

      {/* Main Split: Song List & Song Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>Daftar Lagu ({songs.length})</CardTitle>
            <CardDescription>Klik lagu untuk melihat struktur bait dan chorus</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 max-h-[560px] overflow-y-auto">
            {songs.length === 0 ? (
              <p className="text-sm text-slate-500 py-8 text-center">Tidak ada lagu yang cocok dengan pencarian.</p>
            ) : (
              songs.map((song) => (
                <button
                  key={song.id}
                  onClick={() => setSelectedSong(song)}
                  className={`w-full text-left p-3 rounded-xl border transition-colors ${
                    selectedSong?.id === song.id
                      ? 'border-violet-500 bg-violet-600/10'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0D14] hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold text-sm truncate">{song.title}</p>
                    <Music2 className="h-4 w-4 text-violet-400 shrink-0" />
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5 truncate">
                    {song.artist || 'Anonim'} · {song.category} · {song.slides?.length ?? 0} slide
                  </p>
                </button>
              ))
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-7">
          {selectedSong ? (
            <>
              <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <CardTitle>{selectedSong.title}</CardTitle>
                  <CardDescription>
                    {selectedSong.artist} · {selectedSong.language} · {selectedSong.theme || selectedSong.category}
                  </CardDescription>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      loadSongIntoEditor(selectedSong);
                      setActivePage('presentation');
                    }}
                  >
                    <Edit3 className="h-3.5 w-3.5" /> Buka di Editor
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      sendPlaylistItemToPreview(toPlaylistItem(selectedSong), 0);
                      setActivePage('presentation');
                    }}
                  >
                    <Play className="h-3.5 w-3.5" /> Preview
                  </Button>
                  <Button
                    size="sm"
                    variant="live"
                    onClick={() => void sendItemDirectlyToLive(toPlaylistItem(selectedSong), 0)}
                  >
                    <Send className="h-3.5 w-3.5" /> Live
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => void addToPlaylist(toPlaylistItem(selectedSong))}>
                    <ListPlus className="h-3.5 w-3.5" /> Playlist
                  </Button>
                </div>
              </CardHeader>

              <CardContent className="space-y-4">
                <div className="rounded-xl bg-slate-50 dark:bg-[#0B0D14] border border-slate-200 dark:border-slate-800 p-4 whitespace-pre-line text-sm leading-relaxed">
                  {selectedSong.rawLyrics}
                </div>

                {selectedSong.notes && (
                  <p className="text-xs text-slate-400">Catatan Operator: {selectedSong.notes}</p>
                )}

                <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-slate-800">
                  <Button size="sm" variant="outline" onClick={() => openEditModal(selectedSong)}>
                    Edit Metadata &amp; Lirik
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={async () => {
                      await api.deleteSong(selectedSong.id);
                      notify(`Lagu "${selectedSong.title}" dihapus.`);
                      await loadSongs();
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Hapus
                  </Button>
                </div>
              </CardContent>
            </>
          ) : (
            <CardContent className="py-12 text-center text-sm text-slate-500">
              Pilih lagu di sebelah kiri untuk melihat detail dan slide otomatisnya.
            </CardContent>
          )}
        </Card>
      </div>

      {/* Add / Edit Song Modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{form.id ? 'Edit Lagu Ibadah' : 'Tambah Lagu Baru'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="Judul Lagu *"
                required
              />
              <Input
                value={form.artist}
                onChange={(e) => setForm({ ...form, artist: e.target.value })}
                placeholder="Penyanyi / Tim Pujian"
              />
              <Input
                value={form.author}
                onChange={(e) => setForm({ ...form, author: e.target.value })}
                placeholder="Penulis Lagu"
              />
              <Input
                value={form.theme}
                onChange={(e) => setForm({ ...form, theme: e.target.value })}
                placeholder="Tema (mis. Kasih, Pengharapan)"
              />
              <Input
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                placeholder="Kategori"
              />
              <Input
                value={form.language}
                onChange={(e) => setForm({ ...form, language: e.target.value })}
                placeholder="Bahasa"
              />
            </div>

            <Textarea
              rows={9}
              value={form.rawLyrics}
              onChange={(e) => setForm({ ...form, rawLyrics: e.target.value })}
              placeholder="[Bait 1]&#10;Tulis lirik...&#10;&#10;[Chorus]&#10;Tulis reff..."
              required
            />

            <Input
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Catatan operator (tempo, nada dasar, dll.)"
            />

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                Batal
              </Button>
              <Button type="submit">Simpan &amp; Generate Slide</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

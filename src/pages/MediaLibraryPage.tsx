import React, { useCallback, useEffect, useState } from 'react';
import {
  FileAudio,
  Film,
  FolderOpen,
  Heart,
  Image as ImageIcon,
  Pencil,
  Play,
  Search,
  Send,
  Trash2,
  Upload,
} from 'lucide-react';
import { api } from '@/src/services/api';
import { useWorshipStore } from '@/src/stores/useWorshipStore';
import { formatBytes, formatDuration } from '@/src/lib/utils';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent } from '@/src/components/ui/card';
import { Input } from '@/src/components/ui/input';
import type { MediaCategory, MediaItem } from '@/src/types';

const MEDIA_CATEGORIES: Array<'Semua' | MediaCategory> = [
  'Semua',
  'Worship Backgrounds',
  'Images',
  'Videos',
  'Audio',
  'Announcements',
  'Presentations',
  'Imported Media',
  'Generated AI Media',
];

export function MediaLibraryPage() {
  const { setEditorState, sendItemDirectlyToLive, addToPlaylist, settings, setActivePage, notify } = useWorshipStore();
  const [items, setItems] = useState<MediaItem[]>([]);
  const [category, setCategory] = useState<string>('Semua');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<'newest' | 'name'>('newest');
  const [favOnly, setFavOnly] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameVal, setRenameVal] = useState('');

  const loadMedia = useCallback(async () => {
    const list = await api.getMedia(category === 'Semua' ? '' : category, query, sort);
    setItems(favOnly ? list.filter((i) => i.isFavorite) : list);
  }, [category, favOnly, query, sort]);

  useEffect(() => {
    const t = window.setTimeout(() => void loadMedia(), 150);
    return () => window.clearTimeout(t);
  }, [loadMedia]);

  const handleUploadFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const mediaType: 'image' | 'video' | 'audio' = file.type.startsWith('video')
        ? 'video'
        : file.type.startsWith('audio')
        ? 'audio'
        : 'image';
      const cat: MediaCategory =
        mediaType === 'video' ? 'Videos' : mediaType === 'audio' ? 'Audio' : 'Imported Media';

      try {
        await api.uploadMedia({
          filename: file.name,
          title: file.name.replace(/\.[^.]+$/, ''),
          category: cat,
          mediaType,
          mimeType: file.type || 'application/octet-stream',
          dataBase64: String(reader.result || ''),
          folder: 'Impor Lokal',
        });
        notify(`Media "${file.name}" berhasil diimpor.`);
        await loadMedia();
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Gagal mengimpor media');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleUseAsBackground = (item: MediaItem) => {
    if (item.mediaType === 'audio') {
      setActivePage('media-player');
      return;
    }
    setEditorState((prev) => ({
      ...prev,
      backgroundUrl: item.url,
      backgroundType: item.mediaType === 'video' ? 'video' : 'image',
      slides: prev.slides.map((sl) => ({
        ...sl,
        backgroundUrl: item.url,
        backgroundType: item.mediaType === 'video' ? 'video' : 'image',
      })),
    }));
    setActivePage('presentation');
    notify(`Latar "${item.title}" diterapkan ke Editor.`);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">Media Library</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Lokasi penyimpanan: <span className="font-mono">{settings.storage.mediaLibraryLocation}</span> · AI Output:{' '}
            <span className="font-mono">{settings.storage.aiOutputLocation}</span>
          </p>
        </div>

        <label className="inline-flex items-center gap-2 h-9 px-4 rounded-xl bg-violet-600 text-white text-sm font-medium cursor-pointer hover:bg-violet-500">
          <Upload className="h-4 w-4" /> Impor Media Lokal
          <input type="file" accept="image/*,video/*,audio/*" onChange={handleUploadFile} className="hidden" />
        </label>
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari nama media atau folder..."
            className="pl-9"
          />
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant={favOnly ? 'default' : 'outline'}
            onClick={() => setFavOnly(!favOnly)}
          >
            <Heart className="h-3.5 w-3.5" /> Favorit
          </Button>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as 'newest' | 'name')}
            className="h-9 rounded-xl border border-slate-700 bg-[#121521] px-3 text-xs"
          >
            <option value="newest">Terbaru</option>
            <option value="name">Urut Nama (A-Z)</option>
          </select>
        </div>
      </div>

      {/* Category Strip */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {MEDIA_CATEGORIES.map((cat) => (
          <button
            key={cat}
            onClick={() => setCategory(cat)}
            className={`px-3 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap transition-colors ${
              category === cat
                ? 'bg-violet-600 text-white'
                : 'bg-slate-100 dark:bg-[#121521] text-slate-500 hover:text-white'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Media Grid */}
      {items.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-slate-500">
            Belum ada file media pada kategori ini.
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {items.map((item) => (
            <Card key={item.id} className="overflow-hidden flex flex-col">
              <div className="aspect-video bg-black relative overflow-hidden">
                {item.mediaType === 'image' ? (
                  <img
                    src={item.url}
                    alt={item.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : item.mediaType === 'video' ? (
                  <video src={item.url} muted className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-slate-900 to-violet-950/60">
                    <FileAudio className="h-8 w-8 text-cyan-400" />
                    <span className="text-xs text-slate-300 mt-1">{item.mimeType}</span>
                  </div>
                )}

                <button
                  onClick={async () => {
                    await api.updateMedia(item.id, { isFavorite: !item.isFavorite });
                    await loadMedia();
                  }}
                  title="Tandai Favorit"
                  className="absolute top-2 right-2 p-1.5 rounded-lg bg-black/60 text-white hover:bg-black/80"
                >
                  <Heart className={`h-3.5 w-3.5 ${item.isFavorite ? 'fill-rose-500 text-rose-500' : ''}`} />
                </button>
              </div>

              <CardContent className="p-3.5 space-y-2.5 flex-1 flex flex-col justify-between">
                <div>
                  {renamingId === item.id ? (
                    <div className="flex gap-1">
                      <Input
                        value={renameVal}
                        onChange={(e) => setRenameVal(e.target.value)}
                        className="h-7 text-xs"
                      />
                      <Button
                        size="sm"
                        onClick={async () => {
                          await api.updateMedia(item.id, { title: renameVal });
                          setRenamingId(null);
                          await loadMedia();
                        }}
                      >
                        OK
                      </Button>
                    </div>
                  ) : (
                    <p className="text-sm font-semibold truncate">{item.title}</p>
                  )}
                  <p className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1.5">
                    {item.mediaType === 'image' ? (
                      <ImageIcon className="h-3 w-3" />
                    ) : item.mediaType === 'video' ? (
                      <Film className="h-3 w-3" />
                    ) : (
                      <FileAudio className="h-3 w-3" />
                    )}
                    <span>{item.category}</span>
                    <span>·</span>
                    <span className="font-mono">{formatBytes(item.fileSize)}</span>
                    {item.durationSec > 0 && <span>· {formatDuration(item.durationSec)}</span>}
                  </p>
                  <p className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                    <FolderOpen className="h-3 w-3" /> {item.folder}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-1 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <div className="flex gap-1">
                    <Button size="sm" variant="secondary" onClick={() => handleUseAsBackground(item)}>
                      <Play className="h-3 w-3" /> Pakai
                    </Button>
                    {item.mediaType !== 'audio' && (
                      <Button
                        size="sm"
                        variant="live"
                        onClick={() =>
                          void sendItemDirectlyToLive({
                            id: `pl-media-${item.id}`,
                            type: 'media',
                            title: item.title,
                            backgroundUrl: item.url,
                            backgroundType: item.mediaType === 'video' ? 'video' : 'image',
                            slides: [
                              {
                                id: `med-sl-${item.id}`,
                                label: item.title,
                                text: '',
                                lines: [],
                                backgroundUrl: item.url,
                                backgroundType: item.mediaType === 'video' ? 'video' : 'image',
                              },
                            ],
                          })
                        }
                      >
                        <Send className="h-3 w-3" /> Live
                      </Button>
                    )}
                  </div>
                  <div className="flex gap-1">
                    <button
                      onClick={() => {
                        setRenamingId(item.id);
                        setRenameVal(item.title);
                      }}
                      className="p-1.5 text-slate-400 hover:text-white"
                      title="Ubah Nama"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={async () => {
                        await api.deleteMedia(item.id);
                        await loadMedia();
                        notify('Media dihapus.');
                      }}
                      className="p-1.5 text-slate-400 hover:text-rose-400"
                      title="Hapus"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

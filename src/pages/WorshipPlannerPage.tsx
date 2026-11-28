import React, { useCallback, useEffect, useState } from 'react';
import {
  CalendarDays,
  Copy,
  FilePlus2,
  ListMusic,
  Play,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import { api } from '@/src/services/api';
import { useWorshipStore } from '@/src/stores/useWorshipStore';
import { generateSlidesFromLyrics } from '@/src/utils/dynamicLyrics';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/src/components/ui/card';
import { Input, Textarea } from '@/src/components/ui/input';
import type { PlaylistItem, ServiceItemType, ServiceOrderItem, Song, WorshipService } from '@/src/types';

const LITURGY_TYPES: Array<{ value: ServiceItemType; label: string }> = [
  { value: 'countdown', label: '1. Countdown' },
  { value: 'opening', label: '2. Opening' },
  { value: 'praise', label: '3. Praise' },
  { value: 'worship', label: '4. Worship' },
  { value: 'prayer', label: '5. Prayer' },
  { value: 'bible', label: '6. Bible Reading' },
  { value: 'sermon', label: '7. Sermon' },
  { value: 'offering', label: '8. Offering' },
  { value: 'announcement', label: '9. Announcement' },
  { value: 'closing', label: '10. Closing' },
];

export function WorshipPlannerPage() {
  const { setPlaylistAndSync, sendPlaylistItemToPreview, setActivePage, settings, notify } = useWorshipStore();
  const [services, setServices] = useState<WorshipService[]>([]);
  const [songs, setSongs] = useState<Song[]>([]);
  const [selected, setSelected] = useState<WorshipService | null>(null);

  const [newItem, setNewItem] = useState<Partial<ServiceOrderItem>>({
    orderType: 'praise',
    title: '',
    durationMin: 5,
    songId: '',
    bibleRef: '',
    contentText: '',
    notes: '',
  });

  const loadData = useCallback(async () => {
    const [srvList, songList] = await Promise.all([api.getServices(), api.getSongs()]);
    setServices(srvList);
    setSongs(songList);
    setSelected((prev) => srvList.find((s) => s.id === prev?.id) ?? srvList[0] ?? null);
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleCreateService = async () => {
    const created = await api.createService({
      title: 'Ibadah Raya Baru',
      serviceDate: new Date().toISOString().slice(0, 10),
      theme: 'Kasih & Pengharapan',
      isTemplate: false,
      notes: '',
      items: [],
    });
    await loadData();
    const list = await api.getServices();
    setSelected(list.find((s) => s.id === created.id) ?? null);
    notify('Susunan ibadah baru dibuat.');
  };

  const handleSaveSelected = async () => {
    if (!selected) return;
    await api.updateService(selected.id, selected);
    await loadData();
    notify(`Susunan "${selected.title}" tersimpan.`);
  };

  const handleAddItem = () => {
    if (!selected || !newItem.title) return;
    const item: ServiceOrderItem = {
      id: `item-${Date.now()}`,
      orderType: newItem.orderType || 'praise',
      title: newItem.title,
      durationMin: Number(newItem.durationMin || 5),
      songId: newItem.songId || undefined,
      bibleRef: newItem.bibleRef || undefined,
      contentText: newItem.contentText || undefined,
      notes: newItem.notes || undefined,
    };
    setSelected({ ...selected, items: [...selected.items, item] });
    setNewItem({ orderType: 'praise', title: '', durationMin: 5, songId: '', bibleRef: '', contentText: '', notes: '' });
  };

  const handlePushToPlaylist = async () => {
    if (!selected) return;
    const playlistItems: PlaylistItem[] = [];

    for (const item of selected.items) {
      if (item.songId) {
        const song = songs.find((s) => s.id === item.songId);
        if (song) {
          playlistItems.push({
            id: `pl-${item.id}`,
            type: 'song',
            sourceId: song.id,
            title: song.title,
            subtitle: item.orderType,
            rawLyrics: song.rawLyrics,
            slides: song.slides?.length
              ? song.slides
              : generateSlidesFromLyrics(song.rawLyrics, settings.typography.displayMode),
            backgroundUrl: '/src/assets/images/bg_worship_light_rays_1795844114752.jpg',
            backgroundType: 'image',
            operatorNotes: item.notes || song.notes,
          });
          continue;
        }
      }

      const textLines = (item.contentText || item.title)
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);

      playlistItems.push({
        id: `pl-${item.id}`,
        type:
          item.orderType === 'bible'
            ? 'bible'
            : item.orderType === 'sermon'
            ? 'sermon'
            : item.orderType === 'countdown'
            ? 'countdown'
            : 'announcement',
        title: item.title,
        subtitle: item.bibleRef || item.orderType,
        rawLyrics: item.contentText || item.title,
        backgroundUrl:
          item.orderType === 'bible'
            ? '/src/assets/images/bg_worship_ocean_calm_1795844116168.jpg'
            : '/src/assets/images/bg_worship_abstract_waves_1795844117461.jpg',
        backgroundType: 'image',
        operatorNotes: item.notes,
        slides: textLines.map((ln, idx) => ({
          id: `${item.id}-sl-${idx}`,
          label: item.orderType,
          sectionType: item.orderType === 'bible' ? 'scripture' : item.orderType === 'sermon' ? 'sermon' : 'announcement',
          text: ln,
          lines: [ln],
          reference: item.bibleRef,
        })),
      });
    }

    await setPlaylistAndSync(playlistItems);
    if (playlistItems[0]) {
      sendPlaylistItemToPreview(playlistItems[0], 0);
    }
    setActivePage('easyworship');
    notify(`${playlistItems.length} item dari "${selected.title}" dimuat ke Konsol Live!`);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">Worship Planner</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Susun acara ibadah lengkap, simpan sebagai template, duplikasi jadwal, dan kirim ke Presentation Playlist
          </p>
        </div>

        <Button onClick={() => void handleCreateService()}>
          <Plus className="h-4 w-4" /> Buat Jadwal Ibadah
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Service List */}
        <Card className="lg:col-span-4">
          <CardHeader>
            <CardTitle>Jadwal &amp; Template ({services.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {services.map((srv) => (
              <button
                key={srv.id}
                onClick={() => setSelected(srv)}
                className={`w-full text-left p-3 rounded-xl border transition-colors ${
                  selected?.id === srv.id
                    ? 'border-violet-500 bg-violet-600/10 text-slate-900 dark:text-white'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0D14] hover:border-slate-400 dark:hover:border-slate-700 text-slate-800 dark:text-slate-100'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold truncate">{srv.title}</p>
                  <CalendarDays className="h-4 w-4 text-cyan-500 dark:text-cyan-400 shrink-0" />
                </div>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  {srv.isTemplate ? 'Template Liturgi' : srv.serviceDate} · {srv.items.length} item
                </p>
              </button>
            ))}
          </CardContent>
        </Card>

        {/* Service Editor */}
        <Card className="lg:col-span-8">
          {selected ? (
            <>
              <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <CardTitle>{selected.title}</CardTitle>
                  <CardDescription>Tema: {selected.theme || '-'}</CardDescription>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Button size="sm" variant="outline" onClick={() => void handleSaveSelected()}>
                    <Save className="h-3.5 w-3.5" /> Simpan
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      await api.duplicateService(selected.id, false);
                      await loadData();
                      notify('Jadwal ibadah diduplikasi.');
                    }}
                  >
                    <Copy className="h-3.5 w-3.5" /> Duplicate
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      await api.duplicateService(selected.id, true, `Template: ${selected.title}`);
                      await loadData();
                      notify('Disimpan sebagai Template.');
                    }}
                  >
                    <FilePlus2 className="h-3.5 w-3.5" /> Save as Template
                  </Button>
                  <Button size="sm" variant="live" onClick={() => void handlePushToPlaylist()}>
                    <Play className="h-3.5 w-3.5" /> Kirim ke Playlist
                  </Button>
                </div>
              </CardHeader>

              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <Input
                    value={selected.title}
                    onChange={(e) => setSelected({ ...selected, title: e.target.value })}
                    placeholder="Judul Ibadah"
                  />
                  <Input
                    type="date"
                    value={selected.serviceDate}
                    onChange={(e) => setSelected({ ...selected, serviceDate: e.target.value })}
                  />
                  <Input
                    value={selected.theme}
                    onChange={(e) => setSelected({ ...selected, theme: e.target.value })}
                    placeholder="Tema Ibadah"
                  />
                </div>

                {/* Liturgy Order Items */}
                <div className="space-y-2">
                  {selected.items.map((item, idx) => (
                    <div
                      key={item.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0D14] p-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-cyan-600 dark:text-cyan-400 tabular-nums">
                          {idx + 1}. {item.orderType.toUpperCase()} · {item.durationMin} menit
                        </p>
                        <p className="text-sm font-medium text-slate-900 dark:text-white truncate">{item.title}</p>
                        {(item.bibleRef || item.notes) && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            {item.bibleRef ? `Ayat: ${item.bibleRef} · ` : ''}
                            {item.notes}
                          </p>
                        )}
                      </div>
                      <button
                        onClick={() =>
                          setSelected({ ...selected, items: selected.items.filter((i) => i.id !== item.id) })
                        }
                        className="p-1.5 text-slate-400 hover:text-rose-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>

                {/* Add Order Item Form */}
                <div className="rounded-xl border border-slate-800 bg-[#0B0D14] p-3.5 space-y-2.5">
                  <p className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                    <ListMusic className="h-3.5 w-3.5 text-violet-400" /> Tambah Bagian Acara Ibadah
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <select
                      value={newItem.orderType}
                      onChange={(e) => setNewItem({ ...newItem, orderType: e.target.value as ServiceItemType })}
                      className="h-9 rounded-xl border border-slate-700 bg-[#121521] px-2.5 text-xs"
                    >
                      {LITURGY_TYPES.map((lt) => (
                        <option key={lt.value} value={lt.value}>
                          {lt.label}
                        </option>
                      ))}
                    </select>
                    <Input
                      value={newItem.title || ''}
                      onChange={(e) => setNewItem({ ...newItem, title: e.target.value })}
                      placeholder="Judul Bagian *"
                    />
                    <select
                      value={newItem.songId || ''}
                      onChange={(e) => {
                        const song = songs.find((s) => s.id === e.target.value);
                        setNewItem({
                          ...newItem,
                          songId: e.target.value,
                          title: newItem.title || song?.title || '',
                        });
                      }}
                      className="h-9 rounded-xl border border-slate-700 bg-[#121521] px-2.5 text-xs"
                    >
                      <option value="">-- Pilih Lagu (Opsional) --</option>
                      {songs.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.title}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <Input
                      value={newItem.bibleRef || ''}
                      onChange={(e) => setNewItem({ ...newItem, bibleRef: e.target.value })}
                      placeholder="Referensi Ayat (mis. Yohanes 3:16)"
                    />
                    <Input
                      value={newItem.notes || ''}
                      onChange={(e) => setNewItem({ ...newItem, notes: e.target.value })}
                      placeholder="Catatan operator"
                    />
                  </div>

                  <Textarea
                    rows={2}
                    value={newItem.contentText || ''}
                    onChange={(e) => setNewItem({ ...newItem, contentText: e.target.value })}
                    placeholder="Isi slide pengumuman / poin khotbah / countdown..."
                  />

                  <div className="flex justify-end">
                    <Button size="sm" onClick={handleAddItem}>
                      <Plus className="h-3.5 w-3.5" /> Tambah ke Susunan
                    </Button>
                  </div>
                </div>
              </CardContent>
            </>
          ) : (
            <CardContent className="py-12 text-center text-sm text-slate-500">
              Pilih atau buat jadwal ibadah baru.
            </CardContent>
          )}
        </Card>
      </div>
    </div>
  );
}

import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CalendarClock,
  FileText,
  HandHeart,
  Megaphone,
  Plus,
  Send,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import { SlideCanvas } from '@/src/components/SlideCanvas';
import { Button } from '@/src/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/src/components/ui/controls';
import { Input, Textarea } from '@/src/components/ui/input';
import { generateSlidesFromLyrics } from '@/src/utils/dynamicLyrics';
import {
  buildCustomScheduleSlides,
  DEFAULT_ANNOUNCEMENT_TEXT,
  DEFAULT_ANNOUNCEMENT_TITLE,
  DEFAULT_PRAYER_TEXT,
  DEFAULT_PRAYER_TITLE,
  DEFAULT_ROSTER_ROWS,
  DEFAULT_ROSTER_TEXT,
  DEFAULT_ROSTER_TITLE,
  formatRosterToText,
  getDefaultBackgroundForScheduleKind,
  parseRosterContent,
  type CustomScheduleKind,
  type RosterRow,
} from '@/src/utils/scheduleSlides';
import type { PlaylistItem, TypographyConfig } from '@/src/types';

const BACKGROUND_CHOICES = [
  { label: 'Cahaya Emas', url: '/src/assets/images/bg_worship_light_rays_1795844114752.jpg' },
  { label: 'Lautan Tenang', url: '/src/assets/images/bg_worship_ocean_calm_1795844116168.jpg' },
  { label: 'Gelombang Ungu', url: '/src/assets/images/bg_worship_abstract_waves_1795844117461.jpg' },
  { label: 'Langit Bintang', url: '/src/assets/images/bg_worship_stars_night_1795844118980.jpg' },
];

const KIND_OPTIONS: Array<{
  value: CustomScheduleKind;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { value: 'roster', label: 'Jadwal Pelayanan', icon: Users },
  { value: 'prayer', label: 'Doa-Doa', icon: HandHeart },
  { value: 'announcement', label: 'Pengumuman / Warta', icon: Megaphone },
  { value: 'sermon', label: 'Poin Khotbah', icon: FileText },
  { value: 'countdown', label: 'Countdown', icon: CalendarClock },
];

interface ScheduleItemEditorModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingItem: PlaylistItem | null;
  typography: TypographyConfig;
  onSave: (item: PlaylistItem, options: { sendLive: boolean; isEdit: boolean }) => Promise<void> | void;
}

export function ScheduleItemEditorModal({
  open,
  onOpenChange,
  editingItem,
  typography,
  onSave,
}: ScheduleItemEditorModalProps) {
  const isEditingSongOrBible = editingItem?.type === 'song' || editingItem?.type === 'bible';

  const [kind, setKind] = useState<CustomScheduleKind>('roster');
  const [title, setTitle] = useState(DEFAULT_ROSTER_TITLE);
  const [rawContent, setRawContent] = useState(DEFAULT_ROSTER_TEXT);
  const [rosterRows, setRosterRows] = useState<RosterRow[]>(DEFAULT_ROSTER_ROWS);
  const [rosterInputMode, setRosterInputMode] = useState<'form' | 'text'>('form');
  const [backgroundUrl, setBackgroundUrl] = useState(getDefaultBackgroundForScheduleKind('roster'));
  const [operatorNotes, setOperatorNotes] = useState('');
  const [previewIdx, setPreviewIdx] = useState(0);

  // Sync form state whenever modal opens or target item changes
  useEffect(() => {
    if (!open) return;
    setPreviewIdx(0);

    if (editingItem) {
      const existingRaw =
        editingItem.rawLyrics ||
        editingItem.slides.map((s) => s.text).filter(Boolean).join('\n\n') ||
        editingItem.title;

      const resolvedKind: CustomScheduleKind =
        editingItem.type === 'roster' || editingItem.slides.some((s) => s.sectionType === 'roster')
          ? 'roster'
          : editingItem.type === 'prayer'
          ? 'prayer'
          : editingItem.type === 'sermon'
          ? 'sermon'
          : editingItem.type === 'countdown'
          ? 'countdown'
          : 'announcement';

      setKind(resolvedKind);
      setTitle(editingItem.title);
      setRawContent(existingRaw);
      setBackgroundUrl(editingItem.backgroundUrl || getDefaultBackgroundForScheduleKind(resolvedKind));
      setOperatorNotes(editingItem.operatorNotes || '');

      if (resolvedKind === 'roster') {
        const parsed = parseRosterContent(existingRaw, editingItem.title);
        setRosterRows(parsed.rows.length > 0 ? parsed.rows : [{ role: 'PDT', person: '' }]);
        setRosterInputMode('form');
      }
      return;
    }

    // Fresh default: ready-to-edit Jadwal Pelayanan
    setKind('roster');
    setTitle(DEFAULT_ROSTER_TITLE);
    setRosterRows(DEFAULT_ROSTER_ROWS.map((r) => ({ ...r })));
    setRawContent(DEFAULT_ROSTER_TEXT);
    setRosterInputMode('form');
    setBackgroundUrl(getDefaultBackgroundForScheduleKind('roster'));
    setOperatorNotes('');
  }, [open, editingItem]);

  const applyPresetKind = (nextKind: CustomScheduleKind) => {
    setKind(nextKind);
    setPreviewIdx(0);
    setBackgroundUrl(getDefaultBackgroundForScheduleKind(nextKind));

    if (editingItem) return;

    if (nextKind === 'roster') {
      setTitle(DEFAULT_ROSTER_TITLE);
      setRosterRows(DEFAULT_ROSTER_ROWS.map((r) => ({ ...r })));
      setRawContent(DEFAULT_ROSTER_TEXT);
      setRosterInputMode('form');
    } else if (nextKind === 'prayer') {
      setTitle(DEFAULT_PRAYER_TITLE);
      setRawContent(DEFAULT_PRAYER_TEXT);
    } else if (nextKind === 'announcement') {
      setTitle(DEFAULT_ANNOUNCEMENT_TITLE);
      setRawContent(DEFAULT_ANNOUNCEMENT_TEXT);
    } else if (nextKind === 'sermon') {
      setTitle('POIN KHOTBAH');
      setRawContent('POIN KHOTBAH\n1. Kasih Tuhan Tidak Pernah Berubah\n2. Tetap Setia di Tengah Tantangan\n3. Hidup Menjadi Berkat Bagi Sesama');
    } else {
      setTitle('IBADAH SEGERA DIMULAI');
      setRawContent('IBADAH SEGERA DIMULAI\nMohon nonaktifkan nada dering ponsel Anda\nMari siapkan hati menyembah Tuhan');
    }
  };

  // Sync Roster Form rows -> rawContent
  const updateRosterFromRows = (nextHeading: string, nextRows: RosterRow[]) => {
    setTitle(nextHeading);
    setRosterRows(nextRows);
    setRawContent(formatRosterToText(nextHeading, nextRows));
  };

  // Sync Roster Raw Text -> title + rows
  const updateRosterFromText = (text: string) => {
    setRawContent(text);
    const parsed = parseRosterContent(text, title);
    if (parsed.heading) setTitle(parsed.heading);
    if (parsed.rows.length > 0) setRosterRows(parsed.rows);
  };

  const generatedSlides = useMemo(() => {
    if (isEditingSongOrBible) {
      return generateSlidesFromLyrics(rawContent, typography.displayMode);
    }
    const effectiveRaw = kind === 'roster' && rosterInputMode === 'form'
      ? formatRosterToText(title, rosterRows)
      : rawContent;
    return buildCustomScheduleSlides(kind, title, effectiveRaw, editingItem?.id || 'preview');
  }, [isEditingSongOrBible, kind, rosterInputMode, title, rosterRows, rawContent, typography.displayMode, editingItem?.id]);

  const activePreviewSlide = generatedSlides[Math.min(previewIdx, Math.max(0, generatedSlides.length - 1))] ?? null;

  const handleSubmit = async (sendLive: boolean) => {
    const safeTitle = title.trim() || (kind === 'roster' ? DEFAULT_ROSTER_TITLE : 'Item Schedule');
    const effectiveRaw =
      !isEditingSongOrBible && kind === 'roster' && rosterInputMode === 'form'
        ? formatRosterToText(safeTitle, rosterRows)
        : rawContent;

    const itemId = editingItem?.id || `pl-${kind}-${Date.now()}`;
    const slides = isEditingSongOrBible
      ? generateSlidesFromLyrics(effectiveRaw, typography.displayMode)
      : buildCustomScheduleSlides(kind, safeTitle, effectiveRaw, itemId);

    const payload: PlaylistItem = {
      id: itemId,
      type: isEditingSongOrBible && editingItem ? editingItem.type : kind,
      sourceId: editingItem?.sourceId,
      title: safeTitle,
      subtitle:
        editingItem?.subtitle ||
        (kind === 'roster'
          ? 'Jadwal Pelayanan'
          : kind === 'prayer'
          ? 'Doa-Doa'
          : kind === 'sermon'
          ? 'Khotbah'
          : kind === 'countdown'
          ? 'Countdown'
          : 'Pengumuman'),
      rawLyrics: effectiveRaw,
      slides,
      backgroundUrl,
      backgroundType: 'image',
      operatorNotes: operatorNotes.trim() || undefined,
    };

    await onSave(payload, { sendLive, isEdit: Boolean(editingItem) });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl">
        <DialogHeader>
          <DialogTitle>
            {editingItem ? `Edit Item Schedule — ${editingItem.title}` : 'Editor Item Schedule Manual (Jadwal Pelayanan, Doa & Slide)'}
          </DialogTitle>
        </DialogHeader>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 mt-2">
          {/* LEFT: FORM / TEXT EDITOR */}
          <div className="lg:col-span-7 space-y-3">
            {/* Kind selector chips (for non-song/bible items) */}
            {!isEditingSongOrBible && (
              <div className="flex flex-wrap gap-1.5">
                {KIND_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const active = kind === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => applyPresetKind(opt.value)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                        active
                          ? 'border-violet-500 bg-violet-600/20 text-violet-700 dark:text-violet-200'
                          : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Title input */}
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {kind === 'roster' ? 'Judul Jadwal Ibadah (Header Besar di Layar)' : 'Judul Item Schedule'}
              </label>
              <Input
                value={title}
                onChange={(e) => {
                  if (!isEditingSongOrBible && kind === 'roster' && rosterInputMode === 'form') {
                    updateRosterFromRows(e.target.value, rosterRows);
                  } else {
                    setTitle(e.target.value);
                  }
                }}
                placeholder={kind === 'roster' ? 'Contoh: IBADAH RABU 02-12-2026' : 'Contoh: DOA SYAFAAT'}
              />
            </div>

            {/* ROSTER DUAL EDITOR (Form Baris Petugas vs Teks Cepat) */}
            {!isEditingSongOrBible && kind === 'roster' ? (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex rounded-lg border border-slate-300 dark:border-slate-700 p-0.5 bg-slate-100 dark:bg-[#0B0D14]">
                    <button
                      type="button"
                      onClick={() => setRosterInputMode('form')}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                        rosterInputMode === 'form'
                          ? 'bg-violet-600 text-white'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Form Petugas (Rapi)
                    </button>
                    <button
                      type="button"
                      onClick={() => setRosterInputMode('text')}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                        rosterInputMode === 'text'
                          ? 'bg-violet-600 text-white'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Mode Teks Cepat
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => updateRosterFromRows(DEFAULT_ROSTER_TITLE, DEFAULT_ROSTER_ROWS.map((r) => ({ ...r })))}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-cyan-600 dark:text-cyan-400 hover:underline"
                  >
                    <Sparkles className="h-3 w-3" /> Isi Contoh Jadwal
                  </button>
                </div>

                {rosterInputMode === 'form' ? (
                  <div className="space-y-1.5 max-h-[240px] overflow-y-auto pr-1">
                    {rosterRows.map((row, idx) => (
                      <div key={idx} className="flex items-center gap-1.5">
                        <Input
                          value={row.role}
                          onChange={(e) => {
                            const next = rosterRows.map((r, i) => (i === idx ? { ...r, role: e.target.value } : r));
                            updateRosterFromRows(title, next);
                          }}
                          placeholder="PERAN (mis. PDT)"
                          className="w-[38%] h-8 text-xs font-semibold uppercase"
                        />
                        <span className="text-slate-400 font-bold">:</span>
                        <Input
                          value={row.person}
                          onChange={(e) => {
                            const next = rosterRows.map((r, i) => (i === idx ? { ...r, person: e.target.value } : r));
                            updateRosterFromRows(title, next);
                          }}
                          placeholder="NAMA PETUGAS"
                          className="flex-1 h-8 text-xs font-medium"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (idx === 0) return;
                            const next = [...rosterRows];
                            [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                            updateRosterFromRows(title, next);
                          }}
                          className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-400"
                          title="Naikkan baris"
                        >
                          <ArrowUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (idx >= rosterRows.length - 1) return;
                            const next = [...rosterRows];
                            [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
                            updateRosterFromRows(title, next);
                          }}
                          className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-400"
                          title="Turunkan baris"
                        >
                          <ArrowDown className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const next = rosterRows.filter((_, i) => i !== idx);
                            updateRosterFromRows(title, next.length > 0 ? next : [{ role: '', person: '' }]);
                          }}
                          className="p-1 rounded hover:bg-rose-500/15 text-rose-500"
                          title="Hapus baris"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="w-full h-8 text-xs"
                      onClick={() => updateRosterFromRows(title, [...rosterRows, { role: '', person: '' }])}
                    >
                      <Plus className="h-3.5 w-3.5" /> Tambah Baris Petugas / Doa
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-1">
                    <Textarea
                      rows={9}
                      value={rawContent}
                      onChange={(e) => updateRosterFromText(e.target.value)}
                      placeholder={'IBADAH RABU 02-12-2026\nPDT: D.SIMAMORA\nWL: BUTAR-BUTAR\nMUSIK: MARE-MARE'}
                      className="font-mono text-xs"
                    />
                    <p className="text-[11px] text-slate-500">
                      Format: baris pertama = judul ibadah, baris berikutnya <code>PERAN: NAMA</code>. Pisahkan dengan <code>---</code> jika ingin membuat 2 slide jadwal.
                    </p>
                  </div>
                )}
              </div>
            ) : (
              /* PRAYER / ANNOUNCEMENT / SERMON / COUNTDOWN / SONG EDITOR */
              <div className="space-y-1.5">
                {!isEditingSongOrBible && kind === 'prayer' && (
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { label: 'Doa Pembuka', text: 'DOA PEMBUKA\nMari kita satukan hati menghadap hadirat Tuhan\nMemohon lawatan dan penyertaan Roh Kudus' },
                      { label: "Doa Syafa'at", text: DEFAULT_PRAYER_TEXT },
                      { label: 'Doa Persembahan', text: 'DOA PERSEMBAHAN\nUcapan syukur atas berkat dan pemeliharaan Tuhan\nKiranya persembahan ini dipakai bagi kemuliaan nama-Nya' },
                      { label: 'Doa Berkat', text: 'DOA BERKAT\nTuhan memberkati engkau dan melindungi engkau\nTuhan menyinari engkau dengan wajah-Nya dan memberi engkau damai sejahtera' },
                    ].map((tpl) => (
                      <button
                        key={tpl.label}
                        type="button"
                        onClick={() => {
                          setTitle(tpl.label.toUpperCase());
                          setRawContent(tpl.text);
                        }}
                        className="px-2 py-1 rounded-md border border-slate-300 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300 hover:border-violet-500 hover:text-violet-400"
                      >
                        + {tpl.label}
                      </button>
                    ))}
                  </div>
                )}
                <Textarea
                  rows={8}
                  value={rawContent}
                  onChange={(e) => setRawContent(e.target.value)}
                  placeholder="Ketik isi doa, pokok doa, pengumuman, atau poin khotbah... (Tekan Enter 2x untuk memisahkan ke slide baru)"
                  className="text-xs leading-relaxed"
                />
                <p className="text-[11px] text-slate-500">
                  Tip: Baris dalam satu paragraf tampil bersama di 1 slide besar &amp; rapi. Kosongkan 1 baris (Enter 2x) untuk membuat slide berikutnya.
                </p>
              </div>
            )}

            {/* Background selector & notes */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <div className="space-y-1">
                <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Latar Belakang Slide</label>
                <div className="grid grid-cols-4 gap-1.5">
                  {BACKGROUND_CHOICES.map((bg) => (
                    <button
                      key={bg.url}
                      type="button"
                      onClick={() => setBackgroundUrl(bg.url)}
                      className={`relative h-9 rounded-lg overflow-hidden border-2 transition-all ${
                        backgroundUrl === bg.url
                          ? 'border-cyan-400 ring-1 ring-cyan-400'
                          : 'border-slate-700 opacity-75 hover:opacity-100'
                      }`}
                      title={bg.label}
                    >
                      <img src={bg.url} alt={bg.label} className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Catatan Operator (Stage Display)</label>
                <Input
                  value={operatorNotes}
                  onChange={(e) => setOperatorNotes(e.target.value)}
                  placeholder="Opsional, tampil di Stage Display"
                  className="h-9 text-xs"
                />
              </div>
            </div>
          </div>

          {/* RIGHT: REAL-TIME 16:9 PROJECTOR PREVIEW */}
          <div className="lg:col-span-5 flex flex-col justify-between space-y-3">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Preview Layar Proyektor (16:9)
                </span>
                <span className="text-[11px] font-mono text-cyan-500 tabular-nums">
                  {generatedSlides.length} slide
                </span>
              </div>

              <div className="aspect-video w-full rounded-xl overflow-hidden border border-slate-700 bg-black shadow-lg">
                <SlideCanvas
                  slide={activePreviewSlide}
                  fallbackBackgroundUrl={backgroundUrl}
                  fallbackBackgroundType="image"
                  typography={typography}
                  scale={0.185}
                />
              </div>

              {generatedSlides.length > 1 && (
                <div className="flex flex-wrap gap-1">
                  {generatedSlides.map((sl, i) => (
                    <button
                      key={sl.id}
                      type="button"
                      onClick={() => setPreviewIdx(i)}
                      className={`px-2 py-0.5 rounded text-[11px] font-mono ${
                        previewIdx === i
                          ? 'bg-violet-600 text-white'
                          : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Slide {i + 1}
                    </button>
                  ))}
                </div>
              )}

              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                Jadwal Pelayanan &amp; Doa-Doa otomatis ditampilkan dengan font besar, titik dua sejajar rapi, dan tetap utuh walau mode lirik aktif di Progresif 2 Baris.
              </p>
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
                Batal
              </Button>
              <Button type="button" variant="secondary" size="sm" onClick={() => void handleSubmit(false)}>
                {editingItem ? 'Simpan Perubahan' : 'Tambah ke Schedule'}
              </Button>
              <Button type="button" variant="live" size="sm" onClick={() => void handleSubmit(true)}>
                <Send className="h-3.5 w-3.5" /> Simpan &amp; Live
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

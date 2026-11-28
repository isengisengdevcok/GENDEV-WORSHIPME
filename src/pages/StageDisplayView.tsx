import React, { useEffect, useState } from 'react';
import { useWorshipStore } from '@/src/stores/useWorshipStore';
import { formatTimeHMS } from '@/src/lib/utils';

export function StageDisplayCanvas({ standalone = false }: { standalone?: boolean }) {
  const { liveState, stageState } = useWorshipStore();
  const [clock, setClock] = useState(() => new Date().toLocaleTimeString('id-ID', { hour12: false }));

  useEffect(() => {
    const timer = window.setInterval(() => {
      setClock(new Date().toLocaleTimeString('id-ID', { hour12: false }));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const slides = liveState.item?.slides ?? [];
  const currentSlide = slides[liveState.slideIndex] ?? null;
  const nextSlide = slides[liveState.slideIndex + 1] ?? null;

  return (
    <div
      className={`${
        standalone ? 'w-screen h-screen' : 'w-full h-full min-h-[540px] rounded-2xl border border-slate-800'
      } bg-[#06080F] text-slate-100 flex flex-col justify-between p-6 md:p-10 select-none overflow-hidden`}
    >
      {/* Top Bar: Song / Section / Timers */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800/80 pb-5">
        <div className="min-w-0">
          <p className="text-xs font-medium text-cyan-400 tracking-wide">
            {liveState.item ? liveState.item.type.toUpperCase() : 'MENUNGGU TAYANGAN'}
            {currentSlide?.label ? ` · ${currentSlide.label}` : ''}
          </p>
          <h1 className="font-display text-2xl md:text-3xl font-bold text-white truncate mt-0.5">
            {liveState.item?.title || 'Belum Ada Slide Aktif'}
          </h1>
          {currentSlide?.reference && (
            <p className="text-sm text-violet-300 mt-1">
              Referensi Alkitab: {currentSlide.reference} {currentSlide.bibleVersion ? `(${currentSlide.bibleVersion})` : ''}
            </p>
          )}
        </div>

        <div className="flex items-center gap-6 shrink-0">
          {stageState.countdownSeconds > 0 && (
            <div className="text-right">
              <p className="text-xs text-slate-400">{stageState.countdownLabel}</p>
              <p className="font-mono text-3xl md:text-4xl font-bold text-amber-400 tabular-nums">
                {formatTimeHMS(stageState.countdownSeconds)}
              </p>
            </div>
          )}
          <div className="text-right">
            <p className="text-xs text-slate-400">Durasi Ibadah</p>
            <p className="font-mono text-2xl md:text-3xl font-semibold text-cyan-300 tabular-nums">
              {formatTimeHMS(stageState.serviceTimerSeconds)}
            </p>
          </div>
          {stageState.showClock && (
            <div className="text-right">
              <p className="text-xs text-slate-400">Waktu Lokal</p>
              <p className="font-mono text-2xl md:text-3xl font-semibold text-slate-200 tabular-nums">
                {clock}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Main Current Lyrics */}
      <div className="flex-1 flex flex-col justify-center py-6">
        <p className="text-xs font-medium text-slate-400 mb-2">Lirik / Konten Saat Ini</p>
        {liveState.isBlackScreen ? (
          <p className="font-display text-3xl font-bold text-rose-400">LAYAR PROYEKTOR HITAM (BLACK SCREEN)</p>
        ) : liveState.isClearScreen ? (
          <p className="font-display text-3xl font-bold text-amber-400">TEKS PROYEKTOR DIBERSIHKAN (CLEAR SCREEN)</p>
        ) : currentSlide ? (
          <div className="space-y-2">
            <p className="font-display text-3xl md:text-5xl font-bold text-white leading-tight whitespace-pre-line">
              {currentSlide.text}
            </p>
          </div>
        ) : (
          <p className="text-2xl text-slate-500">Operator belum menekan TAKE / SEND TO LIVE.</p>
        )}
      </div>

      {/* Bottom: Next Lyrics + Operator Notes */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 border-t border-slate-800/80 pt-5">
        {stageState.showNextSlide && (
          <div>
            <p className="text-xs font-medium text-slate-400 mb-1.5">
              Slide Berikutnya {nextSlide?.label ? `· ${nextSlide.label}` : ''}
            </p>
            <p className="text-lg md:text-2xl font-medium text-slate-300 whitespace-pre-line line-clamp-3">
              {nextSlide ? nextSlide.text : 'Akhir bagian ini'}
            </p>
          </div>
        )}

        {stageState.showNotes && (
          <div>
            <p className="text-xs font-medium text-slate-400 mb-1.5">Catatan Operator & Tim Pelayanan</p>
            <p className="text-base md:text-lg text-violet-200 whitespace-pre-line">
              {stageState.stageMessage ||
                currentSlide?.operatorNotes ||
                liveState.item?.operatorNotes ||
                'Tidak ada catatan khusus untuk bagian ini.'}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

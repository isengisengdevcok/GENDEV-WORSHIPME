import React from 'react';
import { BookCheck, Cpu, Keyboard, Shield, WifiOff } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/src/components/ui/card';

export function HelpAboutPage() {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Bantuan, Dokumentasi &amp; Tentang GENDEV WORSHIPME
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Desktop Worship Presentation &amp; AI Multimedia Suite — Versi 1.0.0 · Tauri 2 + React + TypeScript + Rust + SQLite
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Keyboard className="h-4 w-4 text-violet-400" /> Pintasan Keyboard Operator
            </CardTitle>
            <CardDescription>Kontrol cepat saat ibadah berlangsung tanpa menyentuh mouse</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            <div className="flex justify-between py-1.5 border-b border-slate-800">
              <span>Slide Live Berikutnya</span>
              <kbd className="font-mono px-2 py-0.5 rounded bg-slate-800">ArrowRight (→)</kbd>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-800">
              <span>Slide Live Sebelumnya</span>
              <kbd className="font-mono px-2 py-0.5 rounded bg-slate-800">ArrowLeft (←)</kbd>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-800">
              <span>Toggle Black Screen (Layar Hitam)</span>
              <kbd className="font-mono px-2 py-0.5 rounded bg-slate-800">B</kbd>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-800">
              <span>Toggle Clear Screen (Sembunyikan Teks)</span>
              <kbd className="font-mono px-2 py-0.5 rounded bg-slate-800">C</kbd>
            </div>
            <div className="flex justify-between py-1.5">
              <span>Toggle Live Lock (Kunci Proyektor)</span>
              <kbd className="font-mono px-2 py-0.5 rounded bg-slate-800">L</kbd>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <WifiOff className="h-4 w-4 text-cyan-400" /> Prinsip Offline-First
            </CardTitle>
            <CardDescription>Internet boleh mati, ibadah harus tetap berjalan</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-xs text-slate-300 leading-relaxed">
            <p>
              Seluruh Presentation Engine, Triple-View (Editor / Preview / Live), Lyrics Library (FTS5), Bible Reader &amp; Search, Offline Indonesian Voice Search, Media Library, Media Player (Fade Out Audio), Worship Planner, Stage Display, dan LAN Remote Controller bekerja 100% tanpa internet.
            </p>
            <p>
              Model suara offline (Vosk / Whisper.cpp) hanya dimuat atas permintaan pengguna agar laptop berspesifikasi ringan (Intel Celeron N4020, RAM 4 GB) tetap responsif.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Cpu className="h-4 w-4 text-blue-400" /> Kompatibilitas Codec &amp; Windows Build
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs text-slate-300 leading-relaxed">
            <p>
              Target Platform: Windows 10 &amp; Windows 11 64-bit melalui Tauri 2 Bundler (NSIS Setup EXE &amp; MSI + Portable).
            </p>
            <p>
              Format media yang didukung langsung: MP4 (H.264/AAC), WebM (VP9/Opus), MOV, MP3, WAV, FLAC. Untuk MKV/HEVC, pastikan WebView2 HEVC Video Extensions terpasang atau konversi ke MP4 H.264.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Shield className="h-4 w-4 text-emerald-400" /> Keamanan &amp; Lisensi Alkitab
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs text-slate-300 leading-relaxed">
            <p>
              Kredensial AI cloud dikelola di sisi server / OS Keyring (tidak pernah disimpan di repository atau browser). Remote Controller memakai kode pairing 6 digit acak dan token sesi ter-hash SHA-256.
            </p>
            <p className="flex items-center gap-1.5 text-cyan-300">
              <BookCheck className="h-4 w-4 shrink-0" />
              Alkitab Terjemahan Baru (TB) lengkap dapat diimpor secara sah lewat menu Alkitab &rarr; Bible Import Wizard (USFM / OSIS / Zefania / JSON / CSV / TXT).
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

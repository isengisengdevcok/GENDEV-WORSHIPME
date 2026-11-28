# GENDEV WORSHIPME

**Aplikasi Presentasi Ibadah Gereja, Manajemen Lirik Cerdas, Alkitab Multi-Versi & Pencarian Suara Offline, serta Studio Multimedia AI untuk Desktop Windows & Web Operator.**

GENDEV WORSHIPME dirancang **offline-first** agar seluruh operasional inti ibadah minggu—mulai dari penayangan lirik dinamis layar lebar, pencarian lirik parsial SQLite FTS5, navigasi Alkitab Indonesia & multi-versi, pencarian ayat berbasis suara offline, pemutaran video/audio pengumuman, Stage Display untuk pemusik/WL, hingga Remote Controller via Wi-Fi LAN—tetap berjalan stabil 100% meskipun gedung gereja tidak memiliki koneksi internet.

---

## Fitur Utama

1. **Triple-View Live Presentation (`Editor | Preview | Live Display`)**
   - Isolasi status mutlak: perubahan di Editor dan Preview **tidak pernah** mengubah tayangan Live di proyektor sampai operator menekan **TAKE / LIVE** (`F5`).
   - **Dynamic Lyrics Display** (default **Single Line**): auto-scaling ukuran huruf terbesar yang muat dalam *safe area*, pemecahan baris berbasis batas kata (*word boundary*), serta mode `double_line`, `paragraph`, dan `progressive`.
   - Kontrol cepat layar: **Black Screen (`B`)**, **Clear Text (`C`)**, **Live Lock**, **Emergency Screen**, dan **Transition Fade/Cut/Slide**.
   - **Crash Recovery**: snapshot playlist & state Live tersimpan otomatis ke SQLite.

2. **Lyrics Library & Smart Search (SQLite FTS5)**
   - Pencarian instan dari penggalan lirik apa pun (misal `"Bagaikan bahtera"` -> langsung menemukan lagu lengkap beserta bait & chorus).
   - **Auto Slide Generator**: otomatis memecah lirik bertanda `[Bait 1]`, `[Chorus]`, `[Bridge]`.
   - Impor teks lagu `.txt`, `.usr`, dan `.cho`.

3. **Bible System & Offline Voice Search**
   - Metadata kanonik lengkap **66 kitab** (PL & PB) dengan korpus awal **Terjemahan Baru (TB)** dan dukungan **multi-versi non-destruktif**.
   - **10-Step Bible Import Wizard**: mendukung format **USFM**, **OSIS XML**, **Zefania XML**, **JSON**, **CSV**, dan **TXT** terstruktur lengkap dengan deteksi duplikat dan peringatan lompatan ayat.
   - **Offline Indonesian Voice Search**: mendukung ucapan referensi (*"Yohanes tiga ayat enam belas"*, *"Mazmur pasal dua puluh tiga"*) maupun tematik (*"Cari ayat tentang kasih"*, *"Ayat tentang Tuhan sebagai gembala"*), plus pengelola model suara lokal (Vosk / Whisper.cpp).

4. **Worship Planner & Media Player**
   - Susun liturgi ibadah (10 bagian standar + template + duplikasi jadwal) dan kirim langsung ke Playlist Presentasi.
   - Media Player dengan antrean putar, seek bar, pengaturan volume, **Fade Out Audio** mulus (tanpa memutus video secara mendadak), serta routing ke proyektor.

5. **Stage Display & LAN Remote Controller**
   - **Stage Display** (`/?view=stage`): lirik saat ini & berikutnya, nama seksi lagu, referensi Alkitab, countdown timer, durasi ibadah, jam real-time, dan catatan operator.
   - **Remote Controller** (`/?view=remote`): kontrol dari ponsel melalui Wi-Fi lokal menggunakan kode pairing 6 digit, QR code, otentikasi token Bearer ter-hash SHA-256, serta pencabutan akses perangkat.

6. **AI Creative Studio & Backup**
   - Integrasi server-side Gemini (`GEMINI_API_KEY`) untuk generasi gambar latar ibadah, variasi desain slide, video loop, dan ringkasan tema ibadah (terpisah tegas dari ayat Alkitab terverifikasi SQLite).
   - Dukungan penyedia AI lokal/LAN (Ollama, Automatic1111, ComfyUI) serta Backup/Restore JSON menyeluruh.

---

## Struktur Proyek

```text
├── src/                  # Aplikasi React + TypeScript + Tailwind CSS + shadcn/ui
│   ├── components/       # Komponen UI & SlideCanvas
│   ├── layouts/          # Shell Operator Desktop
│   ├── pages/            # 12 Halaman Utama + 3 Standalone Views (Projector, Stage, Remote)
│   ├── services/         # REST/WebSocket API client & Tauri IPC bridge
│   ├── stores/           # State management Triple-View terisolasi
│   └── utils/            # Dynamic Lyrics Engine & Bible Import/Voice Engine
├── server/               # Backend Express + WebSocket + Node SQLite (FTS5) + AI proxy
├── src-tauri/            # Backend Desktop Windows Tauri 2 (Rust + SQLite + Security)
├── tests/                # Vitest unit & integration test suite
├── docs/                 # Dokumentasi Arsitektur & Panduan Build Windows
└── .github/workflows/    # GitHub Actions Windows NSIS/MSI Release Pipeline
```

---

## Menjalankan Secara Lokal

### Prasyarat
- **Node.js 22+** (wajib untuk `node:sqlite` bawaan)
- *(Opsional untuk build desktop Windows)* **Rust stable** + **Microsoft Edge WebView2** + **MSVC Build Tools**

### Mode Development (Web + Backend SQLite + WebSocket)
```bash
npm install
cp .env.example .env
npm run dev
```
Aplikasi berjalan di `http://localhost:3000`:
- Operator Console: `http://localhost:3000/`
- Projector Output: `http://localhost:3000/?view=projector`
- Stage Display: `http://localhost:3000/?view=stage`
- Mobile Remote Controller: `http://localhost:3000/?view=remote`

### Pengujian & Validasi
```bash
npm run lint     # TypeScript typecheck
npm test         # Menjalankan unit & integration tests (Vitest)
npm run build    # Build produksi Vite
```

Untuk panduan lengkap kompilasi installer Windows `.exe` (NSIS & MSI), lihat [`docs/BUILD_WINDOWS.md`](docs/BUILD_WINDOWS.md).

---

## Lisensi
Didistribusikan di bawah lisensi MIT. Lihat [`LICENSE`](LICENSE) untuk informasi selengkapnya.

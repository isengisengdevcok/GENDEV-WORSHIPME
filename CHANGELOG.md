# Changelog

## [1.0.0] - 2026-11-28
### Ditambahkan
- **Triple-View Presentation Workspace**: Editor, Preview, dan Live Output terisolasi dengan dukungan `TAKE / LIVE`, Black Screen, Clear Text, Live Lock, Emergency Screen, dan Crash Recovery.
- **Dynamic Lyrics Engine**: Mode default `single_line` dengan auto-scaling font, word-boundary splitting, `double_line`, `paragraph`, `progressive`, safe area, shadow/outline, serta transisi.
- **Lyrics Library & FTS5 Smart Search**: Pencarian parsial lirik instan, Auto Slide Generator, dan impor `.txt`/`.usr`/`.cho`.
- **Multi-Version Bible & 10-Step Import Wizard**: Metadata 66 kitab, korpus awal TB, dukungan USFM, OSIS XML, Zefania XML, JSON, CSV, TXT, bookmark, catatan, perbandingan versi, dan riwayat.
- **Offline Indonesian Voice Search**: Parser angka & referensi suara Bahasa Indonesia, pencarian tematik, serta pengelola model offline (Vosk & Whisper.cpp).
- **Stage Display & LAN Remote Controller**: Tampilan panggung terpisah (`?view=stage`) dengan countdown & service timer, serta remote ponsel (`?view=remote`) berotorisasi pairing 6 digit + QR code + Bearer token SHA-256.
- **Worship Planner, Media Library & Media Player**: Urutan ibadah 10 bagian, perpustakaan media 8 kategori, serta pemutar video/audio dengan Fade Out Audio mulus.
- **AI Creative Studio**: Integrasi Gemini server-side untuk gambar/desain/video latar dan asisten ibadah, serta konfigurasi penyedia AI lokal (Ollama, SD WebUI, ComfyUI).
- **Tauri 2 Windows Desktop Target & CI/CD**: Struktur `src-tauri/` lengkap (Rust backend, capabilities, migrasi SQLite, bundel NSIS/MSI) dan workflow GitHub Actions Windows release.

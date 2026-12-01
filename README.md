# Berkas — Editor PDF Lokal

Editor PDF modern yang berjalan **100% di browser**. File tidak pernah diunggah ke server, jadi pemrosesannya instan, tidak terbatas ukuran server Vercel, dan isi dokumen tetap privat.

Dibangun dengan Next.js (App Router), TypeScript, Tailwind CSS v4, `pdf-lib`, `pdfjs-dist`, dan `lucide-react`. Tampilannya mengikuti gaya Yallet: biru-pink, sudut membulat, dan bersih.

## Fitur

| Kategori | Fitur |
|---|---|
| Viewer | Buka via drag-and-drop/file picker, mode gulir & tunggal, zoom (lebar penuh, halaman penuh, %, Ctrl+scroll), pencarian teks |
| Anotasi | Stabilo, coret, garis bawah (menempel otomatis ke baris teks), pena bebas, kotak, lingkaran, panah, garis, sticky note (disimpan sebagai komentar PDF asli) |
| Edit | Kotak teks (Helvetica/Times/Courier, tebal, miring, ukuran, warna), sisipkan gambar JPG/PNG/WebP, pindah/ubah ukuran/duplikat/urutan lapisan |
| Tanda tangan | Gambar dengan mouse/pen, ketik (font Dancing Script), atau unggah gambar dengan penghapus latar putih. Tanda tangan bisa disimpan di perangkat |
| Halaman | Urutkan dengan drag-and-drop di thumbnail, putar 90°/180°, hapus, sisipkan halaman kosong, gabung (merge) PDF & gambar, pisah/ekstrak (PDF atau ZIP) |
| Kompres & keamanan | 3 level kompresi (Ringan lossless, Sedang 150 DPI, Tinggi 96 DPI), watermark teks (tengah/berulang) |
| Konversi | PDF → PNG/JPG (ZIP, sampai 300 DPI), Gambar → PDF |
| Produktivitas | Undo/redo (100 langkah), pintasan keyboard, peringatan sebelum menutup tab jika ada perubahan belum diekspor |

## Menjalankan di lokal

Butuh **Node.js 20.9 atau lebih baru**.

```bash
npm install      # sekaligus menyalin worker pdf.js ke /public
npm run dev      # buka http://localhost:3000
```

Build produksi:

```bash
npm run build
npm start
```

Pemeriksaan kode: `npm run typecheck` dan `npm run lint`.

## Deploy ke Vercel

**Opsi A, lewat GitHub (disarankan)**
1. Push folder ini ke repositori GitHub baru.
2. Buka [vercel.com/new](https://vercel.com/new), lalu impor repositorinya.
3. Framework akan terdeteksi otomatis sebagai **Next.js**. Biarkan semua pengaturan default, lalu klik **Deploy**.

**Opsi B, lewat CLI**
```bash
npm i -g vercel
vercel          # deploy preview
vercel --prod   # deploy produksi
```

Tidak perlu environment variable apa pun. Script `prebuild` otomatis menyalin `pdf.worker.min.mjs` yang versinya sama dengan library ke `/public`, sehingga worker pdf.js selalu cocok dan tidak error saat build maupun di produksi.

## Pintasan keyboard

| Tombol | Aksi |
|---|---|
| Ctrl+S | Export / unduh PDF |
| Ctrl+O | Buka file |
| Ctrl+Z / Ctrl+Y | Undo / Redo |
| Ctrl+F | Cari teks |
| Ctrl+D | Duplikat objek |
| Delete | Hapus objek terpilih |
| Panah (+Shift) | Geser objek 1pt (10pt) |
| Ctrl + / − / 0 | Zoom in / out / lebar penuh |
| V · H · T · P · N | Pilih · Geser · Teks · Pena · Catatan |

## Struktur proyek

```
app/                    layout, halaman, CSS global (tema Tailwind)
components/
  AppShell.tsx          dynamic import Editor dengan ssr:false
  Editor.tsx            layout utama, shortcut, toast, modal
  Ribbon.tsx            tab & toolbar atas + tombol Export
  ThumbnailSidebar.tsx  panel halaman (drag-and-drop)
  Workspace.tsx         kanvas tengah, zoom, navigasi
  PropertiesPanel.tsx   panel properti kontekstual
  canvas/               PageView (render + interaksi), shape SVG, hook render pdf.js
  modals/               tanda tangan, pisah, kompres, watermark, PDF→gambar
lib/
  pdf/pdfjs.ts          loader pdf.js (lazy, client-only, worker dari /public)
  pdf/export.ts         menyusun PDF final dengan pdf-lib (halaman, rotasi, anotasi, watermark)
  pdf/raster.ts         kompresi & PDF→gambar
  pdf/text.ts           ekstraksi teks untuk pencarian & highlight
  store.ts              state Zustand + undo/redo
  actions.ts            buka/gabung file, export, download
  geometry.ts, fonts.ts helper koordinat & metrik font
types/                  tipe TypeScript
scripts/                copy-pdf-worker.mjs
```

## Catatan teknis

- **Tanpa SSR untuk PDF.** `Editor` dimuat dengan `next/dynamic({ ssr: false })`, dan pdf.js diimpor secara lazy. Karena itu tidak ada error `DOMMatrix`/`canvas` saat build.
- **Edit non-destruktif.** Halaman asli tidak diubah sampai Anda menekan Export. Saat itu semua urutan halaman, rotasi, anotasi, dan watermark ditulis ulang ke PDF baru dengan pdf-lib, dan teks asli tetap bisa dipilih.
- **PDF terenkripsi** (misalnya yang dibatasi untuk diedit) tetap bisa dibuka. Saat diekspor, halamannya dirender menjadi gambar 200 DPI karena pdf-lib tidak bisa menyalin konten terenkripsi.
- **Font teks** memakai 14 font standar PDF (Helvetica, Times, Courier). Huruf Latin, termasuk bahasa Indonesia, didukung penuh. Karakter di luar WinAnsi (misalnya emoji atau aksara non-Latin) akan diganti dengan `?`.
- **Kompresi Sedang/Tinggi** mengubah halaman menjadi gambar JPEG, sehingga teks tidak bisa dipilih lagi. Level Ringan bersifat lossless.

## Mengganti nama aplikasi

Ganti teks `Berkas` di `components/Logo.tsx`, `components/Welcome.tsx`, `app/layout.tsx` (metadata), dan `package.json`.

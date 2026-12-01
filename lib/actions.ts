"use client";

import { PDFDocument } from "pdf-lib";
import type { PageRef, SourceDoc } from "@/types";
import { uid } from "@/lib/geometry";
import { useEditor } from "@/lib/store";
import { openPdf } from "@/lib/pdf/pdfjs";
import { buildPdf, imagesToPdf } from "@/lib/pdf/export";

export const PDF_ACCEPT = "application/pdf,.pdf";
export const IMAGE_ACCEPT = "image/png,image/jpeg,image/webp,image/gif,image/bmp";
export const ANY_ACCEPT = `${PDF_ACCEPT},${IMAGE_ACCEPT}`;

const isPdf = (f: File) => f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf");
const isImage = (f: File) => f.type.startsWith("image/");

/** Buka file picker dan kembalikan file yang dipilih. */
export function pickFiles(accept: string, multiple = true): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = accept;
    input.multiple = multiple;
    input.onchange = () => resolve(Array.from(input.files ?? []));
    input.click();
  });
}

async function openWithPassword(bytes: Uint8Array, name: string) {
  let password: string | undefined;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await openPdf(bytes, password);
    } catch (err) {
      const e = err as { name?: string };
      if (e?.name !== "PasswordException") throw err;
      const input = window.prompt(
        attempt === 0 ? `"${name}" dilindungi kata sandi. Masukkan kata sandi:` : "Kata sandi salah. Coba lagi:",
      );
      if (input === null) throw new Error("Dibatalkan");
      password = input;
    }
  }
  throw new Error("Kata sandi salah");
}

async function isEncrypted(bytes: Uint8Array) {
  try {
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
    return doc.isEncrypted;
  } catch {
    // pdf-lib gagal membaca struktur file: rasterisasi lewat pdf.js sebagai cadangan.
    return true;
  }
}

async function makeSource(bytes: Uint8Array, name: string): Promise<{ source: SourceDoc; pages: PageRef[] }> {
  const pdf = await openWithPassword(bytes, name);
  const source: SourceDoc = {
    id: uid(),
    name,
    bytes,
    pdf,
    pageCount: pdf.numPages,
    encrypted: await isEncrypted(bytes),
  };
  const pages: PageRef[] = [];
  for (let i = 0; i < pdf.numPages; i++) {
    const p = await pdf.getPage(i + 1);
    const vp = p.getViewport({ scale: 1 });
    pages.push({
      id: uid(),
      srcId: source.id,
      srcIndex: i,
      rotation: 0,
      baseRotation: p.rotate,
      width: vp.width,
      height: vp.height,
    });
  }
  return { source, pages };
}

/** Ubah daftar file (PDF/gambar) menjadi sumber + halaman. */
export async function filesToSources(files: File[]) {
  const sources: SourceDoc[] = [];
  const pages: PageRef[] = [];
  const images = files.filter(isImage);
  for (const f of files.filter(isPdf)) {
    const r = await makeSource(new Uint8Array(await f.arrayBuffer()), f.name);
    sources.push(r.source);
    pages.push(...r.pages);
  }
  if (images.length) {
    const bytes = await imagesToPdf(images);
    const r = await makeSource(bytes, images.length === 1 ? images[0].name : "Gambar");
    sources.push(r.source);
    pages.push(...r.pages);
  }
  return { sources, pages };
}

/** Buka file sebagai dokumen baru, atau tambahkan ke dokumen aktif (merge). */
export async function loadFiles(files: File[], mode: "replace" | "append", insertAt?: number) {
  const st = useEditor.getState();
  const valid = files.filter((f) => isPdf(f) || isImage(f));
  if (!valid.length) {
    st.toast("Format tidak didukung. Gunakan PDF, JPG, atau PNG.", "error");
    return;
  }
  if (mode === "replace" && st.dirty && !window.confirm("Perubahan pada dokumen saat ini belum diekspor. Tetap buka file baru?")) return;
  st.set({ busy: valid.length > 1 ? `Memuat ${valid.length} file…` : "Membuka dokumen…" });
  try {
    const { sources, pages } = await filesToSources(valid);
    if (!pages.length) throw new Error("Tidak ada halaman");
    if (mode === "replace" || !st.pages.length) {
      const first = valid[0].name.replace(/\.[^.]+$/, "");
      useEditor.getState().setDocument(valid.length > 1 ? `${first} (gabungan)` : first, sources, pages);
      if (valid.length > 1) st.toast(`${valid.length} file digabung menjadi ${pages.length} halaman`, "success");
    } else {
      useEditor.getState().appendDocument(sources, pages, insertAt);
      st.toast(`${pages.length} halaman ditambahkan`, "success");
    }
    if (sources.some((s) => s.encrypted)) {
      st.toast("PDF terenkripsi terdeteksi: halamannya akan diekspor sebagai gambar resolusi tinggi.", "info");
    }
  } catch (err) {
    const msg = (err as Error)?.message;
    if (msg !== "Dibatalkan") st.toast(`Gagal membuka file: ${msg ?? "error"}`, "error");
  } finally {
    useEditor.getState().set({ busy: null });
  }
}

export function downloadBlob(data: Blob | Uint8Array, filename: string, mime = "application/pdf") {
  const blob = data instanceof Blob ? data : new Blob([data as BlobPart], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export const baseName = () => (useEditor.getState().docName ?? "dokumen").replace(/[\\/:*?"<>|]+/g, "_");

/** Bangun PDF final (dengan semua edit) dari state saat ini. */
export function buildCurrent(pageIds?: string[]) {
  const s = useEditor.getState();
  return buildPdf({ sources: s.sources, pages: s.pages, annotations: s.annotations, watermark: s.watermark }, pageIds);
}

export async function exportPdf() {
  const st = useEditor.getState();
  if (!st.pages.length) return;
  st.set({ busy: "Menyiapkan PDF…", editingId: null });
  try {
    const bytes = await buildCurrent();
    downloadBlob(bytes, `${baseName()}.pdf`);
    useEditor.getState().markSaved();
    st.toast("PDF berhasil diekspor", "success");
  } catch (err) {
    st.toast(`Ekspor gagal: ${(err as Error).message}`, "error");
  } finally {
    useEditor.getState().set({ busy: null });
  }
}

/** Baca gambar sebagai dataURL PNG/JPEG (format lain dikonversi ke PNG). */
export async function readImage(file: File): Promise<{ dataUrl: string; w: number; h: number }> {
  const bmp = await createImageBitmap(file);
  const { width, height } = bmp;
  let dataUrl: string;
  if (file.type === "image/png" || file.type === "image/jpeg") {
    dataUrl = await new Promise<string>((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(r.result as string);
      r.onerror = () => rej(r.error);
      r.readAsDataURL(file);
    });
  } else {
    const c = document.createElement("canvas");
    c.width = width;
    c.height = height;
    c.getContext("2d")!.drawImage(bmp, 0, 0);
    dataUrl = c.toDataURL("image/png");
  }
  bmp.close();
  return { dataUrl, w: width, h: height };
}

/** Pilih gambar lalu siapkan untuk ditempatkan di halaman. */
export async function startImagePlacement() {
  const [file] = await pickFiles(IMAGE_ACCEPT, false);
  if (!file) return;
  try {
    const img = await readImage(file);
    useEditor.getState().set({ pendingImage: img, tool: "image", selectedId: null });
    useEditor.getState().toast("Klik di halaman untuk menempatkan gambar", "info");
  } catch {
    useEditor.getState().toast("Gambar tidak bisa dibaca", "error");
  }
}

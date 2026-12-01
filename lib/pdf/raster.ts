import JSZip from "jszip";
import { PDFDocument } from "pdf-lib";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { openPdf } from "./pdfjs";

export type CompressLevel = "low" | "medium" | "high";

export const COMPRESS_PRESETS: Record<CompressLevel, { label: string; desc: string; dpi: number; quality: number }> = {
  low: { label: "Ringan", desc: "Tanpa kehilangan kualitas. Teks tetap bisa dipilih, pengurangan ukuran kecil.", dpi: 0, quality: 1 },
  medium: { label: "Sedang", desc: "150 DPI, JPEG 72%. Seimbang antara ukuran dan ketajaman.", dpi: 150, quality: 0.72 },
  high: { label: "Tinggi", desc: "96 DPI, JPEG 55%. File paling kecil, cocok untuk dikirim via chat.", dpi: 96, quality: 0.55 },
};

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("Render gagal"))), type, quality));
}

async function renderPageToCanvas(pdf: PDFDocumentProxy, index: number, scale: number, background = "#ffffff") {
  const page = await pdf.getPage(index + 1);
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(viewport.width));
  canvas.height = Math.max(1, Math.round(viewport.height));
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport }).promise;
  const base = page.getViewport({ scale: 1 });
  page.cleanup();
  return { canvas, width: base.width, height: base.height };
}

/** Kompresi PDF sepenuhnya di browser. */
export async function compressPdf(
  bytes: Uint8Array,
  level: CompressLevel,
  onProgress?: (done: number, total: number) => void,
): Promise<Uint8Array> {
  const preset = COMPRESS_PRESETS[level];
  if (level === "low") {
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
    return doc.save({ useObjectStreams: true });
  }
  const pdf = await openPdf(bytes);
  const out = await PDFDocument.create();
  out.setProducer("Berkas — editor PDF lokal");
  try {
    for (let i = 0; i < pdf.numPages; i++) {
      const { canvas, width, height } = await renderPageToCanvas(pdf, i, preset.dpi / 72);
      const blob = await canvasToBlob(canvas, "image/jpeg", preset.quality);
      const img = await out.embedJpg(new Uint8Array(await blob.arrayBuffer()));
      const page = out.addPage([width, height]);
      page.drawImage(img, { x: 0, y: 0, width, height });
      canvas.width = canvas.height = 0;
      onProgress?.(i + 1, pdf.numPages);
    }
  } finally {
    await pdf.destroy();
  }
  return out.save({ useObjectStreams: true });
}

/** Ubah halaman PDF menjadi gambar lalu bungkus ke ZIP. */
export async function pdfToImagesZip(
  bytes: Uint8Array,
  opts: { format: "png" | "jpg"; scale: number; baseName: string },
  onProgress?: (done: number, total: number) => void,
): Promise<Blob> {
  const pdf = await openPdf(bytes);
  const zip = new JSZip();
  const pad = String(pdf.numPages).length;
  try {
    for (let i = 0; i < pdf.numPages; i++) {
      const { canvas } = await renderPageToCanvas(pdf, i, opts.scale);
      const mime = opts.format === "png" ? "image/png" : "image/jpeg";
      const blob = await canvasToBlob(canvas, mime, 0.92);
      zip.file(`${opts.baseName}-hal-${String(i + 1).padStart(pad, "0")}.${opts.format}`, blob);
      canvas.width = canvas.height = 0;
      onProgress?.(i + 1, pdf.numPages);
    }
  } finally {
    await pdf.destroy();
  }
  return zip.generateAsync({ type: "blob" });
}

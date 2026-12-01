import {
  BlendMode,
  LineCapStyle,
  PDFDocument,
  PDFFont,
  PDFHexString,
  PDFImage,
  PDFPage,
  PDFString,
  StandardFonts,
  degrees,
  rgb,
} from "pdf-lib";
import type { Annotation, FontFamily, PageRef, SourceDoc, Watermark } from "@/types";
import { BASELINE_RATIO, LINE_HEIGHT } from "@/lib/fonts";

export interface BuildInput {
  sources: Record<string, SourceDoc>;
  pages: PageRef[];
  annotations: Annotation[];
  watermark: Watermark | null;
}

type Pt = { x: number; y: number };
interface Box { x: number; y: number; w: number; h: number }

export function hexToRgb(hex: string) {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h.padEnd(6, "0");
  const n = parseInt(full.slice(0, 6), 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

/** Base space (kiri-atas, rotasi bawaan) -> user space PDF. */
function makeMapper(box: Box, r0: number) {
  return (x: number, y: number): Pt => {
    switch (r0) {
      case 90:
        return { x: box.x + y, y: box.y + x };
      case 180:
        return { x: box.x + box.w - x, y: box.y + y };
      case 270:
        return { x: box.x + box.w - y, y: box.y + box.h - x };
      default:
        return { x: box.x + x, y: box.y + box.h - y };
    }
  };
}

const KAPPA = 0.5522847498;

/** Path builder dalam base space yang langsung diproyeksikan ke user space untuk drawSvgPath. */
class PathBuilder {
  private d: string[] = [];
  constructor(private map: (x: number, y: number) => Pt) {}
  private p(x: number, y: number) {
    const u = this.map(x, y);
    return `${u.x.toFixed(3)} ${(-u.y).toFixed(3)}`;
  }
  M(x: number, y: number) { this.d.push(`M ${this.p(x, y)}`); return this; }
  L(x: number, y: number) { this.d.push(`L ${this.p(x, y)}`); return this; }
  C(x1: number, y1: number, x2: number, y2: number, x: number, y: number) {
    this.d.push(`C ${this.p(x1, y1)} ${this.p(x2, y2)} ${this.p(x, y)}`); return this;
  }
  Z() { this.d.push("Z"); return this; }
  rect(x: number, y: number, w: number, h: number) {
    return this.M(x, y).L(x + w, y).L(x + w, y + h).L(x, y + h).Z();
  }
  ellipse(x: number, y: number, w: number, h: number) {
    const rx = w / 2, ry = h / 2, cx = x + rx, cy = y + ry, ox = rx * KAPPA, oy = ry * KAPPA;
    return this.M(cx - rx, cy)
      .C(cx - rx, cy - oy, cx - ox, cy - ry, cx, cy - ry)
      .C(cx + ox, cy - ry, cx + rx, cy - oy, cx + rx, cy)
      .C(cx + rx, cy + oy, cx + ox, cy + ry, cx, cy + ry)
      .C(cx - ox, cy + ry, cx - rx, cy + oy, cx - rx, cy)
      .Z();
  }
  toString() { return this.d.join(" "); }
}

const FONT_MAP: Record<FontFamily, [StandardFonts, StandardFonts, StandardFonts, StandardFonts]> = {
  sans: [StandardFonts.Helvetica, StandardFonts.HelveticaBold, StandardFonts.HelveticaOblique, StandardFonts.HelveticaBoldOblique],
  serif: [StandardFonts.TimesRoman, StandardFonts.TimesRomanBold, StandardFonts.TimesRomanItalic, StandardFonts.TimesRomanBoldItalic],
  mono: [StandardFonts.Courier, StandardFonts.CourierBold, StandardFonts.CourierOblique, StandardFonts.CourierBoldOblique],
};

/** Hilangkan karakter yang tidak bisa dienkode font standar (WinAnsi). */
function sanitize(text: string, font: PDFFont) {
  let out = "";
  for (const ch of text) {
    try {
      font.encodeText(ch);
      out += ch;
    } catch {
      out += "?";
    }
  }
  return out;
}

function dataUrlToBytes(dataUrl: string) {
  const base64 = dataUrl.split(",")[1] ?? "";
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

/** Posisi pusat watermark (dipakai juga oleh pratinjau). */
export function watermarkCenters(w: number, h: number, wm: Watermark, textWidth: number): Pt[] {
  if (wm.mode === "center") return [{ x: w / 2, y: h / 2 }];
  const stepX = textWidth + wm.fontSize * 2.5;
  const stepY = wm.fontSize * 4.5;
  const pts: Pt[] = [];
  let row = 0;
  for (let y = -h * 0.25; y < h * 1.25; y += stepY, row++) {
    for (let x = -w * 0.25 + (row % 2 ? stepX / 2 : 0); x < w * 1.25; x += stepX) pts.push({ x, y });
  }
  return pts;
}

export async function buildPdf(input: BuildInput, pageIds?: string[]): Promise<Uint8Array> {
  const out = await PDFDocument.create();
  out.setProducer("Berkas — editor PDF lokal");
  out.setCreator("Berkas");

  const wanted = pageIds ? pageIds.map((id) => input.pages.find((p) => p.id === id)!).filter(Boolean) : input.pages;
  if (!wanted.length) throw new Error("Tidak ada halaman untuk diekspor");

  // 1. Salin halaman per sumber sekaligus supaya resource (font, gambar) tidak terduplikasi.
  const srcDocs = new Map<string, PDFDocument>();
  const copied = new Map<string, PDFPage>(); // pageRef.id -> halaman tersalin
  const bySource = new Map<string, PageRef[]>();
  for (const p of wanted) {
    if (p.srcId === "blank") continue;
    if (!bySource.has(p.srcId)) bySource.set(p.srcId, []);
    bySource.get(p.srcId)!.push(p);
  }
  const rasterized = new Map<string, { bytes: Uint8Array; w: number; h: number }>();
  for (const [srcId, refs] of bySource) {
    const src = input.sources[srcId];
    if (!src) continue;
    if (src.encrypted) {
      for (const r of refs) rasterized.set(r.id, await rasterizeSourcePage(src, r));
      continue;
    }
    let doc = srcDocs.get(srcId);
    if (!doc) {
      doc = await PDFDocument.load(src.bytes, { ignoreEncryption: true, updateMetadata: false });
      srcDocs.set(srcId, doc);
    }
    const pages = await out.copyPages(doc, refs.map((r) => r.srcIndex));
    refs.forEach((r, i) => copied.set(r.id, pages[i]));
  }

  // 2. Cache font & gambar.
  const fontCache = new Map<string, PDFFont>();
  const getFont = async (name: StandardFonts) => {
    if (!fontCache.has(name)) fontCache.set(name, await out.embedFont(name));
    return fontCache.get(name)!;
  };
  const imageCache = new Map<string, PDFImage>();
  const getImage = async (dataUrl: string) => {
    if (!imageCache.has(dataUrl)) {
      const bytes = dataUrlToBytes(dataUrl);
      const isPng = dataUrl.startsWith("data:image/png");
      imageCache.set(dataUrl, isPng ? await out.embedPng(bytes) : await out.embedJpg(bytes));
    }
    return imageCache.get(dataUrl)!;
  };

  const annsByPage = new Map<string, Annotation[]>();
  for (const a of input.annotations) {
    if (!annsByPage.has(a.pageId)) annsByPage.set(a.pageId, []);
    annsByPage.get(a.pageId)!.push(a);
  }

  // 3. Susun halaman sesuai urutan, terapkan rotasi, anotasi, watermark.
  for (const ref of wanted) {
    let page: PDFPage;
    if (ref.srcId === "blank") {
      page = out.addPage([ref.width, ref.height]);
    } else if (rasterized.has(ref.id)) {
      const r = rasterized.get(ref.id)!;
      page = out.addPage([ref.width, ref.height]);
      const img = await out.embedJpg(r.bytes);
      page.drawImage(img, { x: 0, y: 0, width: ref.width, height: ref.height });
    } else {
      const c = copied.get(ref.id);
      if (!c) continue;
      page = out.addPage(c);
    }
    const r0 = ((page.getRotation().angle % 360) + 360) % 360;
    const crop = page.getCropBox();
    const map = makeMapper({ x: crop.x, y: crop.y, w: crop.width, h: crop.height }, r0);
    page.setRotation(degrees((r0 + ref.rotation) % 360));

    for (const a of annsByPage.get(ref.id) ?? []) {
      await drawAnnotation(out, page, a, map, r0, getFont, getImage);
    }

    if (input.watermark && input.watermark.text.trim()) {
      const wm = input.watermark;
      const font = await getFont(StandardFonts.HelveticaBold);
      const text = sanitize(wm.text, font);
      const tw = font.widthOfTextAtSize(text, wm.fontSize);
      const capH = font.heightAtSize(wm.fontSize, { descender: false });
      const th = (wm.rotation * Math.PI) / 180;
      const u = { x: Math.cos(th), y: -Math.sin(th) };
      const up = { x: -Math.sin(th), y: -Math.cos(th) };
      for (const c of watermarkCenters(ref.width, ref.height, wm, tw)) {
        const sx = c.x - (tw / 2) * u.x - (capH / 2) * up.x;
        const sy = c.y - (tw / 2) * u.y - (capH / 2) * up.y;
        const p = map(sx, sy);
        page.drawText(text, {
          x: p.x, y: p.y, size: wm.fontSize, font,
          color: hexToRgb(wm.color), opacity: wm.opacity,
          rotate: degrees(r0 + wm.rotation),
        });
      }
    }
  }

  return out.save({ useObjectStreams: true });
}

/** Render satu halaman sumber (via pdf.js) menjadi JPEG resolusi tinggi. */
async function rasterizeSourcePage(src: SourceDoc, ref: PageRef) {
  const page = await src.pdf.getPage(ref.srcIndex + 1);
  const viewport = page.getViewport({ scale: 200 / 72 });
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport }).promise;
  const blob: Blob = await new Promise((res, rej) =>
    canvas.toBlob((b) => (b ? res(b) : rej(new Error("Render gagal"))), "image/jpeg", 0.9),
  );
  canvas.width = canvas.height = 0;
  return { bytes: new Uint8Array(await blob.arrayBuffer()), w: viewport.width, h: viewport.height };
}

async function drawAnnotation(
  doc: PDFDocument,
  page: PDFPage,
  a: Annotation,
  map: (x: number, y: number) => Pt,
  r0: number,
  getFont: (n: StandardFonts) => Promise<PDFFont>,
  getImage: (d: string) => Promise<PDFImage>,
) {
  const path = () => new PathBuilder(map);
  const strokeOpts = (color: string, width: number, opacity: number) => ({
    x: 0, y: 0,
    borderColor: hexToRgb(color), borderWidth: width, borderOpacity: opacity,
    borderLineCap: LineCapStyle.Round,
  });

  switch (a.type) {
    case "text": {
      const variants = FONT_MAP[a.font];
      const font = await getFont(variants[(a.bold ? 1 : 0) + (a.italic ? 2 : 0)]);
      const lines = a.text.split("\n");
      lines.forEach((line, i) => {
        if (!line) return;
        const by = a.y + i * a.fontSize * LINE_HEIGHT + a.fontSize * BASELINE_RATIO[a.font];
        const p = map(a.x, by);
        page.drawText(sanitize(line, font), {
          x: p.x, y: p.y, size: a.fontSize, font,
          color: hexToRgb(a.color), opacity: a.opacity, rotate: degrees(r0),
        });
      });
      break;
    }
    case "image": {
      const img = await getImage(a.dataUrl);
      const p = map(a.x, a.y + a.h);
      page.drawImage(img, { x: p.x, y: p.y, width: a.w, height: a.h, rotate: degrees(r0), opacity: a.opacity });
      break;
    }
    case "rect":
    case "ellipse": {
      const b = path();
      if (a.type === "rect") b.rect(a.x, a.y, a.w, a.h);
      else b.ellipse(a.x, a.y, a.w, a.h);
      page.drawSvgPath(b.toString(), {
        x: 0, y: 0,
        ...(a.fill ? { color: hexToRgb(a.fill), opacity: a.opacity } : {}),
        ...(a.strokeWidth > 0
          ? { borderColor: hexToRgb(a.stroke), borderWidth: a.strokeWidth, borderOpacity: a.opacity }
          : {}),
      });
      break;
    }
    case "line":
    case "arrow": {
      const { x1, y1, x2, y2 } = a;
      const ang = Math.atan2(y2 - y1, x2 - x1);
      const head = Math.max(8, a.strokeWidth * 4);
      const ex = a.type === "arrow" ? x2 - Math.cos(ang) * head * 0.6 : x2;
      const ey = a.type === "arrow" ? y2 - Math.sin(ang) * head * 0.6 : y2;
      page.drawSvgPath(path().M(x1, y1).L(ex, ey).toString(), strokeOpts(a.stroke, a.strokeWidth, a.opacity));
      if (a.type === "arrow") {
        const p1 = [x2 - head * Math.cos(ang - Math.PI / 7), y2 - head * Math.sin(ang - Math.PI / 7)];
        const p2 = [x2 - head * Math.cos(ang + Math.PI / 7), y2 - head * Math.sin(ang + Math.PI / 7)];
        page.drawSvgPath(path().M(x2, y2).L(p1[0], p1[1]).L(p2[0], p2[1]).Z().toString(), {
          x: 0, y: 0, color: hexToRgb(a.stroke), opacity: a.opacity,
        });
      }
      break;
    }
    case "ink": {
      if (a.points.length < 2) break;
      const b = path().M(a.points[0][0], a.points[0][1]);
      for (let i = 1; i < a.points.length; i++) b.L(a.points[i][0], a.points[i][1]);
      page.drawSvgPath(b.toString(), strokeOpts(a.stroke, a.strokeWidth, a.opacity));
      break;
    }
    case "highlight": {
      for (const r of a.rects) {
        page.drawSvgPath(path().rect(r.x, r.y, r.w, r.h).toString(), {
          x: 0, y: 0, color: hexToRgb(a.color), opacity: a.opacity, blendMode: BlendMode.Multiply,
        });
      }
      break;
    }
    case "strikeout":
    case "underline": {
      for (const r of a.rects) {
        const t = Math.max(1, r.h * 0.07);
        const y = a.type === "strikeout" ? r.y + r.h * 0.55 : r.y + r.h - t / 2;
        page.drawSvgPath(path().M(r.x, y).L(r.x + r.w, y).toString(), {
          x: 0, y: 0, borderColor: hexToRgb(a.color), borderWidth: t, borderOpacity: a.opacity,
        });
      }
      break;
    }
    case "note": {
      const p1 = map(a.x, a.y);
      const p2 = map(a.x + 24, a.y + 24);
      const c = hexToRgb(a.color);
      const annot = doc.context.obj({
        Type: "Annot",
        Subtype: "Text",
        Rect: [Math.min(p1.x, p2.x), Math.min(p1.y, p2.y), Math.max(p1.x, p2.x), Math.max(p1.y, p2.y)],
        Contents: PDFHexString.fromText(a.text),
        T: PDFHexString.fromText("Berkas"),
        M: PDFString.fromDate(new Date()),
        Name: "Comment",
        C: [c.red, c.green, c.blue],
        F: 4,
        Open: false,
      });
      page.node.addAnnot(doc.context.register(annot));
      break;
    }
  }
}

/** Gabungkan gambar (JPG/PNG/WebP) menjadi PDF: satu gambar per halaman, ukuran mengikuti gambar. */
export async function imagesToPdf(files: File[]): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setProducer("Berkas — editor PDF lokal");
  for (const f of files) {
    let bytes: Uint8Array = new Uint8Array(await f.arrayBuffer());
    let kind: "png" | "jpg" = f.type === "image/png" ? "png" : "jpg";
    if (f.type !== "image/png" && f.type !== "image/jpeg") {
      // Format lain (webp, gif, bmp) dikonversi ke PNG via canvas.
      const png = await convertToPng(f);
      bytes = png;
      kind = "png";
    }
    const img = kind === "png" ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
    // 1 px gambar = 0,75 pt (96 dpi), dibatasi agar tidak melebihi ~A3.
    let w = img.width * 0.75, h = img.height * 0.75;
    const max = 1190;
    if (Math.max(w, h) > max) { const s = max / Math.max(w, h); w *= s; h *= s; }
    const page = doc.addPage([w, h]);
    page.drawImage(img, { x: 0, y: 0, width: w, height: h });
  }
  return doc.save({ useObjectStreams: true });
}

async function convertToPng(f: File): Promise<Uint8Array> {
  const bmp = await createImageBitmap(f);
  const canvas = document.createElement("canvas");
  canvas.width = bmp.width;
  canvas.height = bmp.height;
  canvas.getContext("2d")!.drawImage(bmp, 0, 0);
  const blob: Blob = await new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("Konversi gagal"))), "image/png"));
  return new Uint8Array(await blob.arrayBuffer());
}

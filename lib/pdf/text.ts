import type { TextItem } from "pdfjs-dist/types/src/display/api";
import type { PageRef, Rect, SearchHit, SourceDoc, TextItemBox } from "@/types";
import { getPdfjs } from "./pdfjs";
import { rectsIntersect } from "@/lib/geometry";

const cache = new Map<string, Promise<TextItemBox[]>>();

/** Ambil kotak teks halaman (base space) dari pdf.js, dengan cache per sumber+halaman. */
export function getTextBoxes(page: PageRef, sources: Record<string, SourceDoc>): Promise<TextItemBox[]> {
  if (page.srcId === "blank") return Promise.resolve([]);
  const key = `${page.srcId}:${page.srcIndex}`;
  if (!cache.has(key)) {
    cache.set(
      key,
      (async () => {
        const src = sources[page.srcId];
        if (!src) return [];
        const lib = await getPdfjs();
        const p = await src.pdf.getPage(page.srcIndex + 1);
        const viewport = p.getViewport({ scale: 1 });
        const content = await p.getTextContent();
        const boxes: TextItemBox[] = [];
        for (const raw of content.items) {
          const item = raw as TextItem;
          if (!("str" in item) || !item.str.trim()) continue;
          const tx = lib.Util.transform(viewport.transform, item.transform);
          const fontH = Math.hypot(tx[2], tx[3]);
          if (!fontH) continue;
          const width = item.width * viewport.scale;
          boxes.push({ str: item.str, x: tx[4], y: tx[5] - fontH * 0.82, w: width, h: fontH * 1.04 });
        }
        return boxes;
      })().catch(() => []),
    );
  }
  return cache.get(key)!;
}

export function clearTextCache() {
  cache.clear();
}

/** Kotak markup (highlight/coret/garis bawah) dari area seret: snap ke baris teks. */
export function markupRectsFromDrag(boxes: TextItemBox[], drag: Rect): Rect[] {
  const hits: Rect[] = [];
  for (const b of boxes) {
    if (!rectsIntersect(b, drag)) continue;
    const overlapY = Math.min(b.y + b.h, drag.y + drag.h) - Math.max(b.y, drag.y);
    if (overlapY < Math.min(b.h, drag.h) * 0.35 && drag.h > 4) continue;
    // Seret tipis (satu baris): potong horizontal sesuai seretan, per karakter.
    const charW = b.w / Math.max(1, b.str.length);
    let x1 = Math.max(b.x, drag.x);
    let x2 = Math.min(b.x + b.w, drag.x + drag.w);
    x1 = b.x + Math.floor((x1 - b.x) / charW) * charW;
    x2 = b.x + Math.ceil((x2 - b.x) / charW) * charW;
    if (x2 - x1 < 1) continue;
    hits.push({ x: x1, y: b.y, w: x2 - x1, h: b.h });
  }
  // Gabungkan kotak bersebelahan di baris yang sama.
  hits.sort((a, b) => a.y - b.y || a.x - b.x);
  const merged: Rect[] = [];
  for (const r of hits) {
    const last = merged[merged.length - 1];
    if (last && Math.abs(last.y - r.y) < r.h * 0.5 && r.x <= last.x + last.w + r.h * 0.6) {
      const right = Math.max(last.x + last.w, r.x + r.w);
      const top = Math.min(last.y, r.y);
      const bottom = Math.max(last.y + last.h, r.y + r.h);
      last.x = Math.min(last.x, r.x);
      last.w = right - last.x;
      last.y = top;
      last.h = bottom - top;
    } else merged.push({ ...r });
  }
  return merged;
}

/** Cari teks di semua halaman. */
export async function searchDocument(
  query: string,
  pages: PageRef[],
  sources: Record<string, SourceDoc>,
): Promise<SearchHit[]> {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const hits: SearchHit[] = [];
  for (const page of pages) {
    const boxes = await getTextBoxes(page, sources);
    for (const b of boxes) {
      const s = b.str.toLowerCase();
      let idx = s.indexOf(q);
      const charW = b.w / Math.max(1, b.str.length);
      while (idx !== -1) {
        hits.push({ pageId: page.id, rect: { x: b.x + idx * charW, y: b.y, w: q.length * charW, h: b.h } });
        idx = s.indexOf(q, idx + q.length);
      }
    }
  }
  return hits;
}

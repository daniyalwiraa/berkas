import type { Annotation, PageRef, Rect } from "@/types";

export const uid = () =>
  (typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36));

/** Ukuran halaman di layar (setelah rotasi tambahan pengguna). */
export function displaySize(p: PageRef) {
  const swap = p.rotation % 180 !== 0;
  return { w: swap ? p.height : p.width, h: swap ? p.width : p.height };
}

/** CSS transform untuk overlay base-space -> tampilan berotasi. */
export function rotationTransform(p: PageRef) {
  const { width: w, height: h } = p;
  switch (p.rotation) {
    case 90:
      return `translate(${h}px,0px) rotate(90deg)`;
    case 180:
      return `translate(${w}px,${h}px) rotate(180deg)`;
    case 270:
      return `translate(0px,${w}px) rotate(270deg)`;
    default:
      return "";
  }
}

/** Konversi titik tampilan (tanpa zoom) -> base space. */
export function displayToBase(p: PageRef, dx: number, dy: number): [number, number] {
  const { width: w, height: h } = p;
  switch (p.rotation) {
    case 90:
      return [dy, h - dx];
    case 180:
      return [w - dx, h - dy];
    case 270:
      return [w - dy, dx];
    default:
      return [dx, dy];
  }
}

export function normRect(x1: number, y1: number, x2: number, y2: number): Rect {
  return { x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1), h: Math.abs(y2 - y1) };
}

export function rectsIntersect(a: Rect, b: Rect) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function getBounds(a: Annotation): Rect {
  switch (a.type) {
    case "text":
    case "image":
    case "rect":
    case "ellipse":
      return { x: a.x, y: a.y, w: a.w, h: a.h };
    case "note":
      return { x: a.x, y: a.y, w: 24, h: 24 };
    case "line":
    case "arrow": {
      const r = normRect(a.x1, a.y1, a.x2, a.y2);
      const pad = Math.max(4, a.strokeWidth);
      return { x: r.x - pad, y: r.y - pad, w: r.w + pad * 2, h: r.h + pad * 2 };
    }
    case "ink": {
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const [x, y] of a.points) {
        minX = Math.min(minX, x); minY = Math.min(minY, y);
        maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
      }
      const pad = a.strokeWidth / 2 + 2;
      return { x: minX - pad, y: minY - pad, w: maxX - minX + pad * 2, h: maxY - minY + pad * 2 };
    }
    case "highlight":
    case "strikeout":
    case "underline": {
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const r of a.rects) {
        minX = Math.min(minX, r.x); minY = Math.min(minY, r.y);
        maxX = Math.max(maxX, r.x + r.w); maxY = Math.max(maxY, r.y + r.h);
      }
      return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
    }
  }
}

/** Pindahkan / skalakan anotasi dari kotak `from` ke kotak `to`. */
export function transformAnn<T extends Annotation>(a: T, from: Rect, to: Rect): T {
  const sx = from.w ? to.w / from.w : 1;
  const sy = from.h ? to.h / from.h : 1;
  const mx = (x: number) => to.x + (x - from.x) * sx;
  const my = (y: number) => to.y + (y - from.y) * sy;
  switch (a.type) {
    case "text": {
      const ratio = Math.max(0.1, sy);
      return { ...a, x: to.x, y: to.y, w: a.w * ratio, h: a.h * ratio, fontSize: Math.max(4, a.fontSize * ratio) };
    }
    case "image":
    case "rect":
    case "ellipse":
      return { ...a, x: to.x, y: to.y, w: Math.max(4, to.w), h: Math.max(4, to.h) };
    case "note":
      return { ...a, x: to.x, y: to.y };
    case "line":
    case "arrow":
      return { ...a, x1: mx(a.x1), y1: my(a.y1), x2: mx(a.x2), y2: my(a.y2) };
    case "ink":
      return { ...a, points: a.points.map(([x, y]) => [mx(x), my(y)] as [number, number]) };
    default:
      return {
        ...a,
        rects: (a as Extract<Annotation, { rects: Rect[] }>).rects.map((r) => ({
          x: mx(r.x), y: my(r.y), w: r.w * sx, h: r.h * sy,
        })),
      } as T;
  }
}

export const isResizable = (a: Annotation) => a.type !== "note" && a.type !== "highlight" && a.type !== "strikeout" && a.type !== "underline";

/** Parse rentang halaman, mis. "1-3, 5, 8-" (1-based) -> array grup index 0-based. */
export function parseRanges(input: string, total: number): number[][] | null {
  const parts = input.split(/[,;]+/).map((s) => s.trim()).filter(Boolean);
  if (!parts.length) return null;
  const groups: number[][] = [];
  for (const part of parts) {
    const m = part.match(/^(\d*)\s*-\s*(\d*)$/);
    let a: number, b: number;
    if (m) {
      a = m[1] ? parseInt(m[1], 10) : 1;
      b = m[2] ? parseInt(m[2], 10) : total;
    } else if (/^\d+$/.test(part)) {
      a = b = parseInt(part, 10);
    } else return null;
    if (a < 1 || b < 1 || a > total || b > total) return null;
    const g: number[] = [];
    if (a <= b) for (let i = a; i <= b; i++) g.push(i - 1);
    else for (let i = a; i >= b; i--) g.push(i - 1);
    groups.push(g);
  }
  return groups;
}

export function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(2)} MB`;
}

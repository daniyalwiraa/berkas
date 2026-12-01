import type { FontFamily } from "@/types";

export const LINE_HEIGHT = 1.2;

/** Font CSS yang metriknya kompatibel dengan 14 font standar PDF. */
export const CSS_FONT: Record<FontFamily, string> = {
  sans: 'Arial, Helvetica, "Liberation Sans", sans-serif',
  serif: '"Times New Roman", Times, "Liberation Serif", serif',
  mono: '"Courier New", Courier, "Liberation Mono", monospace',
};

export const FONT_LABEL: Record<FontFamily, string> = {
  sans: "Helvetica (Sans)",
  serif: "Times (Serif)",
  mono: "Courier (Mono)",
};

/** Posisi baseline baris pertama (rasio fontSize) pada line-height 1.2. */
export const BASELINE_RATIO: Record<FontFamily, number> = {
  sans: 0.9465,
  serif: 0.9375,
  mono: 0.8665,
};

let measureCtx: CanvasRenderingContext2D | null = null;

export function measureText(text: string, fontSize: number, font: FontFamily, bold: boolean, italic: boolean) {
  if (typeof document === "undefined") return { w: 100, h: fontSize * LINE_HEIGHT };
  if (!measureCtx) measureCtx = document.createElement("canvas").getContext("2d");
  const ctx = measureCtx!;
  ctx.font = `${italic ? "italic " : ""}${bold ? "bold " : ""}${fontSize}px ${CSS_FONT[font]}`;
  const lines = text.split("\n");
  const w = Math.max(...lines.map((l) => ctx.measureText(l || " ").width));
  return { w: Math.ceil(w + 4), h: lines.length * fontSize * LINE_HEIGHT };
}

export const SIGNATURE_FONT = '"Dancing Script", "Brush Script MT", cursive';

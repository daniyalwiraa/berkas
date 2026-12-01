import type { PDFDocumentProxy } from "pdfjs-dist";

/** Semua koordinat anotasi memakai "base space": satuan point PDF, origin kiri-atas,
 *  sesuai tampilan halaman dengan rotasi bawaan file (sebelum rotasi tambahan dari pengguna). */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type Tool =
  | "select"
  | "hand"
  | "highlight"
  | "strikeout"
  | "underline"
  | "ink"
  | "rect"
  | "ellipse"
  | "arrow"
  | "line"
  | "note"
  | "text"
  | "image";

export type FontFamily = "sans" | "serif" | "mono";

export interface SourceDoc {
  id: string;
  name: string;
  bytes: Uint8Array;
  pdf: PDFDocumentProxy;
  pageCount: number;
  /** PDF terenkripsi tidak bisa disalin pdf-lib; halamannya dirasterisasi saat ekspor. */
  encrypted: boolean;
}

export interface PageRef {
  id: string;
  /** id sumber, atau "blank" untuk halaman kosong */
  srcId: string;
  srcIndex: number;
  /** rotasi tambahan dari pengguna: 0 | 90 | 180 | 270 */
  rotation: number;
  /** rotasi bawaan file (/Rotate) */
  baseRotation: number;
  /** ukuran halaman dalam base space */
  width: number;
  height: number;
}

interface AnnBase {
  id: string;
  pageId: string;
  opacity: number;
}

export interface TextAnn extends AnnBase {
  type: "text";
  x: number;
  y: number;
  w: number;
  h: number;
  text: string;
  fontSize: number;
  color: string;
  font: FontFamily;
  bold: boolean;
  italic: boolean;
}

export interface ImageAnn extends AnnBase {
  type: "image";
  x: number;
  y: number;
  w: number;
  h: number;
  dataUrl: string;
  isSignature?: boolean;
}

export interface ShapeAnn extends AnnBase {
  type: "rect" | "ellipse";
  x: number;
  y: number;
  w: number;
  h: number;
  stroke: string;
  fill: string | null;
  strokeWidth: number;
}

export interface LineAnn extends AnnBase {
  type: "line" | "arrow";
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  stroke: string;
  strokeWidth: number;
}

export interface InkAnn extends AnnBase {
  type: "ink";
  points: [number, number][];
  stroke: string;
  strokeWidth: number;
}

export interface MarkupAnn extends AnnBase {
  type: "highlight" | "strikeout" | "underline";
  rects: Rect[];
  color: string;
}

export interface NoteAnn extends AnnBase {
  type: "note";
  x: number;
  y: number;
  text: string;
  color: string;
}

export type Annotation = TextAnn | ImageAnn | ShapeAnn | LineAnn | InkAnn | MarkupAnn | NoteAnn;
export type AnnotationType = Annotation["type"];

export interface Watermark {
  text: string;
  fontSize: number;
  color: string;
  opacity: number;
  rotation: number;
  mode: "center" | "tile";
}

export interface ToolStyle {
  color: string;
  fill: string | null;
  strokeWidth: number;
  opacity: number;
  fontSize: number;
  font: FontFamily;
  bold: boolean;
  italic: boolean;
  highlightColor: string;
  markupColor: string;
  noteColor: string;
}

export interface TextItemBox extends Rect {
  str: string;
}

export interface SearchHit {
  pageId: string;
  rect: Rect;
}

export type RibbonTab = "home" | "annotate" | "edit" | "page" | "convert";

export type ModalKind =
  | null
  | "signature"
  | "split"
  | "compress"
  | "watermark"
  | "toImages"
  | "shortcuts";

"use client";

import { create } from "zustand";
import type {
  Annotation,
  ModalKind,
  PageRef,
  RibbonTab,
  SearchHit,
  SourceDoc,
  Tool,
  ToolStyle,
  Watermark,
} from "@/types";
import { uid } from "@/lib/geometry";

interface Snapshot {
  pages: PageRef[];
  annotations: Annotation[];
  watermark: Watermark | null;
}

export interface Toast {
  id: string;
  kind: "success" | "error" | "info";
  text: string;
}

export interface PendingImage {
  dataUrl: string;
  w: number;
  h: number;
  isSignature?: boolean;
}

interface EditorState extends Snapshot {
  docName: string | null;
  sources: Record<string, SourceDoc>;
  past: Snapshot[];
  future: Snapshot[];
  dirty: boolean;

  tool: Tool;
  style: ToolStyle;
  selectedId: string | null;
  editingId: string | null;
  selectedPages: string[];

  currentPage: number;
  zoom: number;
  viewMode: "continuous" | "single";
  tab: RibbonTab;
  modal: ModalKind;
  pendingImage: PendingImage | null;

  searchOpen: boolean;
  searchQuery: string;
  searchHits: SearchHit[];
  searchActive: number;

  busy: string | null;
  toasts: Toast[];
  scrollRequest: { index: number; nonce: number } | null;

  // aksi riwayat
  commit: (fn: (s: Snapshot) => Partial<Snapshot>) => void;
  checkpoint: () => void;
  live: (fn: (s: Snapshot) => Partial<Snapshot>) => void;
  undo: () => void;
  redo: () => void;

  // dokumen
  setDocument: (name: string, sources: SourceDoc[], pages: PageRef[]) => void;
  appendDocument: (sources: SourceDoc[], pages: PageRef[], at?: number) => void;
  closeDocument: () => void;
  markSaved: () => void;

  // anotasi
  addAnnotation: (a: Annotation, select?: boolean) => void;
  updateAnnotation: (id: string, patch: Partial<Annotation>, history?: boolean) => void;
  removeAnnotation: (id: string) => void;

  // halaman
  rotatePages: (ids: string[], delta: number) => void;
  deletePages: (ids: string[]) => void;
  movePage: (from: number, to: number) => void;
  insertBlankPage: (after: number) => void;

  // UI
  set: (patch: Partial<EditorState>) => void;
  setTool: (t: Tool) => void;
  setStyle: (patch: Partial<ToolStyle>) => void;
  goToPage: (index: number) => void;
  toast: (text: string, kind?: Toast["kind"]) => void;
  dismissToast: (id: string) => void;
}

const DEFAULT_STYLE: ToolStyle = {
  color: "#2563EB",
  fill: null,
  strokeWidth: 2,
  opacity: 1,
  fontSize: 16,
  font: "sans",
  bold: false,
  italic: false,
  highlightColor: "#FDE047",
  markupColor: "#EC4899",
  noteColor: "#F59E0B",
};

const HISTORY_LIMIT = 100;

const snap = (s: Snapshot): Snapshot => ({ pages: s.pages, annotations: s.annotations, watermark: s.watermark });

export const useEditor = create<EditorState>((set, get) => ({
  pages: [],
  annotations: [],
  watermark: null,
  docName: null,
  sources: {},
  past: [],
  future: [],
  dirty: false,

  tool: "select",
  style: DEFAULT_STYLE,
  selectedId: null,
  editingId: null,
  selectedPages: [],

  currentPage: 0,
  zoom: 1,
  viewMode: "continuous",
  tab: "home",
  modal: null,
  pendingImage: null,

  searchOpen: false,
  searchQuery: "",
  searchHits: [],
  searchActive: 0,

  busy: null,
  toasts: [],
  scrollRequest: null,

  commit: (fn) =>
    set((s) => ({
      past: [...s.past, snap(s)].slice(-HISTORY_LIMIT),
      future: [],
      dirty: true,
      ...fn(s),
    })),
  checkpoint: () => set((s) => ({ past: [...s.past, snap(s)].slice(-HISTORY_LIMIT), future: [], dirty: true })),
  live: (fn) => set((s) => ({ ...fn(s) })),
  undo: () =>
    set((s) => {
      const prev = s.past[s.past.length - 1];
      if (!prev) return {};
      return {
        ...prev,
        past: s.past.slice(0, -1),
        future: [snap(s), ...s.future].slice(0, HISTORY_LIMIT),
        selectedId: null,
        editingId: null,
        dirty: true,
        currentPage: Math.min(s.currentPage, Math.max(0, prev.pages.length - 1)),
      };
    }),
  redo: () =>
    set((s) => {
      const next = s.future[0];
      if (!next) return {};
      return {
        ...next,
        past: [...s.past, snap(s)].slice(-HISTORY_LIMIT),
        future: s.future.slice(1),
        selectedId: null,
        editingId: null,
        dirty: true,
        currentPage: Math.min(s.currentPage, Math.max(0, next.pages.length - 1)),
      };
    }),

  setDocument: (name, sources, pages) => {
    for (const src of Object.values(get().sources)) src.pdf.destroy().catch(() => {});
    set({
      docName: name,
      sources: Object.fromEntries(sources.map((s) => [s.id, s])),
      pages,
      annotations: [],
      watermark: null,
      past: [],
      future: [],
      dirty: false,
      selectedId: null,
      editingId: null,
      selectedPages: [],
      currentPage: 0,
      searchHits: [],
      searchQuery: "",
      tool: "select",
      scrollRequest: { index: 0, nonce: Date.now() },
    });
  },
  appendDocument: (sources, pages, at) => {
    set((s) => {
      const idx = at ?? s.pages.length;
      const next = [...s.pages.slice(0, idx), ...pages, ...s.pages.slice(idx)];
      return {
        sources: { ...s.sources, ...Object.fromEntries(sources.map((x) => [x.id, x])) },
        past: [...s.past, snap(s)].slice(-HISTORY_LIMIT),
        future: [],
        dirty: true,
        pages: next,
        scrollRequest: { index: idx, nonce: Date.now() },
      };
    });
  },
  closeDocument: () => {
    for (const src of Object.values(get().sources)) src.pdf.destroy().catch(() => {});
    set({
      docName: null, sources: {}, pages: [], annotations: [], watermark: null, past: [], future: [],
      dirty: false, selectedId: null, editingId: null, selectedPages: [], currentPage: 0, searchHits: [],
      searchOpen: false, searchQuery: "",
    });
  },
  markSaved: () => set({ dirty: false }),

  addAnnotation: (a, select = true) => {
    get().commit((s) => ({ annotations: [...s.annotations, a] }));
    if (select) set({ selectedId: a.id });
  },
  updateAnnotation: (id, patch, history = true) => {
    const fn = (s: Snapshot) => ({
      annotations: s.annotations.map((a) => (a.id === id ? ({ ...a, ...patch } as Annotation) : a)),
    });
    if (history) get().commit(fn);
    else get().live(fn);
  },
  removeAnnotation: (id) => {
    get().commit((s) => ({ annotations: s.annotations.filter((a) => a.id !== id) }));
    set((s) => ({ selectedId: s.selectedId === id ? null : s.selectedId, editingId: null }));
  },

  rotatePages: (ids, delta) =>
    get().commit((s) => ({
      pages: s.pages.map((p) => (ids.includes(p.id) ? { ...p, rotation: (((p.rotation + delta) % 360) + 360) % 360 } : p)),
    })),
  deletePages: (ids) => {
    const { pages } = get();
    if (pages.length - ids.length < 1) {
      get().toast("Dokumen harus menyisakan minimal satu halaman", "error");
      return;
    }
    get().commit((s) => ({
      pages: s.pages.filter((p) => !ids.includes(p.id)),
      annotations: s.annotations.filter((a) => !ids.includes(a.pageId)),
    }));
    set((s) => ({
      selectedPages: [],
      selectedId: null,
      currentPage: Math.min(s.currentPage, s.pages.length - 1),
    }));
  },
  movePage: (from, to) => {
    if (from === to) return;
    get().commit((s) => {
      const next = [...s.pages];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return { pages: next };
    });
    set({ currentPage: to });
  },
  insertBlankPage: (after) => {
    const ref = get().pages[after];
    const w = ref ? (ref.rotation % 180 ? ref.height : ref.width) : 595.28;
    const h = ref ? (ref.rotation % 180 ? ref.width : ref.height) : 841.89;
    const page: PageRef = { id: uid(), srcId: "blank", srcIndex: 0, rotation: 0, baseRotation: 0, width: w, height: h };
    get().commit((s) => ({ pages: [...s.pages.slice(0, after + 1), page, ...s.pages.slice(after + 1)] }));
    get().goToPage(after + 1);
  },

  set: (patch) => set(patch),
  setTool: (t) => set({ tool: t, selectedId: null, editingId: null, ...(t !== "image" ? { pendingImage: null } : {}) }),
  setStyle: (patch) => set((s) => ({ style: { ...s.style, ...patch } })),
  goToPage: (index) => {
    const n = get().pages.length;
    if (!n) return;
    const i = Math.max(0, Math.min(n - 1, index));
    set({ currentPage: i, scrollRequest: { index: i, nonce: Date.now() } });
  },
  toast: (text, kind = "info") => {
    const id = uid();
    set((s) => ({ toasts: [...s.toasts, { id, kind, text }] }));
    setTimeout(() => get().dismissToast(id), kind === "error" ? 6000 : 3500);
  },
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));

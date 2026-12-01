"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Maximize,
  MoveHorizontal,
  Rows3,
  RectangleVertical as SinglePageIcon,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useEditor } from "@/lib/store";
import { displaySize } from "@/lib/geometry";
import { PageView } from "./canvas/PageView";
import { SearchBar } from "./SearchBar";

export const ZOOM_STEPS = [0.25, 0.33, 0.5, 0.67, 0.75, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4];
const PAD = 48;

export function zoomStep(current: number, dir: 1 | -1) {
  if (dir > 0) return ZOOM_STEPS.find((z) => z > current + 0.001) ?? ZOOM_STEPS[ZOOM_STEPS.length - 1];
  return [...ZOOM_STEPS].reverse().find((z) => z < current - 0.001) ?? ZOOM_STEPS[0];
}

/** Hitung zoom "fit width" / "fit page" dari ukuran kontainer kerja. */
export function computeFit(kind: "width" | "page") {
  const el = document.getElementById("berkas-scroller");
  const st = useEditor.getState();
  if (!el || !st.pages.length) return st.zoom;
  const cw = el.clientWidth - PAD * 2;
  const ch = el.clientHeight - PAD;
  const cur = displaySize(st.pages[st.currentPage] ?? st.pages[0]);
  if (kind === "width") {
    const maxW = Math.max(...st.pages.map((p) => displaySize(p).w));
    return Math.max(0.1, Math.min(4, cw / maxW));
  }
  return Math.max(0.1, Math.min(4, Math.min(cw / cur.w, ch / cur.h)));
}

export function Workspace() {
  const pages = useEditor((s) => s.pages);
  const zoom = useEditor((s) => s.zoom);
  const viewMode = useEditor((s) => s.viewMode);
  const currentPage = useEditor((s) => s.currentPage);
  const scrollRequest = useEditor((s) => s.scrollRequest);
  const tool = useEditor((s) => s.tool);
  const docName = useEditor((s) => s.docName);
  const set = useEditor((s) => s.set);
  const goToPage = useEditor((s) => s.goToPage);

  const scroller = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState<Set<number>>(new Set([0, 1, 2]));
  const [pageInput, setPageInput] = useState<string | null>(null);
  const [panning, setPanning] = useState(false);
  const pan = useRef<{ x: number; y: number; sl: number; st: number } | null>(null);

  // Zoom awal "fit width" setiap kali dokumen baru dibuka.
  useEffect(() => {
    if (!docName) return;
    const id = requestAnimationFrame(() => set({ zoom: Math.min(1.5, computeFit("width")) }));
    return () => cancelAnimationFrame(id);
  }, [docName, set]);

  // Halaman yang terlihat (untuk render malas) — dihitung dari posisi scroll.
  const updateVisible = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    const top = el.scrollTop - 800;
    const bottom = el.scrollTop + el.clientHeight + 800;
    const mid = el.scrollTop + el.clientHeight * 0.35;
    const next = new Set<number>();
    let best = 0;
    let bestDist = Infinity;
    el.querySelectorAll<HTMLElement>("[data-page-index]").forEach((node) => {
      const i = Number(node.dataset.pageIndex);
      const t = node.offsetTop;
      const b = t + node.offsetHeight;
      if (b >= top && t <= bottom) next.add(i);
      const dist = mid < t ? t - mid : mid > b ? mid - b : 0;
      if (dist < bestDist) { bestDist = dist; best = i; }
    });
    setVisible((prev) => (prev.size === next.size && [...next].every((i) => prev.has(i)) ? prev : next));
    if (useEditor.getState().viewMode === "continuous" && useEditor.getState().currentPage !== best) {
      useEditor.getState().set({ currentPage: best });
    }
  }, []);

  useEffect(() => {
    const id = requestAnimationFrame(updateVisible);
    return () => cancelAnimationFrame(id);
  }, [pages, zoom, viewMode, updateVisible]);

  // Scroll ke halaman yang diminta.
  useEffect(() => {
    if (!scrollRequest) return;
    const id = requestAnimationFrame(() => {
      const el = scroller.current;
      if (!el) return;
      if (useEditor.getState().viewMode === "single") { el.scrollTop = 0; return; }
      const node = el.querySelector<HTMLElement>(`[data-page-index="${scrollRequest.index}"]`);
      if (node) el.scrollTo({ top: node.offsetTop - 24, behavior: "auto" });
    });
    return () => cancelAnimationFrame(id);
  }, [scrollRequest]);

  // Ctrl + scroll = zoom
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const z = useEditor.getState().zoom;
      const next = Math.max(0.1, Math.min(4, z * (e.deltaY < 0 ? 1.1 : 1 / 1.1)));
      useEditor.getState().set({ zoom: Math.round(next * 100) / 100 });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  const shown = viewMode === "single" ? [currentPage] : pages.map((_, i) => i);

  return (
    <section className="relative flex min-w-0 flex-1 flex-col bg-[#F1F5F9]">
      <SearchBar />
      <div
        id="berkas-scroller"
        ref={scroller}
        className="berkas-scroll relative flex-1 overflow-auto"
        style={{ cursor: tool === "hand" ? (panning ? "grabbing" : "grab") : undefined }}
        onScroll={updateVisible}
        onPointerDown={(e) => {
          if (tool !== "hand" && e.button !== 1) return;
          const el = scroller.current!;
          pan.current = { x: e.clientX, y: e.clientY, sl: el.scrollLeft, st: el.scrollTop };
          el.setPointerCapture(e.pointerId);
          setPanning(true);
          e.preventDefault();
        }}
        onPointerMove={(e) => {
          if (!pan.current) return;
          const el = scroller.current!;
          el.scrollLeft = pan.current.sl - (e.clientX - pan.current.x);
          el.scrollTop = pan.current.st - (e.clientY - pan.current.y);
        }}
        onPointerUp={() => { pan.current = null; setPanning(false); }}
        onClick={(e) => {
          if (e.target === e.currentTarget || (e.target as HTMLElement).dataset.gap) {
            useEditor.getState().set({ selectedId: null, editingId: null });
          }
        }}
      >
        <div className="flex min-w-fit flex-col items-center gap-6 px-12 py-8" data-gap="1">
          {shown.map((i) => (
            <div key={pages[i].id} className="flex flex-col items-center gap-1.5" data-gap="1">
              <PageView page={pages[i]} index={i} active={viewMode === "single" || visible.has(i)} />
              <span className="text-[11px] font-medium text-slate-400">{i + 1}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Status bar */}
      <footer className="flex h-12 shrink-0 items-center justify-between gap-4 border-t border-[#E2E8F0] bg-white px-4">
        <div className="flex items-center gap-1.5">
          <IconBtn title="Halaman sebelumnya (PageUp)" onClick={() => goToPage(currentPage - 1)} disabled={currentPage === 0}>
            <ChevronLeft size={17} />
          </IconBtn>
          <form
            className="flex items-center gap-1.5 text-sm text-slate-500"
            onSubmit={(e) => {
              e.preventDefault();
              const n = parseInt(pageInput ?? "", 10);
              if (!Number.isNaN(n)) goToPage(n - 1);
              setPageInput(null);
            }}
          >
            <input
              value={pageInput ?? String(currentPage + 1)}
              onChange={(e) => setPageInput(e.target.value.replace(/\D/g, ""))}
              onBlur={() => setPageInput(null)}
              className="h-8 w-12 rounded-xl border border-[#E2E8F0] bg-slate-50 text-center text-sm font-semibold text-slate-700 outline-none focus:border-blue-400 focus:bg-white"
              aria-label="Nomor halaman"
            />
            <span>/ {pages.length}</span>
          </form>
          <IconBtn title="Halaman berikutnya (PageDown)" onClick={() => goToPage(currentPage + 1)} disabled={currentPage >= pages.length - 1}>
            <ChevronRight size={17} />
          </IconBtn>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="mr-2 flex rounded-xl bg-slate-100 p-0.5">
            <SegBtn active={viewMode === "continuous"} onClick={() => { set({ viewMode: "continuous" }); goToPage(currentPage); }} title="Gulir berkelanjutan">
              <Rows3 size={15} /> Gulir
            </SegBtn>
            <SegBtn active={viewMode === "single"} onClick={() => set({ viewMode: "single" })} title="Satu halaman">
              <SinglePageIcon size={15} /> Tunggal
            </SegBtn>
          </div>
          <IconBtn title="Lebar penuh" onClick={() => set({ zoom: computeFit("width") })}>
            <MoveHorizontal size={17} />
          </IconBtn>
          <IconBtn title="Satu halaman penuh" onClick={() => set({ zoom: computeFit("page") })}>
            <Maximize size={16} />
          </IconBtn>
          <div className="mx-1 h-5 w-px bg-slate-200" />
          <IconBtn title="Perkecil (Ctrl -)" onClick={() => set({ zoom: zoomStep(zoom, -1) })}>
            <ZoomOut size={17} />
          </IconBtn>
          <select
            value={ZOOM_STEPS.includes(zoom) ? String(zoom) : "custom"}
            onChange={(e) => {
              const v = e.target.value;
              if (v === "fitw") set({ zoom: computeFit("width") });
              else if (v === "fitp") set({ zoom: computeFit("page") });
              else if (v !== "custom") set({ zoom: Number(v) });
            }}
            className="h-8 w-[88px] rounded-xl border border-[#E2E8F0] bg-slate-50 px-2 text-center text-sm font-semibold text-slate-700 outline-none focus:border-blue-400"
            aria-label="Zoom"
          >
            {!ZOOM_STEPS.includes(zoom) && <option value="custom">{Math.round(zoom * 100)}%</option>}
            {ZOOM_STEPS.map((z) => (
              <option key={z} value={z}>{Math.round(z * 100)}%</option>
            ))}
            <option value="fitw">Lebar penuh</option>
            <option value="fitp">Halaman penuh</option>
          </select>
          <IconBtn title="Perbesar (Ctrl +)" onClick={() => set({ zoom: zoomStep(zoom, 1) })}>
            <ZoomIn size={17} />
          </IconBtn>
        </div>
      </footer>
    </section>
  );
}

function IconBtn(props: { title: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      title={props.title}
      aria-label={props.title}
      onClick={props.onClick}
      disabled={props.disabled}
      className="flex h-8 w-8 items-center justify-center rounded-xl text-slate-500 transition hover:bg-blue-50 hover:text-blue-600 disabled:opacity-35 disabled:hover:bg-transparent disabled:hover:text-slate-500"
    >
      {props.children}
    </button>
  );
}

function SegBtn(props: { active: boolean; onClick: () => void; title: string; children: React.ReactNode }) {
  return (
    <button
      type="button"
      title={props.title}
      onClick={props.onClick}
      className={`flex h-7 items-center gap-1.5 rounded-[10px] px-2.5 text-xs font-semibold transition ${
        props.active ? "bg-white text-blue-600 shadow-sm" : "text-slate-500 hover:text-slate-700"
      }`}
    >
      {props.children}
    </button>
  );
}

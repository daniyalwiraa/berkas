"use client";

import { memo, useEffect, useRef, useState } from "react";
import { FilePlus2, RotateCw, Trash2 } from "lucide-react";
import type { PageRef } from "@/types";
import { useEditor } from "@/lib/store";
import { displaySize } from "@/lib/geometry";
import { ANY_ACCEPT, loadFiles, pickFiles } from "@/lib/actions";
import { usePageRender } from "./canvas/usePageRender";

const THUMB_W = 128;

const Thumb = memo(function Thumb({ page, index, selected, current }: { page: PageRef; index: number; selected: boolean; current: boolean }) {
  const source = useEditor((s) => s.sources[page.srcId]);
  const annCount = useEditor((s) => s.annotations.filter((a) => a.pageId === page.id).length);
  const ref = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [visible, setVisible] = useState(false);
  const { w, h } = displaySize(page);
  const scale = THUMB_W / w;
  const dpr = typeof window !== "undefined" ? Math.min(window.devicePixelRatio || 1, 2) : 1;
  usePageRender(canvasRef, page, source, scale * dpr, visible, 30);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setVisible(true), { rootMargin: "400px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const st = useEditor.getState;
  return (
    <div ref={ref} className="group relative flex flex-col items-center gap-1.5">
      <div
        className={`relative overflow-hidden rounded-lg bg-white transition ${
          current ? "ring-[2.5px] ring-blue-500" : selected ? "ring-[2.5px] ring-pink-400" : "ring-1 ring-slate-200 group-hover:ring-blue-300"
        }`}
        style={{ width: THUMB_W, height: h * scale }}
      >
        <canvas ref={canvasRef} className="h-full w-full" />
        {annCount > 0 && (
          <span className="absolute left-1.5 top-1.5 rounded-md bg-pink-500 px-1.5 text-[10px] font-bold text-white shadow-sm" title="Jumlah anotasi">
            {annCount}
          </span>
        )}
        <div className="absolute right-1 top-1 flex flex-col gap-1 opacity-0 transition group-hover:opacity-100">
          <button
            data-no-drag
            title="Putar 90°"
            onClick={(e) => { e.stopPropagation(); st().rotatePages([page.id], 90); }}
            className="flex h-6 w-6 items-center justify-center rounded-lg bg-white/95 text-blue-600 shadow-sm ring-1 ring-slate-200 hover:bg-blue-50"
          >
            <RotateCw size={13} />
          </button>
          <button
            data-no-drag
            title="Hapus halaman"
            onClick={(e) => { e.stopPropagation(); st().deletePages([page.id]); }}
            className="flex h-6 w-6 items-center justify-center rounded-lg bg-white/95 text-pink-600 shadow-sm ring-1 ring-slate-200 hover:bg-pink-50"
          >
            <Trash2 size={13} />
          </button>
        </div>
      </div>
      <span className={`text-xs font-semibold ${current ? "text-blue-600" : "text-slate-400"}`}>{index + 1}</span>
    </div>
  );
});

export function ThumbnailSidebar() {
  const pages = useEditor((s) => s.pages);
  const currentPage = useEditor((s) => s.currentPage);
  const selectedPages = useEditor((s) => s.selectedPages);
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [dropAt, setDropAt] = useState<number | null>(null);
  const [fileOver, setFileOver] = useState(false);
  const lastClick = useRef<number>(0);

  const onSelect = (e: React.MouseEvent, i: number) => {
    const st = useEditor.getState();
    const id = pages[i].id;
    if (e.ctrlKey || e.metaKey) {
      const set = new Set(st.selectedPages);
      if (set.has(id)) set.delete(id); else set.add(id);
      st.set({ selectedPages: [...set] });
    } else if (e.shiftKey) {
      const [a, b] = [Math.min(lastClick.current, i), Math.max(lastClick.current, i)];
      st.set({ selectedPages: pages.slice(a, b + 1).map((p) => p.id) });
    } else {
      st.set({ selectedPages: [id] });
    }
    lastClick.current = i;
    st.goToPage(i);
  };

  const finishDrop = (e: React.DragEvent, target: number) => {
    e.preventDefault();
    setFileOver(false);
    if (e.dataTransfer.files.length) {
      loadFiles(Array.from(e.dataTransfer.files), "append", target);
    } else if (dragFrom !== null) {
      const to = target > dragFrom ? target - 1 : target;
      useEditor.getState().movePage(dragFrom, to);
    }
    setDragFrom(null);
    setDropAt(null);
  };

  return (
    <aside
      className={`flex w-[188px] shrink-0 flex-col border-r border-[#E2E8F0] bg-white ${fileOver ? "bg-blue-50/60" : ""}`}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setFileOver(true); }
      }}
      onDragLeave={() => setFileOver(false)}
      onDrop={(e) => finishDrop(e, pages.length)}
    >
      <div className="flex items-center justify-between px-4 pb-2 pt-3">
        <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Halaman</span>
        <span className="rounded-lg bg-blue-50 px-2 py-0.5 text-[11px] font-bold text-blue-600">{pages.length}</span>
      </div>
      {selectedPages.length > 1 && (
        <div className="mx-3 mb-2 rounded-xl bg-pink-50 px-2.5 py-1.5 text-[11px] font-medium text-pink-600">
          {selectedPages.length} halaman dipilih
        </div>
      )}
      <div className="berkas-scroll flex-1 overflow-y-auto px-3 pb-4">
        {pages.map((p, i) => (
          <div
            key={p.id}
            draggable
            onDragStart={(e) => { setDragFrom(i); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", String(i)); }}
            onDragEnd={() => { setDragFrom(null); setDropAt(null); }}
            onDragOver={(e) => {
              e.preventDefault();
              e.stopPropagation();
              const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
              setDropAt(e.clientY < r.top + r.height / 2 ? i : i + 1);
            }}
            onDrop={(e) => { e.stopPropagation(); finishDrop(e, dropAt ?? i); }}
            onClick={(e) => onSelect(e, i)}
            className={`relative cursor-pointer py-2 ${dragFrom === i ? "opacity-40" : ""}`}
          >
            {dropAt === i && <div className="absolute -top-0.5 left-2 right-2 h-1 rounded-full brand-gradient" />}
            {dropAt === i + 1 && i === pages.length - 1 && <div className="absolute -bottom-0.5 left-2 right-2 h-1 rounded-full brand-gradient" />}
            <Thumb page={p} index={i} selected={selectedPages.includes(p.id)} current={i === currentPage} />
          </div>
        ))}
        <button
          onClick={async () => { const f = await pickFiles(ANY_ACCEPT); if (f.length) loadFiles(f, "append"); }}
          className="mt-2 flex w-full flex-col items-center gap-1 rounded-2xl border-2 border-dashed border-slate-200 py-4 text-xs font-semibold text-slate-400 transition hover:border-blue-300 hover:bg-blue-50/50 hover:text-blue-600"
        >
          <FilePlus2 size={18} />
          Tambah file
        </button>
      </div>
    </aside>
  );
}

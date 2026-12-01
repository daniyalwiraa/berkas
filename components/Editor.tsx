"use client";

import { useEffect, useState } from "react";
import { CircleAlert, CircleCheck, Info, LoaderCircle, Monitor, X } from "lucide-react";
import { useEditor } from "@/lib/store";
import { ANY_ACCEPT, exportPdf, loadFiles, pickFiles } from "@/lib/actions";
import { getBounds, transformAnn } from "@/lib/geometry";
import { Ribbon } from "./Ribbon";
import { ThumbnailSidebar } from "./ThumbnailSidebar";
import { Workspace, computeFit, zoomStep } from "./Workspace";
import { PropertiesPanel, duplicate } from "./PropertiesPanel";
import { Welcome } from "./Welcome";
import { SignatureModal } from "./modals/SignatureModal";
import { CompressModal, ShortcutsModal, SplitModal, ToImagesModal, WatermarkModal } from "./modals/ToolModals";

const isTyping = (t: EventTarget | null) => {
  const el = t as HTMLElement | null;
  return !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable);
};

function useShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const st = useEditor.getState();
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();

      if (mod && k === "o") { e.preventDefault(); pickFiles(ANY_ACCEPT).then((f) => { if (f.length) loadFiles(f, "replace"); }); return; }
      if (!st.pages.length || st.modal) return;
      if (mod && k === "s") { e.preventDefault(); exportPdf(); return; }
      if (mod && k === "f") { e.preventDefault(); st.set({ searchOpen: true }); return; }
      if (mod && (k === "=" || k === "+")) { e.preventDefault(); st.set({ zoom: zoomStep(st.zoom, 1) }); return; }
      if (mod && k === "-") { e.preventDefault(); st.set({ zoom: zoomStep(st.zoom, -1) }); return; }
      if (mod && k === "0") { e.preventDefault(); st.set({ zoom: computeFit("width") }); return; }
      if (isTyping(e.target)) return;

      if (mod && k === "z" && !e.shiftKey) { e.preventDefault(); st.undo(); return; }
      if (mod && (k === "y" || (k === "z" && e.shiftKey))) { e.preventDefault(); st.redo(); return; }

      const sel = st.annotations.find((a) => a.id === st.selectedId);
      if (mod && k === "d" && sel) { e.preventDefault(); duplicate(sel); return; }
      if ((e.key === "Delete" || e.key === "Backspace") && sel) { e.preventDefault(); st.removeAnnotation(sel.id); return; }
      if (sel && e.key.startsWith("Arrow")) {
        e.preventDefault();
        const d = e.shiftKey ? 10 : 1;
        const dx = e.key === "ArrowLeft" ? -d : e.key === "ArrowRight" ? d : 0;
        const dy = e.key === "ArrowUp" ? -d : e.key === "ArrowDown" ? d : 0;
        const b = getBounds(sel);
        const moved = transformAnn(sel, b, { ...b, x: b.x + dx, y: b.y + dy });
        st.commit((s) => ({ annotations: s.annotations.map((a) => (a.id === sel.id ? moved : a)) }));
        return;
      }
      if (e.key === "Escape") { st.set({ selectedId: null, editingId: null, tool: "select", pendingImage: null, searchOpen: false }); return; }
      if (e.key === "PageDown") { e.preventDefault(); st.goToPage(st.currentPage + 1); return; }
      if (e.key === "PageUp") { e.preventDefault(); st.goToPage(st.currentPage - 1); return; }
      if (mod || e.altKey) return;
      const toolKeys: Record<string, Parameters<typeof st.setTool>[0]> = { v: "select", h: "hand", t: "text", p: "ink", n: "note" };
      if (toolKeys[k]) st.setTool(toolKeys[k]);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}

function Toasts() {
  const toasts = useEditor((s) => s.toasts);
  const dismiss = useEditor((s) => s.dismissToast);
  return (
    <div className="pointer-events-none fixed bottom-16 left-1/2 z-[60] flex -translate-x-1/2 flex-col items-center gap-2">
      {toasts.map((t) => {
        const Icon = t.kind === "success" ? CircleCheck : t.kind === "error" ? CircleAlert : Info;
        const color = t.kind === "success" ? "text-emerald-500" : t.kind === "error" ? "text-pink-600" : "text-blue-600";
        return (
          <div key={t.id} className="pointer-events-auto flex max-w-md items-center gap-2.5 rounded-2xl bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-lg ring-1 ring-[#E2E8F0] animate-pop">
            <Icon size={18} className={`shrink-0 ${color}`} />
            <span>{t.text}</span>
            <button onClick={() => dismiss(t.id)} className="ml-1 text-slate-300 hover:text-slate-500" aria-label="Tutup">
              <X size={15} />
            </button>
          </div>
        );
      })}
    </div>
  );
}

function Busy() {
  const busy = useEditor((s) => s.busy);
  if (!busy) return null;
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-white/50 backdrop-blur-[2px]">
      <div className="flex items-center gap-3 rounded-2xl bg-white px-5 py-3.5 text-sm font-semibold text-slate-700 shadow-xl ring-1 ring-[#E2E8F0]">
        <LoaderCircle size={20} className="animate-spin text-blue-600" />
        {busy}
      </div>
    </div>
  );
}

function Modals() {
  const modal = useEditor((s) => s.modal);
  switch (modal) {
    case "signature": return <SignatureModal />;
    case "split": return <SplitModal />;
    case "compress": return <CompressModal />;
    case "watermark": return <WatermarkModal />;
    case "toImages": return <ToImagesModal />;
    case "shortcuts": return <ShortcutsModal />;
    default: return null;
  }
}

function SmallScreenNotice() {
  const [hidden, setHidden] = useState(false);
  if (hidden) return null;
  return (
    <div className="fixed inset-x-3 top-3 z-[80] flex items-center gap-3 rounded-2xl bg-white p-3 text-sm text-slate-600 shadow-lg ring-1 ring-[#E2E8F0] lg:hidden">
      <Monitor size={18} className="shrink-0 text-blue-600" />
      Berkas dirancang untuk layar desktop. Untuk pengalaman terbaik, buka di PC/laptop.
      <button onClick={() => setHidden(true)} className="ml-auto text-slate-400" aria-label="Tutup"><X size={16} /></button>
    </div>
  );
}

export default function Editor() {
  const hasDoc = useEditor((s) => s.pages.length > 0);
  const dirty = useEditor((s) => s.dirty);
  useShortcuts();

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (dirty) { e.preventDefault(); e.returnValue = ""; }
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  return (
    <>
      {hasDoc ? (
        <div className="flex h-screen min-w-[1024px] flex-col overflow-hidden bg-[#F8FAFC]">
          <Ribbon />
          <div className="flex min-h-0 flex-1">
            <ThumbnailSidebar />
            <Workspace />
            <PropertiesPanel />
          </div>
        </div>
      ) : (
        <Welcome />
      )}
      <Modals />
      <Toasts />
      <Busy />
      <SmallScreenNotice />
    </>
  );
}

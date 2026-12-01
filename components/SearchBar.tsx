"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp, LoaderCircle, Search, X } from "lucide-react";
import { useEditor } from "@/lib/store";
import { searchDocument } from "@/lib/pdf/text";

export function SearchBar() {
  const open = useEditor((s) => s.searchOpen);
  const hits = useEditor((s) => s.searchHits);
  const active = useEditor((s) => s.searchActive);
  const set = useEditor((s) => s.set);
  const [q, setQ] = useState(useEditor.getState().searchQuery);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) inputRef.current?.select();
  }, [open]);

  const goto = (i: number) => {
    const st = useEditor.getState();
    if (!st.searchHits.length) return;
    const n = (i + st.searchHits.length) % st.searchHits.length;
    const idx = st.pages.findIndex((p) => p.id === st.searchHits[n].pageId);
    st.set({ searchActive: n });
    if (idx >= 0) st.goToPage(idx);
  };

  const run = async () => {
    const st = useEditor.getState();
    if (q === st.searchQuery && st.searchHits.length) return goto(st.searchActive + 1);
    setLoading(true);
    const res = await searchDocument(q, st.pages, st.sources);
    setLoading(false);
    set({ searchQuery: q, searchHits: res, searchActive: 0 });
    if (res.length) goto(0);
    else if (q.trim()) st.toast(`"${q}" tidak ditemukan`, "info");
  };

  if (!open) return null;
  return (
    <div className="absolute right-6 top-4 z-30 flex items-center gap-1 rounded-2xl border border-[#E2E8F0] bg-white p-1.5 pl-3 shadow-lg animate-pop">
      <Search size={16} className="text-slate-400" />
      <input
        ref={inputRef}
        autoFocus
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Enter") { e.preventDefault(); if (e.shiftKey) goto(active - 1); else run(); }
          if (e.key === "Escape") set({ searchOpen: false, searchHits: [] });
        }}
        placeholder="Cari teks di dokumen…"
        className="h-8 w-56 bg-transparent text-sm text-slate-700 outline-none placeholder:text-slate-400"
      />
      <span className="min-w-14 text-center text-xs font-medium text-slate-400">
        {loading ? <LoaderCircle size={14} className="mx-auto animate-spin" /> : hits.length ? `${active + 1}/${hits.length}` : ""}
      </span>
      <button className="flex h-8 w-8 items-center justify-center rounded-xl text-slate-500 hover:bg-blue-50 hover:text-blue-600" title="Sebelumnya (Shift+Enter)" onClick={() => goto(active - 1)}>
        <ChevronUp size={16} />
      </button>
      <button className="flex h-8 w-8 items-center justify-center rounded-xl text-slate-500 hover:bg-blue-50 hover:text-blue-600" title="Berikutnya (Enter)" onClick={run}>
        <ChevronDown size={16} />
      </button>
      <button className="flex h-8 w-8 items-center justify-center rounded-xl text-slate-500 hover:bg-pink-50 hover:text-pink-600" title="Tutup (Esc)" onClick={() => set({ searchOpen: false, searchHits: [] })}>
        <X size={16} />
      </button>
    </div>
  );
}

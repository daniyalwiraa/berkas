"use client";

import dynamic from "next/dynamic";
import { LogoMark } from "./Logo";

// Seluruh editor (pdf.js, canvas, File API) hanya berjalan di browser.
const Editor = dynamic(() => import("./Editor"), {
  ssr: false,
  loading: () => (
    <div className="flex h-screen items-center justify-center bg-[#F8FAFC]">
      <div className="flex flex-col items-center gap-3 text-slate-500">
        <LogoMark size={56} className="animate-pulse" />
        <span className="text-sm font-medium">Memuat Berkas…</span>
      </div>
    </div>
  ),
});

export default function AppShell() {
  return <Editor />;
}

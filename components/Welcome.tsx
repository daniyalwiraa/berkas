"use client";

import { useState } from "react";
import type { LucideIcon } from "lucide-react";
import {
  Combine,
  FileArchive,
  FileImage,
  FolderOpen,
  Highlighter,
  Images,
  Scissors,
  ShieldCheck,
  Signature,
  Stamp,
  Type,
  Zap,
} from "lucide-react";
import type { ModalKind, RibbonTab } from "@/types";
import { useEditor } from "@/lib/store";
import { ANY_ACCEPT, IMAGE_ACCEPT, PDF_ACCEPT, loadFiles, pickFiles } from "@/lib/actions";
import { LogoMark } from "./Logo";

const FEATURES: { icon: LucideIcon; title: string; desc: string; tone: "blue" | "pink"; tab: RibbonTab; modal?: ModalKind; images?: boolean; multi?: boolean }[] = [
  { icon: Highlighter, title: "Anotasi", desc: "Stabilo, coret, pena, bentuk, catatan", tone: "blue", tab: "annotate" },
  { icon: Type, title: "Edit Teks & Gambar", desc: "Kotak teks, sisipkan gambar", tone: "pink", tab: "edit" },
  { icon: Signature, title: "Tanda Tangan", desc: "Gambar, ketik, atau unggah", tone: "blue", tab: "edit", modal: "signature" },
  { icon: Combine, title: "Gabung PDF", desc: "Satukan banyak file sekaligus", tone: "pink", tab: "page", multi: true },
  { icon: Scissors, title: "Pisah & Ekstrak", desc: "Ambil halaman tertentu", tone: "blue", tab: "page", modal: "split" },
  { icon: FileArchive, title: "Kompres", desc: "Kecilkan ukuran file", tone: "pink", tab: "convert", modal: "compress" },
  { icon: Stamp, title: "Watermark", desc: "Tandai semua halaman", tone: "blue", tab: "edit", modal: "watermark" },
  { icon: FileImage, title: "PDF → Gambar", desc: "PNG / JPG dalam ZIP", tone: "pink", tab: "convert", modal: "toImages" },
  { icon: Images, title: "Gambar → PDF", desc: "JPG / PNG jadi satu PDF", tone: "blue", tab: "convert", images: true },
];

export function Welcome() {
  const [over, setOver] = useState(false);

  const start = async (f: (typeof FEATURES)[number]) => {
    const files = await pickFiles(f.images ? IMAGE_ACCEPT : f.multi ? ANY_ACCEPT : PDF_ACCEPT, f.images || f.multi);
    if (!files.length) return;
    await loadFiles(files, "replace");
    if (useEditor.getState().pages.length) useEditor.getState().set({ tab: f.tab, modal: f.modal ?? null });
  };

  return (
    <div
      className="flex min-h-screen flex-col bg-[#F8FAFC]"
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={(e) => { if (e.currentTarget === e.target) setOver(false); }}
      onDrop={(e) => { e.preventDefault(); setOver(false); if (e.dataTransfer.files.length) loadFiles(Array.from(e.dataTransfer.files), "replace"); }}
    >
      <header className="flex items-center justify-between px-8 py-5">
        <div className="flex items-center gap-2.5">
          <LogoMark size={38} />
          <div>
            <div className="text-lg font-extrabold leading-none tracking-tight brand-text">Berkas</div>
            <div className="mt-1 text-[11px] font-medium leading-none text-slate-400">Editor PDF lokal</div>
          </div>
        </div>
        <div className="flex items-center gap-2 rounded-2xl bg-white px-3.5 py-2 text-xs font-semibold text-slate-600 shadow-sm ring-1 ring-[#E2E8F0]">
          <ShieldCheck size={15} className="text-blue-600" /> 100% diproses di perangkat Anda
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-center px-8 pb-12 pt-6">
        <h1 className="text-center text-4xl font-extrabold tracking-tight text-slate-900">
          Edit PDF dengan <span className="brand-text">cepat & privat</span>
        </h1>
        <p className="mt-3 max-w-xl text-center text-[15px] leading-relaxed text-slate-500">
          Anotasi, tanda tangan, gabung, pisah, kompres, dan konversi — semuanya berjalan di browser. Tanpa unggah, tanpa batas ukuran server.
        </p>

        <div
          className={`mt-8 flex w-full flex-col items-center rounded-3xl border-2 border-dashed bg-white px-8 py-12 transition ${
            over ? "scale-[1.01] border-pink-400 bg-pink-50/40" : "border-blue-200"
          }`}
        >
          <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-3xl bg-gradient-to-br from-blue-50 to-pink-50">
            <FolderOpen size={30} className="text-blue-600" />
          </div>
          <button
            onClick={async () => { const f = await pickFiles(ANY_ACCEPT); if (f.length) loadFiles(f, "replace"); }}
            className="flex h-12 items-center gap-2.5 rounded-2xl px-7 text-[15px] font-bold text-white shadow-lg shadow-pink-200/70 transition brand-gradient hover:brightness-110 active:scale-[.98]"
          >
            <FolderOpen size={19} /> Buka PDF
          </button>
          <p className="mt-3 text-sm text-slate-400">atau seret & lepas file PDF / gambar ke sini · pilih beberapa file untuk menggabung</p>
          <div className="mt-5 flex items-center gap-4 text-xs font-medium text-slate-400">
            <span className="flex items-center gap-1.5"><Zap size={14} className="text-pink-500" /> Instan</span>
            <span className="flex items-center gap-1.5"><ShieldCheck size={14} className="text-blue-600" /> File tidak meninggalkan perangkat</span>
          </div>
        </div>

        <div className="mt-8 grid w-full grid-cols-3 gap-3">
          {FEATURES.map((f) => (
            <button
              key={f.title}
              onClick={() => start(f)}
              className="group flex items-center gap-3.5 rounded-3xl bg-white p-4 text-left shadow-sm ring-1 ring-[#E2E8F0] transition hover:-translate-y-0.5 hover:shadow-md hover:ring-blue-200"
            >
              <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${f.tone === "blue" ? "bg-blue-50 text-blue-600" : "bg-pink-50 text-pink-600"}`}>
                <f.icon size={21} />
              </span>
              <span>
                <span className="block text-sm font-bold text-slate-800">{f.title}</span>
                <span className="block text-xs text-slate-500">{f.desc}</span>
              </span>
            </button>
          ))}
        </div>
      </main>
    </div>
  );
}

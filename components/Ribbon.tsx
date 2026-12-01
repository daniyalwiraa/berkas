"use client";

import type { LucideIcon } from "lucide-react";
import {
  Circle,
  Combine,
  Download,
  FileArchive,
  FileImage,
  FileOutput,
  FilePlus,
  FilePlus2,
  FolderOpen,
  Hand,
  Highlighter,
  ImagePlus,
  Images,
  Keyboard,
  Maximize,
  Minus,
  MousePointer2,
  MoveHorizontal,
  MoveUpRight,
  PenLine,
  Redo2,
  RotateCcw,
  RotateCw,
  Rows3,
  RectangleVertical,
  Scissors,
  Search,
  Signature,
  Square,
  Stamp,
  StickyNote,
  Strikethrough,
  Trash2,
  Type,
  Underline,
  Undo2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type { RibbonTab, Tool } from "@/types";
import { useEditor } from "@/lib/store";
import { ANY_ACCEPT, IMAGE_ACCEPT, exportPdf, loadFiles, pickFiles, startImagePlacement } from "@/lib/actions";
import { computeFit, zoomStep } from "./Workspace";
import { Logo } from "./Logo";

const TABS: { id: RibbonTab; label: string }[] = [
  { id: "home", label: "Beranda" },
  { id: "annotate", label: "Anotasi" },
  { id: "edit", label: "Edit" },
  { id: "page", label: "Halaman" },
  { id: "convert", label: "Konversi & Alat" },
];

type Tone = "blue" | "pink";

function RibbonButton(props: {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
  tone?: Tone;
  title?: string;
}) {
  const { icon: Icon, label, onClick, active, disabled, tone = "blue", title } = props;
  const toneCls =
    tone === "blue"
      ? active ? "bg-blue-600 text-white shadow-sm shadow-blue-200" : "bg-blue-50 text-blue-600 group-hover:bg-blue-100"
      : active ? "bg-pink-500 text-white shadow-sm shadow-pink-200" : "bg-pink-50 text-pink-600 group-hover:bg-pink-100";
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title ?? label}
      className={`group flex w-[68px] flex-col items-center justify-start gap-1 self-start rounded-2xl px-1 py-1.5 transition disabled:pointer-events-none disabled:opacity-40 ${
        active ? "bg-slate-50" : "hover:bg-slate-50"
      }`}
    >
      <span className={`flex h-9 w-9 items-center justify-center rounded-xl transition ${toneCls}`}>
        <Icon size={18} strokeWidth={2} />
      </span>
      <span className={`flex h-[26px] items-start justify-center text-center text-[11px] font-semibold leading-[13px] ${active ? "text-slate-900" : "text-slate-600"}`}>{label}</span>
    </button>
  );
}

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center border-r border-[#E2E8F0] px-2 last:border-r-0">
      <div className="flex items-start gap-0.5">{children}</div>
      <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">{label}</span>
    </div>
  );
}

export function Ribbon() {
  const tab = useEditor((s) => s.tab);
  const tool = useEditor((s) => s.tool);
  const zoom = useEditor((s) => s.zoom);
  const viewMode = useEditor((s) => s.viewMode);
  const docName = useEditor((s) => s.docName);
  const dirty = useEditor((s) => s.dirty);
  const canUndo = useEditor((s) => s.past.length > 0);
  const canRedo = useEditor((s) => s.future.length > 0);
  const watermark = useEditor((s) => s.watermark);
  const st = useEditor.getState;

  const T = (t: Tool, icon: LucideIcon, label: string, tone: Tone = "blue", title?: string) => (
    <RibbonButton icon={icon} label={label} tone={tone} active={tool === t} title={title} onClick={() => st().setTool(tool === t && t !== "select" ? "select" : t)} />
  );

  const targetPages = () => {
    const s = st();
    return s.selectedPages.length ? s.selectedPages : s.pages[s.currentPage] ? [s.pages[s.currentPage].id] : [];
  };

  const addFiles = async (accept: string) => {
    const files = await pickFiles(accept);
    if (files.length) loadFiles(files, "append");
  };

  return (
    <header className="shrink-0 border-b border-[#E2E8F0] bg-white">
      {/* Baris atas: logo, tab, aksi */}
      <div className="flex h-14 items-center gap-6 px-4">
        <Logo />
        <nav className="flex items-center gap-1 rounded-2xl bg-slate-100/80 p-1">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => st().set({ tab: t.id })}
              className={`relative rounded-xl px-3.5 py-1.5 text-[13px] font-semibold transition ${
                tab === t.id ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"
              }`}
            >
              {t.label}
              {tab === t.id && <span className="absolute inset-x-3 -bottom-[3px] h-[3px] rounded-full brand-gradient" />}
            </button>
          ))}
        </nav>
        <div className="min-w-0 flex-1 truncate text-center text-sm font-semibold text-slate-600" title={docName ?? ""}>
          {docName}
          {dirty && <span className="ml-1.5 inline-block h-2 w-2 rounded-full bg-pink-500 align-middle" title="Ada perubahan belum diekspor" />}
        </div>
        <div className="flex items-center gap-1">
          <button title="Urungkan (Ctrl+Z)" disabled={!canUndo} onClick={() => st().undo()} className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 transition hover:bg-blue-50 hover:text-blue-600 disabled:opacity-35 disabled:hover:bg-transparent">
            <Undo2 size={18} />
          </button>
          <button title="Ulangi (Ctrl+Y)" disabled={!canRedo} onClick={() => st().redo()} className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 transition hover:bg-blue-50 hover:text-blue-600 disabled:opacity-35 disabled:hover:bg-transparent">
            <Redo2 size={18} />
          </button>
          <button title="Pintasan keyboard" onClick={() => st().set({ modal: "shortcuts" })} className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 transition hover:bg-blue-50 hover:text-blue-600">
            <Keyboard size={18} />
          </button>
          <button
            onClick={exportPdf}
            title="Export / Download PDF (Ctrl+S)"
            className="ml-2 flex h-10 items-center gap-2 rounded-2xl px-4 text-sm font-bold text-white shadow-md shadow-pink-200/60 transition brand-gradient hover:brightness-110 active:scale-[.98]"
          >
            <Download size={17} strokeWidth={2.4} />
            Export PDF
          </button>
        </div>
      </div>

      {/* Baris alat */}
      <div className="berkas-scroll flex h-[92px] items-center overflow-x-auto px-2 pb-1">
        {tab === "home" && (
          <>
            <Group label="File">
              <RibbonButton icon={FolderOpen} label="Buka" onClick={async () => { const f = await pickFiles(ANY_ACCEPT); if (f.length) loadFiles(f, "replace"); }} />
              <RibbonButton icon={FilePlus2} label="Tambah" tone="pink" title="Tambah PDF/gambar ke dokumen" onClick={() => addFiles(ANY_ACCEPT)} />
            </Group>
            <Group label="Alat">
              {T("select", MousePointer2, "Pilih", "blue", "Pilih & pindahkan objek (V)")}
              {T("hand", Hand, "Geser", "blue", "Geser tampilan (H)")}
            </Group>
            <Group label="Tampilan">
              <RibbonButton icon={ZoomOut} label="Perkecil" onClick={() => st().set({ zoom: zoomStep(zoom, -1) })} />
              <RibbonButton icon={ZoomIn} label="Perbesar" onClick={() => st().set({ zoom: zoomStep(zoom, 1) })} />
              <RibbonButton icon={MoveHorizontal} label="Lebar Penuh" onClick={() => st().set({ zoom: computeFit("width") })} />
              <RibbonButton icon={Maximize} label="Hal. Penuh" onClick={() => st().set({ zoom: computeFit("page") })} />
              <RibbonButton icon={Rows3} label="Gulir" active={viewMode === "continuous"} onClick={() => { st().set({ viewMode: "continuous" }); st().goToPage(st().currentPage); }} />
              <RibbonButton icon={RectangleVertical} label="Tunggal" active={viewMode === "single"} onClick={() => st().set({ viewMode: "single" })} />
            </Group>
            <Group label="Navigasi">
              <RibbonButton icon={Search} label="Cari Teks" tone="pink" title="Cari teks (Ctrl+F)" onClick={() => st().set({ searchOpen: true })} />
            </Group>
          </>
        )}

        {tab === "annotate" && (
          <>
            <Group label="Pilih">{T("select", MousePointer2, "Pilih")}</Group>
            <Group label="Markup Teks">
              {T("highlight", Highlighter, "Stabilo", "pink", "Highlight teks — seret di atas teks")}
              {T("strikeout", Strikethrough, "Coret", "pink", "Coret teks — seret di atas teks")}
              {T("underline", Underline, "Garis Bawah", "pink", "Garis bawah — seret di atas teks")}
            </Group>
            <Group label="Gambar Bebas">
              {T("ink", PenLine, "Pena", "blue", "Gambar bebas (P)")}
            </Group>
            <Group label="Bentuk">
              {T("rect", Square, "Kotak")}
              {T("ellipse", Circle, "Lingkaran")}
              {T("arrow", MoveUpRight, "Panah")}
              {T("line", Minus, "Garis")}
            </Group>
            <Group label="Komentar">{T("note", StickyNote, "Catatan", "pink", "Sticky note (N)")}</Group>
          </>
        )}

        {tab === "edit" && (
          <>
            <Group label="Pilih">{T("select", MousePointer2, "Pilih")}</Group>
            <Group label="Sisipkan">
              {T("text", Type, "Teks", "blue", "Tambah kotak teks (T)")}
              <RibbonButton icon={ImagePlus} label="Gambar" active={tool === "image" && !st().pendingImage?.isSignature} onClick={startImagePlacement} />
            </Group>
            <Group label="Tanda Tangan">
              <RibbonButton icon={Signature} label="Tanda Tangan" tone="pink" onClick={() => st().set({ modal: "signature" })} />
            </Group>
            <Group label="Dokumen">
              <RibbonButton icon={Stamp} label="Watermark" tone="pink" active={!!watermark} onClick={() => st().set({ modal: "watermark" })} />
            </Group>
          </>
        )}

        {tab === "page" && (
          <>
            <Group label="Putar">
              <RibbonButton icon={RotateCcw} label="Putar Kiri" title="Putar 90° berlawanan jarum jam" onClick={() => st().rotatePages(targetPages(), -90)} />
              <RibbonButton icon={RotateCw} label="Putar Kanan" title="Putar 90° searah jarum jam" onClick={() => st().rotatePages(targetPages(), 90)} />
              <RibbonButton icon={RotateCw} label="Putar 180°" onClick={() => st().rotatePages(targetPages(), 180)} />
            </Group>
            <Group label="Kelola">
              <RibbonButton icon={Trash2} label="Hapus" tone="pink" title="Hapus halaman terpilih/aktif" onClick={() => st().deletePages(targetPages())} />
              <RibbonButton icon={FilePlus} label="Hal. Kosong" title="Sisipkan halaman kosong setelah halaman aktif" onClick={() => st().insertBlankPage(st().currentPage)} />
            </Group>
            <Group label="Gabung & Pisah">
              <RibbonButton icon={Combine} label="Gabung PDF" onClick={() => addFiles(ANY_ACCEPT)} />
              <RibbonButton icon={Scissors} label="Pisah" tone="pink" onClick={() => st().set({ modal: "split" })} />
              <RibbonButton icon={FileOutput} label="Ekstrak" tone="pink" title="Ekstrak halaman ke PDF baru" onClick={() => st().set({ modal: "split" })} />
            </Group>
          </>
        )}

        {tab === "convert" && (
          <>
            <Group label="Optimasi">
              <RibbonButton icon={FileArchive} label="Kompres" onClick={() => st().set({ modal: "compress" })} />
            </Group>
            <Group label="Konversi">
              <RibbonButton icon={FileImage} label="PDF → Gambar" tone="pink" onClick={() => st().set({ modal: "toImages" })} />
              <RibbonButton icon={Images} label="Gambar → PDF" tone="pink" title="Tambahkan gambar sebagai halaman PDF" onClick={() => addFiles(IMAGE_ACCEPT)} />
            </Group>
            <Group label="Keamanan">
              <RibbonButton icon={Stamp} label="Watermark" active={!!watermark} onClick={() => st().set({ modal: "watermark" })} />
            </Group>
          </>
        )}
      </div>
    </header>
  );
}

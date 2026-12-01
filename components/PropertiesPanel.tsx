"use client";

import {
  Bold,
  BringToFront,
  Copy,
  FileText,
  Italic,
  SendToBack,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import type { Annotation, FontFamily, ToolStyle } from "@/types";
import { useEditor } from "@/lib/store";
import { FONT_LABEL, measureText } from "@/lib/fonts";
import { displaySize, uid } from "@/lib/geometry";

let lastPatch = { key: "", t: 0 };

const SWATCHES = ["#0F172A", "#2563EB", "#EC4899", "#EF4444", "#F59E0B", "#10B981", "#8B5CF6", "#FFFFFF"];
const HIGHLIGHTS = ["#FDE047", "#86EFAC", "#93C5FD", "#F9A8D4", "#FDBA74", "#C4B5FD"];

const TOOL_TITLES: Record<string, string> = {
  select: "Pilih", hand: "Geser", highlight: "Stabilo", strikeout: "Coret", underline: "Garis Bawah", ink: "Pena",
  rect: "Kotak", ellipse: "Lingkaran", arrow: "Panah", line: "Garis", note: "Catatan", text: "Teks", image: "Gambar",
};

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="border-b border-[#E2E8F0] px-4 py-3.5 last:border-b-0">
      <div className="mb-2.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">{title}</div>
      {children}
    </div>
  );
}

function ColorPicker({ value, onChange, palette = SWATCHES, allowNone }: { value: string | null; onChange: (c: string | null) => void; palette?: string[]; allowNone?: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {allowNone && (
        <button
          title="Tanpa isi"
          onClick={() => onChange(null)}
          className={`relative h-7 w-7 overflow-hidden rounded-lg border border-slate-200 bg-white ${value === null ? "ring-2 ring-blue-500 ring-offset-1" : ""}`}
        >
          <span className="absolute left-1/2 top-[-2px] h-[34px] w-[2px] -translate-x-1/2 rotate-45 bg-pink-500" />
        </button>
      )}
      {palette.map((c) => (
        <button
          key={c}
          title={c}
          onClick={() => onChange(c)}
          className={`h-7 w-7 rounded-lg border border-black/10 transition hover:scale-110 ${value?.toUpperCase() === c ? "ring-2 ring-blue-500 ring-offset-1" : ""}`}
          style={{ background: c }}
        />
      ))}
      <label className="relative h-7 w-7 cursor-pointer overflow-hidden rounded-lg border border-slate-200 bg-[conic-gradient(red,yellow,lime,aqua,blue,magenta,red)]" title="Warna kustom">
        <input type="color" value={value ?? "#000000"} onChange={(e) => onChange(e.target.value.toUpperCase())} className="absolute inset-0 cursor-pointer opacity-0" />
      </label>
    </div>
  );
}

function Slider({ label, value, min, max, step = 1, unit = "", onChange }: { label: string; value: number; min: number; max: number; step?: number; unit?: string; onChange: (v: number) => void }) {
  return (
    <label className="block">
      <div className="mb-1 flex justify-between text-xs font-medium text-slate-600">
        <span>{label}</span>
        <span className="rounded-md bg-slate-100 px-1.5 font-semibold text-slate-700">{Number.isInteger(value) ? value : value.toFixed(1)}{unit}</span>
      </div>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full" />
    </label>
  );
}

export function PropertiesPanel() {
  const tool = useEditor((s) => s.tool);
  const style = useEditor((s) => s.style);
  const selected = useEditor((s) => s.annotations.find((a) => a.id === s.selectedId));
  const pages = useEditor((s) => s.pages);
  const currentPage = useEditor((s) => s.currentPage);
  const sources = useEditor((s) => s.sources);
  const annCount = useEditor((s) => s.annotations.length);
  const watermark = useEditor((s) => s.watermark);
  const st = useEditor.getState;

  // Edit objek terpilih (riwayat dicatat sekali per objek) + simpan sebagai gaya default.
  const patchSel = (patch: Partial<Annotation>, stylePatch?: Partial<ToolStyle>) => {
    if (selected) {
      let p = patch;
      if (selected.type === "text" && ("fontSize" in p || "font" in p || "bold" in p || "italic" in p)) {
        const next = { ...selected, ...p } as typeof selected;
        const m = measureText(next.text || "M", next.fontSize, next.font, next.bold, next.italic);
        p = { ...p, w: Math.max(m.w, next.fontSize * 2), h: m.h };
      }
      // Perubahan beruntun (mis. menggeser slider) digabung menjadi satu langkah undo.
      const key = `${selected.id}:${Object.keys(patch).join(",")}`;
      const now = Date.now();
      const merge = lastPatch.key === key && now - lastPatch.t < 1000;
      lastPatch = { key, t: now };
      st().updateAnnotation(selected.id, p, !merge);
    }
    if (stylePatch) st().setStyle(stylePatch);
  };

  const kind = selected?.type ?? tool;
  const title = selected ? `${TOOL_TITLES[selected.type] ?? "Objek"} terpilih` : TOOL_TITLES[tool] ?? "Properti";

  const isShape = kind === "rect" || kind === "ellipse";
  const isStroke = isShape || kind === "line" || kind === "arrow" || kind === "ink";
  const isMarkup = kind === "highlight" || kind === "strikeout" || kind === "underline";

  const color = selected
    ? "color" in selected ? selected.color : "stroke" in selected ? selected.stroke : style.color
    : isMarkup ? (kind === "highlight" ? style.highlightColor : style.markupColor) : kind === "note" ? style.noteColor : style.color;

  const showDoc = !selected && (tool === "select" || tool === "hand");
  const page = pages[currentPage];

  return (
    <aside className="berkas-scroll flex w-[264px] shrink-0 flex-col overflow-y-auto border-l border-[#E2E8F0] bg-white">
      <div className="flex items-center gap-2.5 border-b border-[#E2E8F0] px-4 py-3.5">
        <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
          {showDoc ? <FileText size={16} /> : <SlidersHorizontal size={16} />}
        </span>
        <div>
          <div className="text-sm font-bold text-slate-800">{showDoc ? "Dokumen" : title}</div>
          <div className="text-[11px] text-slate-400">{showDoc ? "Info & tips" : selected ? "Ubah properti objek" : "Gaya untuk objek baru"}</div>
        </div>
      </div>

      {showDoc && page && (
        <>
          <Section title="Ringkasan">
            <dl className="grid grid-cols-2 gap-2 text-xs">
              <Info label="Halaman" value={String(pages.length)} />
              <Info label="Anotasi" value={String(annCount)} />
              <Info label="Ukuran hal." value={`${Math.round(displaySize(page).w * 0.3528)}×${Math.round(displaySize(page).h * 0.3528)} mm`} />
              <Info label="Watermark" value={watermark ? "Aktif" : "—"} />
            </dl>
            <div className="mt-3 space-y-1">
              {Object.values(sources).map((s) => (
                <div key={s.id} className="flex items-center gap-2 truncate rounded-xl bg-slate-50 px-2.5 py-1.5 text-xs text-slate-600" title={s.name}>
                  <FileText size={13} className="shrink-0 text-pink-500" />
                  <span className="truncate">{s.name}</span>
                  <span className="ml-auto shrink-0 text-slate-400">{s.pageCount} hal</span>
                </div>
              ))}
            </div>
          </Section>
          <Section title="Privasi">
            <div className="flex gap-2.5 rounded-2xl bg-gradient-to-br from-blue-50 to-pink-50 p-3 text-xs leading-relaxed text-slate-600">
              <ShieldCheck size={18} className="mt-0.5 shrink-0 text-blue-600" />
              Semua pemrosesan berjalan di browser Anda. File tidak pernah diunggah ke server.
            </div>
          </Section>
          <Section title="Tips">
            <ul className="space-y-1.5 text-xs leading-relaxed text-slate-500">
              <li>• Seret thumbnail untuk mengurutkan ulang halaman.</li>
              <li>• Ctrl/Shift + klik thumbnail untuk memilih banyak halaman.</li>
              <li>• Klik ganda teks untuk mengeditnya.</li>
              <li>• Ctrl + scroll untuk zoom, Delete untuk hapus objek.</li>
              <li>• Seret file PDF/gambar ke panel halaman untuk menggabung.</li>
            </ul>
          </Section>
        </>
      )}

      {!showDoc && (
        <>
          {(kind === "text" || (selected?.type === "text")) && (
            <Section title="Teks">
              <select
                value={selected?.type === "text" ? selected.font : style.font}
                onChange={(e) => patchSel({ font: e.target.value as FontFamily } as Partial<Annotation>, { font: e.target.value as FontFamily })}
                className="mb-3 h-9 w-full rounded-xl border border-[#E2E8F0] bg-slate-50 px-2.5 text-sm font-medium text-slate-700 outline-none focus:border-blue-400"
              >
                {(Object.keys(FONT_LABEL) as FontFamily[]).map((f) => (
                  <option key={f} value={f}>{FONT_LABEL[f]}</option>
                ))}
              </select>
              <div className="mb-3 flex items-center gap-2">
                <input
                  type="number"
                  min={4}
                  max={200}
                  value={Math.round((selected?.type === "text" ? selected.fontSize : style.fontSize) * 10) / 10}
                  onChange={(e) => {
                    const v = Math.max(4, Math.min(200, Number(e.target.value) || 12));
                    patchSel({ fontSize: v } as Partial<Annotation>, { fontSize: v });
                  }}
                  className="h-9 w-20 rounded-xl border border-[#E2E8F0] bg-slate-50 px-2.5 text-sm font-semibold text-slate-700 outline-none focus:border-blue-400"
                  aria-label="Ukuran font"
                />
                <span className="text-xs text-slate-400">pt</span>
                <div className="ml-auto flex gap-1">
                  {(["bold", "italic"] as const).map((k) => {
                    const on = selected?.type === "text" ? selected[k] : style[k];
                    const Icon = k === "bold" ? Bold : Italic;
                    return (
                      <button
                        key={k}
                        title={k === "bold" ? "Tebal" : "Miring"}
                        onClick={() => patchSel({ [k]: !on } as Partial<Annotation>, { [k]: !on })}
                        className={`flex h-9 w-9 items-center justify-center rounded-xl transition ${on ? "bg-blue-600 text-white" : "bg-blue-50 text-blue-600 hover:bg-blue-100"}`}
                      >
                        <Icon size={16} />
                      </button>
                    );
                  })}
                </div>
              </div>
            </Section>
          )}

          {(kind === "text" || isStroke || isMarkup || kind === "note") && (
            <Section title={isMarkup && kind === "highlight" ? "Warna stabilo" : isShape ? "Warna garis" : "Warna"}>
              <ColorPicker
                value={color}
                palette={kind === "highlight" ? HIGHLIGHTS : SWATCHES}
                onChange={(c) => {
                  if (!c) return;
                  if (isMarkup) patchSel({ color: c } as Partial<Annotation>, kind === "highlight" ? { highlightColor: c } : { markupColor: c });
                  else if (kind === "note") patchSel({ color: c } as Partial<Annotation>, { noteColor: c });
                  else if (kind === "text") patchSel({ color: c } as Partial<Annotation>, { color: c });
                  else patchSel({ stroke: c } as Partial<Annotation>, { color: c });
                }}
              />
            </Section>
          )}

          {isShape && (
            <Section title="Warna isi">
              <ColorPicker
                allowNone
                value={selected && "fill" in selected ? selected.fill : style.fill}
                onChange={(c) => patchSel({ fill: c } as Partial<Annotation>, { fill: c })}
              />
            </Section>
          )}

          {(isStroke || kind === "text" || kind === "image" || isMarkup) && (
            <Section title="Pengaturan">
              <div className="space-y-3">
                {isStroke && (
                  <Slider
                    label="Ketebalan"
                    min={kind === "rect" || kind === "ellipse" ? 0 : 0.5}
                    max={20}
                    step={0.5}
                    unit=" pt"
                    value={selected && "strokeWidth" in selected ? selected.strokeWidth : style.strokeWidth}
                    onChange={(v) => patchSel({ strokeWidth: v } as Partial<Annotation>, { strokeWidth: v })}
                  />
                )}
                <Slider
                  label="Opasitas"
                  min={5}
                  max={100}
                  unit="%"
                  value={Math.round((selected ? selected.opacity : style.opacity) * 100)}
                  onChange={(v) => patchSel({ opacity: v / 100 }, isMarkup ? undefined : { opacity: v / 100 })}
                />
              </div>
            </Section>
          )}

          {kind === "image" && !selected && (
            <Section title="Petunjuk">
              <p className="text-xs leading-relaxed text-slate-500">Klik di halaman untuk menempatkan gambar. Seret sudutnya untuk mengubah ukuran (rasio terkunci).</p>
            </Section>
          )}
          {isMarkup && !selected && (
            <Section title="Petunjuk">
              <p className="text-xs leading-relaxed text-slate-500">Seret kursor di atas teks. Tanda akan menempel otomatis ke baris teks. Pada PDF hasil scan, area yang diseret yang akan ditandai.</p>
            </Section>
          )}

          {selected && (
            <Section title="Aksi">
              <div className="grid grid-cols-2 gap-2">
                <ActionBtn icon={Copy} label="Duplikat" onClick={() => duplicate(selected)} />
                <ActionBtn icon={Trash2} label="Hapus" tone="pink" onClick={() => st().removeAnnotation(selected.id)} />
                <ActionBtn icon={BringToFront} label="Ke depan" onClick={() => reorder(selected.id, "front")} />
                <ActionBtn icon={SendToBack} label="Ke belakang" onClick={() => reorder(selected.id, "back")} />
              </div>
            </Section>
          )}
        </>
      )}
    </aside>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-slate-50 px-2.5 py-2">
      <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{label}</dt>
      <dd className="mt-0.5 truncate text-sm font-bold text-slate-700">{value}</dd>
    </div>
  );
}

function ActionBtn({ icon: Icon, label, onClick, tone = "blue" }: { icon: typeof Copy; label: string; onClick: () => void; tone?: "blue" | "pink" }) {
  return (
    <button
      onClick={onClick}
      className={`flex h-9 items-center justify-center gap-1.5 rounded-xl text-xs font-semibold transition ${
        tone === "blue" ? "bg-blue-50 text-blue-600 hover:bg-blue-100" : "bg-pink-50 text-pink-600 hover:bg-pink-100"
      }`}
    >
      <Icon size={15} /> {label}
    </button>
  );
}

export function duplicate(a: Annotation) {
  const off = 12;
  const st = useEditor.getState();
  let copy: Annotation;
  switch (a.type) {
    case "line":
    case "arrow":
      copy = { ...a, x1: a.x1 + off, y1: a.y1 + off, x2: a.x2 + off, y2: a.y2 + off };
      break;
    case "ink":
      copy = { ...a, points: a.points.map(([x, y]) => [x + off, y + off] as [number, number]) };
      break;
    case "highlight":
    case "strikeout":
    case "underline":
      copy = { ...a, rects: a.rects.map((r) => ({ ...r, y: r.y + off })) };
      break;
    default:
      copy = { ...a, x: a.x + off, y: a.y + off };
  }
  st.addAnnotation({ ...copy, id: uid() });
}

function reorder(id: string, where: "front" | "back") {
  useEditor.getState().commit((s) => {
    const a = s.annotations.find((x) => x.id === id);
    if (!a) return {};
    const rest = s.annotations.filter((x) => x.id !== id);
    return { annotations: where === "front" ? [...rest, a] : [a, ...rest] };
  });
}

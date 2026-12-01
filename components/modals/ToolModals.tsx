"use client";

import { useEffect, useMemo, useState } from "react";
import JSZip from "jszip";
import { Download, FileArchive, FileImage, Keyboard, LoaderCircle, Scissors, Stamp, Trash2 } from "lucide-react";
import type { Watermark } from "@/types";
import { useEditor } from "@/lib/store";
import { formatBytes, parseRanges } from "@/lib/geometry";
import { baseName, buildCurrent, downloadBlob } from "@/lib/actions";
import { COMPRESS_PRESETS, compressPdf, pdfToImagesZip, type CompressLevel } from "@/lib/pdf/raster";
import { Choice, GhostBtn, Modal, PrimaryBtn, inputCls } from "./Modal";

const close = () => useEditor.getState().set({ modal: null });

/* ───────────── Pisah / Ekstrak ───────────── */
export function SplitModal() {
  const pages = useEditor((s) => s.pages);
  const selected = useEditor((s) => s.selectedPages);
  const initial = useMemo(() => {
    if (selected.length) {
      return selected.map((id) => pages.findIndex((p) => p.id === id) + 1).filter((n) => n > 0).sort((a, b) => a - b).join(", ");
    }
    return pages.length > 1 ? `1-${Math.ceil(pages.length / 2)}` : "1";
  }, [pages, selected]);
  const [mode, setMode] = useState<"extract" | "ranges" | "every">("extract");
  const [ranges, setRanges] = useState(initial);
  const [working, setWorking] = useState(false);
  const groups = parseRanges(ranges, pages.length);

  const run = async () => {
    const st = useEditor.getState();
    setWorking(true);
    try {
      const name = baseName();
      if (mode === "extract") {
        if (!groups) return;
        const ids = groups.flat().map((i) => pages[i].id);
        downloadBlob(await buildCurrent(ids), `${name}-ekstrak.pdf`);
      } else {
        const sets = mode === "every" ? pages.map((_, i) => [i]) : groups ?? [];
        const zip = new JSZip();
        for (let k = 0; k < sets.length; k++) {
          const g = sets[k];
          const label = g.length === 1 ? `hal-${g[0] + 1}` : `hal-${g[0] + 1}-${g[g.length - 1] + 1}`;
          zip.file(`${name}-${String(k + 1).padStart(2, "0")}-${label}.pdf`, await buildCurrent(g.map((i) => pages[i].id)));
        }
        downloadBlob(await zip.generateAsync({ type: "blob" }), `${name}-terpisah.zip`, "application/zip");
      }
      st.toast("Berhasil! File sedang diunduh.", "success");
      close();
    } catch (e) {
      st.toast(`Gagal: ${(e as Error).message}`, "error");
    } finally {
      setWorking(false);
    }
  };

  const needRanges = mode !== "every";
  return (
    <Modal
      icon={Scissors}
      tone="pink"
      title="Pisah & Ekstrak Halaman"
      subtitle={`Dokumen berisi ${pages.length} halaman. Semua anotasi, rotasi, dan watermark ikut tersimpan.`}
      footer={
        <>
          <GhostBtn onClick={close}>Batal</GhostBtn>
          <PrimaryBtn onClick={run} disabled={working || (needRanges && !groups)}>
            {working ? <LoaderCircle size={16} className="animate-spin" /> : <Download size={16} />}
            {mode === "extract" ? "Ekstrak PDF" : "Pisah & Unduh ZIP"}
          </PrimaryBtn>
        </>
      }
    >
      <div className="space-y-2">
        <Choice active={mode === "extract"} onClick={() => setMode("extract")} title="Ekstrak halaman" desc="Ambil halaman tertentu menjadi satu PDF baru." />
        <Choice active={mode === "ranges"} onClick={() => setMode("ranges")} title="Pisah per rentang" desc="Setiap rentang (dipisah koma) menjadi file PDF tersendiri." />
        <Choice active={mode === "every"} onClick={() => setMode("every")} title="Pisah setiap halaman" desc={`Hasilkan ${pages.length} file PDF, satu per halaman.`} />
      </div>
      {needRanges && (
        <label className="mt-4 block pb-3">
          <span className="mb-1.5 block text-xs font-semibold text-slate-600">Halaman</span>
          <input value={ranges} onChange={(e) => setRanges(e.target.value)} className={`${inputCls} ${groups ? "" : "border-pink-400"}`} placeholder="mis. 1-3, 5, 8-10" />
          <span className={`mt-1.5 block text-xs ${groups ? "text-slate-400" : "text-pink-600"}`}>
            {groups
              ? `${groups.flat().length} halaman${mode === "ranges" ? ` → ${groups.length} file` : ""}. Gunakan "-" untuk rentang, "," untuk pemisah.`
              : `Format tidak valid. Nomor halaman harus 1–${pages.length}.`}
          </span>
        </label>
      )}
    </Modal>
  );
}

/* ───────────── Kompres ───────────── */
export function CompressModal() {
  const [level, setLevel] = useState<CompressLevel>("medium");
  const [orig, setOrig] = useState<Uint8Array | null>(null);
  const [result, setResult] = useState<Uint8Array | null>(null);
  const [progress, setProgress] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    buildCurrent().then((b) => alive && setOrig(b)).catch(() => {});
    return () => { alive = false; };
  }, []);

  const run = async () => {
    if (!orig) return;
    setProgress("Memulai…");
    setResult(null);
    try {
      const out = await compressPdf(orig, level, (d, t) => setProgress(`Halaman ${d} / ${t}`));
      setResult(out);
    } catch (e) {
      useEditor.getState().toast(`Kompresi gagal: ${(e as Error).message}`, "error");
    } finally {
      setProgress(null);
    }
  };

  const best = result && orig && result.length >= orig.length ? orig : result;
  const saving = result && orig ? Math.max(0, Math.round((1 - Math.min(result.length, orig.length) / orig.length) * 100)) : 0;

  return (
    <Modal
      icon={FileArchive}
      title="Kompres PDF"
      subtitle="Kecilkan ukuran file langsung di browser. Hasil memuat semua edit Anda."
      footer={
        <>
          <GhostBtn onClick={close}>Tutup</GhostBtn>
          {best ? (
            <PrimaryBtn onClick={() => { downloadBlob(best, `${baseName()}-kompres.pdf`); useEditor.getState().toast("PDF terkompres diunduh", "success"); }}>
              <Download size={16} /> Unduh ({formatBytes(best.length)})
            </PrimaryBtn>
          ) : (
            <PrimaryBtn onClick={run} disabled={!orig || !!progress}>
              {progress ? <LoaderCircle size={16} className="animate-spin" /> : <FileArchive size={16} />}
              {progress ?? "Kompres"}
            </PrimaryBtn>
          )}
        </>
      }
    >
      <div className="mb-3 flex items-center justify-between rounded-2xl bg-slate-50 px-4 py-3 text-sm">
        <span className="text-slate-500">Ukuran saat ini</span>
        <span className="font-bold text-slate-800">{orig ? formatBytes(orig.length) : <LoaderCircle size={14} className="animate-spin" />}</span>
      </div>
      <div className="space-y-2">
        {(Object.keys(COMPRESS_PRESETS) as CompressLevel[]).map((k) => (
          <Choice
            key={k}
            active={level === k}
            onClick={() => { setLevel(k); setResult(null); }}
            title={`${COMPRESS_PRESETS[k].label}${k === "medium" ? " (disarankan)" : ""}`}
            desc={COMPRESS_PRESETS[k].desc}
            badge={k === "low" ? "Lossless" : k === "medium" ? "150 DPI" : "96 DPI"}
          />
        ))}
      </div>
      {level !== "low" && <p className="mt-3 text-xs leading-relaxed text-slate-400">Level sedang & tinggi mengubah halaman menjadi gambar, sehingga teks tidak lagi bisa dipilih/dicari.</p>}
      {result && orig && (
        <div className="my-3 rounded-2xl bg-gradient-to-r from-blue-50 to-pink-50 p-4">
          <div className="flex items-end justify-between">
            <div>
              <div className="text-xs font-medium text-slate-500">Hasil</div>
              <div className="text-xl font-extrabold text-slate-800">{formatBytes(Math.min(result.length, orig.length))}</div>
            </div>
            <div className="text-right text-2xl font-extrabold brand-text">−{saving}%</div>
          </div>
          {result.length >= orig.length && <p className="mt-2 text-xs text-slate-500">File sudah optimal — ukuran asli dipertahankan. Coba level yang lebih tinggi.</p>}
        </div>
      )}
      <div className="h-2" />
    </Modal>
  );
}

/* ───────────── Watermark ───────────── */
export function WatermarkModal() {
  const current = useEditor((s) => s.watermark);
  const [wm, setWm] = useState<Watermark>(
    current ?? { text: "RAHASIA", fontSize: 64, color: "#EC4899", opacity: 0.18, rotation: 35, mode: "center" },
  );
  const upd = (p: Partial<Watermark>) => setWm((w) => ({ ...w, ...p }));
  const apply = () => {
    useEditor.getState().commit(() => ({ watermark: { ...wm } }));
    useEditor.getState().toast("Watermark diterapkan ke semua halaman", "success");
    close();
  };
  return (
    <Modal
      icon={Stamp}
      tone="pink"
      title="Watermark Teks"
      subtitle="Diterapkan ke semua halaman. Pratinjau langsung terlihat di kanvas setelah diterapkan."
      footer={
        <>
          {current && (
            <button
              onClick={() => { useEditor.getState().commit(() => ({ watermark: null })); close(); }}
              className="mr-auto flex h-10 items-center gap-1.5 rounded-2xl px-3 text-sm font-semibold text-pink-600 hover:bg-pink-50"
            >
              <Trash2 size={15} /> Hapus watermark
            </button>
          )}
          <GhostBtn onClick={close}>Batal</GhostBtn>
          <PrimaryBtn onClick={apply} disabled={!wm.text.trim()}>
            <Stamp size={16} /> Terapkan
          </PrimaryBtn>
        </>
      }
    >
      <div className="grid grid-cols-[1fr_180px] gap-5 pb-3">
        <div className="space-y-3.5">
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-slate-600">Teks</span>
            <input value={wm.text} onChange={(e) => upd({ text: e.target.value })} className={inputCls} maxLength={60} />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <Choice active={wm.mode === "center"} onClick={() => upd({ mode: "center" })} title="Tengah" />
            <Choice active={wm.mode === "tile"} onClick={() => upd({ mode: "tile" })} title="Berulang" />
          </div>
          <Range label="Ukuran" value={wm.fontSize} min={12} max={160} unit=" pt" onChange={(v) => upd({ fontSize: v })} />
          <Range label="Opasitas" value={Math.round(wm.opacity * 100)} min={5} max={100} unit="%" onChange={(v) => upd({ opacity: v / 100 })} />
          <Range label="Rotasi" value={wm.rotation} min={-90} max={90} unit="°" onChange={(v) => upd({ rotation: v })} />
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-600">Warna</span>
            {["#EC4899", "#2563EB", "#EF4444", "#0F172A", "#94A3B8"].map((c) => (
              <button key={c} onClick={() => upd({ color: c })} className={`h-7 w-7 rounded-lg border border-black/10 ${wm.color === c ? "ring-2 ring-blue-500 ring-offset-1" : ""}`} style={{ background: c }} />
            ))}
            <input type="color" value={wm.color} onChange={(e) => upd({ color: e.target.value })} className="h-7 w-9 cursor-pointer rounded-lg" />
          </div>
        </div>
        <div className="relative flex aspect-[1/1.414] items-center justify-center overflow-hidden rounded-xl bg-white shadow ring-1 ring-slate-200">
          <div className="absolute inset-4 space-y-2">
            {Array.from({ length: 12 }).map((_, i) => <div key={i} className="h-1.5 rounded bg-slate-100" style={{ width: `${60 + ((i * 37) % 40)}%` }} />)}
          </div>
          <span
            className="relative whitespace-nowrap font-bold"
            style={{ color: wm.color, opacity: wm.opacity, transform: `rotate(${-wm.rotation}deg)`, fontSize: Math.max(8, wm.fontSize / 4.5) }}
          >
            {wm.text}
          </span>
        </div>
      </div>
    </Modal>
  );
}

function Range({ label, value, min, max, unit, onChange }: { label: string; value: number; min: number; max: number; unit: string; onChange: (v: number) => void }) {
  return (
    <label className="block">
      <div className="mb-1 flex justify-between text-xs font-semibold text-slate-600">
        <span>{label}</span>
        <span className="text-slate-500">{value}{unit}</span>
      </div>
      <input type="range" min={min} max={max} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full" />
    </label>
  );
}

/* ───────────── PDF → Gambar ───────────── */
export function ToImagesModal() {
  const count = useEditor((s) => s.pages.length);
  const [format, setFormat] = useState<"png" | "jpg">("png");
  const [scale, setScale] = useState(2);
  const [progress, setProgress] = useState<string | null>(null);

  const run = async () => {
    const st = useEditor.getState();
    setProgress("Menyiapkan…");
    try {
      const bytes = await buildCurrent();
      const zip = await pdfToImagesZip(bytes, { format, scale, baseName: baseName() }, (d, t) => setProgress(`Halaman ${d} / ${t}`));
      downloadBlob(zip, `${baseName()}-gambar.zip`, "application/zip");
      st.toast(`${count} gambar dikemas dalam ZIP`, "success");
      close();
    } catch (e) {
      st.toast(`Konversi gagal: ${(e as Error).message}`, "error");
    } finally {
      setProgress(null);
    }
  };

  return (
    <Modal
      icon={FileImage}
      tone="pink"
      title="PDF → Gambar"
      subtitle={`Setiap halaman (${count}) diubah menjadi gambar dan dikemas dalam satu file ZIP.`}
      footer={
        <>
          <GhostBtn onClick={close}>Batal</GhostBtn>
          <PrimaryBtn onClick={run} disabled={!!progress}>
            {progress ? <LoaderCircle size={16} className="animate-spin" /> : <Download size={16} />}
            {progress ?? "Konversi & Unduh ZIP"}
          </PrimaryBtn>
        </>
      }
    >
      <div className="mb-1.5 text-xs font-semibold text-slate-600">Format</div>
      <div className="mb-4 grid grid-cols-2 gap-2">
        <Choice active={format === "png"} onClick={() => setFormat("png")} title="PNG" desc="Tajam, tanpa kompresi." />
        <Choice active={format === "jpg"} onClick={() => setFormat("jpg")} title="JPG" desc="Ukuran lebih kecil." />
      </div>
      <div className="mb-1.5 text-xs font-semibold text-slate-600">Resolusi</div>
      <div className="grid grid-cols-3 gap-2 pb-3">
        {[{ s: 1, l: "Standar", d: "72 DPI" }, { s: 2, l: "Tinggi", d: "144 DPI" }, { s: 4.1667, l: "Cetak", d: "300 DPI" }].map((o) => (
          <Choice key={o.s} active={scale === o.s} onClick={() => setScale(o.s)} title={o.l} desc={o.d} />
        ))}
      </div>
    </Modal>
  );
}

/* ───────────── Pintasan ───────────── */
const SHORTCUTS: [string, string][] = [
  ["Ctrl + S", "Export / unduh PDF"],
  ["Ctrl + O", "Buka file"],
  ["Ctrl + Z", "Urungkan"],
  ["Ctrl + Y / Ctrl + Shift + Z", "Ulangi"],
  ["Ctrl + F", "Cari teks"],
  ["Ctrl + D", "Duplikat objek terpilih"],
  ["Delete / Backspace", "Hapus objek terpilih"],
  ["Panah (+Shift)", "Geser objek 1pt (10pt)"],
  ["Ctrl + / Ctrl −", "Perbesar / perkecil"],
  ["Ctrl + 0", "Lebar penuh"],
  ["PageUp / PageDown", "Halaman sebelumnya / berikutnya"],
  ["V · H · T · P · N", "Pilih · Geser · Teks · Pena · Catatan"],
  ["Esc", "Batalkan alat / pilihan"],
];

export function ShortcutsModal() {
  return (
    <Modal icon={Keyboard} title="Pintasan Keyboard" subtitle="Bekerja lebih cepat di PC.">
      <div className="divide-y divide-slate-100 pb-3">
        {SHORTCUTS.map(([k, d]) => (
          <div key={k} className="flex items-center justify-between py-2 text-sm">
            <span className="text-slate-600">{d}</span>
            <kbd className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700">{k}</kbd>
          </div>
        ))}
      </div>
    </Modal>
  );
}

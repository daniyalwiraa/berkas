"use client";

import { useEffect, useRef, useState } from "react";
import { Eraser, PenLine, Signature, Trash2, Type, Upload } from "lucide-react";
import { useEditor } from "@/lib/store";
import { IMAGE_ACCEPT, pickFiles, readImage } from "@/lib/actions";
import { SIGNATURE_FONT } from "@/lib/fonts";
import { GhostBtn, Modal, PrimaryBtn, inputCls } from "./Modal";

type Mode = "draw" | "type" | "upload";
const INKS = ["#0F172A", "#1D4ED8", "#BE185D"];
const STORE_KEY = "berkas-signatures";
const TYPE_FONTS = [
  { label: "Dancing Script", css: SIGNATURE_FONT, weight: 600 },
  { label: "Klasik miring", css: 'Georgia, "Times New Roman", serif', weight: 400, italic: true },
  { label: "Script sistem", css: '"Segoe Script", "Brush Script MT", "Snell Roundhand", cursive', weight: 400 },
];

/** Potong area transparan di sekeliling gambar. */
function trimCanvas(src: HTMLCanvasElement): HTMLCanvasElement | null {
  const ctx = src.getContext("2d")!;
  const { width, height } = src;
  const data = ctx.getImageData(0, 0, width, height).data;
  let minX = width, minY = height, maxX = -1, maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] > 8) {
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return null;
  const pad = 6;
  minX = Math.max(0, minX - pad); minY = Math.max(0, minY - pad);
  maxX = Math.min(width - 1, maxX + pad); maxY = Math.min(height - 1, maxY + pad);
  const out = document.createElement("canvas");
  out.width = maxX - minX + 1;
  out.height = maxY - minY + 1;
  out.getContext("2d")!.drawImage(src, minX, minY, out.width, out.height, 0, 0, out.width, out.height);
  return out;
}

function loadSaved(): string[] {
  try {
    return JSON.parse(localStorage.getItem(STORE_KEY) ?? "[]");
  } catch {
    return [];
  }
}
function saveSigs(list: string[]) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(list.slice(0, 6)));
  } catch {
    /* penyimpanan penuh / dinonaktifkan */
  }
}

export function SignatureModal() {
  const [mode, setMode] = useState<Mode>("draw");
  const [ink, setInk] = useState(INKS[0]);
  const [width, setWidth] = useState(3);
  const [name, setName] = useState("");
  const [fontIdx, setFontIdx] = useState(0);
  const [upload, setUpload] = useState<HTMLCanvasElement | null>(null);
  const [removeBg, setRemoveBg] = useState(true);
  const [saved, setSaved] = useState<string[]>(loadSaved);
  const [remember, setRemember] = useState(true);
  const [empty, setEmpty] = useState(true);
  const drawRef = useRef<HTMLCanvasElement>(null);
  const previewRef = useRef<HTMLCanvasElement>(null);
  const last = useRef<{ x: number; y: number; mx: number; my: number } | null>(null);

  // Render pratinjau untuk mode ketik/unggah
  useEffect(() => {
    const c = previewRef.current;
    if (!c || mode === "draw") return;
    const ctx = c.getContext("2d")!;
    ctx.clearRect(0, 0, c.width, c.height);
    if (mode === "type") {
      const f = TYPE_FONTS[fontIdx];
      const draw = () => {
        ctx.clearRect(0, 0, c.width, c.height);
        ctx.fillStyle = ink;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        let size = 120;
        const font = (s: number) => `${f.italic ? "italic " : ""}${f.weight} ${s}px ${f.css}`;
        ctx.font = font(size);
        while (size > 30 && ctx.measureText(name || "Tanda Tangan").width > c.width - 80) ctx.font = font((size -= 6));
        ctx.globalAlpha = name ? 1 : 0.25;
        ctx.fillText(name || "Tanda Tangan", c.width / 2, c.height / 2);
        ctx.globalAlpha = 1;
      };
      draw();
      document.fonts?.load(`${f.weight} 60px ${f.css}`).then(draw).catch(() => {});
    } else if (upload) {
      const s = Math.min((c.width - 40) / upload.width, (c.height - 40) / upload.height, 1);
      const w = upload.width * s, h = upload.height * s;
      const tmp = document.createElement("canvas");
      tmp.width = upload.width; tmp.height = upload.height;
      const tctx = tmp.getContext("2d")!;
      tctx.drawImage(upload, 0, 0);
      if (removeBg) {
        const img = tctx.getImageData(0, 0, tmp.width, tmp.height);
        const d = img.data;
        for (let i = 0; i < d.length; i += 4) {
          const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
          if (lum > 200) d[i + 3] = Math.max(0, Math.min(d[i + 3], (255 - lum) * 4.6));
        }
        tctx.putImageData(img, 0, 0);
      }
      ctx.drawImage(tmp, (c.width - w) / 2, (c.height - h) / 2, w, h);
    }
  }, [mode, name, fontIdx, ink, upload, removeBg]);

  const pos = (e: React.PointerEvent) => {
    const c = drawRef.current!;
    const r = c.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * c.width, y: ((e.clientY - r.top) / r.height) * c.height };
  };

  const onDown = (e: React.PointerEvent) => {
    const p = pos(e);
    last.current = { ...p, mx: p.x, my: p.y };
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    const ctx = drawRef.current!.getContext("2d")!;
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.arc(p.x, p.y, width, 0, Math.PI * 2);
    ctx.fill();
    setEmpty(false);
  };
  const onMove = (e: React.PointerEvent) => {
    if (!last.current) return;
    const ctx = drawRef.current!.getContext("2d")!;
    ctx.strokeStyle = ink;
    ctx.lineWidth = width * 2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    const evs = (e.nativeEvent as PointerEvent).getCoalescedEvents?.() ?? [e.nativeEvent];
    for (const ev of evs) {
      const p = pos(ev as unknown as React.PointerEvent);
      const l: { x: number; y: number; mx: number; my: number } = last.current;
      const mx: number = (l.x + p.x) / 2;
      const my: number = (l.y + p.y) / 2;
      ctx.beginPath();
      ctx.moveTo(l.mx, l.my);
      ctx.quadraticCurveTo(l.x, l.y, mx, my);
      ctx.stroke();
      last.current = { x: p.x, y: p.y, mx, my };
    }
  };

  const clear = () => {
    const c = drawRef.current;
    c?.getContext("2d")!.clearRect(0, 0, c.width, c.height);
    setEmpty(true);
  };

  const place = (dataUrl: string, w: number, h: number) => {
    const st = useEditor.getState();
    st.set({ modal: null, pendingImage: { dataUrl, w: w / 2, h: h / 2, isSignature: true }, tool: "image", selectedId: null });
    st.toast("Klik di halaman untuk menempatkan tanda tangan", "info");
  };

  const apply = () => {
    const src = mode === "draw" ? drawRef.current : previewRef.current;
    if (!src) return;
    if (mode === "type" && !name.trim()) return;
    const trimmed = trimCanvas(src);
    if (!trimmed) return;
    const url = trimmed.toDataURL("image/png");
    if (remember) {
      const next = [url, ...saved.filter((s) => s !== url)].slice(0, 6);
      saveSigs(next);
    }
    place(url, trimmed.width, trimmed.height);
  };

  const applySaved = (url: string) => {
    const img = new Image();
    img.onload = () => place(url, img.width, img.height);
    img.src = url;
  };

  const tabs: { id: Mode; label: string; icon: typeof PenLine }[] = [
    { id: "draw", label: "Gambar", icon: PenLine },
    { id: "type", label: "Ketik", icon: Type },
    { id: "upload", label: "Unggah", icon: Upload },
  ];

  const canApply = mode === "draw" ? !empty : mode === "type" ? !!name.trim() : !!upload;

  return (
    <Modal
      icon={Signature}
      tone="pink"
      title="Tanda Tangan Digital"
      subtitle="Buat tanda tangan, lalu klik di halaman untuk menempelkannya. Ukurannya bisa diatur setelah ditempel."
      width={640}
      footer={
        <>
          <label className="mr-auto flex items-center gap-2 text-xs font-medium text-slate-500">
            <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="accent-blue-600" />
            Simpan di perangkat ini
          </label>
          <GhostBtn onClick={() => useEditor.getState().set({ modal: null })}>Batal</GhostBtn>
          <PrimaryBtn onClick={apply} disabled={!canApply}>
            <Signature size={16} /> Tempel ke Dokumen
          </PrimaryBtn>
        </>
      }
    >
      {saved.length > 0 && (
        <div className="mb-4">
          <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">Tanda tangan tersimpan</div>
          <div className="flex flex-wrap gap-2">
            {saved.map((s, i) => (
              <div key={i} className="group relative">
                <button onClick={() => applySaved(s)} className="flex h-14 w-32 items-center justify-center rounded-xl border border-[#E2E8F0] bg-white p-1.5 hover:border-blue-400 hover:bg-blue-50/40">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={s} alt="Tanda tangan tersimpan" className="max-h-full max-w-full object-contain" />
                </button>
                <button
                  title="Hapus"
                  onClick={() => { const n = saved.filter((x) => x !== s); setSaved(n); saveSigs(n); }}
                  className="absolute -right-1.5 -top-1.5 hidden h-5 w-5 items-center justify-center rounded-full bg-pink-500 text-white shadow group-hover:flex"
                >
                  <Trash2 size={11} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="mb-3 flex gap-1 rounded-2xl bg-slate-100 p-1">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setMode(t.id)}
            className={`flex h-9 flex-1 items-center justify-center gap-2 rounded-xl text-sm font-semibold transition ${mode === t.id ? "bg-white text-pink-600 shadow-sm" : "text-slate-500 hover:text-slate-700"}`}
          >
            <t.icon size={16} /> {t.label}
          </button>
        ))}
      </div>

      <div className="relative overflow-hidden rounded-2xl border-2 border-dashed border-slate-200 bg-[linear-gradient(45deg,#f8fafc_25%,transparent_25%,transparent_75%,#f8fafc_75%),linear-gradient(45deg,#f8fafc_25%,transparent_25%,transparent_75%,#f8fafc_75%)] bg-[length:16px_16px] bg-[position:0_0,8px_8px]">
        {mode === "draw" ? (
          <canvas
            ref={drawRef}
            width={1160}
            height={400}
            className="block h-[200px] w-full cursor-crosshair touch-none"
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={() => (last.current = null)}
          />
        ) : (
          <canvas ref={previewRef} width={1160} height={400} className="block h-[200px] w-full" />
        )}
        <div className="pointer-events-none absolute bottom-10 left-10 right-10 border-b border-slate-300" />
        {mode === "draw" && empty && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm font-medium text-slate-400">Tanda tangani di sini dengan mouse atau pen</div>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-3 pb-2">
        {mode !== "upload" && (
          <div className="flex items-center gap-1.5">
            <span className="mr-1 text-xs font-medium text-slate-500">Tinta</span>
            {INKS.map((c) => (
              <button key={c} onClick={() => setInk(c)} className={`h-7 w-7 rounded-full border border-black/10 ${ink === c ? "ring-2 ring-blue-500 ring-offset-2" : ""}`} style={{ background: c }} title={c} />
            ))}
          </div>
        )}
        {mode === "draw" && (
          <>
            <label className="flex items-center gap-2 text-xs font-medium text-slate-500">
              Tebal
              <input type="range" min={1} max={8} step={0.5} value={width} onChange={(e) => setWidth(Number(e.target.value))} className="w-28" />
            </label>
            <button onClick={clear} className="ml-auto flex h-8 items-center gap-1.5 rounded-xl bg-pink-50 px-3 text-xs font-semibold text-pink-600 hover:bg-pink-100">
              <Eraser size={14} /> Bersihkan
            </button>
          </>
        )}
        {mode === "type" && (
          <div className="flex w-full flex-col gap-2">
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ketik nama Anda" className={inputCls} autoFocus />
            <div className="flex gap-2">
              {TYPE_FONTS.map((f, i) => (
                <button
                  key={f.label}
                  onClick={() => setFontIdx(i)}
                  className={`h-10 flex-1 truncate rounded-xl border px-2 text-lg ${fontIdx === i ? "border-blue-500 bg-blue-50 text-blue-700" : "border-[#E2E8F0] text-slate-600 hover:bg-slate-50"}`}
                  style={{ fontFamily: f.css, fontWeight: f.weight, fontStyle: f.italic ? "italic" : "normal" }}
                >
                  {name || f.label}
                </button>
              ))}
            </div>
          </div>
        )}
        {mode === "upload" && (
          <div className="flex w-full items-center gap-3">
            <button
              onClick={async () => {
                const [f] = await pickFiles(IMAGE_ACCEPT, false);
                if (!f) return;
                const { dataUrl } = await readImage(f);
                const img = new Image();
                img.onload = () => {
                  const c = document.createElement("canvas");
                  const s = Math.min(1, 1600 / Math.max(img.width, img.height));
                  c.width = img.width * s;
                  c.height = img.height * s;
                  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
                  setUpload(c);
                };
                img.src = dataUrl;
              }}
              className="flex h-10 items-center gap-2 rounded-xl bg-blue-50 px-4 text-sm font-semibold text-blue-600 hover:bg-blue-100"
            >
              <Upload size={16} /> Pilih gambar
            </button>
            <label className="flex items-center gap-2 text-xs font-medium text-slate-500">
              <input type="checkbox" checked={removeBg} onChange={(e) => setRemoveBg(e.target.checked)} className="accent-blue-600" />
              Hapus latar putih (transparan)
            </label>
          </div>
        )}
      </div>
    </Modal>
  );
}

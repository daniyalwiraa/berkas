"use client";

import { memo, useCallback, useRef, useState } from "react";
import { StickyNote } from "lucide-react";
import type { Annotation, NoteAnn, PageRef, Rect, TextAnn } from "@/types";
import { useEditor } from "@/lib/store";
import {
  displaySize,
  displayToBase,
  getBounds,
  isResizable,
  normRect,
  rotationTransform,
  transformAnn,
  uid,
} from "@/lib/geometry";
import { CSS_FONT, LINE_HEIGHT, measureText } from "@/lib/fonts";
import { getTextBoxes, markupRectsFromDrag } from "@/lib/pdf/text";
import { usePageRender } from "./usePageRender";
import { SvgAnnotation, WatermarkPreview, arrowHeadPoints } from "./AnnotationShapes";

type Draft =
  | { kind: "box"; x1: number; y1: number; x2: number; y2: number }
  | { kind: "ink"; points: [number, number][] }
  | null;

type DragState =
  | { mode: "move" | "resize"; ann: Annotation; start: [number, number]; bounds: Rect; handle?: string; started: boolean }
  | { mode: "draw"; start: [number, number] }
  | null;

const DRAW_TOOLS = new Set(["ink", "rect", "ellipse", "arrow", "line", "highlight", "strikeout", "underline"]);

function PageViewInner({ page, index, active }: { page: PageRef; index: number; active: boolean }) {
  const zoom = useEditor((s) => s.zoom);
  const source = useEditor((s) => s.sources[page.srcId]);
  const tool = useEditor((s) => s.tool);
  const style = useEditor((s) => s.style);
  const selectedId = useEditor((s) => s.selectedId);
  const editingId = useEditor((s) => s.editingId);
  const watermark = useEditor((s) => s.watermark);
  const allAnns = useEditor((s) => s.annotations);
  const hits = useEditor((s) => s.searchHits);
  const activeHit = useEditor((s) => s.searchActive);

  const anns = allAnns.filter((a) => a.pageId === page.id);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const drag = useRef<DragState>(null);
  const [draft, setDraft] = useState<Draft>(null);

  const dpr = typeof window !== "undefined" ? Math.min(window.devicePixelRatio || 1, 2) : 1;
  usePageRender(canvasRef, page, source, zoom * dpr, active, 90);

  const { w: dw, h: dh } = displaySize(page);

  const toBase = useCallback(
    (e: { clientX: number; clientY: number }): [number, number] => {
      const r = pageRef.current!.getBoundingClientRect();
      const [x, y] = displayToBase(page, (e.clientX - r.left) / zoom, (e.clientY - r.top) / zoom);
      return [Math.max(0, Math.min(page.width, x)), Math.max(0, Math.min(page.height, y))];
    },
    [page, zoom],
  );

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    const st = useEditor.getState();
    const target = e.target as Element;
    if (target.closest("textarea, input, button, [data-no-drag]")) return;
    if (st.currentPage !== index) st.set({ currentPage: index });
    if (tool === "hand") return;
    const pt = toBase(e);

    if (tool === "select") {
      const handle = target.closest("[data-handle]")?.getAttribute("data-handle");
      const annId = handle ? selectedId : target.closest("[data-ann]")?.getAttribute("data-ann");
      const ann = annId ? st.annotations.find((a) => a.id === annId) : undefined;
      if (!ann) {
        st.set({ selectedId: null, editingId: null });
        return;
      }
      if (st.editingId && st.editingId !== ann.id) st.set({ editingId: null });
      st.set({ selectedId: ann.id });
      drag.current = { mode: handle ? "resize" : "move", ann, start: pt, bounds: getBounds(ann), handle: handle ?? undefined, started: false };
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      e.preventDefault();
      return;
    }

    if (tool === "text") {
      const fs = style.fontSize;
      const m = measureText("", fs, style.font, style.bold, style.italic);
      const a: TextAnn = {
        id: uid(), pageId: page.id, type: "text", x: pt[0], y: Math.max(0, pt[1] - fs * 0.6),
        w: Math.max(m.w, fs * 2), h: m.h, text: "", fontSize: fs, color: style.color, font: style.font,
        bold: style.bold, italic: style.italic, opacity: style.opacity,
      };
      st.addAnnotation(a);
      st.set({ tool: "select", editingId: a.id, selectedId: a.id });
      e.preventDefault();
      return;
    }

    if (tool === "note") {
      const a: NoteAnn = { id: uid(), pageId: page.id, type: "note", x: pt[0] - 12, y: pt[1] - 12, text: "", color: style.noteColor, opacity: 1 };
      st.addAnnotation(a);
      st.set({ tool: "select", selectedId: a.id, editingId: a.id });
      e.preventDefault();
      return;
    }

    if (tool === "image") {
      const img = st.pendingImage;
      if (!img) return;
      const maxW = img.isSignature ? 170 : Math.min(260, page.width * 0.6);
      const scale = Math.min(1, maxW / img.w, (page.height * 0.6) / img.h);
      const w = img.w * scale, h = img.h * scale;
      st.addAnnotation({
        id: uid(), pageId: page.id, type: "image",
        x: Math.max(0, Math.min(page.width - w, pt[0] - w / 2)),
        y: Math.max(0, Math.min(page.height - h, pt[1] - h / 2)),
        w, h, dataUrl: img.dataUrl, isSignature: img.isSignature, opacity: 1,
      });
      st.set({ tool: "select", pendingImage: null });
      e.preventDefault();
      return;
    }

    if (DRAW_TOOLS.has(tool)) {
      drag.current = { mode: "draw", start: pt };
      setDraft(tool === "ink" ? { kind: "ink", points: [pt] } : { kind: "box", x1: pt[0], y1: pt[1], x2: pt[0], y2: pt[1] });
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      e.preventDefault();
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const st = useEditor.getState();
    if (d.mode === "draw") {
      if (tool === "ink") {
        const evs = (e.nativeEvent as PointerEvent).getCoalescedEvents?.() ?? [e.nativeEvent];
        setDraft((prev) => {
          if (!prev || prev.kind !== "ink") return prev;
          const pts = [...prev.points];
          for (const ev of evs) {
            const p = toBase(ev);
            const last = pts[pts.length - 1];
            if (Math.hypot(p[0] - last[0], p[1] - last[1]) > 0.6) pts.push(p);
          }
          return { kind: "ink", points: pts };
        });
      } else {
        const p = toBase(e);
        setDraft((prev) => (prev && prev.kind === "box" ? { ...prev, x2: p[0], y2: p[1] } : prev));
      }
      return;
    }
    const p = toBase(e);
    const dx = p[0] - d.start[0];
    const dy = p[1] - d.start[1];
    if (!d.started) {
      if (Math.hypot(dx, dy) * zoom < 3) return;
      d.started = true;
      st.checkpoint();
    }
    const b = d.bounds;
    let to: Rect;
    if (d.mode === "move") {
      to = { x: b.x + dx, y: b.y + dy, w: b.w, h: b.h };
    } else {
      const h = d.handle ?? "se";
      let x1 = b.x, y1 = b.y, x2 = b.x + b.w, y2 = b.y + b.h;
      if (h.includes("w")) x1 += dx; else x2 += dx;
      if (h.includes("n")) y1 += dy; else y2 += dy;
      const keepAspect = d.ann.type === "image" || d.ann.type === "text" || e.shiftKey;
      let r = normRect(x1, y1, x2, y2);
      if (keepAspect && b.w > 0 && b.h > 0) {
        const s = Math.max(r.w / b.w, r.h / b.h, 0.05);
        const nw = b.w * s, nh = b.h * s;
        r = {
          x: h.includes("w") ? b.x + b.w - nw : b.x,
          y: h.includes("n") ? b.y + b.h - nh : b.y,
          w: nw, h: nh,
        };
      }
      to = { x: r.x, y: r.y, w: Math.max(6, r.w), h: Math.max(6, r.h) };
    }
    const next = transformAnn(d.ann, b, to);
    st.live((s) => ({ annotations: s.annotations.map((a) => (a.id === next.id ? next : a)) }));
  };

  const onPointerUp = async () => {
    const d = drag.current;
    drag.current = null;
    if (!d || d.mode !== "draw" || !draft) return;
    const st = useEditor.getState();
    const s = st.style;
    setDraft(null);

    if (draft.kind === "ink") {
      if (draft.points.length < 2) return;
      st.addAnnotation({ id: uid(), pageId: page.id, type: "ink", points: draft.points, stroke: s.color, strokeWidth: s.strokeWidth, opacity: s.opacity }, false);
      return;
    }
    const r = normRect(draft.x1, draft.y1, draft.x2, draft.y2);
    const tiny = r.w < 4 && r.h < 4;

    if (tool === "rect" || tool === "ellipse") {
      const box = tiny ? { x: r.x - 60, y: r.y - 40, w: 120, h: 80 } : r;
      st.addAnnotation({ id: uid(), pageId: page.id, type: tool, ...box, stroke: s.color, fill: s.fill, strokeWidth: s.strokeWidth, opacity: s.opacity });
      st.set({ tool: "select" });
      return;
    }
    if (tool === "line" || tool === "arrow") {
      const end = tiny ? { x2: draft.x1 + 120, y2: draft.y1 } : { x2: draft.x2, y2: draft.y2 };
      st.addAnnotation({ id: uid(), pageId: page.id, type: tool, x1: draft.x1, y1: draft.y1, ...end, stroke: s.color, strokeWidth: s.strokeWidth, opacity: s.opacity });
      st.set({ tool: "select" });
      return;
    }
    if (tool === "highlight" || tool === "strikeout" || tool === "underline") {
      const boxes = await getTextBoxes(page, st.sources);
      const drag = tiny ? { x: r.x - 1, y: r.y - 1, w: 2, h: 2 } : r;
      let rects = markupRectsFromDrag(boxes, drag);
      if (!rects.length && !tiny && r.w > 6 && r.h > 4) rects = [r];
      if (!rects.length) {
        st.toast("Seret di atas teks untuk menandai", "info");
        return;
      }
      const color = tool === "highlight" ? s.highlightColor : s.markupColor;
      st.addAnnotation({ id: uid(), pageId: page.id, type: tool, rects, color, opacity: tool === "highlight" ? 0.45 : 1 }, false);
    }
  };

  const cursor =
    tool === "select" ? "default" : tool === "hand" ? "grab" : tool === "text" ? "text" : tool === "highlight" || tool === "strikeout" || tool === "underline" ? "text" : "crosshair";

  const selected = anns.find((a) => a.id === selectedId);
  const handleSize = 10 / zoom;
  const interactive = tool === "select";

  return (
    <div
      ref={pageRef}
      data-page-index={index}
      className="relative mx-auto bg-white shadow-[0_1px_3px_rgba(15,23,42,.08),0_8px_24px_-8px_rgba(15,23,42,.12)] ring-1 ring-slate-200/70"
      style={{ width: dw * zoom, height: dh * zoom, cursor, touchAction: "none" }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onDoubleClick={(e) => {
        const id = (e.target as Element).closest("[data-ann]")?.getAttribute("data-ann");
        const a = id ? anns.find((x) => x.id === id) : undefined;
        if (a && (a.type === "text" || a.type === "note")) {
          useEditor.getState().checkpoint();
          useEditor.getState().set({ editingId: a.id, selectedId: a.id });
        }
      }}
    >
      <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full" />
      <div
        className="absolute left-0 top-0"
        style={{ width: page.width, height: page.height, transformOrigin: "0 0", transform: `scale(${zoom}) ${rotationTransform(page)}` }}
      >
        <svg width={page.width} height={page.height} className="absolute inset-0 overflow-visible">
          {watermark && <WatermarkPreview wm={watermark} width={page.width} height={page.height} />}
          {hits.map((h, i) =>
            h.pageId === page.id ? (
              <rect
                key={i}
                x={h.rect.x - 1} y={h.rect.y - 1} width={h.rect.w + 2} height={h.rect.h + 2} rx={2}
                fill={i === activeHit ? "#F97316" : "#FDBA74"} opacity={i === activeHit ? 0.55 : 0.4}
                stroke={i === activeHit ? "#EA580C" : "none"} strokeWidth={1}
                style={{ pointerEvents: "none", mixBlendMode: "multiply" }}
              />
            ) : null,
          )}
          {anns.map((a) => (
            <SvgAnnotation key={a.id} a={a} interactive={interactive} />
          ))}
          {draft && <DraftPreview draft={draft} tool={tool} />}
        </svg>

        {anns.map((a) =>
          a.type === "text" ? (
            <TextBox key={a.id} a={a} editing={editingId === a.id} interactive={interactive} />
          ) : a.type === "image" ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={a.id}
              data-ann={a.id}
              src={a.dataUrl}
              alt=""
              draggable={false}
              className="absolute select-none"
              style={{ left: a.x, top: a.y, width: a.w, height: a.h, opacity: a.opacity, pointerEvents: interactive ? "auto" : "none", cursor: interactive ? "move" : undefined }}
            />
          ) : a.type === "note" ? (
            <NoteIcon key={a.id} a={a} interactive={interactive} />
          ) : null,
        )}

        {selected && (
          <SelectionBox a={selected} handleSize={handleSize} zoom={zoom} />
        )}
        {selected?.type === "note" && <NotePopover a={selected} zoom={zoom} editing={editingId === selected.id} />}
      </div>
    </div>
  );
}

function DraftPreview({ draft, tool }: { draft: NonNullable<Draft>; tool: string }) {
  const s = useEditor.getState().style;
  if (draft.kind === "ink") {
    const d = draft.points.map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`).join(" ");
    return <path d={d} fill="none" stroke={s.color} strokeWidth={s.strokeWidth} opacity={s.opacity} strokeLinecap="round" strokeLinejoin="round" />;
  }
  const r = normRect(draft.x1, draft.y1, draft.x2, draft.y2);
  switch (tool) {
    case "rect":
      return <rect x={r.x} y={r.y} width={r.w} height={r.h} fill={s.fill ?? "none"} stroke={s.color} strokeWidth={s.strokeWidth} opacity={s.opacity} />;
    case "ellipse":
      return <ellipse cx={r.x + r.w / 2} cy={r.y + r.h / 2} rx={r.w / 2} ry={r.h / 2} fill={s.fill ?? "none"} stroke={s.color} strokeWidth={s.strokeWidth} opacity={s.opacity} />;
    case "line":
    case "arrow": {
      const ah = tool === "arrow" ? arrowHeadPoints(draft.x1, draft.y1, draft.x2, draft.y2, s.strokeWidth) : null;
      return (
        <g opacity={s.opacity}>
          <line x1={draft.x1} y1={draft.y1} x2={ah ? ah.ex : draft.x2} y2={ah ? ah.ey : draft.y2} stroke={s.color} strokeWidth={s.strokeWidth} strokeLinecap="round" />
          {ah && <polygon points={ah.head} fill={s.color} />}
        </g>
      );
    }
    default:
      return <rect x={r.x} y={r.y} width={r.w} height={r.h} fill={tool === "highlight" ? s.highlightColor : s.markupColor} opacity={0.25} stroke="#2563EB" strokeDasharray="4 3" strokeWidth={0.8} />;
  }
}

function TextBox({ a, editing, interactive }: { a: TextAnn; editing: boolean; interactive: boolean }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const css: React.CSSProperties = {
    left: a.x, top: a.y, width: a.w, height: a.h,
    fontFamily: CSS_FONT[a.font], fontSize: a.fontSize, lineHeight: LINE_HEIGHT,
    fontWeight: a.bold ? 700 : 400, fontStyle: a.italic ? "italic" : "normal",
    color: a.color, opacity: a.opacity, whiteSpace: "pre",
  };
  const finish = () => {
    const st = useEditor.getState();
    const cur = st.annotations.find((x) => x.id === a.id) as TextAnn | undefined;
    st.set({ editingId: null });
    if (cur && !cur.text.trim()) {
      st.live((s) => ({ annotations: s.annotations.filter((x) => x.id !== a.id) }));
      st.set({ selectedId: null });
    }
  };
  if (editing) {
    return (
      <textarea
        ref={ref}
        autoFocus
        data-no-drag
        value={a.text}
        placeholder="Ketik teks…"
        spellCheck={false}
        className="absolute resize-none overflow-hidden border-0 bg-blue-50/40 p-0 outline-none ring-1 ring-blue-500 placeholder:text-slate-400"
        style={{ ...css, minWidth: a.fontSize * 4 }}
        onChange={(e) => {
          const text = e.target.value;
          const m = measureText(text || "M", a.fontSize, a.font, a.bold, a.italic);
          useEditor.getState().updateAnnotation(a.id, { text, w: Math.max(m.w, a.fontSize * 2), h: m.h }, false);
        }}
        onBlur={finish}
        onKeyDown={(e) => {
          if (e.key === "Escape") (e.target as HTMLTextAreaElement).blur();
          e.stopPropagation();
        }}
      />
    );
  }
  return (
    <div
      data-ann={a.id}
      className="absolute select-none"
      style={{ ...css, pointerEvents: interactive ? "auto" : "none", cursor: interactive ? "move" : undefined }}
    >
      {a.text}
    </div>
  );
}

function NoteIcon({ a, interactive }: { a: NoteAnn; interactive: boolean }) {
  return (
    <div
      data-ann={a.id}
      className="absolute flex items-center justify-center rounded-md shadow-sm"
      style={{ left: a.x, top: a.y, width: 24, height: 24, background: a.color, pointerEvents: interactive ? "auto" : "none", cursor: interactive ? "move" : undefined }}
      title={a.text || "Catatan"}
    >
      <StickyNote size={15} color="#fff" strokeWidth={2.2} style={{ pointerEvents: "none" }} />
    </div>
  );
}

function NotePopover({ a, zoom, editing }: { a: NoteAnn; zoom: number; editing: boolean }) {
  return (
    <div
      data-no-drag
      className="absolute z-20 w-60 rounded-2xl border border-slate-200 bg-white p-3 shadow-xl animate-pop"
      style={{ left: a.x + 30, top: a.y, transform: `scale(${1 / zoom})`, transformOrigin: "0 0" }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-500">
        <span className="h-2.5 w-2.5 rounded-full" style={{ background: a.color }} /> Catatan tempel
      </div>
      <textarea
        autoFocus={editing}
        defaultValue={a.text}
        placeholder="Tulis catatan…"
        rows={4}
        className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50 p-2 text-sm text-slate-700 outline-none focus:border-blue-400 focus:bg-white"
        onFocus={() => useEditor.getState().checkpoint()}
        onChange={(e) => useEditor.getState().updateAnnotation(a.id, { text: e.target.value }, false)}
        onKeyDown={(e) => e.stopPropagation()}
      />
      <p className="mt-1 text-[11px] text-slate-400">Disimpan sebagai komentar PDF asli.</p>
    </div>
  );
}

function SelectionBox({ a, handleSize, zoom }: { a: Annotation; handleSize: number; zoom: number }) {
  const b = getBounds(a);
  const pad = 2 / zoom;
  const corners = isResizable(a) ? ["nw", "ne", "sw", "se"] : [];
  return (
    <div
      className="pointer-events-none absolute"
      style={{ left: b.x - pad, top: b.y - pad, width: b.w + pad * 2, height: b.h + pad * 2, outline: `${1.5 / zoom}px dashed #2563EB` }}
    >
      {corners.map((c) => (
        <div
          key={c}
          data-handle={c}
          className="pointer-events-auto absolute bg-white"
          style={{
            width: handleSize, height: handleSize, borderRadius: 3 / zoom, border: `${2 / zoom}px solid #2563EB`,
            left: c.includes("w") ? -handleSize / 2 : undefined, right: c.includes("e") ? -handleSize / 2 : undefined,
            top: c.includes("n") ? -handleSize / 2 : undefined, bottom: c.includes("s") ? -handleSize / 2 : undefined,
            cursor: c === "nw" || c === "se" ? "nwse-resize" : "nesw-resize",
          }}
        />
      ))}
    </div>
  );
}

export const PageView = memo(PageViewInner);

"use client";

import type { Annotation, Watermark } from "@/types";
import { watermarkCenters } from "@/lib/pdf/export";
import { measureText } from "@/lib/fonts";

const hit = (sw: number) => Math.max(10, sw + 8);

export function arrowHeadPoints(x1: number, y1: number, x2: number, y2: number, sw: number) {
  const ang = Math.atan2(y2 - y1, x2 - x1);
  const head = Math.max(8, sw * 4);
  const p1 = [x2 - head * Math.cos(ang - Math.PI / 7), y2 - head * Math.sin(ang - Math.PI / 7)];
  const p2 = [x2 - head * Math.cos(ang + Math.PI / 7), y2 - head * Math.sin(ang + Math.PI / 7)];
  const ex = x2 - Math.cos(ang) * head * 0.6;
  const ey = y2 - Math.sin(ang) * head * 0.6;
  return { head: `${x2},${y2} ${p1[0]},${p1[1]} ${p2[0]},${p2[1]}`, ex, ey };
}

/** Elemen SVG untuk anotasi berbasis vektor (bentuk, garis, tinta, markup). */
export function SvgAnnotation({ a, interactive }: { a: Annotation; interactive: boolean }) {
  const pe = interactive ? undefined : ("none" as const);
  switch (a.type) {
    case "rect":
      return (
        <rect
          data-ann={a.id}
          x={a.x} y={a.y} width={a.w} height={a.h}
          fill={a.fill ?? "transparent"}
          stroke={a.strokeWidth > 0 ? a.stroke : "none"}
          strokeWidth={a.strokeWidth}
          opacity={a.opacity}
          style={{ pointerEvents: pe, cursor: interactive ? "move" : undefined }}
        />
      );
    case "ellipse":
      return (
        <ellipse
          data-ann={a.id}
          cx={a.x + a.w / 2} cy={a.y + a.h / 2} rx={a.w / 2} ry={a.h / 2}
          fill={a.fill ?? "transparent"}
          stroke={a.strokeWidth > 0 ? a.stroke : "none"}
          strokeWidth={a.strokeWidth}
          opacity={a.opacity}
          style={{ pointerEvents: pe, cursor: interactive ? "move" : undefined }}
        />
      );
    case "line":
    case "arrow": {
      const ah = a.type === "arrow" ? arrowHeadPoints(a.x1, a.y1, a.x2, a.y2, a.strokeWidth) : null;
      return (
        <g opacity={a.opacity} style={{ pointerEvents: pe, cursor: interactive ? "move" : undefined }}>
          <line x1={a.x1} y1={a.y1} x2={ah ? ah.ex : a.x2} y2={ah ? ah.ey : a.y2} stroke={a.stroke} strokeWidth={a.strokeWidth} strokeLinecap="round" />
          {ah && <polygon points={ah.head} fill={a.stroke} />}
          <line data-ann={a.id} x1={a.x1} y1={a.y1} x2={a.x2} y2={a.y2} stroke="transparent" strokeWidth={hit(a.strokeWidth)} />
        </g>
      );
    }
    case "ink": {
      const d = a.points.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(2)} ${y.toFixed(2)}`).join(" ");
      return (
        <g opacity={a.opacity} style={{ pointerEvents: pe, cursor: interactive ? "move" : undefined }}>
          <path d={d} fill="none" stroke={a.stroke} strokeWidth={a.strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
          <path data-ann={a.id} d={d} fill="none" stroke="transparent" strokeWidth={hit(a.strokeWidth)} strokeLinecap="round" />
        </g>
      );
    }
    case "highlight":
      return (
        <g data-ann-group={a.id} style={{ mixBlendMode: "multiply", pointerEvents: pe, cursor: interactive ? "pointer" : undefined }}>
          {a.rects.map((r, i) => (
            <rect key={i} data-ann={a.id} x={r.x} y={r.y} width={r.w} height={r.h} fill={a.color} opacity={a.opacity} />
          ))}
        </g>
      );
    case "strikeout":
    case "underline":
      return (
        <g style={{ pointerEvents: pe, cursor: interactive ? "pointer" : undefined }} opacity={a.opacity}>
          {a.rects.map((r, i) => {
            const t = Math.max(1, r.h * 0.07);
            const y = a.type === "strikeout" ? r.y + r.h * 0.55 : r.y + r.h - t / 2;
            return (
              <g key={i}>
                <line x1={r.x} x2={r.x + r.w} y1={y} y2={y} stroke={a.color} strokeWidth={t} />
                <rect data-ann={a.id} x={r.x} y={r.y} width={r.w} height={r.h} fill="transparent" />
              </g>
            );
          })}
        </g>
      );
    default:
      return null;
  }
}

export function WatermarkPreview({ wm, width, height }: { wm: Watermark; width: number; height: number }) {
  if (!wm.text.trim()) return null;
  const tw = measureText(wm.text, wm.fontSize, "sans", true, false).w - 4;
  return (
    <g style={{ pointerEvents: "none" }} opacity={wm.opacity}>
      {watermarkCenters(width, height, wm, tw).map((c, i) => (
        <text
          key={i}
          x={c.x}
          y={c.y}
          fill={wm.color}
          fontSize={wm.fontSize}
          fontWeight={700}
          fontFamily="Arial, Helvetica, sans-serif"
          textAnchor="middle"
          dominantBaseline="central"
          transform={`rotate(${-wm.rotation} ${c.x} ${c.y})`}
        >
          {wm.text}
        </text>
      ))}
    </g>
  );
}

"use client";

import { useEffect, type RefObject } from "react";
import type { RenderTask } from "pdfjs-dist";
import type { PageRef, SourceDoc } from "@/types";

const MAX_PIXELS = 16_000_000;

/**
 * Render halaman PDF ke <canvas> pada skala tertentu.
 * Dirender ke canvas offscreen dulu lalu ditukar, supaya tidak berkedip saat zoom.
 */
export function usePageRender(
  canvasRef: RefObject<HTMLCanvasElement | null>,
  page: PageRef,
  source: SourceDoc | undefined,
  scale: number,
  active: boolean,
  delay = 60,
) {
  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    let task: RenderTask | null = null;
    const timer = window.setTimeout(async () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      if (!source) {
        // halaman kosong
        const dw = (page.rotation % 180 ? page.height : page.width) * scale;
        const dh = (page.rotation % 180 ? page.width : page.height) * scale;
        canvas.width = Math.max(1, Math.round(dw));
        canvas.height = Math.max(1, Math.round(dh));
        const ctx = canvas.getContext("2d")!;
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        return;
      }
      try {
        const p = await source.pdf.getPage(page.srcIndex + 1);
        if (cancelled) return;
        const rotation = (page.baseRotation + page.rotation) % 360;
        let s = scale;
        const base = p.getViewport({ scale: 1, rotation });
        if (base.width * base.height * s * s > MAX_PIXELS) s = Math.sqrt(MAX_PIXELS / (base.width * base.height));
        const viewport = p.getViewport({ scale: s, rotation });
        const off = document.createElement("canvas");
        off.width = Math.max(1, Math.floor(viewport.width));
        off.height = Math.max(1, Math.floor(viewport.height));
        const ctx = off.getContext("2d")!;
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, off.width, off.height);
        task = p.render({ canvasContext: ctx, viewport });
        await task.promise;
        if (cancelled) return;
        canvas.width = off.width;
        canvas.height = off.height;
        canvas.getContext("2d")!.drawImage(off, 0, 0);
        off.width = off.height = 0;
      } catch (err) {
        const e = err as { name?: string };
        if (e?.name !== "RenderingCancelledException") console.warn("Render gagal", err);
      }
    }, delay);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      task?.cancel();
    };
  }, [canvasRef, page.srcIndex, page.rotation, page.baseRotation, page.width, page.height, source, scale, active, delay]);
}

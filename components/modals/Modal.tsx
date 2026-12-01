"use client";

import type { LucideIcon } from "lucide-react";
import { X } from "lucide-react";
import { useEffect } from "react";
import { useEditor } from "@/lib/store";

export function Modal({
  icon: Icon,
  title,
  subtitle,
  children,
  footer,
  width = 520,
  tone = "blue",
}: {
  icon: LucideIcon;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  width?: number;
  tone?: "blue" | "pink";
}) {
  const close = () => useEditor.getState().set({ modal: null });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/30 p-6 backdrop-blur-[2px]" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div className="flex max-h-full w-full flex-col overflow-hidden rounded-3xl bg-white shadow-2xl animate-pop" style={{ maxWidth: width }}>
        <div className="flex items-start gap-3 px-6 pb-3 pt-5">
          <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${tone === "blue" ? "bg-blue-50 text-blue-600" : "bg-pink-50 text-pink-600"}`}>
            <Icon size={20} />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-bold text-slate-900">{title}</h2>
            {subtitle && <p className="mt-0.5 text-xs leading-relaxed text-slate-500">{subtitle}</p>}
          </div>
          <button onClick={close} className="flex h-8 w-8 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-600" aria-label="Tutup">
            <X size={18} />
          </button>
        </div>
        <div className="berkas-scroll overflow-y-auto px-6 py-2">{children}</div>
        {footer && <div className="flex items-center justify-end gap-2 border-t border-[#E2E8F0] bg-slate-50/60 px-6 py-3.5">{footer}</div>}
      </div>
    </div>
  );
}

export function PrimaryBtn(props: { onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button
      onClick={props.onClick}
      disabled={props.disabled}
      className="flex h-10 items-center gap-2 rounded-2xl px-5 text-sm font-bold text-white shadow-md shadow-pink-200/60 transition brand-gradient hover:brightness-110 active:scale-[.98] disabled:opacity-50"
    >
      {props.children}
    </button>
  );
}

export function GhostBtn(props: { onClick: () => void; children: React.ReactNode; danger?: boolean }) {
  return (
    <button
      onClick={props.onClick}
      className={`h-10 rounded-2xl px-4 text-sm font-semibold transition ${props.danger ? "text-pink-600 hover:bg-pink-50" : "text-slate-600 hover:bg-slate-100"}`}
    >
      {props.children}
    </button>
  );
}

export function Choice({ active, onClick, title, desc, badge }: { active: boolean; onClick: () => void; title: string; desc?: string; badge?: string }) {
  return (
    <button
      onClick={onClick}
      className={`w-full rounded-2xl border-2 p-3 text-left transition ${active ? "border-blue-500 bg-blue-50/60" : "border-[#E2E8F0] hover:border-blue-200 hover:bg-slate-50"}`}
    >
      <div className="flex items-center gap-2">
        <span className={`flex h-4 w-4 items-center justify-center rounded-full border-2 ${active ? "border-blue-600" : "border-slate-300"}`}>
          {active && <span className="h-2 w-2 rounded-full bg-blue-600" />}
        </span>
        <span className="text-sm font-bold text-slate-800">{title}</span>
        {badge && <span className="ml-auto rounded-lg bg-pink-50 px-2 py-0.5 text-[11px] font-bold text-pink-600">{badge}</span>}
      </div>
      {desc && <p className="ml-6 mt-1 text-xs leading-relaxed text-slate-500">{desc}</p>}
    </button>
  );
}

export const inputCls =
  "h-10 w-full rounded-xl border border-[#E2E8F0] bg-slate-50 px-3 text-sm text-slate-700 outline-none transition focus:border-blue-400 focus:bg-white";

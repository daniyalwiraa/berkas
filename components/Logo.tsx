import { useId } from "react";

/** Logo Berkas: squircle bergradasi biru-pink dengan lembaran dokumen putih minimalis. */
export function LogoMark({ size = 36, className = "" }: { size?: number; className?: string }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-hidden>
      <defs>
        <linearGradient id={`g-${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#2563EB" />
          <stop offset="1" stopColor="#EC4899" />
        </linearGradient>
        <linearGradient id={`s-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity=".35" />
          <stop offset=".5" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      {/* squircle */}
      <path d="M32 2c21 0 30 9 30 30s-9 30-30 30S2 53 2 32 11 2 32 2z" fill={`url(#g-${id})`} />
      <path d="M32 2c21 0 30 9 30 30s-9 30-30 30S2 53 2 32 11 2 32 2z" fill={`url(#s-${id})`} />
      {/* lembaran */}
      <path d="M23 16h13l9 9v20a3 3 0 0 1-3 3H23a3 3 0 0 1-3-3V19a3 3 0 0 1 3-3z" fill="#fff" />
      <path d="M36 16v6a3 3 0 0 0 3 3h6" fill="#fff" opacity=".55" />
      <path d="M26 27h6" stroke="#2563EB" strokeWidth="3" strokeLinecap="round" />
      <path d="M26 33h12M26 39h8" stroke="#EC4899" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export function Logo() {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <LogoMark size={34} />
      <div className="leading-none">
        <div className="text-[17px] font-extrabold tracking-tight brand-text">Berkas</div>
        <div className="mt-0.5 text-[10.5px] font-medium text-slate-400">Editor PDF lokal</div>
      </div>
    </div>
  );
}

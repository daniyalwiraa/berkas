import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // pdf.js punya cabang kode khusus Node yang mengimpor "canvas" (opsional).
  // Semua pemrosesan PDF berjalan di browser, jadi modul itu kita kosongkan.
  turbopack: {
    resolveAlias: { canvas: "./lib/empty-module.ts" },
  },
};

export default nextConfig;

// Menyalin worker pdf.js ke /public agar versi worker selalu sama dengan library
// dan bisa dimuat sebagai file statis di Vercel tanpa konfigurasi bundler tambahan.
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);
try {
  const pkgDir = path.dirname(require.resolve("pdfjs-dist/package.json"));
  const src = path.join(pkgDir, "build", "pdf.worker.min.mjs");
  const outDir = path.join(process.cwd(), "public");
  if (!existsSync(outDir)) mkdirSync(outDir, { recursive: true });
  copyFileSync(src, path.join(outDir, "pdf.worker.min.mjs"));
  console.log("✓ pdf.worker.min.mjs disalin ke /public");
} catch (err) {
  console.warn("⚠ Gagal menyalin worker pdf.js:", err?.message ?? err);
}

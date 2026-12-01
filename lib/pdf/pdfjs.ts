import type * as PdfJs from "pdfjs-dist";
import type { PDFDocumentProxy } from "pdfjs-dist";

let pdfjsPromise: Promise<typeof PdfJs> | null = null;

/** Memuat pdf.js secara lazy (hanya di browser) dan menyetel worker dari /public. */
export function getPdfjs(): Promise<typeof PdfJs> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("pdf.js hanya bisa dipakai di browser"));
  }
  if (!pdfjsPromise) {
    pdfjsPromise = import("pdfjs-dist").then((lib) => {
      lib.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
      return lib;
    });
  }
  return pdfjsPromise;
}

/** Membuka PDF dengan pdf.js. Data disalin karena pdf.js memindahkan buffer ke worker. */
export async function openPdf(bytes: Uint8Array, password?: string): Promise<PDFDocumentProxy> {
  const lib = await getPdfjs();
  const task = lib.getDocument({
    data: bytes.slice(),
    password,
    isEvalSupported: false,
    disableAutoFetch: true,
  });
  return task.promise;
}

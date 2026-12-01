import type { Metadata, Viewport } from "next";
import "@fontsource-variable/plus-jakarta-sans";
import "@fontsource/dancing-script/600.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Berkas — Editor PDF Lokal",
  description:
    "Edit, anotasi, tanda tangan, gabung, pisah, kompres, dan konversi PDF langsung di browser. 100% lokal — file tidak pernah diunggah.",
  icons: { icon: "/icon.svg" },
};

export const viewport: Viewport = { themeColor: "#2563EB" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id">
      <body className="font-sans">{children}</body>
    </html>
  );
}

import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ORQUÍLAB — Biotecnología Vegetal & Gemelo Digital",
  description:
    "Monitoreo in situ, propagación in vitro y recorridos inmersivos AR/VR para las orquídeas nativas del Táchira.",
  manifest: "/manifest.json",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es">
      <body className="antialiased selection:bg-emerald-500/30">{children}</body>
    </html>
  );
}

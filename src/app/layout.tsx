import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Passaporte de Luta",
  description: "Gere o PDF do seu passaporte de luta: dados, cartel, experiência e contatos de emergência.",
};

export const viewport: Viewport = { themeColor: "#0f0f10", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}

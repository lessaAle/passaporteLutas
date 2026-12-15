import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "./globals.css";
import { siteUrl } from "@/lib/passport";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: "Passaporte de Luta", template: "%s · Passaporte de Luta" },
  description: "Seu cartel, sua experiência e sua inscrição em eventos de luta — num só lugar.",
};

export const viewport: Viewport = { themeColor: "#0f0f10", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>
        <header className="topbar">
          <Link href="/" className="brand">
            Passaporte <span>de Luta</span>
          </Link>
          <Link href="/painel" className="meta">
            Meu painel
          </Link>
        </header>
        {children}
      </body>
    </html>
  );
}

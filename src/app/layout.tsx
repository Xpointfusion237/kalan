import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "KALAN — Gestion scolaire",
  description: "Plateforme de gestion scolaire et administrative."
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
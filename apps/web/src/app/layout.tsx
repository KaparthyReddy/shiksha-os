import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Bricolage_Grotesque, Manrope } from "next/font/google";
import "./globals.css";

const manrope = Manrope({ subsets: ["latin"], variable: "--font-manrope", display: "swap" });
const display = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-display-face", display: "swap" });

export const metadata: Metadata = {
  title: "ShikshaOS",
  description: "Open-source education ERP + LMS",
};

export const viewport: Viewport = { themeColor: "#fbfaf8" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${manrope.variable} ${display.variable}`}>
      <body className="font-ui pearl-page min-h-screen text-ink-900 antialiased">{children}</body>
    </html>
  );
}

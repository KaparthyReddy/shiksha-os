import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Fraunces, Manrope } from "next/font/google";

const manrope = Manrope({ subsets: ["latin"], variable: "--font-manrope", display: "swap" });
const fraunces = Fraunces({ subsets: ["latin"], variable: "--font-fraunces", display: "swap" });

export const metadata: Metadata = { title: "ShikshaOS design preview" };

// The fonts and theme apply only inside this wrapper, so the rest of the app looks exactly as before.
export default function DesignLayout({ children }: { children: ReactNode }) {
  return (
    <div className={`${manrope.variable} ${fraunces.variable} font-ui pearl-page min-h-screen text-ink-900 antialiased`}>
      {children}
    </div>
  );
}

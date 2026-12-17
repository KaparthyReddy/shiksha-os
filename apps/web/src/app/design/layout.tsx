import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = { title: "ShikshaOS design preview" };

export default function DesignLayout({ children }: { children: ReactNode }) {
  return <div className="min-h-screen">{children}</div>;
}

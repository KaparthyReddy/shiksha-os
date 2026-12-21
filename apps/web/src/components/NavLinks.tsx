"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ComponentType } from "react";
import { createPortal } from "react-dom";
import {
  BarChart3,
  BookOpen,
  Briefcase,
  CalendarCheck,
  Circle,
  ClipboardCheck,
  FileText,
  GraduationCap,
  HelpCircle,
  Home,
  Layers,
  LayoutDashboard,
  Library,
  Megaphone,
  Menu,
  Sparkles,
  Upload,
  UserPlus,
  Users,
  Video,
  Wallet,
  X,
} from "lucide-react";
import Mark from "./Mark";
import type { NavItem } from "./Shell";

type Icon = ComponentType<{ className?: string }>;

const ICONS: Record<string, Icon> = {
  Dashboard: LayoutDashboard,
  Home: Home,
  Students: GraduationCap,
  Admissions: UserPlus,
  Faculty: Users,
  Batches: Layers,
  Import: Upload,
  Questions: HelpCircle,
  "AI drafts": Sparkles,
  Exams: ClipboardCheck,
  Content: BookOpen,
  Learn: BookOpen,
  Assignments: FileText,
  Announcements: Megaphone,
  "Ask AI": Sparkles,
  Attendance: CalendarCheck,
  Fees: Wallet,
  "Live classes": Video,
  Library: Library,
  Placements: Briefcase,
  Analytics: BarChart3,
};

const AQUA = "bg-aqua-100 text-aqua-700";
const IRIS = "bg-iris-300/35 text-ink-700";
const GOLD = "bg-marigold-300/40 text-marigold-700";
const ROSE = "bg-rose-quartz/40 text-ink-700";
const CORAL = "bg-danger-600/10 text-danger-600";
const INK = "bg-ink-100 text-ink-700";

// Each area of the app has its own tint, so the menu reads at a glance.
const CHIP: Record<string, string> = {
  Dashboard: INK, Home: INK, Analytics: INK,
  Students: AQUA, Faculty: AQUA, Batches: AQUA, Import: AQUA, Attendance: AQUA,
  Admissions: ROSE, Placements: ROSE,
  Questions: IRIS, "AI drafts": IRIS, Exams: IRIS, Content: IRIS, Learn: IRIS, Assignments: IRIS, "Ask AI": IRIS, Library: IRIS,
  Announcements: GOLD, Fees: GOLD,
  "Live classes": CORAL,
};

const ROOTS = new Set(["/admin", "/teacher", "/student"]);

function isActive(pathname: string, href: string | undefined): boolean {
  if (!href) return false;
  if (ROOTS.has(href)) return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

function Row({ item, active }: { item: NavItem; active: boolean }) {
  const Ico = ICONS[item.label] ?? Circle;
  const base = "group flex items-center gap-3 rounded-xl px-2.5 py-2 text-sm font-medium motion-safe:transition";
  const chip = (
    <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${CHIP[item.label] ?? INK}`}>
      <Ico className="h-4 w-4" />
    </span>
  );
  if (!item.href) {
    return (
      <div className={`${base} text-ink-300`}>
        {chip}
        <span className="truncate">{item.label}</span>
        <span className="ml-auto rounded bg-ink-100 px-1.5 py-0.5 text-[10px] uppercase">soon</span>
      </div>
    );
  }
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={`${base} ${
        active ? "bg-ink-900 text-white shadow-[0_10px_24px_-14px_rgba(18,27,63,0.8)]" : "text-ink-600 hover:bg-white/70 hover:text-ink-900"
      }`}
    >
      {chip}
      <span className="truncate">{item.label}</span>
      {active && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-aqua-400" />}
    </Link>
  );
}

export function SideNav({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  return (
    <nav className="space-y-0.5">
      {items.map((it) => (
        <Row key={it.label} item={it} active={isActive(pathname, it.href)} />
      ))}
    </nav>
  );
}

export function MobileNav({ items, title }: { items: NavItem[]; title: string }) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const pathname = usePathname();

  useEffect(() => setMounted(true), []);
  useEffect(() => setOpen(false), [pathname]);

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        aria-label="Open menu"
        className="rounded-xl border border-ink-200 bg-white/70 p-2 text-ink-800 hover:bg-white lg:hidden"
      >
        <Menu className="h-5 w-5" />
      </button>
      {open &&
        mounted &&
        createPortal(
          <div className="fixed inset-0 z-50 lg:hidden">
            <button aria-label="Close menu" onClick={() => setOpen(false)} className="absolute inset-0 bg-ink-950/30 backdrop-blur-sm" />
            <div className="absolute inset-y-3 left-3 w-72 max-w-[85vw]">
              <div className="glass flex h-full flex-col rounded-3xl bg-white/90 p-4">
                <div className="flex items-center justify-between px-2 pt-1">
                  <span className="flex items-center gap-2.5">
                    <Mark className="h-8 w-8" />
                    <span className="font-display text-2xl font-semibold tracking-tight text-ink-950">
                      Shiksha<span className="text-aqua-700">OS</span>
                    </span>
                  </span>
                  <button onClick={() => setOpen(false)} aria-label="Close menu" className="rounded-xl p-2 text-ink-600 hover:bg-white">
                    <X className="h-5 w-5" />
                  </button>
                </div>
                <div className="mt-1 px-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-ink-500">{title}</div>
                <div className="mt-5 min-h-0 flex-1 overflow-y-auto">
                  <SideNav items={items} />
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}

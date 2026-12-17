import type { ReactNode } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import type { Me, Tenant } from "@/lib/types";
import LogoutButton from "./LogoutButton";
import Mark from "./Mark";
import { MobileNav, SideNav } from "./NavLinks";

export interface NavItem {
  label: string;
  href?: string;
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p.charAt(0).toUpperCase())
    .join("") || "?";

export default async function Shell({ title, nav, children }: { title: string; nav: NavItem[]; children: ReactNode }) {
  const [me, tenant] = await Promise.all([api<Me>("/auth/me"), api<Tenant>("/tenant")]);

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[17.5rem_minmax(0,1fr)]">
      <aside className="hidden p-4 lg:block">
        <div className="sticky top-4 h-[calc(100vh-2rem)]">
          <div className="glass flex h-full flex-col rounded-3xl p-4">
            <Link href="/" className="flex items-center gap-2.5 px-2 pt-1">
              <Mark className="h-8 w-8" />
              <span className="font-display text-2xl font-semibold tracking-tight text-ink-950">
                Shiksha<span className="text-aqua-700">OS</span>
              </span>
            </Link>
            <div className="mt-1 px-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-ink-500">{title}</div>
            <div className="mt-5 min-h-0 flex-1 overflow-y-auto pr-1">
              <SideNav items={nav} />
            </div>
            <Link href="/account" className="mt-3 flex items-center gap-3 rounded-2xl bg-white/60 p-3 hover:bg-white/90">
              <span className="aurora-fill flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold text-ink-950">
                {initials(me.name)}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold text-ink-900">{me.name}</span>
                <span className="block truncate text-xs text-ink-500">{me.email}</span>
              </span>
            </Link>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-col">
        <div className="sticky top-3 z-20 mx-4 mt-4 lg:mr-8">
          <div className="glass flex items-center justify-between gap-3 rounded-2xl px-4 py-2.5">
            <div className="flex items-center gap-3">
              <MobileNav items={nav} title={title} />
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-ink-500">Institute</div>
                <div className="font-display text-lg font-semibold leading-tight text-ink-950">{tenant.name}</div>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Link href="/account" className="hidden text-sm text-ink-600 hover:underline sm:inline">
                {me.name}
              </Link>
              <LogoutButton />
            </div>
          </div>
        </div>
        <main className="flex-1 px-4 py-6 lg:pr-8">{children}</main>
      </div>
    </div>
  );
}

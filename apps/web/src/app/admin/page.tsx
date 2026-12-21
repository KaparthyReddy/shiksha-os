import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  ClipboardCheck,
  GraduationCap,
  Layers,
  Megaphone,
  UserPlus,
  Users,
  Video,
  Wallet,
} from "lucide-react";
import { api } from "@/lib/api";
import { inr } from "@/lib/format";
import type { BatchRow, FeesSummary, Funnel, Me, Paged } from "@/lib/types";

const TZ = process.env.APP_TIMEZONE ?? "Asia/Kolkata";

function greeting(): string {
  const h = Number(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", hourCycle: "h23" }).format(new Date()));
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}
const today = () => new Intl.DateTimeFormat("en-IN", { timeZone: TZ, weekday: "long", day: "numeric", month: "long" }).format(new Date());

const ACTIONS = [
  { label: "Add student", href: "/admin/students", icon: GraduationCap },
  { label: "New enquiry", href: "/admin/admissions", icon: UserPlus },
  { label: "Record payment", href: "/admin/fees", icon: Wallet },
  { label: "New exam", href: "/staff/exams/new", icon: ClipboardCheck },
  { label: "Schedule class", href: "/staff/live", icon: Video },
  { label: "Post announcement", href: "/staff/announcements", icon: Megaphone },
];

export default async function AdminHome() {
  const [me, students, faculty, batches, fees, funnel] = await Promise.all([
    api<Me>("/auth/me"),
    api<Paged<unknown>>("/students?pageSize=1"),
    api<Paged<unknown>>("/faculty?pageSize=1"),
    api<BatchRow[]>("/batches"),
    api<FeesSummary>("/fees/summary"),
    api<Funnel>("/leads/funnel"),
  ]);

  const tiles = [
    { label: "Students", value: students.total, icon: GraduationCap, chip: "bg-aqua-100 text-aqua-700", href: "/admin/students" },
    { label: "Faculty", value: faculty.total, icon: Users, chip: "bg-iris-300/35 text-ink-700", href: "/admin/faculty" },
    { label: "Batches", value: batches.length, icon: Layers, chip: "bg-marigold-300/40 text-marigold-700", href: "/admin/batches" },
    { label: "Enquiries to follow up", value: funnel.followUpsDue, icon: UserPlus, chip: "bg-rose-quartz/40 text-ink-700", href: "/admin/admissions" },
    { label: "Overdue invoices", value: fees.overdueCount, icon: AlertCircle, chip: "bg-danger-600/10 text-danger-600", href: "/admin/fees" },
  ];

  return (
    <div className="space-y-8">
      <div>
        <p className="text-sm font-medium text-ink-500">{today()}</p>
        <h1 className="font-display mt-1 text-4xl font-semibold tracking-tight text-ink-950">
          {greeting()}, {me.name.split(" ")[0]}
        </h1>
      </div>

      <div className="flex flex-wrap gap-2">
        {ACTIONS.map((a) => (
          <Link
            key={a.label}
            href={a.href}
            className="glass flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold text-ink-800 motion-safe:transition hover:-translate-y-0.5 hover:bg-white"
          >
            <a.icon className="h-4 w-4 text-aqua-700" />
            {a.label}
          </Link>
        ))}
      </div>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {tiles.map((t) => (
          <Link key={t.label} href={t.href} className="glass group rounded-2xl p-5 motion-safe:transition hover:-translate-y-0.5">
            <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${t.chip}`}>
              <t.icon className="h-5 w-5" />
            </span>
            <div className="font-display mt-4 text-4xl font-semibold tabular-nums text-ink-950">{t.value}</div>
            <div className="mt-1 text-xs font-semibold uppercase tracking-[0.12em] text-ink-500">{t.label}</div>
          </Link>
        ))}
      </section>

      <section className="grid gap-4 sm:grid-cols-3">
        {[
          { label: "Invoiced", value: fees.invoicedPaise },
          { label: "Collected", value: fees.collectedPaise },
          { label: "Pending", value: fees.pendingPaise },
        ].map((m) => (
          <div key={m.label} className="glass rounded-2xl p-5">
            <div className="text-xs font-semibold uppercase tracking-[0.12em] text-ink-500">{m.label}</div>
            <div className="font-display mt-2 text-3xl font-semibold tabular-nums text-ink-950">{inr(m.value)}</div>
          </div>
        ))}
      </section>

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-ink-500">Batch occupancy</h2>
          <Link href="/admin/batches" className="flex items-center gap-1 text-sm font-medium text-aqua-700 hover:underline">
            All batches <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
        <div className="glass divide-y divide-ink-900/5 rounded-2xl">
          {batches.length === 0 && <p className="p-4 text-sm text-ink-500">No batches yet.</p>}
          {batches.slice(0, 8).map((b) => {
            const pct = b.capacity ? Math.min(100, Math.round((b.enrolled / b.capacity) * 100)) : null;
            return (
              <div key={b.id} className="flex items-center justify-between gap-4 p-4">
                <div className="min-w-0">
                  <div className="truncate font-medium text-ink-900">{b.name}</div>
                  <div className="text-xs text-ink-500">{b.courseName}</div>
                </div>
                <div className="w-48 shrink-0 text-right text-sm text-ink-700">
                  {b.enrolled}
                  {b.capacity ? ` / ${b.capacity}` : ""} students
                  {pct !== null && (
                    <div className="mt-1 h-1.5 rounded-full bg-ink-100">
                      <div className="aurora-fill h-1.5 rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

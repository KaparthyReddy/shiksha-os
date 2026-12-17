import Link from "next/link";
import { notFound } from "next/navigation";
import Bar from "@/components/Bar";
import Stat from "@/components/Stat";
import { Card } from "@/components/ui";
import { ApiError, api } from "@/lib/api";
import { inr } from "@/lib/format";
import type { RevenueData } from "@/lib/types";

const monthName = (m: string) => {
  const [y, mo] = m.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(y, mo - 1, 1)).toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });
};

export default async function RevenuePage() {
  let data: RevenueData;
  try {
    data = await api<RevenueData>("/analytics/revenue");
  } catch (e) {
    // Teachers aren't allowed here; to them the page simply doesn't exist.
    if (e instanceof ApiError && e.status === 403) notFound();
    throw e;
  }
  const max = Math.max(1, ...data.months.map((m) => Math.max(m.invoicedPaise, m.collectedPaise)));

  return (
    <div className="space-y-6">
      <div>
        <Link href="/staff/analytics" className="text-sm text-ink-500 hover:underline">
          ← Analytics
        </Link>
        <h1 className="mt-1 font-display text-3xl text-ink-950 font-semibold">Revenue</h1>
      </div>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Invoiced, 12 months" value={inr(data.invoicedPaise)} />
        <Stat label="Collected, 12 months" value={inr(data.collectedPaise)} />
        <Stat label="Outstanding now" value={inr(data.outstandingPaise)} />
        <Stat label="Overdue now" value={inr(data.overduePaise)} hint="Past the due date and unpaid" />
      </section>

      <Card title="Month by month">
        <div className="space-y-4">
          {data.months.map((m) => (
            <div key={m.month} className="grid gap-1 sm:grid-cols-[90px_1fr] sm:items-center sm:gap-4">
              <div className="text-sm text-ink-600">{monthName(m.month)}</div>
              <div className="space-y-1">
                <Bar label="Invoiced" value={m.invoicedPaise} max={max} text={inr(m.invoicedPaise)} />
                <Bar label="Collected" value={m.collectedPaise} max={max} text={inr(m.collectedPaise)} tone="green" />
              </div>
            </div>
          ))}
        </div>
      </Card>
      <p className="text-xs text-ink-500">Months follow the institute&apos;s timezone. Voided invoices are left out.</p>
    </div>
  );
}

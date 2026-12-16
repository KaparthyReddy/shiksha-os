import type { ReactNode } from "react";

const swatches = [
  { name: "Pearl", role: "Page background", hex: "#FBFAF8", cls: "bg-pearl" },
  { name: "Ink 900", role: "Text and primary buttons", hex: "#121B3F", cls: "bg-ink-900" },
  { name: "Aqua 400", role: "Focus and highlights", hex: "#2FE0CE", cls: "bg-aqua-400" },
  { name: "Iris 300", role: "Charts and accents", hex: "#AEB9FF", cls: "bg-iris-300" },
  { name: "Rose quartz", role: "Soft glow", hex: "#F6BDE6", cls: "bg-rose-quartz" },
  { name: "Marigold 400", role: "Ranks and achievements", hex: "#FFC247", cls: "bg-marigold-400" },
];

const stats = [
  { label: "Students enrolled", value: "1,248", delta: "+12%", path: "M0 22 C 15 18, 25 24, 40 14 S 70 12, 100 4" },
  { label: "Attendance this month", value: "93.4%", delta: "+2.1%", path: "M0 16 C 20 20, 30 8, 50 12 S 80 6, 100 8" },
  { label: "Exam average", value: "71.8", delta: "+4.6", path: "M0 24 C 20 22, 35 18, 50 14 S 85 8, 100 3" },
  { label: "Fees collected", value: "₹18.4L", delta: "+9%", path: "M0 20 C 18 14, 30 20, 48 11 S 78 9, 100 2" },
];

const rows = [
  { rank: 1, name: "Meera Iyer", roll: "DA-2026-014", score: "372 / 400", pct: 93 },
  { rank: 2, name: "Rohan Nair", roll: "DA-2026-031", score: "361 / 400", pct: 90 },
  { rank: 3, name: "Diya Kulkarni", roll: "DA-2026-007", score: "348 / 400", pct: 87 },
  { rank: 4, name: "Kabir Menon", roll: "DA-2026-052", score: "322 / 400", pct: 80 },
];

const subjects = [
  { name: "Mathematics", pct: 91 },
  { name: "Physics", pct: 82 },
  { name: "Chemistry", pct: 68 },
  { name: "Biology", pct: 57 },
];

function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="mt-16">
      <h2 className="font-display text-2xl font-semibold text-ink-950">{title}</h2>
      {note && <p className="mt-1 max-w-2xl text-sm text-ink-500">{note}</p>}
      <div className="mt-6">{children}</div>
    </section>
  );
}

function Mark({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d="M3 6.2c3.2-1.6 6.4-1.6 9 .2v12.9c-2.6-1.8-5.8-1.8-9-.2z" fill="url(#aurora)" />
      <path d="M21 6.2c-3.2-1.6-6.4-1.6-9 .2v12.9c2.6-1.8 5.8-1.8 9-.2z" fill="url(#aurora)" opacity="0.55" />
    </svg>
  );
}

const btn =
  "rounded-xl px-5 py-2.5 text-sm font-semibold motion-safe:transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aqua-400";
const input =
  "w-full rounded-xl border border-ink-200 bg-white/80 px-3.5 py-2.5 text-sm text-ink-900 placeholder:text-ink-300 focus:border-aqua-400 focus:outline-none focus:ring-4 focus:ring-aqua-300/30";

export default function DesignPreview() {
  return (
    <main className="mx-auto max-w-6xl px-5 pb-24 pt-6">
      <svg aria-hidden="true" width="0" height="0" className="absolute">
        <defs>
          <linearGradient id="aurora" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#2FE0CE" />
            <stop offset="55%" stopColor="#8C9BFF" />
            <stop offset="100%" stopColor="#F18FD3" />
          </linearGradient>
        </defs>
      </svg>

      <header className="glass flex items-center justify-between rounded-2xl px-5 py-3">
        <div className="flex items-center gap-2.5">
          <Mark />
          <span className="font-display text-xl font-semibold tracking-tight text-ink-950">
            Shiksha<span className="text-aqua-700">OS</span>
          </span>
        </div>
        <nav className="hidden gap-6 text-sm font-medium text-ink-600 md:flex">
          <span>Learn</span>
          <span>Exams</span>
          <span>Fees</span>
          <span>Library</span>
        </nav>
        <span className="rounded-full bg-ink-900 px-3 py-1 text-xs font-semibold text-white">Design preview</span>
      </header>

      <section className="glass contour relative mt-6 overflow-hidden rounded-3xl p-10 md:p-14">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-aqua-700">Pearl and ink</p>
        <h1 className="font-display mt-3 max-w-2xl text-4xl font-semibold leading-[1.05] text-ink-950 md:text-6xl">
          Everything your institute needs, <span className="aurora-text">in one calm place.</span>
        </h1>
        <p className="mt-4 max-w-xl text-base text-ink-600">
          Soft light, deep ink and a little iridescence. Easy on the eyes through a long day of marking, fees and timetables.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <button className={`${btn} bg-ink-900 text-white shadow-[0_10px_30px_-12px_rgba(18,27,63,0.7)] hover:bg-ink-800`}>Open dashboard</button>
          <button className={`${btn} glass text-ink-900 hover:bg-white`}>Take a tour</button>
          <button className={`${btn} aurora-fill text-ink-950 hover:brightness-105`}>Start an exam</button>
        </div>
      </section>

      <Section title="Palette" note="Pale surfaces and dark ink text, with colour kept for focus, charts and achievements. Text colours are chosen to be readable on pearl, though I have not yet measured contrast with a tool.">
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
          {swatches.map((s) => (
            <div key={s.name} className="glass rounded-2xl p-3">
              <div className={`h-16 rounded-xl border border-ink-900/10 ${s.cls}`} />
              <div className="mt-3 text-sm font-semibold text-ink-900">{s.name}</div>
              <div className="font-mono text-xs text-ink-500">{s.hex}</div>
              <div className="mt-1 text-xs text-ink-500">{s.role}</div>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Type" note="A soft serif for headings and big numbers gives it a prestige-school feel. The interface font stays clean and quiet.">
        <div className="glass rounded-2xl p-8">
          <div className="font-display text-5xl font-semibold text-ink-950">Admissions to results</div>
          <div className="font-display mt-2 text-3xl font-medium text-ink-800">Batch NEET 2027, Morning</div>
          <p className="mt-4 max-w-2xl text-base text-ink-700">
            Body text in the interface font. Attendance is marked, exams are graded with negative marking, and every rupee collected has a receipt.
          </p>
          <p className="mt-2 text-sm text-ink-500">Secondary text, for hints and metadata. Roll no. DA-2026-014 · 12 Dec 2026</p>
          <p className="mt-4 text-xs font-semibold uppercase tracking-[0.16em] text-ink-500">Small label style</p>
        </div>
      </Section>

      <Section title="Dashboard cards" note="Big serif numerals, a quiet trend line, and a small delta chip.">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {stats.map((s) => (
            <div key={s.label} className="glass rounded-2xl p-5">
              <div className="text-xs font-semibold uppercase tracking-[0.14em] text-ink-500">{s.label}</div>
              <div className="font-display mt-2 text-4xl font-semibold tabular-nums text-ink-950">{s.value}</div>
              <svg viewBox="0 0 100 28" className="mt-3 h-8 w-full" aria-hidden="true">
                <path d={s.path} fill="none" stroke="url(#aurora)" strokeWidth="2.2" strokeLinecap="round" />
              </svg>
              <span className="mt-2 inline-block rounded-full bg-aqua-100 px-2 py-0.5 text-xs font-semibold text-aqua-700">{s.delta}</span>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Controls" note="Dark ink buttons for the main action, glass for the rest, and an aurora fill for moments that matter.">
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="glass rounded-2xl p-6">
            <div className="flex flex-wrap gap-3">
              <button className={`${btn} bg-ink-900 text-white hover:bg-ink-800`}>Save changes</button>
              <button className={`${btn} glass text-ink-900 hover:bg-white`}>Cancel</button>
              <button className={`${btn} aurora-fill text-ink-950`}>Publish results</button>
              <button className={`${btn} bg-danger-600 text-white hover:brightness-110`}>Delete</button>
            </div>
            <div className="mt-5 flex flex-wrap gap-2">
              <span className="rounded-full bg-aqua-100 px-2.5 py-1 text-xs font-semibold text-aqua-700">Live now</span>
              <span className="rounded-full bg-marigold-300/40 px-2.5 py-1 text-xs font-semibold text-marigold-700">Rank 1</span>
              <span className="rounded-full bg-ink-100 px-2.5 py-1 text-xs font-semibold text-ink-700">Draft</span>
              <span className="rounded-full bg-success-600/10 px-2.5 py-1 text-xs font-semibold text-success-600">Paid</span>
              <span className="rounded-full bg-danger-600/10 px-2.5 py-1 text-xs font-semibold text-danger-600">Overdue</span>
            </div>
          </div>
          <div className="glass space-y-3 rounded-2xl p-6">
            <input className={input} placeholder="Search students or roll numbers" />
            <select className={input} defaultValue="">
              <option value="" disabled>
                Choose a batch
              </option>
              <option>NEET 2027, Morning</option>
              <option>JEE 2027, Evening</option>
            </select>
            <label className="flex items-center gap-2 text-sm text-ink-700">
              <input type="checkbox" defaultChecked className="h-4 w-4 accent-ink-900" />
              Email the students as well
            </label>
          </div>
        </div>
      </Section>

      <Section title="Results table" note="Rank one gets a marigold badge. Rows stay airy, and numbers line up.">
        <div className="glass overflow-hidden rounded-2xl">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs font-semibold uppercase tracking-[0.14em] text-ink-500">
                <th className="px-5 py-3">Rank</th>
                <th className="px-5 py-3">Student</th>
                <th className="px-5 py-3">Score</th>
                <th className="px-5 py-3">Percent</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-900/5">
              {rows.map((r) => (
                <tr key={r.roll} className="hover:bg-white/60">
                  <td className="px-5 py-3.5">
                    <span
                      className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${
                        r.rank === 1 ? "bg-marigold-400 text-ink-950" : "bg-ink-100 text-ink-700"
                      }`}
                    >
                      {r.rank}
                    </span>
                  </td>
                  <td className="px-5 py-3.5">
                    <div className="font-semibold text-ink-900">{r.name}</div>
                    <div className="text-xs text-ink-500">{r.roll}</div>
                  </td>
                  <td className="px-5 py-3.5 tabular-nums text-ink-700">{r.score}</td>
                  <td className="px-5 py-3.5 tabular-nums font-semibold text-ink-900">{r.pct}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section title="Charts, navigation and empty states">
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="glass rounded-2xl p-6 lg:col-span-1">
            <div className="text-xs font-semibold uppercase tracking-[0.14em] text-ink-500">Subjects</div>
            <div className="mt-4 space-y-4">
              {subjects.map((s) => (
                <div key={s.name}>
                  <div className="flex justify-between text-sm">
                    <span className="text-ink-800">{s.name}</span>
                    <span className="tabular-nums font-semibold text-ink-900">{s.pct}%</span>
                  </div>
                  <div className="mt-1.5 h-2 rounded-full bg-ink-100">
                    <div className="aurora-fill h-2 rounded-full" style={{ width: `${s.pct}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="glass rounded-2xl p-4">
            <div className="flex items-center gap-2 px-2 pb-3 pt-1">
              <Mark className="h-6 w-6" />
              <span className="font-display text-lg font-semibold text-ink-950">ShikshaOS</span>
            </div>
            {["Dashboard", "Students", "Exams", "Fees", "Library"].map((item, i) => (
              <div
                key={item}
                className={`mb-1 flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium ${
                  i === 0 ? "bg-ink-900 text-white" : "text-ink-600 hover:bg-white/70"
                }`}
              >
                {item}
                {i === 0 && <span className="h-1.5 w-1.5 rounded-full bg-aqua-400" />}
              </div>
            ))}
          </div>

          <div className="glass grid-paper flex flex-col items-center justify-center rounded-2xl p-8 text-center">
            <Mark className="h-10 w-10" />
            <div className="font-display mt-3 text-xl font-semibold text-ink-950">No exams yet</div>
            <p className="mt-1 max-w-[16rem] text-sm text-ink-500">Build one from your question bank, and it will show up here.</p>
            <button className={`${btn} mt-4 bg-ink-900 text-white hover:bg-ink-800`}>New exam</button>
          </div>
        </div>
      </Section>

      <Section title="Sign-in">
        <div className="contour glass mx-auto max-w-md rounded-3xl p-8">
          <div className="flex items-center gap-2.5">
            <Mark className="h-8 w-8" />
            <span className="font-display text-2xl font-semibold text-ink-950">ShikshaOS</span>
          </div>
          <p className="mt-2 text-sm text-ink-500">Sign in to your institute</p>
          <div className="mt-6 space-y-3">
            <input className={input} defaultValue="demo-academy" />
            <input className={input} placeholder="Email" />
            <input className={input} type="password" placeholder="Password" />
            <button className={`${btn} w-full bg-ink-900 text-white hover:bg-ink-800`}>Sign in</button>
          </div>
        </div>
      </Section>

      <p className="mt-16 text-center text-xs text-ink-500">Preview only. The rest of the app has not been restyled yet.</p>
    </main>
  );
}

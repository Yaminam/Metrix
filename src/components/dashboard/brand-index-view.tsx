import Link from "next/link";
import { ArrowDownRight, ArrowRight, ArrowUpRight, CheckCircle2, Circle, Clock, Info, Lock, Minus, Trophy } from "lucide-react";
import { INDEX_AIS, ANSWERS_PER_MONTH, QUESTIONS_PER_NICHE, STEADY_BELOW_POINTS, type IndexRow, type NicheView } from "@/lib/brand-index/model";
import { INDEX_UPGRADE_MESSAGE, type IndexAccess } from "@/lib/brand-index/access";

const CARD = "rounded-[20px] border border-line bg-paper shadow-[0_14px_34px_-26px_rgba(23,26,31,0.45)]";
const BLUR = "pointer-events-none select-none blur-[5px]";

function Change({ value }: { value: number | null }) {
  if (value === null) return <span className="text-[12px] text-text-faint">New</span>;
  if (Math.abs(value) < STEADY_BELOW_POINTS)
    return (
      <span className="inline-flex items-center gap-0.5 text-[12px] text-text-muted">
        <Minus className="h-3 w-3" />
        Steady
      </span>
    );
  const up = value > 0;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={`inline-flex items-center gap-0.5 text-[12px] font-semibold tabular-nums ${up ? "text-chart-positive" : "text-red"}`}>
      <Icon className="h-3.5 w-3.5" />
      {Math.abs(value)}
    </span>
  );
}

function Bar({ value, mine }: { value: number; mine?: boolean }) {
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-canvas">
      <div className={`h-full rounded-full ${mine ? "bg-signal" : "bg-text/30"}`} style={{ width: `${Math.max(2, value)}%` }} />
    </div>
  );
}

function SeePlans({ orgId, label = "See plans" }: { orgId: string; label?: string }) {
  return (
    <Link href={`/orgs/${orgId}/billing#plans`} className="group inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-text px-4 text-[13px] font-semibold text-paper">
      {label}
      <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
    </Link>
  );
}

const HISTORY_SERIES = [
  { key: "you", label: "You", bar: "bg-text" },
  { key: "leader", label: "Leader", bar: "bg-text/40" },
  { key: "middle", label: "Middle of the pack", bar: "bg-text/15" },
] as const;

/**
 * Scores by month on a fixed 0-100% scale, with the value above each bar. Needs two published months:
 * one month has nothing to compare, and the ranking table already shows it.
 */
function HistoryChart({ history }: { history: NicheView["history"] }) {
  if (history.length < 2) {
    return <p className="text-[13px] text-text-muted">History appears after your second published month.</p>;
  }
  return (
    <>
      <div className="flex gap-2">
        {history.map((h) => (
          <div key={h.month} className="flex min-w-0 flex-1 flex-col items-center gap-1.5">
            <div className="flex h-[124px] w-full items-end justify-center gap-[3px]">
              {HISTORY_SERIES.map((s) => {
                const value = h[s.key];
                return (
                  <div key={s.key} className="flex h-full w-3.5 flex-col items-center justify-end gap-0.5">
                    <span className="text-[9.5px] leading-none text-text-muted tabular-nums">{value ?? "–"}</span>
                    <div className={`w-full rounded-t ${s.bar}`} style={{ height: `${Math.max(value ?? 0, 1) * 0.85}%` }} title={`${s.label}: ${value ?? "not named"}${value === null ? "" : "%"}`} />
                  </div>
                );
              })}
            </div>
            <span className="text-[11px] text-text-faint">{h.month}</span>
          </div>
        ))}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11.5px] text-text-faint">
        {HISTORY_SERIES.map((s) => (
          <li key={s.key} className="inline-flex items-center gap-1.5">
            <span className={`h-2 w-2 rounded-sm ${s.bar}`} />
            {s.label}
          </li>
        ))}
        <li>% of answers that name the brand</li>
      </ul>
    </>
  );
}

/** A panel that Starter sees as a locked teaser and Pro sees in full. */
function ProPanel({ title, subtitle, locked, orgId, children }: { title: string; subtitle: string; locked: boolean; orgId: string; children: React.ReactNode }) {
  return (
    <section className={`${CARD} relative overflow-hidden`}>
      <header className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
        <div>
          <h2 className="text-[14.5px] font-semibold tracking-tight text-text">{title}</h2>
          <p className="mt-0.5 text-[12.5px] text-text-muted">{subtitle}</p>
        </div>
        {locked && <span className="rounded-full bg-engine-grok/10 px-2.5 py-0.5 text-[11px] font-semibold text-engine-grok">Pro</span>}
      </header>
      <div className={`px-5 py-4 ${locked ? BLUR : ""}`} aria-hidden={locked || undefined}>
        {children}
      </div>
      {locked && (
        <div className="absolute inset-x-0 bottom-0 top-[64px] grid place-items-center bg-paper/40">
          <div className="flex flex-col items-center gap-2 text-center">
            <Lock className="h-4 w-4 text-text-muted" />
            <p className="max-w-[240px] text-[12.5px] text-text-muted">Included on Pro and above.</p>
            <SeePlans orgId={orgId} label="Upgrade" />
          </div>
        </div>
      )}
    </section>
  );
}

type PendingNiche = Pick<NicheView, "sector" | "industry" | "name" | "market" | "questionVersion">;

function Pending({ brandName, niche }: { brandName: string; niche: PendingNiche | null }) {
  if (!niche) {
    return (
      <section className={`${CARD} px-5 py-6 sm:px-7 sm:py-7`}>
        <p className="inline-flex items-center gap-2 rounded-full border border-line bg-paper/80 px-3 py-1 text-[11px] font-semibold tracking-[0.14em] text-text-muted uppercase">
          <Trophy className="h-3.5 w-3.5" />
          Brand Index
        </p>
        <h1 className="font-display mt-3 text-[26px] leading-tight font-bold tracking-tight text-balance text-text sm:text-[30px]">Your industry isn&apos;t matched yet</h1>
        <p className="mt-2 max-w-2xl text-[14px] leading-relaxed text-text-muted">
          The Brand Index ranks every brand AI assistants recommend in an industry. Our team will match {brandName} to its industry; there&apos;s nothing you
          need to do.
        </p>
      </section>
    );
  }
  const steps = [
    { label: "Industry confirmed", detail: `${niche.sector} › ${niche.industry} › ${niche.name} · ${niche.market}`, done: true },
    { label: "Buyer questions approved", detail: `${QUESTIONS_PER_NICHE} questions real buyers ask, reviewed by our team`, done: niche.questionVersion > 0 },
    { label: "Answers collected and checked", detail: `Every question asked to ${INDEX_AIS.join(", ")}, then reviewed by our team`, done: false },
    { label: "Your first ranking", detail: `See where ${brandName} stands among every brand the AIs recommend`, done: false },
  ];
  const current = steps.findIndex((s) => !s.done);
  return (
    <section className={`${CARD} relative overflow-hidden px-5 py-6 sm:px-7 sm:py-7`}>
      <p className="inline-flex items-center gap-2 rounded-full border border-line bg-paper/80 px-3 py-1 text-[11px] font-semibold tracking-[0.14em] text-text-muted uppercase">
        <Trophy className="h-3.5 w-3.5" />
        Brand Index
      </p>
      <h1 className="font-display mt-3 text-[26px] leading-tight font-bold tracking-tight text-balance text-text sm:text-[30px]">Your industry is being added</h1>
      <p className="mt-2 max-w-2xl text-[14px] leading-relaxed text-text-muted">
        {niche.name} · {niche.market} has no published ranking yet. It appears here as soon as our team publishes the first month.
      </p>
      <ol className="mt-6 space-y-4">
        {steps.map((s, i) => (
          <li key={s.label} className="flex gap-3">
            {s.done ? (
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-chart-positive" />
            ) : i === current ? (
              <Clock className="mt-0.5 h-5 w-5 shrink-0 text-amber" />
            ) : (
              <Circle className="mt-0.5 h-5 w-5 shrink-0 text-text-faint" />
            )}
            <div>
              <p className={`text-[14px] font-semibold ${s.done || i === current ? "text-text" : "text-text-muted"}`}>{s.label}</p>
              <p className="text-[12.5px] text-text-muted">{s.detail}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

function RankingTable({ rows, me, locked, orgId }: { rows: IndexRow[]; me: string | null; locked: boolean; orgId: string }) {
  return (
    <section className={`${CARD} relative overflow-hidden`}>
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-4">
        <div>
          <h2 className="text-[14.5px] font-semibold tracking-tight text-text">Full ranking</h2>
          <p className="mt-0.5 text-[12.5px] text-text-muted">Every brand the AI assistants recommended, customer or not</p>
        </div>
        <span className="rounded-full bg-canvas px-2.5 py-0.5 text-[11.5px] font-medium text-text-muted tabular-nums">{rows.length} brands</span>
      </header>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[520px] text-left text-[13px]">
          <thead className="border-b border-line text-[11px] font-semibold tracking-[0.08em] text-text-muted uppercase">
            <tr>
              <th className="w-12 px-5 py-2.5">#</th>
              <th className="px-3 py-2.5">Brand</th>
              <th className="w-[38%] px-3 py-2.5">Recommended in</th>
              <th className="w-16 px-3 py-2.5 text-right">Score</th>
              <th className="w-20 px-5 py-2.5 text-right">Change</th>
            </tr>
          </thead>
          <tbody className={`divide-y divide-line ${locked ? BLUR : ""}`} aria-hidden={locked || undefined}>
            {rows.map((r, i) => {
              const mine = r.brand === me;
              return (
                <tr key={r.brand} className={mine ? "bg-[rgba(240,90,54,0.18)]" : ""}>
                  <td className="px-5 py-2.5 font-semibold text-text tabular-nums">{i + 1}</td>
                  <td className="px-3 py-2.5 font-medium text-text">
                    {r.brand}
                    {mine && <span className="ml-2 rounded-full bg-signal px-2 py-0.5 text-[10.5px] font-semibold text-white">You</span>}
                  </td>
                  <td className="px-3 py-2.5">
                    <Bar value={r.score} mine={mine} />
                  </td>
                  <td className="px-3 py-2.5 text-right font-semibold text-text tabular-nums">{r.score}%</td>
                  <td className="px-5 py-2.5 text-right">
                    <Change value={r.change} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {locked && (
        <div className="absolute inset-x-0 bottom-0 top-[110px] grid place-items-center bg-paper/30 px-4">
          <div className={`${CARD} flex max-w-sm flex-col items-center gap-3 px-6 py-5 text-center`}>
            <Lock className="h-5 w-5 text-text-muted" />
            <p className="text-[14px] font-semibold text-text">See where you rank</p>
            <p className="text-[12.5px] text-text-muted">{INDEX_UPGRADE_MESSAGE}</p>
            <SeePlans orgId={orgId} />
          </div>
        </div>
      )}
    </section>
  );
}

/**
 * The customer's Brand Index page. `niche` is the latest published month (null: nothing published yet, and
 * `pending` says how far set-up is). `rankedAs` is the customer's name on the brand list, which can differ
 * from their own brand name.
 */
export function BrandIndexView({
  orgId,
  brandName,
  rankedAs,
  niche,
  pending,
  access,
  notes,
}: {
  orgId: string;
  brandName: string;
  rankedAs: string | null;
  niche: NicheView | null;
  pending: PendingNiche | null;
  access: IndexAccess;
  /** The methodology note (lib/brand-index/methodology.ts). */
  notes: string[];
}) {
  if (!niche) return <Pending brandName={brandName} niche={pending} />;

  const rows = niche.rows;
  const answers = niche.answers ?? ANSWERS_PER_MONTH;
  const myIndex = rankedAs ? rows.findIndex((r) => r.brand === rankedAs) : -1;
  const me = rows[myIndex];
  const leader = rows[0];
  const locked = access === "locked";
  const proLocked = access !== "full";
  const movers = [...rows].filter((r) => Math.abs(r.change ?? 0) >= STEADY_BELOW_POINTS).sort((a, b) => Math.abs(b.change ?? 0) - Math.abs(a.change ?? 0)).slice(0, 4);
  const gap = leader && me ? Math.round((leader.score - me.score) * 10) / 10 : 0;

  return (
    <div className="space-y-6">
      {/* Hero */}
      <header className={`${CARD} relative overflow-hidden`}>
        <div aria-hidden className="pointer-events-none absolute -top-28 -right-20 h-80 w-80 rounded-full bg-[radial-gradient(closest-side,rgba(240,90,54,0.32),transparent)] blur-2xl" />
        <div className="relative grid gap-6 px-5 py-6 sm:px-7 sm:py-7 lg:grid-cols-[1fr_auto] lg:items-center">
          <div className="min-w-0">
            <p className="inline-flex items-center gap-2 rounded-full border border-line bg-paper/80 px-3 py-1 text-[11px] font-semibold tracking-[0.14em] text-text-muted uppercase">
              <Trophy className="h-3.5 w-3.5" />
              Brand Index · {niche.name} · {niche.market}
            </p>
            <h1 className="font-display mt-3 text-[26px] leading-tight font-bold tracking-tight text-balance text-text sm:text-[32px]">
              {locked
                ? `${brandName} is ranked among ${rows.length} brands`
                : me
                  ? `${brandName} is #${myIndex + 1} of ${rows.length} brands`
                  : `${brandName} isn't recommended yet`}
            </h1>
            <p className="mt-2 max-w-2xl text-[14px] leading-relaxed text-text-muted">
              {locked
                ? "Every month we ask five AI assistants what real buyers in your industry ask, and rank every brand they recommend."
                : !me
                  ? `None of this month's ${answers} answers named you.${leader ? ` ${leader.brand} leads with ${leader.score}%.` : ""}`
                  : gap > 0
                    ? `${leader.brand} leads with ${leader.score}%. You're ${gap} points behind.`
                    : "You're the brand AI assistants recommend most in your industry."}
            </p>
            <p className="mt-3 inline-flex items-center gap-1.5 text-[12.5px] text-text-faint">
              <Info className="h-3.5 w-3.5" />
              {niche.month} · {answers} AI answers · updated twice a month
            </p>
          </div>
          <div className="flex min-w-[220px] flex-col gap-1 rounded-2xl border border-line bg-paper/80 px-5 py-4">
            <span className="text-[11px] font-semibold tracking-[0.12em] text-text-muted uppercase">Your score</span>
            <span className={`font-display text-[40px] leading-none font-bold tracking-tight text-text tabular-nums ${locked ? BLUR : ""}`}>{me ? `${me.score}%` : "0%"}</span>
            <span className="text-[12.5px] text-text-muted">of answers recommend you</span>
            {!locked && me && (
              <span className="mt-1 inline-flex items-center gap-1.5 text-[12.5px] text-text-muted">
                <Change value={me.change} />
                {niche.previousMonth ? `points since ${niche.previousMonth.split(" ")[0]}` : ""}
              </span>
            )}
            {locked && (
              <div className="mt-2">
                <SeePlans orgId={orgId} />
              </div>
            )}
          </div>
        </div>
      </header>

      <RankingTable rows={rows} me={rankedAs} locked={locked} orgId={orgId} />

      {!locked && (
        <div className="grid gap-4 lg:grid-cols-2">
          <ProPanel title="Results by AI assistant" subtitle="How often each AI recommends you, against the leader" locked={proLocked} orgId={orgId}>
            <ul className="space-y-3">
              {INDEX_AIS.map((ai) => (
                <li key={ai} className="grid grid-cols-[84px_1fr_92px] items-center gap-3 text-[12.5px]">
                  <span className="font-medium text-text">{ai}</span>
                  <div className="space-y-1">
                    <Bar value={me?.byAi[ai] ?? 0} mine />
                    <Bar value={leader?.byAi[ai] ?? 0} />
                  </div>
                  <span className="text-right text-text-muted tabular-nums">
                    <b className="text-text">{me?.byAi[ai] ?? 0}%</b> vs {leader?.byAi[ai] ?? 0}%
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-[11.5px] text-text-faint">Dark bar: you. Light bar: {leader?.brand}.</p>
          </ProPanel>

          <ProPanel title="Websites the AIs cite" subtitle="Where answers in your industry get their information" locked={proLocked} orgId={orgId}>
            <ul className="space-y-3">
              {niche.citedSites.map((s) => (
                <li key={s.domain} className="text-[12.5px]">
                  <div className="mb-1 flex justify-between">
                    <span className="text-text">{s.domain}</span>
                    <span className="font-semibold text-text tabular-nums">{s.share}%</span>
                  </div>
                  <Bar value={s.share} />
                </li>
              ))}
            </ul>
          </ProPanel>

          <ProPanel title="Biggest movers" subtitle={niche.previousMonth ? `Since ${niche.previousMonth}` : "Shown from your second month"} locked={proLocked} orgId={orgId}>
            {movers.length === 0 ? (
              <p className="text-[13px] text-text-muted">No changes yet. Movers appear once there&apos;s a previous month to compare.</p>
            ) : (
              <ul className="divide-y divide-line">
                {movers.map((m) => (
                  <li key={m.brand} className="flex items-center justify-between py-2 text-[13px]">
                    <span className={m.brand === rankedAs ? "font-semibold text-text" : "text-text"}>{m.brand}</span>
                    <Change value={m.change} />
                  </li>
                ))}
              </ul>
            )}
          </ProPanel>

          <ProPanel title="History" subtitle="Your score against the leader and the middle of the pack, by month" locked={proLocked} orgId={orgId}>
            <HistoryChart history={niche.history} />
          </ProPanel>
        </div>
      )}

      <details className={`${CARD} group px-5 py-4`}>
        <summary className="flex cursor-pointer list-none items-center gap-2 text-[14px] font-semibold text-text">
          <Info className="h-4 w-4 text-text-muted" />
          How the Brand Index works
        </summary>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-[13px] leading-relaxed text-text-muted">
          {notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      </details>
    </div>
  );
}

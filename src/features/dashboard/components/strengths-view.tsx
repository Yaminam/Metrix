import Link from "next/link";
import {
  ArrowRight,
  Award,
  Bot,
  CheckCircle2,
  CircleDashed,
  CircleDot,
  CircleSlash,
  Eye,
  FileText,
  Globe,
  Info,
  Lightbulb,
  Link2,
  ListOrdered,
  Lock,
  MessageSquare,
  ScanSearch,
  ShieldCheck,
  Smile,
  Sparkles,
  TrendingUp,
  Trophy,
  UserCog,
  Users,
} from "lucide-react";
import {
  GROUP_ORDER,
  STATUS_LABEL,
  STRENGTHS_UPGRADE_MESSAGE,
  strengthCounts,
  strengthScore,
  type Strength,
  type StrengthGroup,
  type StrengthStatus,
} from "@/lib/metrics/strengths";

type Icon = React.ComponentType<{ className?: string }>;

const CARD = "rounded-[20px] border border-line bg-paper shadow-[0_14px_34px_-26px_rgba(23,26,31,0.45)]";

const STATUS: Record<StrengthStatus, { pill: string; chip: string; bar: string; tile: string; icon: Icon; help: string }> = {
  strong: {
    pill: "bg-chart-positive/12 text-chart-positive",
    chip: "bg-chart-positive/12 text-chart-positive",
    bar: "bg-chart-positive",
    tile: "border-chart-positive/30 bg-chart-positive/[0.06]",
    icon: CheckCircle2,
    help: "Already working well. Keep doing it.",
  },
  building: {
    pill: "bg-amber-wash text-amber",
    chip: "bg-amber-wash text-amber",
    bar: "bg-amber",
    tile: "border-amber/30 bg-amber-wash/60",
    icon: CircleDot,
    help: "Some progress. Not a strength yet.",
  },
  "not-yet": {
    pill: "bg-canvas text-text-muted ring-1 ring-line",
    chip: "bg-canvas text-text-muted",
    bar: "bg-text-faint",
    tile: "border-line bg-paper",
    icon: CircleSlash,
    help: "Measured, but nothing working here yet.",
  },
  "not-checked": {
    pill: "bg-canvas text-text-faint ring-1 ring-line",
    chip: "bg-canvas text-text-faint",
    bar: "bg-line",
    tile: "border-dashed border-line bg-paper",
    icon: CircleDashed,
    help: "No data yet to judge it.",
  },
};

const ORDER: StrengthStatus[] = ["strong", "building", "not-yet", "not-checked"];

const AREA_ICON: Record<string, Icon> = {
  visibility: Eye,
  engines: Bot,
  ranking: Trophy,
  momentum: TrendingUp,
  sentiment: Smile,
  position: ListOrdered,
  prompts: MessageSquare,
  "mention-sources": Link2,
  "own-site": Globe,
  readiness: ScanSearch,
  crawlers: ShieldCheck,
  profile: UserCog,
  coverage: FileText,
  competitors: Users,
};

const GROUP_ICON: Record<StrengthGroup, Icon> = {
  "Showing up in AI answers": Eye,
  "How AI talks about you": Smile,
  "Your prompts": MessageSquare,
  Sources: Link2,
  "Your website (SEO & GEO)": Globe,
  Setup: UserCog,
};

/**
 * The strengths scorecard. Every area shows a status, what it means, the result, what would make it a
 * strength and how it is measured. Locked plans see titles and statuses with the details blurred.
 */
export function StrengthsView({
  orgId,
  brandName,
  strengths,
  locked,
  answers,
  windowDays,
  hasReadiness,
}: {
  orgId: string;
  projectId: string;
  brandName: string;
  strengths: Strength[];
  locked: boolean;
  answers: number;
  windowDays: number;
  hasReadiness: boolean;
}) {
  const counts = strengthCounts(strengths);
  const score = strengthScore(strengths);
  const groups = GROUP_ORDER.map((g) => ({
    group: g,
    items: strengths.filter((s) => s.group === g).sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status)),
  })).filter((g) => g.items.length);
  const strongList = strengths.filter((s) => s.status === "strong");

  const headline =
    counts.strong > 0
      ? `${brandName} is strong in ${counts.strong} area${counts.strong === 1 ? "" : "s"}`
      : answers === 0
        ? `Let's find what ${brandName} does well`
        : `${brandName} has no strengths in AI answers yet`;
  const basis = `${answers === 0 ? "No AI answers yet" : `${answers} AI answer${answers === 1 ? "" : "s"} from the last ${windowDays} days`} · ${hasReadiness ? "AI readiness checked" : "No AI readiness check yet"}`;

  return (
    <div className="space-y-6">
      {/* Hero */}
      <header className={`${CARD} relative overflow-hidden`}>
        <div aria-hidden className="pointer-events-none absolute -top-28 -right-20 h-80 w-80 rounded-full bg-[radial-gradient(closest-side,rgba(240,90,54,0.32),transparent)] blur-2xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-32 -left-24 h-72 w-72 rounded-full bg-[radial-gradient(closest-side,color-mix(in_srgb,var(--color-engine-gemini)_14%,transparent),transparent)] blur-2xl" />

        <div className="relative grid gap-6 px-5 py-6 sm:px-7 sm:py-7 lg:grid-cols-[1fr_auto] lg:items-center">
          <div className="min-w-0">
            <p className="inline-flex items-center gap-2 rounded-full border border-line bg-paper/80 px-3 py-1 text-[11px] font-semibold tracking-[0.14em] text-text-muted uppercase">
              <Award className="h-3.5 w-3.5" />
              What you do better
            </p>
            <h1 className="font-display mt-3 text-[26px] leading-tight font-bold tracking-tight text-balance text-text sm:text-[32px]">{headline}</h1>
            <p className="mt-2 max-w-2xl text-[14px] leading-relaxed text-text-muted">
              What is already working for {brandName} when people ask AI assistants about your space. Each area explains what it means, what your
              result says and what would turn it into a strength.
            </p>
            <p className="mt-3 inline-flex items-center gap-1.5 text-[12.5px] text-text-faint">
              <Info className="h-3.5 w-3.5" />
              {basis}
            </p>
          </div>
          <ScoreRing score={locked ? null : score} />
        </div>

        <dl className="relative grid grid-cols-2 gap-2 border-t border-line bg-canvas/40 px-5 py-4 sm:grid-cols-4 sm:px-7">
          {ORDER.map((st) => {
            const S = STATUS[st].icon;
            return (
              <div key={st} className={`rounded-2xl border px-3.5 py-3 ${STATUS[st].tile}`}>
                <dt className="flex items-center gap-2">
                  <span className={`grid h-7 w-7 place-items-center rounded-full ${STATUS[st].chip}`}>
                    <S className="h-4 w-4" />
                  </span>
                  <span className="text-[13px] font-semibold text-text">{STATUS_LABEL[st]}</span>
                  <span className="ml-auto text-[22px] leading-none font-bold tracking-tight text-text tabular-nums">{counts[st]}</span>
                </dt>
                <dd className="mt-1.5 text-[11.5px] leading-snug text-text-muted">{STATUS[st].help}</dd>
              </div>
            );
          })}
        </dl>

        {(strongList.length > 0 || locked) && (
          <div className="relative border-t border-line px-5 py-4 sm:px-7">
            {locked ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="flex items-center gap-2 text-[13px] text-text">
                  <Lock className="h-4 w-4 shrink-0 text-text-muted" />
                  {STRENGTHS_UPGRADE_MESSAGE}
                </p>
                <Link href={`/orgs/${orgId}/billing#plans`} className="group inline-flex h-9 items-center gap-1.5 rounded-full bg-text px-4 text-[13px] font-semibold text-paper">
                  See plans
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </Link>
              </div>
            ) : (
              <>
                <p className="flex items-center gap-1.5 text-[11.5px] font-semibold tracking-[0.12em] text-chart-positive uppercase">
                  <Sparkles className="h-3.5 w-3.5" />
                  Keep doing this
                </p>
                <ul className="mt-2 flex flex-wrap gap-2">
                  {strongList.map((s) => (
                    <li key={s.id} className="inline-flex items-center gap-1.5 rounded-full bg-chart-positive/10 px-3 py-1 text-[12.5px] font-medium text-text">
                      <CheckCircle2 className="h-3.5 w-3.5 text-chart-positive" />
                      {s.title}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        )}
      </header>

      {/* Areas */}
      {groups.map(({ group, items }) => {
        const G = GROUP_ICON[group];
        const strong = items.filter((s) => s.status === "strong").length;
        return (
          <section key={group} aria-label={group}>
            <div className="mb-3 flex items-center gap-2.5 px-1">
              <span className="grid h-8 w-8 place-items-center rounded-xl border border-line bg-paper text-text shadow-[0_4px_12px_-8px_rgba(0,0,0,0.3)]">
                <G className="h-4 w-4" />
              </span>
              <h2 className="text-[15px] font-semibold tracking-tight text-text">{group}</h2>
              <span className="ml-auto rounded-full bg-canvas px-2.5 py-0.5 text-[11.5px] font-medium text-text-muted tabular-nums">
                {strong} of {items.length} strong
              </span>
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
              {items.map((s) => (
                <StrengthCard key={s.id} s={s} locked={locked} />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function ScoreRing({ score }: { score: number | null }) {
  const r = 46;
  const c = 2 * Math.PI * r;
  const v = score ?? 0;
  const color = score === null ? "var(--color-line)" : v >= 60 ? "var(--color-chart-positive)" : v >= 30 ? "var(--color-amber)" : "var(--color-text-faint)";
  return (
    <div className="flex items-center gap-4 lg:flex-col lg:gap-2">
      <div className="relative h-[124px] w-[124px] shrink-0">
        <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90" aria-hidden>
          <circle cx="60" cy="60" r={r} fill="none" stroke="var(--color-line)" strokeWidth="10" />
          <circle cx="60" cy="60" r={r} fill="none" stroke={color} strokeWidth="10" strokeLinecap="round" strokeDasharray={`${(c * v) / 100} ${c}`} />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-display text-[30px] leading-none font-bold tracking-tight text-text tabular-nums">{score === null ? "–" : score}</span>
          <span className="mt-1 text-[10.5px] font-medium text-text-muted">out of 100</span>
        </div>
      </div>
      <div className="lg:text-center">
        <p className="text-[13px] font-semibold text-text">Strength score</p>
        <p className="max-w-[170px] text-[11.5px] leading-snug text-text-muted">Strong areas count fully, “getting there” counts half.</p>
      </div>
    </div>
  );
}

function StrengthCard({ s, locked }: { s: Strength; locked: boolean }) {
  const blur = locked ? "pointer-events-none select-none blur-[5px]" : "";
  const A = AREA_ICON[s.id] ?? Sparkles;
  const st = STATUS[s.status];
  return (
    <article className={`${CARD} flex flex-col p-5 transition-transform duration-200 hover:-translate-y-0.5`}>
      <div className="flex items-start gap-3">
        <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${st.chip}`}>
          <A className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-[15.5px] leading-snug font-semibold text-text">{s.title}</h3>
            <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${st.pill}`}>{STATUS_LABEL[s.status]}</span>
          </div>
          <p className="mt-1 text-[12.5px] leading-relaxed text-text-muted">{s.meaning}</p>
        </div>
      </div>

      <div className={blur} aria-hidden={locked || undefined}>
        {s.stat && (
          <div className="mt-4 rounded-2xl bg-canvas/70 px-4 py-3">
            <div className="flex items-baseline justify-between gap-3">
              <span className="font-display text-[28px] leading-none font-bold tracking-tight text-text tabular-nums">{s.stat}</span>
              {s.statLabel && <span className="text-right text-[12px] text-text-muted">{s.statLabel}</span>}
            </div>
            {s.meter !== undefined && (
              <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-line">
                <div className={`h-full rounded-full ${st.bar}`} style={{ width: `${Math.max(s.meter > 0 ? 3 : 0, Math.min(100, s.meter))}%` }} />
              </div>
            )}
          </div>
        )}

        <p className="mt-4 text-[13.5px] leading-relaxed font-medium text-text">{s.verdict}</p>

        {s.items && s.items.length > 0 && (
          <ul className="mt-3 overflow-hidden rounded-xl border border-line">
            {s.items.slice(0, 8).map((it, i) => (
              <li key={it.label} className={`flex items-baseline justify-between gap-3 px-3 py-2 text-[12.5px] ${i % 2 ? "bg-canvas/40" : ""}`}>
                <span className="min-w-0 truncate text-text" title={it.label}>{it.label}</span>
                {it.value && <span className="max-w-[50%] shrink-0 truncate text-right text-text-muted tabular-nums" title={it.value}>{it.value}</span>}
              </li>
            ))}
          </ul>
        )}

        {s.tip && (
          <div className="mt-3 flex gap-2.5 rounded-xl border border-amber/25 bg-amber-wash/50 px-3.5 py-3 text-[12.5px] leading-relaxed text-text">
            <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber" />
            <p>
              <span className="font-semibold">To make this a strength: </span>
              {s.tip}
            </p>
          </div>
        )}
      </div>

      <details className="group mt-auto pt-3">
        <summary className="flex cursor-pointer list-none items-center gap-1.5 text-[11.5px] font-medium text-text-faint hover:text-text-muted [&::-webkit-details-marker]:hidden">
          <Info className="h-3.5 w-3.5" />
          How we measure it
        </summary>
        <p className="mt-1.5 text-[11.5px] leading-relaxed text-text-muted">{s.measure}</p>
      </details>
    </article>
  );
}

"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useFormStatus } from "react-dom";
import Link from "next/link";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Building2,
  Check,
  Clock3,
  Globe,
  LoaderCircle,
  MessageSquare,
  MoreVertical,
  Plus,
  Radar,
  Search,
  Trash2,
  UserRound,
  X,
} from "lucide-react";
import { createOrg, deleteOrg } from "@/app/(workspace)/dashboard/actions";
import { ErrorBanner } from "@/components/ui/app-kit";
import { Modal, ModalDescription, ModalRow, ModalTitle } from "@/components/ui/modal";
import { EngineLogo } from "@/components/brand/engine-logo";
import { LightHeader } from "./light-header";
import { MARKETED_ENGINES, ENGINE_META, type EngineId } from "@/config/engines";
import { TRIAL_DEF, formatCredits } from "@/lib/billing/commercials";
import { EntityAvatar } from "@/components/ui/entity-avatar";

type Workspace = {
  id: string;
  name: string;
  plan: string;
  createdAt: string;
  projectCount: number;
  promptsLeft: number;
  promptsMax: number;
  engineCount: number;
  engineIds: string[];
  lastCheckAt: string | null;
  role: string;
};

const TRIAL_PERKS = [
  `${TRIAL_DEF.days}-day free trial, ${TRIAL_DEF.credits} credits`,
  `${TRIAL_DEF.engineName} and ${TRIAL_DEF.prompts} prompts included`,
  "Upgrade anytime from Billing",
];

// Mirrors the real setup flow: workspace here, then the brand onboarding
// wizard (brand profile → prompts → engines + first check).
const SETUP_STEPS = [
  {
    icon: Building2,
    title: "Workspace",
    body: "Name your home base",
  },
  {
    icon: Globe,
    title: "Brand",
    body: "Paste your website",
  },
  {
    icon: MessageSquare,
    title: "Questions",
    body: "Choose what buyers ask",
  },
  {
    icon: Radar,
    title: "First report",
    body: "Reveal your AI visibility",
  },
] as const;

const PREVIEW_SCORES = [82, 74, 61, 53, 39];
const BUYER_QUESTIONS = [
  "Which brands are leading AI search visibility?",
  "What is the best platform for tracking AI mentions?",
  "Which tools improve how brands appear in ChatGPT?",
];

function BuyerQuestionStream() {
  const [question, setQuestion] = useState(0);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => {
      setQuestion((current) => (current + 1) % BUYER_QUESTIONS.length);
    }, 3600);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <div className="relative mt-6 max-w-lg overflow-hidden rounded-xl border border-line bg-canvas/65 px-4 pt-3.5 pb-3 backdrop-blur-sm">
      <div className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-2 text-[11px] font-semibold tracking-[0.14em] text-text-faint uppercase">
          <span className="relative flex h-1.5 w-1.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-engine-gemini opacity-40" />
            <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-engine-gemini" />
          </span>
          Live buyer question
        </span>
        <span className="font-mono text-[10px] text-text-faint">Analyzing 5 engines</span>
      </div>
      <p key={question} className="mt-2.5 min-h-10 animate-in text-sm leading-snug font-medium tracking-[-0.01em] text-text duration-500 fade-in slide-in-from-bottom-1">
        “{BUYER_QUESTIONS[question]}”
      </p>
      <div className="mt-3 flex items-center gap-3">
        <div className="flex -space-x-1">
          {MARKETED_ENGINES.map((id) => (
            <span key={id} className="grid h-5 w-5 place-items-center rounded-full border border-canvas bg-paper">
              <EngineLogo id={id} variant="brand" className="h-2.5 w-2.5 text-text" />
            </span>
          ))}
        </div>
        <span className="h-px flex-1 overflow-hidden bg-line">
          <span className="animate-query-progress block h-full origin-left bg-gradient-to-r from-engine-chatgpt via-engine-gemini to-engine-claude" />
        </span>
        <span className="text-[11px] text-text-faint">Scanning answers</span>
      </div>
    </div>
  );
}

function ReportPreview() {
  const [frame, setFrame] = useState(5);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }

    const timer = window.setInterval(() => {
      setFrame((current) => (current >= 7 ? 0 : current + 1));
    }, 900);
    return () => window.clearInterval(timer);
  }, []);

  const scoreByFrame = [12, 24, 37, 49, 59, 68, 68, 68];
  const score = scoreByFrame[frame] ?? 68;
  const reportReady = frame >= MARKETED_ENGINES.length;
  const activeEngine = reportReady ? null : MARKETED_ENGINES[frame];

  return (
    <div className="relative hidden min-h-[294px] w-[290px] shrink-0 overflow-hidden rounded-[22px] border border-white/10 bg-ink p-5 text-white shadow-[0_28px_60px_-32px_rgba(0,0,0,0.8)] sm:block">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_80%_0%,rgba(59,114,246,0.18),transparent_42%),radial-gradient(circle_at_5%_100%,rgba(18,163,127,0.12),transparent_38%)]"
      />
      <div className="relative flex items-center justify-between">
        <span className="font-mono text-[11px] font-semibold tracking-[0.16em] text-white/45 uppercase">
          First-report preview
        </span>
        <span className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold tracking-[0.1em] uppercase transition-colors duration-300 ${reportReady ? "border-chart-positive/30 bg-chart-positive/10 text-chart-positive" : "border-engine-gemini/30 bg-engine-gemini/10 text-engine-gemini"}`}>
          <span className={`h-1.5 w-1.5 rounded-full ${reportReady ? "bg-chart-positive" : "animate-pulse bg-engine-gemini"}`} />
          {reportReady ? "Report ready" : "Scanning"}
        </span>
      </div>

      <div className="relative mt-5 flex items-center gap-4 border-b border-white/10 pb-5">
        <div
          className="grid h-[82px] w-[82px] shrink-0 place-items-center rounded-full p-[5px] transition-[background] duration-700"
          style={{ background: `conic-gradient(var(--color-chart-positive) 0 ${score}%, rgba(255,255,255,0.08) ${score}% 100%)` }}
        >
          <div className="grid h-full w-full place-items-center rounded-full bg-ink">
            <div className="text-center">
              <p className="font-display text-[26px] leading-none font-bold tracking-[-0.04em] text-white tabular-nums">{score}</p>
              <p className="mt-1 text-[10px] tracking-[0.08em] text-white/40 uppercase">of 100</p>
            </div>
          </div>
        </div>
        <div>
          <p className="text-[10px] font-medium text-white/45">AI visibility score</p>
          <p className="mt-1 text-sm font-semibold tracking-[-0.01em] text-white">
            {reportReady ? "You’re being found" : `Checking ${activeEngine ? ENGINE_META[activeEngine].label : "AI"}`}
          </p>
          <p className="mt-1.5 text-[10px] leading-relaxed text-white/45">
            {reportReady ? "See what’s working—and where competitors still win." : "Reading answers, mentions and citations…"}
          </p>
        </div>
      </div>

      <div className="relative mt-4 space-y-2.5">
        {MARKETED_ENGINES.map((id, i) => {
          const revealed = frame > i || reportReady;
          const active = frame === i;
          return (
          <div key={id} className={`-mx-1 grid grid-cols-[18px_70px_1fr_20px] items-center gap-2 rounded-md px-1 py-0.5 transition-[background-color,opacity] duration-300 ${active ? "bg-white/5 opacity-100" : revealed ? "opacity-80" : "opacity-30"}`}>
            <EngineLogo id={id} variant="brand" className="h-3.5 w-3.5 text-white" />
            <span className="truncate text-[11px] text-white/55">{ENGINE_META[id].label}</span>
            <span className="h-1 overflow-hidden rounded-full bg-white/8">
              <span
                className="block h-full rounded-full transition-[width] duration-700 ease-out"
                style={{ width: revealed || active ? `${PREVIEW_SCORES[i]}%` : "0%", backgroundColor: ENGINE_META[id].colorVar }}
              />
            </span>
            <span className="text-right font-mono text-[10px] text-white/35">{revealed ? PREVIEW_SCORES[i] : active ? "…" : "—"}</span>
          </div>
          );
        })}
      </div>

      <div className="relative mt-4 flex items-center justify-between border-t border-white/10 pt-3 text-[11px] text-white/40">
        <span>Mentions</span>
        <span className="h-0.5 w-0.5 rounded-full bg-white/25" />
        <span>Citations</span>
        <span className="h-0.5 w-0.5 rounded-full bg-white/25" />
        <span>Sentiment</span>
      </div>
    </div>
  );
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

function formatRelative(iso: string | null, now: number | null) {
  if (!iso) return "Never";
  if (now === null) return formatDate(iso);
  const hours = Math.round((now - new Date(iso).getTime()) / 3_600_000);
  if (hours < 1) return "Just now";
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

// Client clock: null during SSR so server and client markup match, then
// refreshes every minute so relative times stay current.
let clockNow = 0;
function subscribeClock(onChange: () => void) {
  clockNow = Date.now();
  const timer = window.setInterval(() => { clockNow = Date.now(); onChange(); }, 60_000);
  return () => window.clearInterval(timer);
}
function getClock() {
  if (clockNow === 0) clockNow = Date.now();
  return clockNow;
}
function useNow(): number | null {
  return useSyncExternalStore(subscribeClock, getClock, () => null);
}

type Status = "live" | "recent" | "stale" | "idle";

const STATUS: Record<Status, { label: string; color: string }> = {
  live: { label: "Live", color: "var(--color-chart-positive)" },
  recent: { label: "This week", color: "var(--color-engine-gemini)" },
  stale: { label: "Stale", color: "var(--color-chart-neutral)" },
  idle: { label: "Not checked", color: "var(--color-text-faint)" },
};

function statusOf(lastCheckAt: string | null, now: number | null): Status {
  if (!lastCheckAt) return "idle";
  if (now === null) return "recent";
  const hours = (now - new Date(lastCheckAt).getTime()) / 3_600_000;
  if (hours < 24) return "live";
  if (hours < 24 * 7) return "recent";
  return "stale";
}

function firstName(email: string) {
  const part = (email.split("@")[0] ?? "").split(/[._-]+/)[0] ?? "";
  return part ? part[0].toUpperCase() + part.slice(1) : "there";
}

function greetingFor(now: number | null) {
  if (now === null) return "Welcome back";
  const hour = new Date(now).getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function isEngineId(id: string): id is EngineId {
  return (MARKETED_ENGINES as readonly string[]).includes(id);
}

/** The signed-in person's own plan and shared credit pool (their billing account). */
export type AccountSummary = {
  plan: string;
  status: "none" | "active" | "due_soon" | "grace" | "expired";
  cycle: "monthly" | "annual" | null;
  paidThrough: string | null;
  graceEndsOn: string | null;
  daysToDue: number | null;
  trialEndsAt: string | null;
  creditsLeft: number | null;
  creditsMonthly: number;
  creditsResetOn: string | null;
  termActive: boolean | null;
  promptsUsed: number;
  promptsMax: number | null;
};

type Tone = "positive" | "warn" | "danger";
const TONE_CLASS: Record<Tone, string> = {
  positive: "bg-signal-wash text-signal-strong ring-signal/25",
  warn: "bg-amber-wash text-amber ring-amber/25",
  danger: "bg-red-wash text-red ring-red/25",
};

function planName(plan: string) {
  return plan === "trial" ? "Free trial" : plan.charAt(0).toUpperCase() + plan.slice(1);
}

/** Where the plan stands: active, renewing soon, overdue, or a trial running out. */
function planStanding(account: AccountSummary, now: number | null): { badge: string; tone: Tone; detail: string } {
  if (account.plan === "trial") {
    if (!account.trialEndsAt) return { badge: "Trial", tone: "warn", detail: "Upgrade to keep tracking" };
    const left = Math.ceil((new Date(account.trialEndsAt).getTime() - (now ?? Date.now())) / 86_400_000);
    if (left <= 0) return { badge: "Ended", tone: "danger", detail: `Trial ended ${formatDate(account.trialEndsAt)}` };
    return { badge: `${left} ${left === 1 ? "day" : "days"} left`, tone: left <= 2 ? "danger" : "warn", detail: `Trial ends ${formatDate(account.trialEndsAt)}` };
  }
  const cycle = account.cycle === "annual" ? " · Billed yearly" : account.cycle === "monthly" ? " · Billed monthly" : "";
  switch (account.status) {
    case "due_soon":
      return { badge: "Renews soon", tone: "warn", detail: `Renews ${formatDate(account.paidThrough!)}${cycle}` };
    case "grace":
      return { badge: "Payment due", tone: "danger", detail: `Overdue. Plan ends ${formatDate(account.graceEndsOn!)} unless renewed` };
    case "expired":
      return { badge: "Expired", tone: "danger", detail: `Ended ${formatDate(account.paidThrough!)}` };
    case "active":
      return { badge: "Active", tone: "positive", detail: `Renews ${formatDate(account.paidThrough!)}${cycle}` };
    default:
      return { badge: "Active", tone: "positive", detail: "No renewal date" };
  }
}

function UsageRow({ label, value, of, pct, low, hint }: { label: string; value: string; of?: string; pct?: number | null; low?: boolean; hint?: string }) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 text-[12px] text-text-muted">
        <span>{label}</span>
        <span>
          <span className="text-[14px] font-semibold text-text tabular-nums">{value}</span>
          {of && <span className="tabular-nums"> / {of}</span>}
        </span>
      </div>
      {pct != null && (
        <span role="progressbar" aria-label={label} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} className="mt-2 block h-1.5 overflow-hidden rounded-full bg-canvas ring-1 ring-line ring-inset">
          <span className="block h-full rounded-full transition-[width] duration-500" style={{ width: `${pct}%`, background: low ? "var(--color-chart-negative)" : "var(--color-chart-positive)" }} />
        </span>
      )}
      {hint && <p className={`mt-1 text-[11.5px] ${low ? "text-red" : "text-text-faint"}`}>{hint}</p>}
    </div>
  );
}

/** "Your plan" card: plan name, standing, credits and prompts left, and the way to billing. */
function PlanPanel({ account, now }: { account: AccountSummary; now: number | null }) {
  const standing = planStanding(account, now);
  const isTrial = account.plan === "trial";
  const needsAction = isTrial || standing.tone === "danger";

  const credits = account.creditsLeft != null ? Math.max(0, account.creditsLeft) : null;
  const creditPct = credits != null && !isTrial && account.creditsMonthly > 0 ? Math.min(100, Math.round((credits / account.creditsMonthly) * 100)) : null;
  const creditHint =
    account.termActive === false
      ? "Renew to get new credits"
      : account.creditsResetOn
        ? `Refills ${formatDate(account.creditsResetOn)} · shared by all workspaces`
        : "Shared by all your workspaces";
  const promptPct = account.promptsMax ? Math.min(100, Math.round((account.promptsUsed / account.promptsMax) * 100)) : null;

  return (
    <div className="animate-rise-in w-full rounded-2xl border border-line bg-paper/90 p-5 shadow-[0_20px_40px_-30px_rgba(23,26,31,0.45)] backdrop-blur lg:w-[320px]">
      <div className="flex items-center justify-between gap-3">
        <span className="text-[11px] font-semibold tracking-[0.08em] text-text-faint uppercase">Your plan</span>
        <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11.5px] font-medium ring-1 ring-inset ${TONE_CLASS[standing.tone]}`}>
          <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-current" />
          {standing.badge}
        </span>
      </div>
      <p className="font-display mt-2 text-[26px] leading-none font-bold tracking-[-0.03em] text-text">{planName(account.plan)}</p>
      <p className={`mt-1.5 text-[12.5px] ${standing.tone === "danger" ? "text-red" : "text-text-muted"}`}>{standing.detail}</p>

      <div className="mt-4 space-y-3.5 border-t border-line pt-4">
        {credits != null && (
          <UsageRow
            label="Credits left"
            value={formatCredits(credits)}
            of={creditPct != null ? formatCredits(account.creditsMonthly) : undefined}
            pct={creditPct}
            low={account.termActive === false || (creditPct != null && creditPct <= 15)}
            hint={creditHint}
          />
        )}
        {account.promptsMax != null && (
          <UsageRow
            label="Prompts used"
            value={account.promptsUsed.toLocaleString("en-US")}
            of={account.promptsMax.toLocaleString("en-US")}
            pct={promptPct}
            low={promptPct != null && promptPct >= 90}
          />
        )}
      </div>

      <Link
        href={needsAction ? "/billing#plans" : "/billing"}
        className={`mt-4 inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-full text-[13px] font-semibold transition-colors ${
          needsAction ? "bg-text text-paper hover:bg-text/90" : "border border-line bg-paper text-text hover:border-text-faint"
        }`}
      >
        {isTrial ? "Upgrade plan" : standing.tone === "danger" ? "Renew plan" : "Manage plan & billing"}
        <ArrowUpRight className="h-3.5 w-3.5" />
      </Link>
    </div>
  );
}

/** Landing-style hero: engine wash, hairline grid, headline, summary stats. */
function WorkspacesHero({
  workspaces,
  userEmail,
  userName,
  now,
  onCreate,
  createDisabled,
  account,
}: {
  workspaces: Workspace[];
  userEmail: string;
  userName: string | null;
  now: number | null;
  onCreate: () => void;
  createDisabled: boolean;
  account: AccountSummary | null;
}) {
  const tracked = new Set<EngineId>();
  for (const ws of workspaces) for (const id of ws.engineIds) if (isEngineId(id)) tracked.add(id);
  const brands = workspaces.reduce((sum, ws) => sum + ws.projectCount, 0);
  const latest = workspaces.map((ws) => ws.lastCheckAt).filter((v): v is string => Boolean(v)).sort().at(-1) ?? null;
  const liveCount = workspaces.filter((ws) => statusOf(ws.lastCheckAt, now) === "live").length;

  const stats = [
    { value: String(workspaces.length), label: workspaces.length === 1 ? "Workspace" : "Workspaces" },
    { value: String(brands), label: brands === 1 ? "Brand tracked" : "Brands tracked" },
    { value: formatRelative(latest, now), label: "Last check" },
  ];

  return (
    <section className="relative isolate overflow-hidden rounded-[28px] border border-line bg-paper px-6 py-8 shadow-[0_40px_80px_-56px_rgba(23,26,31,0.45)] sm:px-10 sm:py-10">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-20 opacity-[0.14] blur-[70px]"
        style={{
          backgroundImage:
            "radial-gradient(45% 55% at 10% 0%, var(--color-engine-gemini), transparent 60%), radial-gradient(40% 50% at 90% 10%, var(--color-engine-chatgpt), transparent 60%), radial-gradient(45% 55% at 75% 100%, var(--color-engine-grok), transparent 65%)",
        }}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 bg-[linear-gradient(to_right,var(--color-line)_1px,transparent_1px),linear-gradient(to_bottom,var(--color-line)_1px,transparent_1px)] bg-[size:56px_56px] opacity-60 [mask-image:radial-gradient(ellipse_80%_70%_at_30%_0%,black,transparent)]"
      />

      <div className="grid items-center gap-8 lg:grid-cols-[minmax(0,1fr)_auto]">
        <div className="animate-rise-in">
          <div className="inline-flex items-center gap-2.5 rounded-full border border-line bg-paper py-1 pr-3.5 pl-1 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
            <span className="flex items-center -space-x-2">
              {MARKETED_ENGINES.map((id) => (
                <span
                  key={id}
                  title={`${ENGINE_META[id].label}${tracked.has(id) ? "" : " (not tracked)"}`}
                  className={`grid h-6 w-6 place-items-center rounded-full border bg-paper transition-opacity ${tracked.has(id) ? "border-line" : "border-dashed border-line opacity-40"}`}
                >
                  <EngineLogo id={id} variant="brand" className="h-3 w-3 text-text" />
                </span>
              ))}
            </span>
            <span className="text-[12.5px] font-medium text-text-muted">
              Tracking {tracked.size} of 5 AI assistants
            </span>
          </div>

          <h1 className="font-display mt-5 max-w-[20ch] text-[34px] leading-[1.04] font-bold tracking-[-0.04em] text-balance text-text sm:text-[44px]">
            {greetingFor(now)}, {firstName(userName ?? userEmail)}.{" "}
            <span
              className="bg-clip-text text-transparent"
              style={{ backgroundImage: `linear-gradient(100deg, ${ENGINE_META.gemini.colorVar}, ${ENGINE_META.chatgpt.colorVar} 55%, ${ENGINE_META.grok.colorVar})` }}
            >
              {liveCount > 0 ? `${liveCount} live ${liveCount === 1 ? "signal" : "signals"}.` : "Ready when you are."}
            </span>
          </h1>
          <p className="mt-3 max-w-lg text-[15px] leading-relaxed text-pretty text-text-muted">
            Each workspace holds the brands you track for one agency or client. Pick one to see what AI says about it today.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onCreate}
              disabled={createDisabled}
              title={createDisabled ? "Your plan's workspaces are all in use" : undefined}
              className="group inline-flex h-12 items-center gap-2 rounded-full bg-text px-6 text-[15px] font-semibold text-paper shadow-[0_14px_30px_-14px_rgba(23,26,31,0.75)] transition-[transform,box-shadow] hover:shadow-[0_18px_38px_-14px_rgba(23,26,31,0.6)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none"
            >
              <Plus className="h-4 w-4 transition-transform group-hover:rotate-90" />
              New workspace
            </button>
            <Link
              href="/account"
              className="inline-flex h-12 items-center gap-2 rounded-full border border-line bg-paper px-5 text-[14px] font-medium text-text transition-colors hover:border-text-faint"
            >
              <UserRound className="h-4 w-4 text-text-muted" />
              Manage account
            </Link>
            {createDisabled && <p className="text-xs text-text-faint">All your plan&apos;s workspaces are in use. Upgrade for more Competitor Strength.</p>}
          </div>
        </div>

        {account && <PlanPanel account={account} now={now} />}
      </div>

      <dl className="mt-8 grid grid-cols-2 gap-y-5 border-t border-line pt-6 sm:flex sm:divide-x sm:divide-line">
        {stats.map((s, i) => (
          <div key={s.label} className="animate-rise-in sm:flex-1 sm:px-6 sm:first:pl-0" style={{ animationDelay: `${80 + i * 60}ms` }}>
            <dt className="font-display text-[24px] leading-none font-bold tracking-tight text-text tabular-nums">{s.value}</dt>
            <dd className="mt-1.5 text-[12px] text-text-muted">{s.label}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function WorkspaceCard({
  ws,
  now,
  index,
  onDelete,
  accountPlan,
}: {
  ws: Workspace;
  now: number | null;
  index: number;
  onDelete: () => void;
  /** The viewer's own plan; the badge only shows on workspaces billed to a different plan. */
  accountPlan: string | null;
}) {
  // Only the owner can delete a workspace (database policy, migration 0063).
  const canManage = ws.role === "owner";
  const status = STATUS[statusOf(ws.lastCheckAt, now)];
  const engines = new Set(ws.engineIds);
  const fuel = ws.promptsMax > 0 ? ws.promptsLeft / ws.promptsMax : 0;
  const fuelColor = fuel > 0.5 ? "var(--color-chart-positive)" : fuel > 0.2 ? "var(--color-chart-neutral)" : "var(--color-chart-negative)";

  return (
    <article
      className="animate-rise-in group relative flex flex-col overflow-hidden surface-panel transition-[transform,box-shadow,border-color] duration-300 hover:-translate-y-0.5 hover:border-text-faint/50 hover:shadow-[0_30px_60px_-36px_rgba(23,26,31,0.4)]"
      style={{ animationDelay: `${120 + index * 60}ms` }}
    >
      <div className="flex items-start justify-between gap-3 p-5 pb-4">
        <div className="flex min-w-0 items-center gap-3.5">
          <EntityAvatar name={ws.name} size="lg" />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="truncate text-[16px] font-semibold tracking-[-0.01em] text-text">{ws.name.trim()}</h2>
              {ws.plan !== accountPlan && (
                <span title="Billed to the workspace owner's plan" className="shrink-0 rounded-md bg-canvas px-1.5 py-0.5 text-[11px] font-medium text-text-muted ring-1 ring-line ring-inset">{planName(ws.plan)}</span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-text-faint">
              <span className="capitalize">{ws.role}</span> · Created {formatDate(ws.createdAt)}
            </p>
          </div>
        </div>

        <DropdownMenu.Root modal={false}>
          <DropdownMenu.Trigger asChild>
            <button
              type="button"
              className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-text-faint transition-colors hover:bg-canvas hover:text-text"
              aria-label={`More options for ${ws.name.trim()}`}
            >
              <MoreVertical className="h-4 w-4" />
            </button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content align="end" sideOffset={6} className="dropdown-content w-48 rounded-lg border border-line bg-paper p-1.5 shadow-lg">
              {canManage ? (
                <DropdownMenu.Item
                  onSelect={onDelete}
                  className="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-sm text-red outline-none hover:bg-red-wash data-[highlighted]:bg-red-wash"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete workspace
                </DropdownMenu.Item>
              ) : (
                <p className="px-2.5 py-2 text-xs text-text-faint">Only the workspace owner can delete it.</p>
              )}
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      </div>

      <div className="mx-5 flex items-center justify-between rounded-xl bg-canvas px-3.5 py-2.5">
        <span className="inline-flex items-center gap-2 text-xs font-semibold" style={{ color: status.color }}>
          <span className="relative flex h-2 w-2">
            {status.label === "Live" && <span className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-50" style={{ backgroundColor: status.color }} />}
            <span className="relative h-2 w-2 rounded-full" style={{ backgroundColor: status.color }} />
          </span>
          {status.label}
        </span>
        <span className="inline-flex items-center gap-1.5 text-xs text-text-muted">
          <Clock3 className="h-3.5 w-3.5" />
          {ws.lastCheckAt ? `Checked ${formatRelative(ws.lastCheckAt, now).toLowerCase()}` : "No checks yet"}
        </span>
      </div>

      <div className="grid gap-5 px-5 pt-5 pb-5 sm:grid-cols-[1fr_auto]">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.12em] text-text-faint uppercase">AI assistants</p>
          <div className="mt-2 flex items-center gap-1.5">
            {MARKETED_ENGINES.map((id) => {
              const on = engines.has(id);
              return (
                <span
                  key={id}
                  title={`${ENGINE_META[id].label}${on ? "" : " (off)"}`}
                  className={`grid h-9 w-9 place-items-center rounded-full border transition-[opacity,box-shadow] ${on ? "border-transparent bg-paper" : "border-dashed border-line opacity-35"}`}
                  style={on ? { boxShadow: `0 0 0 1.5px ${ENGINE_META[id].colorVar}, 0 6px 16px -8px ${ENGINE_META[id].colorVar}` } : undefined}
                >
                  <EngineLogo id={id} variant="brand" className="h-4 w-4 text-text" />
                </span>
              );
            })}
          </div>
        </div>
        <div className="flex gap-6 sm:text-right">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.12em] text-text-faint uppercase">Brands</p>
            <p className="mt-1.5 text-[22px] leading-none font-bold tracking-tight text-text tabular-nums">{ws.projectCount}</p>
          </div>
          <div className="min-w-[88px]">
            <p className="text-[11px] font-semibold tracking-[0.12em] text-text-faint uppercase">Prompts</p>
            <p className="mt-1.5 text-[22px] leading-none font-bold tracking-tight text-text tabular-nums">
              {ws.promptsLeft}
              <span className="text-sm font-medium text-text-faint">/{ws.promptsMax}</span>
            </p>
            <span className="mt-2 block h-1 overflow-hidden rounded-full bg-canvas ring-1 ring-line ring-inset">
              <span className="block h-full rounded-full transition-[width] duration-700" style={{ width: `${Math.round(fuel * 100)}%`, backgroundColor: fuelColor }} />
            </span>
          </div>
        </div>
      </div>

      <div className="mt-auto flex items-center justify-between gap-3 border-t border-line bg-canvas/50 px-5 py-3">
        {ws.projectCount === 0 ? (
          <Link href={`/orgs/${ws.id}/projects/new`} className="inline-flex items-center gap-1.5 text-sm font-medium text-text-muted transition-colors hover:text-text">
            <Plus className="h-3.5 w-3.5" />
            Add your first brand
          </Link>
        ) : (
          <span className="text-xs text-text-faint">{ws.engineCount} of 5 assistants on</span>
        )}
        <Link
          href={`/orgs/${ws.id}`}
          className="group/open inline-flex h-9 items-center gap-1.5 rounded-full bg-text px-4 text-sm font-semibold text-paper transition-transform active:scale-[0.98]"
        >
          Open
          <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover/open:translate-x-0.5" />
        </Link>
      </div>
    </article>
  );
}

function NewWorkspaceCard({ onCreate, disabled, index }: { onCreate: () => void; disabled: boolean; index: number }) {
  return (
    <button
      type="button"
      onClick={onCreate}
      disabled={disabled}
      className="animate-rise-in group flex min-h-[260px] flex-col items-center justify-center gap-4 rounded-2xl border-2 border-dashed border-line p-6 text-center transition-colors hover:border-text-faint hover:bg-paper/60 disabled:cursor-not-allowed disabled:hover:border-line disabled:hover:bg-transparent"
      style={{ animationDelay: `${120 + index * 60}ms` }}
    >
      <span className="grid h-12 w-12 place-items-center rounded-full bg-text text-paper shadow-[0_14px_30px_-14px_rgba(23,26,31,0.75)] transition-transform group-hover:rotate-90 group-disabled:rotate-0 group-disabled:opacity-40">
        <Plus className="h-5 w-5" />
      </span>
      <div>
        <p className="text-[15px] font-semibold text-text">{disabled ? "Workspace limit reached" : "Add another workspace"}</p>
        <p className="mt-1 text-sm text-text-muted">{disabled ? "Upgrade from Billing for more Competitor Strength." : "For a competitor, client or market."}</p>
      </div>
    </button>
  );
}

// Inside the delete <form> for the same reason: the delete cascades through every brand and
// check result, so it can take a few seconds and must show it is working, not look frozen.
function DeleteWorkspaceActions({ disabled, onCancel }: { disabled: boolean; onCancel: () => void }) {
  const { pending } = useFormStatus();
  return (
    <div className="flex flex-wrap gap-2 items-center justify-between px-4 sm:px-6 py-4">
      <button
        type="button"
        onClick={onCancel}
        disabled={pending}
        className="rounded-lg border border-line px-4 py-2 text-sm font-medium text-text-muted hover:text-text disabled:cursor-not-allowed disabled:opacity-40"
      >
        Cancel
      </button>
      <button
        type="submit"
        disabled={disabled || pending}
        aria-busy={pending}
        className="inline-flex items-center gap-2 rounded-lg bg-red px-5 py-2 text-sm font-medium text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40 aria-busy:opacity-80"
      >
        {pending ? (
          <>
            <LoaderCircle className="h-4 w-4 animate-spin" />
            Deleting&hellip;
          </>
        ) : (
          "Delete workspace"
        )}
      </button>
    </div>
  );
}

// Lives inside the <form> so useFormStatus can report the pending server
// action and show progress while the workspace is created.
function CreateWorkspaceSubmit({ disabled }: { disabled: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={disabled || pending}
      className={`group inline-flex h-10 items-center gap-2 rounded-lg px-4 text-sm font-medium transition-[background-color,color,box-shadow] disabled:cursor-not-allowed ${
        disabled && !pending
          ? "border border-line bg-canvas text-text-faint"
          : "bg-signal text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_1px_2px_rgba(0,0,0,0.12)] hover:bg-signal-strong"
      }`}
    >
      {pending ? (
        <>
          <LoaderCircle className="h-4 w-4 animate-spin" />
          Creating&hellip;
        </>
      ) : (
        <>
          Create workspace
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
        </>
      )}
    </button>
  );
}

function CloseButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Close"
      className="absolute top-4 right-4 z-10 grid h-8 w-8 place-items-center rounded-lg text-text-faint transition-colors hover:bg-canvas hover:text-text"
    >
      <X className="h-4 w-4" />
    </button>
  );
}

function ModalGlow() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-[radial-gradient(ellipse_70%_100%_at_50%_0%,var(--color-signal-wash),transparent)]"
    />
  );
}

/**
 * First-run intro ("Know what AI says before your customers do"): what the
 * product does, a sample first report and the four setup steps. Shared by the
 * classic picker and the onboarding deck.
 */
export function WorkspaceIntro({
  onClose,
  onContinue,
  hasWorkspace = false,
}: {
  onClose: () => void;
  onContinue: () => void;
  /** Already has a workspace: step 1 shows as done and the CTA just closes. */
  hasWorkspace?: boolean;
}) {
  const current = hasWorkspace ? 1 : 0;
  return (
    <div className="relative overflow-hidden animate-in duration-300 fade-in">
      <ModalGlow />
      <CloseButton onClick={onClose} />
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[390px] overflow-hidden">
        <span className="animate-ambient-drift absolute -top-28 left-[18%] h-64 w-64 rounded-full bg-engine-gemini/10 blur-[80px]" />
        <span className="animate-ambient-drift-reverse absolute top-16 right-[4%] h-56 w-56 rounded-full bg-chart-positive/10 blur-[75px]" />
        <span className="absolute inset-0 bg-line-grid opacity-[0.08] [mask-image:linear-gradient(to_bottom,black,transparent_88%)]" />
      </div>

      <div className="relative grid gap-7 px-5 pt-6 pb-7 sm:grid-cols-[minmax(0,1fr)_290px] sm:px-8 sm:pt-8 sm:pb-8">
        <div className="min-w-0 self-center sm:pr-3">
          <span className="inline-flex items-center gap-2 text-[10px] font-semibold tracking-[0.16em] text-text-faint uppercase">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-chart-positive opacity-40" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-chart-positive" />
            </span>
            Your AI visibility, decoded
          </span>
          <ModalTitle>
            <h2 className="font-display mt-4 max-w-[17ch] text-[32px] leading-[1.02] font-bold tracking-[-0.045em] text-balance text-text sm:text-[42px]">
              Know what AI says before your customers do.
            </h2>
          </ModalTitle>
          <ModalDescription>
            <p className="mt-4 max-w-lg text-sm leading-relaxed text-text-muted sm:text-[15px]">
              Metrix tracks how your brand is mentioned, cited and recommended across the AI engines shaping buying decisions.
            </p>
          </ModalDescription>
          <BuyerQuestionStream />
        </div>

        <ReportPreview />
      </div>

      <div className="flex items-center gap-3 border-t border-line bg-canvas/55 px-5 pt-5 sm:px-8 sm:pt-6">
        <p className="shrink-0 text-[10px] font-semibold tracking-[0.14em] text-text-faint uppercase">
          Four small steps. One clear answer.
        </p>
        <span className="h-px flex-1 bg-line" />
        <p className="font-mono text-[11px] text-text-faint">01 - 04</p>
      </div>

      <ol className="relative grid gap-4 border-b border-line bg-canvas/55 px-5 pt-5 pb-6 sm:grid-cols-4 sm:gap-0 sm:px-8">
        <span aria-hidden className="absolute top-10 right-[12.5%] left-[12.5%] hidden h-px bg-line sm:block" />
        <span aria-hidden className="animate-journey-progress absolute top-10 right-[12.5%] left-[12.5%] hidden h-px origin-left bg-gradient-to-r from-engine-chatgpt via-engine-gemini via-60% to-engine-claude sm:block" />
        {SETUP_STEPS.map((step, i) => {
          const Icon = step.icon;
          const done = i < current;
          return (
            <li key={step.title} className="relative flex items-center gap-3 sm:block sm:px-3 sm:text-center">
              <div
                className={`animate-step-node relative z-10 grid h-10 w-10 shrink-0 place-items-center rounded-full border sm:mx-auto ${
                  done
                    ? "border-chart-positive bg-chart-positive text-white shadow-[0_0_0_5px_var(--color-canvas)]"
                    : i === current
                      ? "border-text bg-text text-paper shadow-[0_0_0_5px_var(--color-canvas)]"
                      : "border-line bg-paper text-text-muted shadow-[0_0_0_5px_var(--color-canvas)]"
                }`}
                style={{ animationDelay: `${i * 1.8}s` }}
              >
                {done ? <Check className="h-4 w-4" strokeWidth={3} /> : <Icon className="h-4 w-4" />}
              </div>
              <div className="min-w-0 sm:mt-3">
                <p className="flex items-center gap-2 text-sm font-semibold tracking-[-0.01em] text-text sm:block">
                  <span className="font-mono text-[11px] font-medium text-text-faint sm:mr-1.5">0{i + 1}</span>
                  {step.title}
                </p>
                <p className="mt-0.5 text-xs text-text-muted">{step.body}</p>
              </div>
            </li>
          );
        })}
      </ol>

      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-8">
        <div className="hidden items-center -space-x-1.5 sm:flex" aria-label="Tracks five AI engines">
          {MARKETED_ENGINES.map((id) => (
            <span key={id} className="grid h-7 w-7 place-items-center rounded-full border border-paper bg-canvas" title={ENGINE_META[id].label}>
              <EngineLogo id={id} variant="brand" className="h-3.5 w-3.5 text-text" />
            </span>
          ))}
          <span className="ml-3 text-[11px] text-text-muted">
            {hasWorkspace ? "Your workspace is set up. Next, add a brand's website." : "Your first report starts with a website."}
          </span>
        </div>
        <div className="ml-auto flex items-center gap-2">
          {!hasWorkspace && (
            <button
              type="button"
              onClick={onClose}
              className="h-10 rounded-lg px-4 text-sm font-medium text-text-muted transition-colors hover:bg-paper hover:text-text"
            >
              Not now
            </button>
          )}
          <button
            type="button"
            onClick={hasWorkspace ? onClose : onContinue}
            autoFocus
            className="group inline-flex h-10 items-center gap-2 rounded-lg bg-signal px-4 text-sm font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_8px_20px_-10px_rgba(0,0,0,0.45)] transition-[background-color,transform] hover:-translate-y-0.5 hover:bg-signal-strong focus:outline-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-text/20"
          >
            {hasWorkspace ? "Got it" : "Create my workspace"}
            {hasWorkspace ? <Check className="h-4 w-4" /> : <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />}
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * The "Create your workspace" step (name + plan). Shared by the classic
 * dashboard and the Studio dashboards so the dialog is identical everywhere.
 */
export function CreateWorkspaceDetails({
  action,
  name,
  setName,
  onClose,
  onBack,
  hiddenFields,
}: {
  action: (formData: FormData) => void | Promise<void>;
  name: string;
  setName: (value: string) => void;
  onClose: () => void;
  /** Shows a Back button when there's a previous step to return to. */
  onBack?: () => void;
  /** Extra hidden inputs for the action (e.g. which dashboard to return to). */
  hiddenFields?: React.ReactNode;
}) {
  return (
      <div className="animate-in duration-300 fade-in slide-in-from-right-2">
        <div className="relative px-4 sm:px-6 pt-6 pb-5">
          <ModalGlow />
          <CloseButton onClick={onClose} />
          <div className="relative flex items-start gap-4 pr-10">
            <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-line bg-paper shadow-[0_4px_12px_-4px_rgba(20,22,28,0.15)]">
              <Building2 className="h-5 w-5 text-signal-strong" />
            </div>
            <div className="min-w-0">
              <ModalTitle>
                <h2 className="text-lg font-semibold tracking-tight text-text">Create your workspace</h2>
              </ModalTitle>
              <ModalDescription>
                <p className="mt-1 text-sm leading-relaxed text-text-muted">
                  A workspace holds the brands you track for one agency or client, with its own billing
                  and members.
                </p>
              </ModalDescription>
            </div>
          </div>
        </div>

        <form action={action}>
          {hiddenFields}
          <div className="space-y-5 px-4 sm:px-6 pb-6">
            <div>
              <label htmlFor="workspace-name" className="text-sm font-medium text-text">
                Workspace name
              </label>
              <div className="mt-2 flex items-center gap-3">
                {name.trim() ? (
                  <EntityAvatar name={name} size="lg" />
                ) : (
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-dashed border-line bg-canvas text-text-faint">
                    <Building2 className="h-4 w-4" />
                  </span>
                )}
                <input
                  id="workspace-name"
                  type="text"
                  name="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Acme Marketing"
                  required
                  autoFocus
                  autoComplete="off"
                  maxLength={60}
                  className="h-11 w-full rounded-lg border border-line bg-paper px-3.5 text-sm text-text shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-[border-color,box-shadow] placeholder:text-text-faint hover:border-text-faint/60 focus:border-signal focus:shadow-[0_0_0_3px_var(--color-signal-wash)] focus:outline-none"
                />
              </div>
              <p className="mt-2 text-xs text-text-muted">
                Usually your agency or team name. You can change it later.
              </p>
            </div>

            <div>
              <p className="text-sm font-medium text-text">Plan</p>
              <div className="mt-2 rounded-xl border border-signal/40 bg-signal-wash/40 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="flex items-center gap-2 text-sm font-semibold text-text">
                      Free trial
                      <span className="rounded-full bg-signal px-2 py-0.5 text-[10px] font-semibold tracking-wide text-white uppercase">
                        Selected
                      </span>
                    </p>
                    <p className="mt-0.5 text-xs text-text-muted">No card required</p>
                  </div>
                  <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-signal text-white">
                    <Check className="h-3 w-3" strokeWidth={3} />
                  </span>
                </div>
                <ul className="mt-3 space-y-1.5">
                  {TRIAL_PERKS.map((perk) => (
                    <li key={perk} className="flex items-center gap-2 text-xs text-text-muted">
                      <Check className="h-3.5 w-3.5 shrink-0 text-signal-strong" />
                      {perk}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 border-t border-line bg-canvas/60 px-4 sm:px-6 py-4">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-text-muted transition-colors hover:bg-paper hover:text-text"
              >
                <ArrowLeft className="h-4 w-4" />
                Back
              </button>
            )}
            <div className="ml-auto flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="h-10 rounded-lg px-4 text-sm font-medium text-text-muted transition-colors hover:bg-paper hover:text-text"
              >
                Cancel
              </button>
              <CreateWorkspaceSubmit disabled={!name.trim()} />
            </div>
          </div>
        </form>
      </div>
  );
}

export function WorkspacePicker({
  workspaces,
  userEmail,
  userName = null,
  error,
  atFreePlanLimit,
  account = null,
}: {
  workspaces: Workspace[];
  userEmail: string;
  /** Username chosen on the terms screen; falls back to the email. */
  userName?: string | null;
  error?: string;
  atFreePlanLimit: boolean;
  account?: AccountSummary | null;
}) {
  const isNewUser = workspaces.length === 0;

  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(isNewUser);
  // First-time users see how setup works before the form.
  const [createStep, setCreateStep] = useState<"intro" | "details">(isNewUser ? "intro" : "details");
  const [introSeen, setIntroSeen] = useState(isNewUser);
  const [newName, setNewName] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<Workspace | null>(null);
  const [confirmText, setConfirmText] = useState("");

  const now = useNow();
  const [filter, setFilter] = useState<"all" | "live" | "attention">("all");

  const needsAttention = (w: Workspace) => {
    const status = statusOf(w.lastCheckAt, now);
    return status === "stale" || status === "idle" || w.projectCount === 0 || w.promptsLeft === 0;
  };
  const isLive = (w: Workspace) => statusOf(w.lastCheckAt, now) === "live";

  const filters = [
    { key: "all" as const, label: "All", count: workspaces.length },
    { key: "live" as const, label: "Live", count: workspaces.filter(isLive).length },
    { key: "attention" as const, label: "Needs attention", count: workspaces.filter(needsAttention).length },
  ];

  const filtered = workspaces
    .filter((w) => w.name.toLowerCase().includes(query.trim().toLowerCase()))
    .filter((w) => filter === "all" || (filter === "live" ? isLive(w) : needsAttention(w)))
    .sort((a, b) => a.name.localeCompare(b.name));

  const newWorkspaceDisabled = atFreePlanLimit;

  function openCreate() {
    if (newWorkspaceDisabled) return;
    setCreateStep("details");
    setCreating(true);
  }

  function openHowItWorks() {
    setCreateStep("intro");
    setIntroSeen(true);
    setCreating(true);
  }

  function closeCreate() {
    setCreating(false);
    setNewName("");
  }

  function closeDelete() {
    setDeleteTarget(null);
    setConfirmText("");
  }

  return (
    <div id="top" className="app-atmosphere workspace-ui relative min-h-screen overflow-x-clip">
      <div aria-hidden className="pointer-events-none fixed inset-0">
        <span className="absolute inset-0 bg-line-grid opacity-[0.04] [mask-image:linear-gradient(to_bottom,black,transparent_78%)]" />
        <span className="animate-workspace-light absolute -top-40 -left-32 h-[34rem] w-[34rem] rounded-full bg-engine-gemini/8 blur-[110px]" />
        <span className="animate-workspace-light-reverse absolute top-[28%] -right-44 h-[30rem] w-[30rem] rounded-full bg-chart-positive/8 blur-[120px]" />
        <span className="absolute top-24 left-1/2 h-px w-[65vw] -translate-x-1/2 bg-gradient-to-r from-transparent via-line to-transparent" />
      </div>
      <LightHeader userEmail={userEmail} maxWidth="max-w-6xl" />

      <main className="relative z-10 mx-auto max-w-6xl px-4 pt-8 pb-20 sm:px-6 sm:pt-10">
        {error && (
          <div className="mb-6">
            <ErrorBanner message={error} />
          </div>
        )}

        {workspaces.length > 0 && (
          <WorkspacesHero
            workspaces={workspaces}
            userEmail={userEmail}
            userName={userName}
            now={now}
            onCreate={openCreate}
            createDisabled={newWorkspaceDisabled}
            account={account}
          />
        )}

        {workspaces.length > 0 && (
          <section className="mt-10">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="mr-2 text-xl font-bold tracking-[-0.03em] text-text">Your workspaces</h2>
                {filters.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setFilter(item.key)}
                    aria-pressed={filter === item.key}
                    className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-medium transition-colors ${
                      filter === item.key
                        ? "border-text bg-text text-paper"
                        : "border-line bg-paper text-text-muted hover:border-text-faint hover:text-text"
                    }`}
                  >
                    {item.label}
                    <span className="tabular-nums opacity-60">{item.count}</span>
                  </button>
                ))}
              </div>
              {workspaces.length > 3 && (
                <div className="relative w-full sm:w-72">
                  <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-text-faint" />
                  <input
                    type="text"
                    placeholder="Search workspaces"
                    aria-label="Search workspaces"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    className="h-10 w-full rounded-full border border-line bg-paper pr-4 pl-10 text-sm text-text shadow-[0_1px_2px_rgba(0,0,0,0.04)] placeholder:text-text-faint focus:border-text-faint focus:outline-none"
                  />
                </div>
              )}
            </div>

            <div className="mt-6 grid gap-4 md:grid-cols-2">
              {filtered.map((ws, i) => (
                <WorkspaceCard key={ws.id} ws={ws} now={now} index={i} onDelete={() => setDeleteTarget(ws)} accountPlan={account?.plan ?? null} />
              ))}
              {filter === "all" && !query.trim() && (
                <NewWorkspaceCard onCreate={openCreate} disabled={newWorkspaceDisabled} index={filtered.length} />
              )}
            </div>

            {filtered.length === 0 && (filter !== "all" || query.trim()) && (
              <div className="mt-2 rounded-2xl border border-dashed border-line px-6 py-10 text-center">
                <p className="text-sm font-medium text-text">
                  {query.trim() ? <>No workspaces match &quot;{query}&quot;.</> : filter === "attention" ? "All clear. Nothing needs attention." : "No live workspaces right now."}
                </p>
                <button
                  type="button"
                  onClick={() => { setQuery(""); setFilter("all"); }}
                  className="mt-2 text-sm font-medium text-text-muted underline decoration-line underline-offset-4 hover:text-text"
                >
                  Show all workspaces
                </button>
              </div>
            )}

            <p className="mt-10 text-sm text-text-muted">
              New here?{" "}
              <button
                type="button"
                onClick={openHowItWorks}
                className="font-medium text-text underline decoration-line underline-offset-4 hover:decoration-text"
              >
                See how setup works
              </button>
            </p>
          </section>
        )}
      </main>

      <Modal
        open={creating}
        onClose={closeCreate}
        maxWidth={createStep === "intro" ? "max-w-4xl" : "max-w-lg"}
        overlayClassName="modal-signal-overlay backdrop-blur-[8px]"
      >
        {createStep === "intro" ? (
          <WorkspaceIntro
            key="intro"
            hasWorkspace={workspaces.length > 0}
            onClose={closeCreate}
            onContinue={() => (atFreePlanLimit ? closeCreate() : setCreateStep("details"))}
          />
        ) : (
          <CreateWorkspaceDetails
            key="details"
            action={createOrg}
            name={newName}
            setName={setNewName}
            onClose={closeCreate}
            onBack={introSeen ? () => setCreateStep("intro") : undefined}
          />
        )}
      </Modal>

      <Modal open={deleteTarget !== null} onClose={closeDelete}>
        {deleteTarget && (
          <>
            <div className="border-b border-line px-4 sm:px-6 py-5">
              <h2 className="text-lg font-semibold text-red">Delete &quot;{deleteTarget.name.trim()}&quot;?</h2>
              <p className="mt-1 text-sm leading-relaxed text-text-muted">
                This permanently deletes the workspace and every brand, competitor, prompt, and check
                result under it - {deleteTarget.projectCount} brand
                {deleteTarget.projectCount === 1 ? "" : "s"} in total. This can&apos;t be undone.
              </p>
            </div>

            <form action={deleteOrg.bind(null, deleteTarget.id)}>
              {deleteTarget.plan !== "trial" && (
                <p className="mx-4 mt-4 rounded-xl border border-line bg-canvas p-4 text-sm leading-relaxed text-text-muted sm:mx-6">
                  Your <span className="font-medium capitalize text-text">{deleteTarget.plan}</span> plan and credits belong to your account, not this workspace, so they stay with you.
                </p>
              )}
              <ModalRow label="Confirm" helper={`Type "${deleteTarget.name.trim()}" to confirm.`}>
                <input
                  type="text"
                  value={confirmText}
                  onChange={(e) => setConfirmText(e.target.value)}
                  placeholder={deleteTarget.name.trim()}
                  autoFocus
                  className="w-full rounded-lg border border-line bg-canvas px-3.5 py-2.5 text-sm text-text placeholder:text-text-faint focus:border-signal focus:outline-none"
                />
              </ModalRow>

              <DeleteWorkspaceActions
                disabled={confirmText.trim() !== deleteTarget.name.trim()}
                onCancel={closeDelete}
              />
            </form>
          </>
        )}
      </Modal>
    </div>
  );
}

"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Bot, Building2, Check, LineChart, Newspaper, PenLine, Search, Sparkles, type LucideIcon } from "lucide-react";
import { ENGINE_META, MARKETED_ENGINES } from "@/config/engines";
import { EngineLogo } from "@/components/brand/engine-logo";
import { EASE } from "../motion-primitives";
import { DEMO_BRAND, DEMO_CITATIONS, DEMO_ENGINES, DEMO_PROMPTS, DEMO_SOV, DEMO_TREND_ALL } from "@/content/demo-data";

/**
 * "Built for your team": one tab per role. Each role maps to features the app actually has,
 * with a small mockup drawn from the shared demo data (fictional brand, see demo-data).
 */

type Role = { id: string; label: string; tagline: string; icon: LucideIcon; title: string; points: string[]; outcome: string; Mock: () => React.ReactElement };

const ROLES: Role[] = [
  {
    id: "aeo",
    label: "AEO / GEO lead",
    tagline: "Run the AI search programme",
    icon: Sparkles,
    title: "Track every prompt your buyers ask, on every assistant",
    points: [
      "Mention rate, position and sentiment for each prompt, with the full answer stored",
      "ChatGPT, Gemini, Claude, Perplexity and Grok in one visibility score",
      "AI-suggested prompts, localised for 16 markets",
      "Query fan-out: the follow-up searches an assistant would likely run",
    ],
    outcome: "One score for all five assistants",
    Mock: PromptsMock,
  },
  {
    id: "cmo",
    label: "CMO",
    tagline: "Report AI visibility upward",
    icon: LineChart,
    title: "Show leadership where AI puts you, and the trend",
    points: [
      "Visibility over time, overall and per assistant",
      "Share of voice against the competitors you track",
      "Branded PDF and CSV reports, ready to send",
      "Actual API spend shown per month",
    ],
    outcome: "A board-ready number, backed by raw answers",
    Mock: TrendMock,
  },
  {
    id: "seo",
    label: "SEO",
    tagline: "Extend search into AI answers",
    icon: Search,
    title: "See which bots read your site and which pages fail them",
    points: [
      "AI crawler logs: GPTBot, ClaudeBot, PerplexityBot and more",
      "Pages where crawlers keep hitting 4xx or 5xx errors",
      "Search Console queries turned into prompt ideas",
      "Engine-specific fixes, weakest engine first",
    ],
    outcome: "Technical fixes tied to AI visibility",
    Mock: CrawlersMock,
  },
  {
    id: "pr",
    label: "PR & Comms",
    tagline: "Win the sources AI trusts",
    icon: Newspaper,
    title: "Know which publications shape the answer",
    points: [
      "Citation leaderboard of the domains AI leans on in your category",
      "The exact sources cited behind every answer",
      "How each assistant describes you, positive or neutral",
      "Slack alerts when something moves",
    ],
    outcome: "A target list for outreach, ranked by influence",
    Mock: CitationsMock,
  },
  {
    id: "content",
    label: "Content",
    tagline: "Write what AI cites",
    icon: PenLine,
    title: "Find the prompts a competitor wins and you miss",
    points: [
      "Opportunities ranked by the size of the gap",
      "Topic matrix showing where you are weakest",
      "Improvement plans with a clear from → to",
      "The raw answer, so you see what the assistant read",
    ],
    outcome: "A content plan built from real answers",
    Mock: GapsMock,
  },
  {
    id: "agency",
    label: "Agencies",
    tagline: "Run every client from one login",
    icon: Building2,
    title: "A workspace per client, deliverables built in",
    points: [
      "Separate brands, prompts and reports per client",
      "Read-only client portal and monthly snapshot emails",
      "Branded PDF and CSV exports under your logo",
      "Public API and MCP server for your own tools",
    ],
    outcome: "AI visibility as a service line",
    Mock: AgencyMock,
  },
];

export function RoleSwitcher() {
  const [active, setActive] = useState(0);
  const role = ROLES[active];

  return (
    <div className="mt-12 grid gap-5 lg:grid-cols-[260px_1fr]">
      {/* Role tabs: a scrolling chip row on small screens, a column on large */}
      <div role="tablist" aria-label="Roles" className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 lg:mx-0 lg:flex-col lg:overflow-visible lg:px-0">
        {ROLES.map((r, i) => {
          const Icon = r.icon;
          const on = i === active;
          return (
            <button
              key={r.id}
              type="button"
              role="tab"
              aria-selected={on}
              aria-controls={`role-panel-${r.id}`}
              onClick={() => setActive(i)}
              className={`relative flex shrink-0 items-center gap-3 rounded-2xl px-4 py-3 text-left transition-colors lg:py-3.5 ${
                on ? "text-paper" : "text-text hover:bg-paper"
              }`}
            >
              {on && <motion.span layoutId="role-pill" transition={{ duration: 0.4, ease: EASE }} className="absolute inset-0 -z-0 rounded-2xl bg-text" />}
              <span className={`relative grid h-9 w-9 shrink-0 place-items-center rounded-xl ${on ? "bg-paper/15" : "border border-line bg-paper"}`}>
                <Icon className="h-[18px] w-[18px]" />
              </span>
              <span className="relative">
                <span className="block text-[14px] font-semibold whitespace-nowrap">{r.label}</span>
                <span className={`hidden text-[12px] lg:block ${on ? "text-paper/65" : "text-text-faint"}`}>{r.tagline}</span>
              </span>
            </button>
          );
        })}
      </div>

      <div className="tn-spotlight surface-panel relative min-h-[460px] min-w-0 overflow-hidden p-5 sm:p-8">
        <AnimatePresence mode="wait">
          <motion.div
            key={role.id}
            id={`role-panel-${role.id}`}
            role="tabpanel"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.35, ease: EASE }}
            className="grid items-center gap-8 xl:grid-cols-[1fr_1.05fr] [&>*]:min-w-0"
          >
            <div>
              <p className="text-[11px] font-semibold tracking-[0.16em] text-text-faint uppercase">{role.label}</p>
              <h3 className="mt-3 text-[24px] leading-[1.15] font-bold tracking-[-0.03em] text-balance text-text sm:text-[28px]">{role.title}</h3>
              <ul className="mt-5 space-y-2.5">
                {role.points.map((p) => (
                  <li key={p} className="flex items-start gap-2.5 text-[14px] leading-snug text-text-muted">
                    <span className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full bg-text text-paper">
                      <Check className="h-2.5 w-2.5" strokeWidth={3} />
                    </span>
                    {p}
                  </li>
                ))}
              </ul>
              <p className="mt-6 inline-flex items-center gap-2 rounded-full border border-line bg-canvas px-3.5 py-1.5 text-[12.5px] font-medium text-text">
                <span className="h-1.5 w-1.5 rounded-full bg-chart-positive" />
                {role.outcome}
              </p>
            </div>
            <MockFrame>
              <role.Mock />
            </MockFrame>
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

function MockFrame({ children }: { children: React.ReactNode }) {
  return <div className="rounded-2xl border border-line bg-canvas p-4 shadow-[0_24px_50px_-34px_rgba(23,26,31,0.45)] sm:p-5">{children}</div>;
}

function MockTitle({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between">
      <p className="text-[12px] font-semibold text-text">{children}</p>
      {right && <span className="text-[10.5px] text-text-faint">{right}</span>}
    </div>
  );
}

const bar = (pct: number, delay = 0, strong = false) => (
  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-line">
    <motion.div
      className={`h-full rounded-full ${strong ? "bg-chart-positive" : "bg-text/70"}`}
      initial={{ width: 0 }}
      animate={{ width: `${pct}%` }}
      transition={{ duration: 0.8, ease: EASE, delay }}
    />
  </div>
);

function PromptsMock() {
  return (
    <div>
      <MockTitle right={DEMO_BRAND.name}>Tracked prompts</MockTitle>
      <div className="space-y-2">
        {DEMO_PROMPTS.map((p, i) => (
          <div key={p.text} className="rounded-xl border border-line bg-paper p-3">
            <p className="truncate text-[12px] text-text">{p.text}</p>
            <div className="mt-2 flex items-center gap-3">
              {bar(p.visibility, i * 0.08, true)}
              <span className="w-9 text-right text-[11px] font-semibold text-text tabular-nums">{p.visibility}%</span>
              <span className="text-[10.5px] text-text-faint tabular-nums">#{p.position}</span>
              <div className="flex -space-x-1">
                {MARKETED_ENGINES.slice(0, 3 + (i % 3)).map((id) => (
                  <span key={id} className="grid h-4 w-4 place-items-center rounded-full border border-line bg-paper">
                    <EngineLogo id={id} variant="brand" className="h-2.5 w-2.5" />
                  </span>
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function TrendMock() {
  const max = Math.max(...DEMO_TREND_ALL);
  const min = Math.min(...DEMO_TREND_ALL) - 8;
  const pts = DEMO_TREND_ALL.map((v, i) => `${(i / (DEMO_TREND_ALL.length - 1)) * 100},${40 - ((v - min) / (max - min)) * 36}`).join(" ");
  return (
    <div>
      <MockTitle right="Last 10 weeks">AI visibility</MockTitle>
      <div className="flex items-end gap-3">
        <p className="text-[34px] leading-none font-bold tracking-[-0.03em] text-text tabular-nums">{DEMO_TREND_ALL.at(-1)}%</p>
        <p className="mb-1 text-[12px] font-semibold text-chart-positive">+{DEMO_TREND_ALL.at(-1)! - DEMO_TREND_ALL[0]} pts</p>
      </div>
      <svg viewBox="0 0 100 42" preserveAspectRatio="none" className="mt-3 h-20 w-full">
        <motion.polyline
          points={pts}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          vectorEffect="non-scaling-stroke"
          className="text-text"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 1.1, ease: EASE }}
        />
      </svg>
      <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2">
        {DEMO_SOV.slice(0, 4).map((s, i) => (
          <div key={s.name} className="flex items-center gap-2">
            <span className={`w-24 truncate text-[11px] ${s.you ? "font-semibold text-text" : "text-text-muted"}`}>{s.name}</span>
            {bar(s.pct * 3, i * 0.06, s.you)}
            <span className="w-7 text-right text-[10.5px] text-text-faint tabular-nums">{s.pct}%</span>
          </div>
        ))}
      </div>
    </div>
  );
}

const CRAWLERS = [
  { bot: "GPTBot", hits: 1240, errors: 3 },
  { bot: "ClaudeBot", hits: 860, errors: 11 },
  { bot: "PerplexityBot", hits: 640, errors: 2 },
  { bot: "Google-Extended", hits: 410, errors: 0 },
];

function CrawlersMock() {
  const max = CRAWLERS[0].hits;
  return (
    <div>
      <MockTitle right="Last 30 days">AI crawler visits</MockTitle>
      <div className="space-y-2.5">
        {CRAWLERS.map((c, i) => (
          <div key={c.bot} className="flex items-center gap-3">
            <Bot className="h-3.5 w-3.5 shrink-0 text-text-faint" />
            <span className="w-28 text-[11.5px] text-text">{c.bot}</span>
            {bar((c.hits / max) * 100, i * 0.08)}
            <span className="w-11 text-right text-[11px] text-text-muted tabular-nums">{c.hits.toLocaleString("en-US")}</span>
          </div>
        ))}
      </div>
      <div className="mt-4 rounded-xl border border-line bg-paper p-3">
        <p className="text-[10.5px] tracking-wide text-text-faint uppercase">Pages failing crawlers</p>
        {["/pricing", "/blog/marathon-guide"].map((path, i) => (
          <div key={path} className="mt-2 flex items-center justify-between text-[11.5px]">
            <span className="font-mono text-text">{path}</span>
            <span className="rounded-md px-1.5 py-0.5 text-[10px] font-semibold text-amber" style={{ backgroundColor: "color-mix(in srgb, var(--color-amber) 18%, transparent)" }}>
              {i === 0 ? "38% 5xx" : "41% 404"}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function CitationsMock() {
  return (
    <div>
      <MockTitle right="Share of citations">Sources AI cites</MockTitle>
      <ol className="space-y-2">
        {DEMO_CITATIONS.map((c, i) => (
          <li key={c.domain} className={`flex items-center gap-3 rounded-xl px-3 py-2.5 ${c.you ? "border border-text/20 bg-paper" : "bg-paper/60"}`}>
            <span className="w-4 text-[11px] text-text-faint tabular-nums">{i + 1}</span>
            <span className={`w-36 truncate font-mono text-[11.5px] ${c.you ? "font-semibold text-text" : "text-text-muted"}`}>{c.domain}</span>
            {bar(c.pct * 9, i * 0.07, c.you)}
            <span className="w-9 text-right text-[11px] text-text tabular-nums">{c.pct}%</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

const GAPS = [
  { prompt: "Best running shoes for flat feet?", winner: "Pacer Athletics", gap: 42 },
  { prompt: "Lightweight trail shoes for beginners", winner: "Trailhead", gap: 35 },
  { prompt: "Most comfortable shoes for 10k races", winner: "Vello", gap: 21 },
];

function GapsMock() {
  return (
    <div>
      <MockTitle right="Ranked by gap">Opportunities</MockTitle>
      <div className="space-y-2">
        {GAPS.map((g, i) => (
          <div key={g.prompt} className="rounded-xl border border-line bg-paper p-3">
            <div className="flex items-start justify-between gap-3">
              <p className="text-[12px] leading-snug text-text">{g.prompt}</p>
              <span className="shrink-0 text-[11px] font-semibold text-amber tabular-nums">−{g.gap} pts</span>
            </div>
            <p className="mt-1.5 text-[10.5px] text-text-faint">
              <span className="font-medium text-text-muted">{g.winner}</span> named · you missing
            </p>
            {i === 0 && (
              <p className="mt-2 rounded-lg bg-canvas px-2.5 py-1.5 text-[11px] text-text-muted">
                Next step: publish a flat-feet fit guide; the top cited sources are review sites.
              </p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

const CLIENTS = [
  { name: DEMO_BRAND.name, score: 62 },
  { name: "Harbor Coffee", score: 48 },
  { name: "Lumen Dental", score: 71 },
];

function AgencyMock() {
  return (
    <div>
      <MockTitle right="3 workspaces">Clients</MockTitle>
      <div className="space-y-2">
        {CLIENTS.map((c, i) => (
          <div key={c.name} className="flex items-center gap-3 rounded-xl border border-line bg-paper px-3 py-2.5">
            <span className="grid h-7 w-7 place-items-center rounded-lg bg-text text-[10px] font-bold text-paper">{c.name.slice(0, 2).toUpperCase()}</span>
            <span className="flex-1 truncate text-[12px] font-medium text-text">{c.name}</span>
            <span className="text-[11px] text-text-muted tabular-nums">{c.score}%</span>
            <span className="rounded-md border border-line px-1.5 py-0.5 text-[10px] text-text-faint">{i === 1 ? "Report due" : "PDF sent"}</span>
          </div>
        ))}
      </div>
      <div className="mt-3 grid grid-cols-5 gap-1.5">
        {DEMO_ENGINES.map((e) => (
          <div key={e.id} className="rounded-lg bg-paper p-2 text-center">
            <EngineLogo id={e.id} variant="brand" className="mx-auto h-3.5 w-3.5" />
            <p className="mt-1 text-[10.5px] font-semibold text-text tabular-nums">{e.visibility}%</p>
            <p className="sr-only">{ENGINE_META[e.id].label}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

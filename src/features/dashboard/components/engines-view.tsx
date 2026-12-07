"use client";

import { useOptimistic, useRef, useState, useTransition } from "react";
import { useFormStatus } from "react-dom";
import Link from "next/link";
import { ArrowLeftRight, Loader2, Lock, Play, Radio, RotateCw, Sparkles, Zap } from "lucide-react";
import type { ModelTier } from "@/lib/engines/model-tiers";
import { Switch } from "@/components/ui/switch";
import { EngineLogo } from "@/components/brand/engine-logo";
import { ENGINE_META, type EngineId } from "@/config/engines";
import {
  toggleEngine,
  switchEngine,
  testEngineAvailability,
} from "@/app/(workspace)/orgs/[orgId]/projects/[projectId]/actions";
import { Eyebrow, panelClass } from "@/features/dashboard/components/metric-bits";

const TIER_LABEL: Record<ModelTier, { label: string; Icon: React.ComponentType<{ className?: string }> }> = {
  cheap: { label: "Fast", Icon: Zap },
  upgraded: { label: "Better", Icon: Sparkles },
  latest: { label: "Latest", Icon: Sparkles },
};

type EngineRow = {
  id: string;
  displayName: string;
  colorVar: string;
  enabled: boolean;
  locked: boolean;
  /** The model this engine runs on the workspace's plan. */
  model: string;
};

type TestResult =
  | { state: "idle" }
  | { state: "pending" }
  | { state: "ok"; model: string; latencyMs: number }
  | { state: "error"; message: string };

const PROVIDERS: Record<string, string> = {
  chatgpt: "OpenAI",
  gemini: "Google",
  claude: "Anthropic",
  perplexity: "Perplexity AI",
  grok: "xAI",
  // No official API exists for AI Mode; say so wherever the engine is listed.
  google_ai_mode: "Google · via a licensed search-data provider",
};

function isKnownEngine(id: string): id is EngineId {
  return id in ENGINE_META;
}

function EngineMark({ id, size = "md" }: { id: string; size?: "sm" | "md" }) {
  const box = size === "sm" ? "h-7 w-7 rounded-lg" : "h-11 w-11 rounded-xl";
  const icon = size === "sm" ? "h-3.5 w-3.5" : "h-6 w-6";
  return (
    <span className={`grid shrink-0 place-items-center border border-line bg-paper ${box}`}>
      {isKnownEngine(id) ? (
        <EngineLogo id={id} variant="brand" className={`${icon} text-text`} />
      ) : (
        <span className="text-[10px] font-semibold text-text-muted uppercase">{id.slice(0, 2)}</span>
      )}
    </span>
  );
}

function StatusPill({ result, engine }: { result: TestResult; engine: EngineRow }) {
  const base = "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium whitespace-nowrap";
  if (engine.locked) {
    return (
      <span className={`${base} bg-canvas text-text-muted`}>
        <Lock className="h-3 w-3" />
        Locked
      </span>
    );
  }
  if (result.state === "pending") {
    return (
      <span className={`${base} bg-canvas text-text-muted`}>
        <Radio className="h-3 w-3 animate-pulse" />
        Testing…
      </span>
    );
  }
  if (result.state === "ok") {
    return (
      <span className={`${base} bg-chart-positive/10 text-chart-positive`} title={`${result.model} responded`}>
        <span className="h-1.5 w-1.5 rounded-full bg-chart-positive" />
        Online · {result.latencyMs}ms
      </span>
    );
  }
  if (result.state === "error") {
    return (
      <span className={`${base} bg-red-wash text-red`} title={result.message}>
        <span className="h-1.5 w-1.5 rounded-full bg-red" />
        Unavailable
      </span>
    );
  }
  return (
    <span className={`${base} border border-line text-text-muted`}>
      <span className="h-1.5 w-1.5 rounded-full bg-text-faint" />
      Not tested
    </span>
  );
}

// Lives inside the switch <form> so it can show progress while the swap runs.
function SwitchButton({ label, replaces }: { label: string; replaces: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      title={`Replaces ${replaces} for this brand`}
      className="inline-flex h-8 items-center gap-1.5 rounded-full bg-text px-3 text-xs font-medium whitespace-nowrap text-paper transition-opacity hover:opacity-90 disabled:cursor-wait disabled:opacity-60"
    >
      {pending ? <Loader2 className="h-3 w-3 animate-spin" /> : <ArrowLeftRight className="h-3 w-3" />}
      {pending ? "Switching…" : `Switch to ${label}`}
    </button>
  );
}

function ToggleControl({ title }: { title?: string }) {
  const { pending } = useFormStatus();
  if (!pending) return null;
  return (
    <span title={title} className="inline-flex items-center gap-1 text-[11.5px] text-text-muted">
      <Loader2 className="h-3 w-3 animate-spin" />
      Saving
    </span>
  );
}

// How the last ping felt: the bar fills more the faster the model answered.
function speedOf(latencyMs: number) {
  const fill = Math.max(10, Math.min(100, 100 - latencyMs / 80));
  const label = latencyMs < 1500 ? "Fast" : latencyMs < 4000 ? "Normal" : "Slow";
  return { fill, label };
}

function TestStatus({ result }: { result: TestResult }) {
  if (result.state === "pending") {
    return (
      <span className="flex items-center gap-2.5 text-[12.5px] text-text-muted">
        <span className="relative h-1 w-14 overflow-hidden rounded-full bg-line">
          <span className="absolute inset-y-0 w-1/3 animate-[engine-scan_1.1s_ease-in-out_infinite] rounded-full bg-text" />
        </span>
        Pinging…
      </span>
    );
  }
  if (result.state === "ok") {
    const speed = speedOf(result.latencyMs);
    return (
      <span className="flex items-center gap-2.5 text-[12.5px]" title={`${result.model} responded`}>
        <span className="font-medium text-chart-positive">Online</span>
        <span className="relative h-1 w-14 overflow-hidden rounded-full bg-line">
          <span className="absolute inset-y-0 left-0 rounded-full bg-chart-positive transition-[width] duration-700 ease-out" style={{ width: `${speed.fill}%` }} />
        </span>
        <span className="text-text-muted tabular-nums">{result.latencyMs}ms</span>
      </span>
    );
  }
  if (result.state === "error") {
    return (
      <span className="flex items-center gap-1.5 text-[12.5px] font-medium text-red" title={result.message}>
        <span className="h-1.5 w-1.5 rounded-full bg-red" />
        Not responding
      </span>
    );
  }
  return <span className="text-[12.5px] text-text-faint">Not tested yet</span>;
}

/** The model is set by the plan; shown read-only with the plan's tier. */
function PlanModel({ engine, tier }: { engine: EngineRow; tier: ModelTier }) {
  const { label, Icon } = TIER_LABEL[tier];
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl bg-canvas px-3 py-2 ring-1 ring-line/70">
      <span className="min-w-0">
        <span className="flex items-center gap-1.5 text-[12.5px] font-semibold text-text">
          <Icon className="h-3 w-3" />
          {label} model
        </span>
        <span className="mt-0.5 block truncate font-mono text-[11px] text-text-muted">{engine.model}</span>
      </span>
      <span className="shrink-0 text-[11px] text-text-faint">Set by your plan</span>
    </div>
  );
}

function EngineCard({
  orgId,
  projectId,
  engine,
  switchFrom,
  blockedByLimit,
  tier,
  testResult,
  onTest,
}: {
  orgId: string;
  projectId: string;
  engine: EngineRow;
  /** Set when the brand is at its engine limit with one engine enabled: this card offers a swap from it. */
  switchFrom: EngineRow | null;
  /** At the limit with several engines enabled: one must be disabled before this can be added. */
  blockedByLimit: boolean;
  tier: ModelTier;
  testResult: TestResult;
  onTest: () => void;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const toggle = toggleEngine.bind(null, orgId, projectId, engine.id, engine.enabled);
  const [checked, setChecked] = useOptimistic(engine.enabled);
  const toggleAction = async () => {
    setChecked(!engine.enabled);
    await toggle();
  };
  const toggleDisabled = engine.locked || (!engine.enabled && blockedByLimit);
  const toggleTitle = engine.locked
    ? "Available on paid plans"
    : !engine.enabled && blockedByLimit
      ? "Your plan's engine limit is reached. Disable an engine to add this one."
      : undefined;
  const live = checked && !engine.locked;
  const pending = testResult.state === "pending";

  return (
    <div
      className={`${panelClass} group flex flex-col transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:border-text-faint/40 hover:shadow-[0_14px_32px_-22px_rgba(0,0,0,0.45)] ${
        live ? "" : "bg-canvas/40"
      }`}
    >
      <div className="flex items-center justify-between gap-3 p-5 pb-4">
        <div className={`flex min-w-0 items-center gap-3 transition-opacity ${live ? "" : "opacity-55 group-hover:opacity-80"}`}>
          <EngineMark id={engine.id} />
          <div className="min-w-0">
            <p className="truncate text-[15px] font-semibold tracking-tight text-text">{engine.displayName}</p>
            <p className="flex items-center gap-1.5 truncate text-xs text-text-muted">
              {PROVIDERS[engine.id] ?? "AI engine"}
              {live && (
                <>
                  <span className="text-text-faint">·</span>
                  <span className="inline-flex items-center gap-1 text-chart-positive">
                    <span className="h-1.5 w-1.5 rounded-full bg-chart-positive" />
                    Tracking
                  </span>
                </>
              )}
            </p>
          </div>
        </div>

        {!engine.enabled && !engine.locked && switchFrom ? (
          <form action={switchEngine.bind(null, orgId, projectId, switchFrom.id, engine.id)}>
            <SwitchButton label={engine.displayName} replaces={switchFrom.displayName} />
          </form>
        ) : engine.locked ? (
          <Link
            href={`/orgs/${orgId}/billing`}
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line bg-paper px-3 text-xs font-medium whitespace-nowrap text-text transition-colors hover:bg-canvas"
          >
            <Lock className="h-3 w-3" />
            Upgrade
          </Link>
        ) : (
          <form ref={formRef} action={toggleDisabled ? undefined : toggleAction} className="flex items-center gap-2">
            <ToggleControl title={toggleTitle} />
            <Switch
              checked={checked}
              disabled={toggleDisabled}
              aria-label={engine.enabled ? `Disable ${engine.displayName}` : `Enable ${engine.displayName}`}
              title={toggleTitle}
              onCheckedChange={() => formRef.current?.requestSubmit()}
            />
          </form>
        )}
      </div>

      <div className={`px-5 transition-opacity ${live ? "" : "opacity-60 group-hover:opacity-90"}`}>
        <PlanModel engine={engine} tier={tier} />
      </div>

      <div className="mt-auto pt-4">
        <div className="flex items-center justify-between gap-3 border-t border-line px-5 py-3">
          <TestStatus result={engine.locked ? { state: "idle" } : testResult} />
          <button
            type="button"
            onClick={onTest}
            disabled={engine.locked || pending}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[12.5px] font-medium text-text-muted transition-colors hover:bg-canvas hover:text-text active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : testResult.state === "idle" ? <Play className="h-3.5 w-3.5" /> : <RotateCw className="h-3.5 w-3.5" />}
            {testResult.state === "idle" || pending ? "Test" : "Retest"}
          </button>
        </div>
        {testResult.state === "error" && <p className="-mt-1 px-5 pb-3 text-xs leading-snug text-text-muted">{testResult.message}</p>}
      </div>
    </div>
  );
}

export function EnginesView({
  orgId,
  projectId,
  plan,
  planTier,
  searchOn,
  maxEngines,
  engines,
}: {
  orgId: string;
  projectId: string;
  plan: string;
  planTier: ModelTier;
  /** WEB_SEARCH_MODE is on: answers use each provider's web search and can cite sources. */
  searchOn: boolean;
  maxEngines: number;
  engines: EngineRow[];
}) {
  const [tests, setTests] = useState<Record<string, TestResult>>({});
  const [, startTransition] = useTransition();

  const enabledEngines = engines.filter((e) => e.enabled);
  const atLimit = enabledEngines.length >= maxEngines;
  // A one-for-one swap is unambiguous only when a single engine is enabled.
  const switchFrom = atLimit && enabledEngines.length === 1 ? enabledEngines[0] : null;
  const testable = engines.filter((e) => !e.locked);
  const anyTesting = Object.values(tests).some((t) => t.state === "pending");

  async function test(engine: EngineRow) {
    setTests((prev) => ({ ...prev, [engine.id]: { state: "pending" } }));
    const res = await testEngineAvailability(orgId, engine.id);
    setTests((prev) => ({
      ...prev,
      [engine.id]: res.ok ? { state: "ok", model: res.model, latencyMs: res.latencyMs } : { state: "error", message: res.error },
    }));
  }

  function testAll() {
    startTransition(async () => {
      await Promise.all(testable.map((e) => test(e)));
    });
  }

  return (
    <div className="space-y-5">
      {/* Plan */}
      <div className={`${panelClass} flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 text-sm`}>
        <span
          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${
            planTier !== "cheap" ? "bg-text text-paper" : "border border-line bg-canvas text-text"
          }`}
        >
          {plan} plan
        </span>
        <span className="text-text-muted">
          {planTier === "latest"
            ? "Your plan runs the latest model on every engine."
            : planTier === "upgraded"
              ? "Your plan runs a stronger model on every engine."
              : searchOn
              ? "Every engine answers through its official API with web search on, so answers can cite sources."
              : "Every engine answers through its official API from the model's own knowledge. Only Perplexity searches the web and cites sources."}
        </span>
        <span className="ml-auto text-xs text-text-muted tabular-nums">
          <span className="font-semibold text-text">{enabledEngines.length}</span> of {maxEngines} engine{maxEngines === 1 ? "" : "s"} enabled
        </span>
        {switchFrom && (
          <span className="w-full text-[13px] text-text-muted">
            Your plan tracks {maxEngines} engine{maxEngines === 1 ? "" : "s"} per brand. Use <span className="font-medium text-text">Switch</span> on
            another engine to replace {switchFrom.displayName}.
          </span>
        )}
      </div>

      {/* At a glance */}
      <div className={`${panelClass} p-5`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Eyebrow>All models at a glance</Eyebrow>
          <button
            type="button"
            onClick={testAll}
            disabled={anyTesting || testable.length === 0}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-paper px-3 text-xs font-medium text-text transition-colors hover:bg-canvas disabled:cursor-not-allowed disabled:text-text-faint"
          >
            {anyTesting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
            {anyTesting ? "Testing…" : "Test all"}
          </button>
        </div>
        <div className="-mx-5 mt-4 overflow-x-auto px-5">
          <table className="w-full min-w-[720px] text-sm">
            <thead>
              <tr className="bg-canvas/70 text-left text-xs text-text-muted">
                <th className="rounded-l-lg px-3 py-2.5 font-medium">Engine</th>
                <th className="px-3 py-2.5 font-medium">Model on your plan</th>
                <th className="rounded-r-lg px-3 py-2.5 text-right font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {engines.map((e) => {
                return (
                  <tr key={e.id}>
                    <td className="px-3 py-2.5">
                      <span className="flex items-center gap-2.5">
                        <EngineMark id={e.id} size="sm" />
                        <span className="font-medium text-text">{e.displayName}</span>
                      </span>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-xs font-semibold text-text">
                      {e.enabled ? e.model : <span className="font-sans font-normal text-text-faint">Not enabled</span>}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <StatusPill result={tests[e.id] ?? { state: "idle" }} engine={e} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {engines.map((engine) => (
          <EngineCard
            key={engine.id}
            orgId={orgId}
            projectId={projectId}
            engine={engine}
            switchFrom={switchFrom}
            blockedByLimit={atLimit && !switchFrom}
            tier={planTier}
            testResult={tests[engine.id] ?? { state: "idle" }}
            onTest={() => startTransition(() => test(engine))}
          />
        ))}
      </div>
    </div>
  );
}

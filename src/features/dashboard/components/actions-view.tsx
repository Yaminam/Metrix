"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, ChevronDown, Clock, Lightbulb, Loader2, Plus, RefreshCw, Rocket, Trash2, X } from "lucide-react";
import { Card, EmptyState } from "@/components/ui/app-kit";
import {
  createAction,
  deleteAction,
  refreshActionBrief,
  setActionStatus,
  updateAction,
} from "@/app/(workspace)/orgs/[orgId]/projects/[projectId]/actions/action-actions";
import {
  ACTION_STATUS_LABEL,
  FIX_TYPES,
  FIX_TYPE_LABEL,
  MAX_ACTION_PROMPTS,
  REMEASURE_OFFSETS,
  actionDelta,
  referenceMeasure,
  type ActionStatus,
  type FixType,
  type MeasurementLike,
  type PromptMeasure,
} from "@/lib/action-items/rules";
import type { BriefItem } from "@/lib/action-items/brief";

export type ActionView = {
  id: string;
  title: string;
  fixType: FixType;
  status: ActionStatus;
  ownerId: string | null;
  dueDate: string | null;
  promptIds: string[];
  competitor: string | null;
  evidence: { brand_rate?: number; competitor_rate?: number | null; sample_size?: number };
  brief: BriefItem[];
  notes: string | null;
  createdAt: string;
  shippedAt: string | null;
  measurements: (MeasurementLike & { due_at: string; note: string | null })[];
};

const fieldClass =
  "h-9 w-full rounded-lg border border-line bg-canvas/60 px-2.5 text-sm text-text transition-colors hover:border-text-faint/60 focus:border-text-faint focus:bg-paper focus:outline-none";
const chip = "inline-flex items-center rounded-full border border-line bg-canvas px-2 py-0.5 text-[11px] font-medium text-text-muted";

const STATUS_ORDER: ActionStatus[] = ["doing", "todo", "shipped", "dismissed"];

function rate(m: PromptMeasure | null) {
  return m?.mentionRate === null || m?.mentionRate === undefined ? "-" : `${m.mentionRate}%`;
}

export function ActionsView({
  orgId,
  projectId,
  actions,
  prompts,
  competitors,
  members,
  creditsPerPrompt,
}: {
  orgId: string;
  projectId: string;
  actions: ActionView[];
  /** All of the brand's prompts; only active ones can be picked for a new action. */
  prompts: { id: string; text: string; active: boolean }[];
  competitors: string[];
  members: { userId: string; email: string }[];
  /** Credits one prompt costs in a re-measure run (ChatGPT + Perplexity where enabled). */
  creditsPerPrompt: number;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showNew, setShowNew] = useState(actions.length === 0);
  const [showDismissed, setShowDismissed] = useState(false);
  const promptText = new Map(prompts.map((p) => [p.id, p.text]));

  function run(id: string | null, fn: () => Promise<{ ok: boolean; error?: string }>) {
    setBusyId(id);
    setError(null);
    startTransition(async () => {
      const res = await fn();
      if (!res.ok) setError(res.error ?? "Something went wrong.");
      setBusyId(null);
      router.refresh();
    });
  }

  const grouped = STATUS_ORDER.map((s) => ({ status: s, items: actions.filter((a) => a.status === s) }));

  return (
    <div className="space-y-5">
      {error && <p className="rounded-xl border border-red/30 bg-red/5 px-4 py-3 text-sm text-red">{error}</p>}

      <Card className="p-4 sm:p-5">
        <button type="button" onClick={() => setShowNew((v) => !v)} className="flex w-full items-center justify-between gap-3 text-left">
          <span className="flex items-center gap-2 text-sm font-semibold text-text">
            <Plus className="h-4 w-4" />
            New action
          </span>
          <ChevronDown className={`h-4 w-4 text-text-muted transition-transform ${showNew ? "rotate-180" : ""}`} />
        </button>
        {showNew && (
          <NewActionForm
            prompts={prompts.filter((p) => p.active)}
            competitors={competitors}
            busy={pending && busyId === "new"}
            onCreate={(input) =>
              run("new", async () => {
                const res = await createAction(orgId, projectId, input);
                if (res.ok) setShowNew(false);
                return res;
              })
            }
          />
        )}
      </Card>

      {actions.length === 0 ? (
        <EmptyState
          title="No actions yet"
          description="Create one here, or open Opportunities and turn a gap into an action. Each action names the prompts it should move, so its effect can be measured."
        />
      ) : (
        grouped.map(({ status, items }) => {
          if (items.length === 0) return null;
          if (status === "dismissed" && !showDismissed) {
            return (
              <button key={status} type="button" onClick={() => setShowDismissed(true)} className="text-sm font-medium text-text-muted underline-offset-4 hover:underline">
                Show {items.length} dismissed action{items.length === 1 ? "" : "s"}
              </button>
            );
          }
          return (
            <section key={status} className="space-y-3">
              <h2 className="text-[13px] font-semibold tracking-wide text-text-muted uppercase">
                {ACTION_STATUS_LABEL[status]} <span className="font-normal">· {items.length}</span>
              </h2>
              {items.map((a) => (
                <ActionCard
                  key={a.id}
                  action={a}
                  promptText={(id) => promptText.get(id) ?? "Deleted prompt"}
                  members={members}
                  creditsPerPrompt={creditsPerPrompt}
                  busy={pending && busyId === a.id}
                  onStatus={(s) => run(a.id, () => setActionStatus(orgId, projectId, a.id, s))}
                  onUpdate={(patch) => run(a.id, () => updateAction(orgId, projectId, a.id, patch))}
                  onRefreshBrief={() => run(a.id, () => refreshActionBrief(orgId, projectId, a.id))}
                  onDelete={() => run(a.id, () => deleteAction(orgId, projectId, a.id))}
                />
              ))}
            </section>
          );
        })
      )}
    </div>
  );
}

function NewActionForm({
  prompts,
  competitors,
  busy,
  onCreate,
}: {
  prompts: { id: string; text: string }[];
  competitors: string[];
  busy: boolean;
  onCreate: (input: { title: string; fixType: FixType; promptIds: string[]; competitor: string | null }) => void;
}) {
  const [title, setTitle] = useState("");
  const [fixType, setFixType] = useState<FixType>("content");
  const [competitor, setCompetitor] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const toggle = (id: string) =>
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : s.length >= MAX_ACTION_PROMPTS ? s : [...s, id]));

  return (
    <form
      className="mt-4 space-y-4 border-t border-line pt-4"
      onSubmit={(e) => {
        e.preventDefault();
        onCreate({ title, fixType, promptIds: selected, competitor: competitor || null });
      }}
    >
      <label className="block">
        <span className="text-sm font-medium text-text">What will you do?</span>
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} placeholder="e.g. Get listed on G2 with 10 reviews" className={`${fieldClass} mt-1.5`} />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="text-sm font-medium text-text">Type of fix</span>
          <select value={fixType} onChange={(e) => setFixType(e.target.value as FixType)} className={`${fieldClass} mt-1.5`}>
            {FIX_TYPES.map((t) => (
              <option key={t} value={t}>
                {FIX_TYPE_LABEL[t]}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="text-sm font-medium text-text">Competitor (optional)</span>
          <select value={competitor} onChange={(e) => setCompetitor(e.target.value)} className={`${fieldClass} mt-1.5`}>
            <option value="">None</option>
            {competitors.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
      </div>
      <fieldset>
        <legend className="text-sm font-medium text-text">
          Prompts it should improve <span className="font-normal text-text-muted">({selected.length}/{MAX_ACTION_PROMPTS})</span>
        </legend>
        <div className="mt-2 max-h-56 space-y-1 overflow-y-auto rounded-lg border border-line p-2">
          {prompts.map((p) => (
            <label key={p.id} className="flex cursor-pointer items-start gap-2 rounded-md px-2 py-1.5 text-sm text-text hover:bg-canvas">
              <input type="checkbox" checked={selected.includes(p.id)} onChange={() => toggle(p.id)} className="mt-0.5" />
              <span>{p.text}</span>
            </label>
          ))}
          {prompts.length === 0 && <p className="px-2 py-1.5 text-sm text-text-muted">This brand has no active prompts yet.</p>}
        </div>
      </fieldset>
      <div className="flex justify-end">
        <button
          type="submit"
          disabled={busy || !title.trim() || selected.length === 0}
          className="inline-flex h-9 items-center gap-2 rounded-lg bg-text px-4 text-sm font-medium text-paper disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}
          Create action
        </button>
      </div>
    </form>
  );
}

function ActionCard({
  action: a,
  promptText,
  members,
  creditsPerPrompt,
  busy,
  onStatus,
  onUpdate,
  onRefreshBrief,
  onDelete,
}: {
  action: ActionView;
  promptText: (id: string) => string;
  members: { userId: string; email: string }[];
  creditsPerPrompt: number;
  busy: boolean;
  onStatus: (s: ActionStatus) => void;
  onUpdate: (patch: { ownerId?: string | null; dueDate?: string | null; fixType?: string }) => void;
  onRefreshBrief: () => void;
  onDelete: () => void;
}) {
  const [confirmShip, setConfirmShip] = useState(false);
  const delta = actionDelta(a.measurements);
  const reMeasureCredits = Math.round(a.promptIds.length * creditsPerPrompt * 10) / 10;

  return (
    <Card className="p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-semibold text-text">{a.title}</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <span className={chip}>{FIX_TYPE_LABEL[a.fixType]}</span>
            {a.competitor && <span className={chip}>vs {a.competitor}</span>}
            <span className={chip}>
              {a.promptIds.length} prompt{a.promptIds.length === 1 ? "" : "s"}
            </span>
            {a.evidence.brand_rate !== undefined && (
              <span className={chip}>
                You {a.evidence.brand_rate}%{a.evidence.competitor_rate != null ? ` · ${a.competitor ?? "Competitor"} ${a.evidence.competitor_rate}%` : ""}
              </span>
            )}
          </div>
        </div>
        {delta && (
          <div className="text-right">
            <p className={`font-mono text-lg font-bold ${delta.delta >= 0 ? "text-chart-positive" : "text-chart-negative"}`}>
              {delta.delta > 0 ? "+" : ""}
              {delta.delta} pts
            </p>
            <p className="text-[11px] text-text-muted">
              {delta.before}% → {delta.after}% after {delta.afterDays} days
            </p>
          </div>
        )}
      </div>

      <ul className="mt-3 space-y-1 text-sm text-text-muted">
        {a.promptIds.map((id) => (
          <li key={id} className="truncate">
            “{promptText(id)}”
          </li>
        ))}
      </ul>

      {a.brief.length > 0 && (
        <div className="mt-3 space-y-1.5 rounded-lg bg-canvas p-3">
          <p className="flex items-center justify-between gap-2 text-[11px] font-semibold tracking-wide text-text-faint uppercase">
            <span className="flex items-center gap-1.5">
              <Lightbulb className="h-3.5 w-3.5" />
              Fix brief, from the sources AI assistants cite
            </span>
            <button type="button" onClick={onRefreshBrief} disabled={busy} className="inline-flex items-center gap-1 normal-case hover:text-text">
              <RefreshCw className="h-3 w-3" />
              Refresh
            </button>
          </p>
          {a.brief.map((b, i) => (
            <p key={i} className="text-sm text-text">
              {b.text}
            </p>
          ))}
        </div>
      )}
      {a.brief.length === 0 && a.status !== "shipped" && (
        <button type="button" onClick={onRefreshBrief} disabled={busy} className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-text-muted hover:text-text">
          <RefreshCw className="h-3 w-3" />
          Build a fix brief from recent answers
        </button>
      )}

      {a.status === "shipped" && <ProofTimeline measurements={a.measurements} />}

      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-3">
        <select
          value={a.ownerId ?? ""}
          onChange={(e) => onUpdate({ ownerId: e.target.value || null })}
          disabled={busy}
          className="h-8 rounded-lg border border-line bg-paper px-2 text-xs text-text"
          aria-label="Owner"
        >
          <option value="">No owner</option>
          {members.map((m) => (
            <option key={m.userId} value={m.userId}>
              {m.email}
            </option>
          ))}
        </select>
        <input
          type="date"
          value={a.dueDate ?? ""}
          onChange={(e) => onUpdate({ dueDate: e.target.value || null })}
          disabled={busy}
          className="h-8 rounded-lg border border-line bg-paper px-2 text-xs text-text"
          aria-label="Due date"
        />
        <span className="flex-1" />
        {busy && <Loader2 className="h-4 w-4 animate-spin text-text-muted" />}
        {a.status === "todo" && (
          <button type="button" onClick={() => onStatus("doing")} disabled={busy} className="h-8 rounded-lg border border-line px-3 text-xs font-medium text-text hover:bg-canvas">
            Start
          </button>
        )}
        {(a.status === "todo" || a.status === "doing") &&
          (confirmShip ? (
            <span className="flex flex-wrap items-center gap-2 text-xs text-text-muted">
              Re-checks these prompts after {REMEASURE_OFFSETS.join(", ")} days, about {reMeasureCredits} credits each.
              <button
                type="button"
                onClick={() => {
                  setConfirmShip(false);
                  onStatus("shipped");
                }}
                className="h-8 rounded-lg bg-text px-3 font-medium text-paper"
              >
                Confirm shipped
              </button>
              <button type="button" onClick={() => setConfirmShip(false)} className="h-8 rounded-lg px-2 hover:text-text">
                Cancel
              </button>
            </span>
          ) : (
            <button type="button" onClick={() => setConfirmShip(true)} disabled={busy} className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-text px-3 text-xs font-medium text-paper">
              <Rocket className="h-3.5 w-3.5" />
              Mark shipped
            </button>
          ))}
        {a.status !== "dismissed" && a.status !== "shipped" && (
          <button type="button" onClick={() => onStatus("dismissed")} disabled={busy} className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs text-text-muted hover:text-text">
            <X className="h-3.5 w-3.5" />
            Dismiss
          </button>
        )}
        {(a.status === "shipped" || a.status === "dismissed") && (
          <button type="button" onClick={() => onStatus("doing")} disabled={busy} className="h-8 rounded-lg px-2 text-xs text-text-muted hover:text-text">
            Reopen
          </button>
        )}
        <button type="button" onClick={onDelete} disabled={busy} className="inline-flex h-8 items-center rounded-lg px-2 text-text-faint hover:text-red" aria-label="Delete action">
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </Card>
  );
}

function ProofTimeline({ measurements }: { measurements: ActionView["measurements"] }) {
  const ref = referenceMeasure(measurements);
  const sorted = [...measurements].sort((x, y) => x.offset_days - y.offset_days);
  return (
    <div className="mt-3 rounded-lg border border-line p-3">
      <p className="text-[11px] font-semibold tracking-wide text-text-faint uppercase">Before / after</p>
      <ol className="mt-2 grid gap-2 sm:grid-cols-4">
        {sorted.map((m) => {
          const d = ref && m.result && m.result.mentionRate !== null && ref.measure.mentionRate !== null && m.offset_days > ref.offset
            ? Math.round((m.result.mentionRate - ref.measure.mentionRate) * 10) / 10
            : null;
          return (
            <li key={`${m.kind}-${m.offset_days}`} className="rounded-md bg-canvas px-2.5 py-2">
              <p className="text-[11px] text-text-muted">{m.kind === "baseline" ? "Baseline (last 30 days)" : `+${m.offset_days} days`}</p>
              {m.status === "done" ? (
                <p className="mt-0.5 flex items-baseline gap-1.5 text-sm font-semibold text-text">
                  <CheckCircle2 className="h-3.5 w-3.5 text-chart-positive" />
                  {rate(m.result)}
                  {d !== null && <span className={`text-xs font-medium ${d >= 0 ? "text-chart-positive" : "text-chart-negative"}`}>{d > 0 ? `+${d}` : d}</span>}
                </p>
              ) : m.status === "skipped" ? (
                <p className="mt-0.5 text-xs text-text-muted" title={m.note ?? undefined}>
                  Skipped
                </p>
              ) : (
                <p className="mt-0.5 flex items-center gap-1 text-xs text-text-muted" suppressHydrationWarning>
                  <Clock className="h-3 w-3" />
                  {m.status === "running" ? "Measuring…" : new Date(m.due_at).toLocaleDateString()}
                </p>
              )}
            </li>
          );
        })}
      </ol>
      {sorted.find((m) => m.kind === "baseline")?.note && <p className="mt-2 text-xs text-text-muted">{sorted.find((m) => m.kind === "baseline")!.note}</p>}
    </div>
  );
}

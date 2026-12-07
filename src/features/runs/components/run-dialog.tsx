"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Check, Loader2, Play, Search, Star, TriangleAlert } from "lucide-react";
import { Modal, ModalDescription, ModalTitle } from "@/components/ui/modal";
import { getRunPanelState } from "@/app/(workspace)/orgs/[orgId]/projects/[projectId]/run-panel-actions";
import { beginRun, previewRun } from "@/features/runs/components/run-api";
import {
  RUN_EVENT_FINISHED,
  RUN_EVENT_OPEN,
  RUN_EVENT_STARTED,
  SMALL_RUN_LIMIT,
  formatCredits,
  type RunKind,
  type RunPanelState,
  type RunPreviewResult,
} from "@/features/runs/components/run-types";
import { trackEvent } from "@/lib/analytics";
import { ENGINE_META, type EngineId } from "@/config/engines";
import { EngineLogo } from "@/components/brand/engine-logo";

export function openRunDialog() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(RUN_EVENT_OPEN));
}

const KIND_INFO: Record<RunKind, { title: string; blurb: string }> = {
  quick: {
    title: "Quick run",
    blurb: "Your priority prompts on every AI engine you use. The fastest way to check what matters most.",
  },
  standard: {
    title: "Standard run",
    blurb: "Every active prompt on ChatGPT and Perplexity. A solid, regular look at your visibility.",
  },
  full: {
    title: "Full run",
    blurb: "A Standard run plus your priority prompts on every engine. The most complete picture, and the most credits.",
  },
  small: {
    title: "Small run",
    blurb: `Pick up to ${SMALL_RUN_LIMIT} prompts and check just those on ChatGPT and Perplexity. Good for testing a change.`,
  },
};

const PAID_KINDS: RunKind[] = ["quick", "standard", "full", "small"];

type ButtonVariant = "primary" | "secondary" | "link";

/** Opens the run dialog. Drop it anywhere; the dialog itself is mounted once by RunHost. */
export function RunButton({
  variant = "primary",
  label = "Run",
  className,
}: {
  variant?: ButtonVariant;
  label?: string;
  className?: string;
}) {
  const [active, setActive] = useState(false);

  useEffect(() => {
    const on = () => setActive(true);
    const off = () => setActive(false);
    window.addEventListener(RUN_EVENT_STARTED, on);
    window.addEventListener(RUN_EVENT_FINISHED, off);
    return () => {
      window.removeEventListener(RUN_EVENT_STARTED, on);
      window.removeEventListener(RUN_EVENT_FINISHED, off);
    };
  }, []);

  const styles: Record<ButtonVariant, string> = {
    primary:
      "inline-flex h-10 items-center gap-2 rounded-xl bg-text px-4 text-sm font-medium text-paper shadow-[0_8px_20px_-10px_rgba(23,26,31,0.6)] transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-text/30 focus-visible:outline-none",
    secondary:
      "inline-flex h-10 items-center gap-2 rounded-xl border border-line bg-paper px-4 text-sm font-medium text-text transition-colors hover:bg-canvas focus-visible:ring-2 focus-visible:ring-text/30 focus-visible:outline-none",
    link: "text-sm font-medium text-text underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none",
  };

  return (
    <button type="button" onClick={openRunDialog} className={`${styles[variant]} ${className ?? ""}`}>
      {variant !== "link" && (active ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Play className="h-4 w-4" aria-hidden />)}
      {active ? "Run in progress" : label}
    </button>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-xl border border-line bg-canvas/50 px-3 py-2.5">
      <p className="text-[11px] font-medium text-text-muted">{label}</p>
      <p className="mt-1 text-lg leading-none font-semibold text-text tabular-nums">{value}</p>
      {sub && <p className="mt-1 text-[11px] text-text-faint">{sub}</p>}
    </div>
  );
}

export function RunDialog({ orgId, projectId }: { orgId: string; projectId: string }) {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<RunPanelState | null>(null);
  const [stateFailed, setStateFailed] = useState(false);
  const [kind, setKind] = useState<RunKind>("standard");
  const [selected, setSelected] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [preview, setPreview] = useState<RunPreviewResult | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<{ code: string; message: string } | null>(null);
  const previewSeq = useRef(0);

  const base = `/orgs/${orgId}/projects/${projectId}`;

  useEffect(() => {
    const onOpen = () => {
      setOpen(true);
      setState(null);
      setStateFailed(false);
      setPreview(null);
      setStartError(null);
      setSelected([]);
      setSearch("");
      setKind("standard");
      getRunPanelState(orgId, projectId)
        .then((s) => {
          if (s) setState(s);
          else setStateFailed(true);
        })
        .catch(() => setStateFailed(true));
    };
    window.addEventListener(RUN_EVENT_OPEN, onOpen);
    return () => window.removeEventListener(RUN_EVENT_OPEN, onOpen);
  }, [orgId, projectId]);

  const kinds = useMemo<RunKind[]>(() => (state?.isTrial ? ["standard"] : PAID_KINDS), [state?.isTrial]);

  const blocked = useMemo(() => {
    if (!state) return null;
    if (state.activeRun) return "A run is already in progress for this brand. You can start another one when it finishes.";
    if (state.trialExpired) return "Your free trial has ended, so new runs are switched off. Upgrade to keep checking your visibility.";
    return null;
  }, [state]);

  const kindProblem = useMemo(() => {
    if (!state) return null;
    if ((kind === "quick" || kind === "full") && state.priorityCount === 0) {
      return "You have no priority prompts yet. Star the prompts you care about most on the Prompts page, then come back.";
    }
    if (kind === "small" && selected.length === 0) return "Pick at least one prompt to check.";
    return null;
  }, [state, kind, selected.length]);

  const canPreview = Boolean(state) && !blocked && !kindProblem;

  // Cost preview: re-run whenever the choice changes. Small runs wait a moment
  // so ticking several prompts does not fire a request per tick.
  useEffect(() => {
    if (!open || !canPreview) return;
    const seq = ++previewSeq.current;
    const ids = kind === "small" ? selected : undefined;
    const timer = setTimeout(
      () => {
        setPreviewing(true);
        previewRun(orgId, projectId, kind, ids).then((r) => {
          if (previewSeq.current !== seq) return;
          setPreview(r);
          setPreviewing(false);
        });
      },
      kind === "small" ? 250 : 0,
    );
    return () => clearTimeout(timer);
  }, [open, canPreview, kind, selected, orgId, projectId]);

  const shownPreview = canPreview ? preview : null;
  const notEnough =
    shownPreview?.ok === true && shownPreview.balance !== null && shownPreview.estCredits > shownPreview.balance;
  const previewError = shownPreview && !shownPreview.ok ? shownPreview.error : null;
  const previewCode = shownPreview && !shownPreview.ok ? shownPreview.code : null;

  const problem = blocked ?? kindProblem ?? previewError ?? (notEnough ? "Not enough credits for this run." : null);
  const canStart = canPreview && !starting && !previewing && shownPreview?.ok === true && !notEnough;

  const close = useCallback(() => {
    if (!starting) setOpen(false);
  }, [starting]);

  async function start() {
    setStartError(null);
    setStarting(true);
    const res = await beginRun(orgId, projectId, kind, kind === "small" ? selected : undefined);
    setStarting(false);
    if (res.ok) {
      trackEvent("run_started", { kind });
      setOpen(false);
      window.dispatchEvent(new CustomEvent(RUN_EVENT_STARTED, { detail: { runId: res.runId } }));
    } else {
      setStartError({ code: res.code, message: res.error });
    }
  }

  const activePrompts = useMemo(() => (state?.prompts ?? []).filter((p) => p.isActive), [state]);
  const visiblePrompts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? activePrompts.filter((p) => p.text.toLowerCase().includes(q)) : activePrompts;
  }, [activePrompts, search]);

  function toggle(id: string) {
    setSelected((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : cur.length >= SMALL_RUN_LIMIT ? cur : [...cur, id]));
  }

  const balanceAfter =
    shownPreview?.ok === true && shownPreview.balance !== null ? Math.max(0, shownPreview.balance - shownPreview.estCredits) : null;
  const showBillingLink =
    notEnough || previewCode === "insufficient_credits" || startError?.code === "insufficient_credits" || state?.trialExpired;

  return (
    <Modal open={open} onClose={close} maxWidth="max-w-2xl">
      <div className="px-5 pt-6 pb-2 sm:px-6">
        <ModalTitle>
          <h2 className="text-lg font-semibold text-text">Run a check</h2>
        </ModalTitle>
        <ModalDescription>
          <p className="mt-1 text-sm leading-relaxed text-text-muted">
            Runs only start when you click. Choose how much to check, see what it will cost, then start.
          </p>
        </ModalDescription>
      </div>

      <div className="space-y-4 px-5 pb-2 sm:px-6">
        {!state && !stateFailed && (
          <p className="flex items-center gap-2 py-6 text-sm text-text-muted" role="status">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Loading your plan details...
          </p>
        )}
        {stateFailed && (
          <p role="alert" className="rounded-xl border border-red/20 bg-red-wash px-4 py-3 text-sm text-red">
            We couldn&apos;t load your run options. Please close this and try again in a moment.
          </p>
        )}

        {state && (
          <>
            {blocked && (
              <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-line bg-canvas px-4 py-3 text-sm text-text">
                <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber" aria-hidden />
                <span>{blocked}</span>
              </div>
            )}

            <fieldset disabled={Boolean(blocked) || starting} className="min-w-0 space-y-2 disabled:opacity-60">
              <legend className="mb-2 text-[13px] font-medium text-text">What to check</legend>
              {kinds.map((k) => {
                const info = KIND_INFO[k];
                const checked = kind === k;
                const trialBlurb = state.isTrial && k === "standard" ? "Every active prompt on ChatGPT. Your free trial covers Standard runs." : info.blurb;
                return (
                  <label
                    key={k}
                    className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-text/30 ${
                      checked ? "border-text bg-canvas/60" : "border-line bg-paper hover:bg-canvas/40"
                    }`}
                  >
                    <input
                      type="radio"
                      name="run-kind"
                      value={k}
                      checked={checked}
                      onChange={() => {
                        setKind(k);
                        setStartError(null);
                        setPreview(null);
                      }}
                      className="sr-only"
                    />
                    <span
                      aria-hidden
                      className={`mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full border ${checked ? "border-text bg-text text-paper" : "border-line"}`}
                    >
                      {checked && <Check className="h-2.5 w-2.5" />}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-text">{info.title}</span>
                      <span className="mt-0.5 block text-[13px] leading-snug text-text-muted">{trialBlurb}</span>
                    </span>
                  </label>
                );
              })}
              {state.isTrial && (
                <p className="pt-1 text-xs text-text-muted">
                  Quick, Full and Small runs, and more engines, come with a paid plan.{" "}
                  <Link href={`/orgs/${orgId}/billing`} className="font-medium text-text underline underline-offset-4">
                    See plans
                  </Link>
                </p>
              )}
            </fieldset>

            {kind === "small" && !blocked && (
              <div className="rounded-xl border border-line">
                <div className="flex items-center gap-2 border-b border-line px-3 py-2">
                  <Search className="h-4 w-4 shrink-0 text-text-faint" aria-hidden />
                  <label htmlFor="run-prompt-search" className="sr-only">
                    Search prompts
                  </label>
                  <input
                    id="run-prompt-search"
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search prompts"
                    className="h-8 min-w-0 flex-1 bg-transparent text-sm text-text placeholder:text-text-faint focus:outline-none"
                  />
                  <span className="shrink-0 text-xs text-text-muted tabular-nums" aria-live="polite">
                    {selected.length} of {SMALL_RUN_LIMIT} chosen
                  </span>
                </div>
                <ul className="max-h-56 divide-y divide-line overflow-y-auto">
                  {visiblePrompts.length === 0 && (
                    <li className="px-3 py-6 text-center text-sm text-text-muted">
                      {activePrompts.length === 0 ? "This brand has no active prompts yet." : "No prompts match your search."}
                    </li>
                  )}
                  {visiblePrompts.map((p) => {
                    const on = selected.includes(p.id);
                    const full = !on && selected.length >= SMALL_RUN_LIMIT;
                    return (
                      <li key={p.id}>
                        <label
                          className={`flex items-start gap-2.5 px-3 py-2.5 text-sm ${full ? "cursor-not-allowed opacity-50" : "cursor-pointer hover:bg-canvas/50"}`}
                        >
                          <input
                            type="checkbox"
                            checked={on}
                            disabled={full}
                            onChange={() => toggle(p.id)}
                            className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--color-text)]"
                          />
                          <span className="min-w-0 flex-1 text-text">{p.text}</span>
                          {p.isPriority && <Star className="mt-0.5 h-3.5 w-3.5 shrink-0 fill-current text-amber" aria-label="Priority prompt" />}
                        </label>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {/* Cost preview */}
            <div aria-live="polite" className="space-y-2">
              {canPreview && (
                <div className="grid grid-cols-1 gap-2 min-[480px]:grid-cols-3">
                  <Stat
                    label="Credits this run uses"
                    value={shownPreview?.ok ? `about ${formatCredits(shownPreview.estCredits)}` : previewing ? "..." : "-"}
                    sub="Failed answers are free"
                  />
                  <Stat
                    label="Credits left"
                    value={shownPreview?.ok && shownPreview.balance !== null ? formatCredits(shownPreview.balance) : previewing ? "..." : "-"}
                    sub={balanceAfter !== null ? `${formatCredits(balanceAfter)} after this run` : undefined}
                  />
                  <Stat label="Answers" value={shownPreview?.ok ? String(shownPreview.answers) : previewing ? "..." : "-"} sub="AI answers we collect" />
                </div>
              )}
              {shownPreview?.ok === true && shownPreview.engines.length > 0 && (
                <div className="rounded-xl border border-line bg-canvas/50 px-3 py-2.5">
                  <p className="text-[11px] font-medium text-text-muted">This run asks</p>
                  <ul className="mt-2 flex flex-wrap gap-2">
                    {shownPreview.engines.map((id) => (
                      <li key={id} className="inline-flex items-center gap-1.5 rounded-full border border-line bg-paper py-1 pr-2.5 pl-1 text-[12.5px] font-medium text-text">
                        <span className="grid h-5 w-5 place-items-center rounded-full border border-line bg-paper">
                          <EngineLogo id={id as EngineId} variant="brand" className="h-3 w-3 text-text" />
                        </span>
                        {ENGINE_META[id as EngineId]?.label ?? id}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {problem && !blocked && (
                <p role="alert" className="flex items-start gap-2 text-[13px] text-text">
                  <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber" aria-hidden />
                  <span>
                    {problem}
                    {(kind === "quick" || kind === "full") && state.priorityCount === 0 && kindProblem && (
                      <>
                        {" "}
                        <Link href={`${base}/prompts`} className="font-medium underline underline-offset-4">
                          Go to Prompts
                        </Link>
                      </>
                    )}
                  </span>
                </p>
              )}
              {startError && (
                <p role="alert" className="flex items-start gap-2 rounded-xl border border-red/20 bg-red-wash px-3 py-2.5 text-[13px] text-red">
                  <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                  <span>{startError.message}</span>
                </p>
              )}
              {showBillingLink && (
                <Link href={`/orgs/${orgId}/billing`} className="inline-block text-[13px] font-medium text-text underline underline-offset-4">
                  {state.trialExpired ? "Upgrade your plan" : "Get more credits or upgrade"}
                </Link>
              )}
            </div>
          </>
        )}
      </div>

      <div className="flex flex-col-reverse gap-2 px-5 pt-3 pb-6 sm:flex-row sm:justify-end sm:px-6">
        <button
          type="button"
          onClick={close}
          disabled={starting}
          className="h-10 rounded-full border border-line px-5 text-sm font-medium text-text hover:bg-canvas focus-visible:ring-2 focus-visible:ring-text/30 focus-visible:outline-none disabled:opacity-60"
        >
          Not now
        </button>
        <button
          type="button"
          onClick={start}
          disabled={!canStart}
          className="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-text px-5 text-sm font-semibold text-paper hover:opacity-90 focus-visible:ring-2 focus-visible:ring-text/30 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
        >
          {starting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Play className="h-4 w-4" aria-hidden />}
          {starting ? "Starting..." : "Start run"}
        </button>
      </div>
    </Modal>
  );
}

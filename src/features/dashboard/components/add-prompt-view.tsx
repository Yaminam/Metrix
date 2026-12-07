"use client";

import { useActionState, useMemo, useState } from "react";
import { useFormStatus } from "react-dom";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Check, CheckCircle2, ChevronDown, Globe, Loader2, Lock, MessageSquare, Plus, Search, Sparkles, Wrench, X } from "lucide-react";
import {
  addPrompt,
  suggestPromptsByProfile,
  addSuggestedPrompts,
  type AddPromptResult,
} from "@/app/(workspace)/orgs/[orgId]/projects/[projectId]/actions";
import { ErrorBanner, Card } from "@/components/ui/app-kit";
import {
  DEFAULT_SUGGEST_COUNT,
  LABEL_REASON_TEXT,
  checkLabel,
  intentLabel,
  MAX_LABEL_LENGTH,
  MAX_SUGGEST_COUNT,
  MAX_TOPICS,
  PERSONA_PRESETS,
  PROMPT_INTENTS,
  type PromptIntent,
} from "@/lib/prompts/labels";
import type { PromptSuggestion } from "@/server/prompts/suggest";
import { GscIdeas, type GscState } from "@/features/dashboard/components/gsc-ideas";
import {
  PROMPT_TEMPLATE_CATEGORIES,
  TRIAL_TEMPLATE_LIMIT,
  fillTemplate,
  CATEGORY_COLORS,
  type PromptTemplate,
} from "@/lib/prompts/templates";

function TemplateBlank({ text }: { text: string }) {
  const [prefix, suffix] = text.split("{category}");
  return (
    <>
      {prefix}
      <span className="rounded-md border border-dashed border-text-faint/60 bg-canvas px-1.5 py-px text-text-muted">your category</span>
      {suffix}
    </>
  );
}

// The neon signal green is a fill colour: as a dot or text on white it disappears,
// so Recommendation uses the deeper brand green here.
function categoryColor(category: string): string {
  const color = CATEGORY_COLORS[category] ?? "var(--color-text-faint)";
  return color === "var(--color-signal)" ? "var(--color-brand)" : color;
}

function CategoryLabel({ category }: { category: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-text-muted">
      <span aria-hidden className="size-1.5 rounded-full" style={{ backgroundColor: categoryColor(category) }} />
      {category}
    </span>
  );
}

function PromptSubmit({ disabled = false, full = false }: { disabled?: boolean; full?: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={disabled || pending}
      className={`inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-text px-4 text-[13px] font-medium text-paper transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-35 ${full ? "w-full" : ""}`}
    >
      {pending ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
      {pending ? "Adding…" : "Add prompt"}
    </button>
  );
}

/** Inline outcome of an add: what was added and where to see it, or why it wasn't. */
function AddFeedback({ result, promptsHref }: { result: AddPromptResult; promptsHref: string }) {
  if (!result) return null;
  if (!result.ok) return <ErrorBanner message={result.error} />;
  return (
    <p role="status" className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg bg-signal-wash px-3.5 py-2.5 text-sm text-signal-strong">
      <CheckCircle2 className="size-4 shrink-0" />
      <span className="min-w-0 break-words">Prompt added: &ldquo;{result.text}&rdquo;</span>
      <Link href={promptsHref} className="font-medium underline-offset-2 hover:underline">View prompts</Link>
    </p>
  );
}

type AddAction = (prev: AddPromptResult, formData: FormData) => Promise<AddPromptResult>;

function TemplateCard({
  template,
  expanded,
  disabled,
  onOpen,
  onClose,
  addAction,
  billingHref,
  promptsHref,
}: {
  template: PromptTemplate;
  expanded: boolean;
  disabled: boolean;
  onOpen: () => void;
  onClose: () => void;
  addAction: AddAction;
  billingHref: string;
  promptsHref: string;
}) {
  const [value, setValue] = useState("");
  const [result, formAction] = useActionState<AddPromptResult, FormData>(async (prev, formData) => {
    const res = await addAction(prev, formData);
    if (res?.ok) setValue("");
    return res;
  }, null);

  if (expanded) {
    return (
      <form
        action={formAction}
        onSubmit={disabled ? event => event.preventDefault() : undefined}
        className="flex flex-col rounded-xl border border-text/25 bg-paper p-4 shadow-sm"
      >
        <div className="flex items-center justify-between gap-2">
          <CategoryLabel category={template.category} />
          <button type="button" onClick={onClose} className="grid size-7 shrink-0 place-items-center rounded-md text-text-faint hover:bg-canvas hover:text-text" aria-label="Close template">
            <X className="size-3.5" />
          </button>
        </div>
        <p className="mt-2 text-[14px] leading-relaxed text-text">
          {value.trim() ? fillTemplate(template.text, value.trim()) : <TemplateBlank text={template.text} />}
        </p>

        <div className="mt-4 space-y-2.5">
          <label htmlFor={`category-${template.id}`} className="sr-only">Your category</label>
          <input
            type="text"
            id={`category-${template.id}`}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="Your category, e.g. project management tools"
            autoFocus
            className="h-10 w-full rounded-lg border border-line bg-canvas/50 px-3 text-[13px] text-text placeholder:text-text-faint focus:border-text-faint focus:bg-paper focus:outline-none focus:ring-4 focus:ring-text/5"
          />
          <input type="hidden" name="text" value={fillTemplate(template.text, value)} />
          <AddFeedback result={result} promptsHref={promptsHref} />
          {disabled ? (
            <Link href={billingHref} className="flex h-10 items-center justify-center gap-2 rounded-lg bg-text px-3 text-[13px] font-medium text-paper hover:opacity-90">
              Upgrade to track this prompt<ArrowRight className="size-3.5" />
            </Link>
          ) : (
            <PromptSubmit disabled={!value.trim()} full />
          )}
        </div>
      </form>
    );
  }

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-expanded={false}
      className="group flex flex-col rounded-xl border border-line bg-paper p-4 text-left transition-[border-color,box-shadow] duration-150 hover:border-text-faint/50 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text/15"
    >
      <CategoryLabel category={template.category} />
      <p className="mt-2 flex-1 text-[14px] leading-relaxed text-text">
        <TemplateBlank text={template.text} />
      </p>
      <span className="mt-4 inline-flex items-center gap-1 text-[12px] font-medium text-text-muted transition-colors group-hover:text-text">
        {disabled ? "Preview template" : "Use template"}
        <ArrowRight className="size-3.5 transition-transform duration-150 motion-safe:group-hover:translate-x-0.5" />
      </span>
    </button>
  );
}

function WriteTab({
  orgId,
  projectId,
  atLimit,
  templates,
}: {
  templates: PromptTemplate[];
  orgId: string;
  projectId: string;
  atLimit: boolean;
}) {
  const [query, setQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [customText, setCustomText] = useState("");
  const [visibleCount, setVisibleCount] = useState(12);

  const addPromptHere: AddAction = addPrompt.bind(null, orgId, projectId);
  const promptsHref = `/orgs/${orgId}/projects/${projectId}/prompts`;
  const [customResult, customAction] = useActionState<AddPromptResult, FormData>(async (prev, formData) => {
    const res = await addPromptHere(prev, formData);
    if (res?.ok) setCustomText("");
    return res;
  }, null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return templates.filter((t) => {
      if (activeCategory && t.category !== activeCategory) return false;
      if (!q) return true;
      return t.text.toLowerCase().includes(q) || t.category.toLowerCase().includes(q);
    });
  }, [query, activeCategory, templates]);

  const filterClass = (active: boolean) =>
    `rounded-full border px-3 py-1.5 text-[12px] font-medium transition-colors ${
      active ? "border-text bg-text text-paper" : "border-line bg-paper text-text-muted hover:border-text-faint/50 hover:text-text"
    }`;

  return (
    <div className="space-y-10">
      <Card className="p-5 sm:p-6">
        <form action={customAction}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <label htmlFor="custom-prompt" className="text-[15px] font-semibold text-text">Write your own question</label>
              <p className="mt-1 text-[13px] leading-relaxed text-text-muted">
                Phrase it the way a customer would ask an AI assistant: a buying decision, a comparison, or a problem to solve.
              </p>
            </div>
            {atLimit && <Lock className="mt-1 size-4 shrink-0 text-amber" />}
          </div>
          <textarea
            name="text"
            id="custom-prompt"
            value={customText}
            onChange={(e) => setCustomText(e.target.value)}
            placeholder="e.g. Which project management tools are best for a small agency?"
            required
            rows={3}
            maxLength={300}
            disabled={atLimit}
            className="mt-4 w-full resize-y rounded-lg border border-line bg-canvas/50 px-4 py-3 text-[14px] leading-relaxed text-text placeholder:text-text-faint focus:border-text-faint focus:bg-paper focus:outline-none focus:ring-4 focus:ring-text/5 disabled:cursor-not-allowed disabled:opacity-60"
          />
          {customResult && <div className="mt-3"><AddFeedback result={customResult} promptsHref={promptsHref} /></div>}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <p className="text-[12px] text-text-faint">
              {atLimit ? "Upgrade your plan to start tracking another question." : "One question per prompt. You can add more afterwards."}
            </p>
            {atLimit ? (
              <Link href={`/orgs/${orgId}/billing`} className="inline-flex h-10 items-center gap-2 rounded-lg bg-text px-4 text-[13px] font-medium text-paper hover:opacity-90">
                Unlock more prompts<ArrowRight className="size-3.5" />
              </Link>
            ) : (
              <div className="flex items-center gap-3">
                <span className="font-mono text-[11px] tabular-nums text-text-faint">{customText.length}/300</span>
                <PromptSubmit disabled={!customText.trim()} />
              </div>
            )}
          </div>
        </form>
      </Card>

      <section>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-[16px] font-semibold text-text">Start from a template</h2>
            <p className="mt-1 text-[13px] text-text-muted">Proven question formats. Fill in your category and add.</p>
          </div>
          <div className="relative w-full min-w-0 sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-text-faint" />
            <input
              type="text"
              value={query}
              onChange={(e) => { setQuery(e.target.value); setVisibleCount(12); }}
              aria-label="Search prompt templates"
              placeholder="Search templates…"
              className="h-9 w-full rounded-lg border border-line bg-paper pl-9 pr-3 text-[13px] text-text placeholder:text-text-faint focus:border-text-faint focus:outline-none focus:ring-4 focus:ring-text/5"
            />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => { setActiveCategory(null); setVisibleCount(12); }}
            aria-pressed={activeCategory === null}
            className={filterClass(activeCategory === null)}
          >
            All <span className="ml-0.5 tabular-nums opacity-60">{templates.length}</span>
          </button>
          {PROMPT_TEMPLATE_CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => { setActiveCategory(c === activeCategory ? null : c); setVisibleCount(12); }}
              aria-pressed={activeCategory === c}
              className={filterClass(activeCategory === c)}
            >
              {c}
            </button>
          ))}
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.slice(0, visibleCount).map((t) => (
            <TemplateCard
              key={t.id}
              template={t}
              expanded={expandedId === t.id}
              disabled={atLimit}
              onOpen={() => setExpandedId(t.id)}
              onClose={() => setExpandedId(null)}
              addAction={addPromptHere}
              billingHref={`/orgs/${orgId}/billing`}
              promptsHref={promptsHref}
            />
          ))}
          {filtered.length === 0 && (
            <p className="col-span-full rounded-xl border border-dashed border-line py-10 text-center text-sm text-text-muted">
              No templates match &quot;{query}&quot;.
            </p>
          )}
        </div>
        {visibleCount < filtered.length && (
          <div className="mt-5 flex justify-center">
            <button type="button" onClick={() => setVisibleCount(count => count + 12)} className="inline-flex h-9 items-center gap-2 rounded-lg border border-line bg-paper px-4 text-[12px] font-medium text-text-muted hover:border-text-faint/50 hover:text-text">
              Show more templates <span className="tabular-nums text-text-faint">({filtered.length - visibleCount})</span><ChevronDown className="size-3.5" />
            </button>
          </div>
        )}
      </section>
    </div>
  );
}

function Chip({ active, onClick, children, disabled }: { active: boolean; onClick: () => void; children: React.ReactNode; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={active}
      className={`inline-flex min-h-10 items-center rounded-full border px-3.5 py-1 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-8 sm:px-3 ${
        active ? "border-text bg-text text-paper" : "border-line bg-paper text-text-muted hover:border-text-faint/50 hover:text-text"
      }`}
    >
      {children}
    </button>
  );
}

function FieldLabel({ children, hint }: { children: React.ReactNode; hint?: string }) {
  return (
    <div className="mb-2 flex items-baseline gap-2">
      <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-text-muted">{children}</p>
      {hint && <p className="text-[11px] text-text-faint">{hint}</p>}
    </div>
  );
}

function AiTab({
  orgId,
  projectId,
  isTrial,
  remaining,
  topicOptions,
  marketName,
}: {
  orgId: string;
  projectId: string;
  isTrial: boolean;
  remaining: number;
  topicOptions: string[];
  marketName: string;
}) {
  const [topics, setTopics] = useState<string[]>([]);
  const [customTopic, setCustomTopic] = useState("");
  const [persona, setPersona] = useState<string | null>(null);
  const [customPersona, setCustomPersona] = useState("");
  const [intent, setIntent] = useState<PromptIntent | null>(null);
  const [count, setCount] = useState(DEFAULT_SUGGEST_COUNT);

  const [candidates, setCandidates] = useState<PromptSuggestion[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [addedCount, setAddedCount] = useState(0);

  // Your plan's real remaining prompt slots are the only cap on what you can add.
  const cap = Math.max(0, Math.min(remaining, MAX_SUGGEST_COUNT));
  const allTopics = useMemo(() => [...new Set([...topicOptions, ...topics])], [topicOptions, topics]);
  const activePersona = customPersona.trim() ? customPersona.trim() : persona;

  function toggleTopic(t: string) {
    setTopics((cur) => (cur.includes(t) ? cur.filter((x) => x !== t) : cur.length >= MAX_TOPICS ? cur : [...cur, t]));
  }

  function addCustomTopic() {
    const value = customTopic.trim();
    if (!value) return;
    // Same rules the server applies: say why a label is refused instead of losing it later.
    const check = checkLabel(value);
    if (!check.ok) {
      setError(`The topic "${value.slice(0, 40)}" ${LABEL_REASON_TEXT[check.reason]}.`);
      return;
    }
    setError(null);
    if (!topics.some((t) => t.toLowerCase() === value.toLowerCase()) && topics.length < MAX_TOPICS) setTopics([...topics, value]);
    setCustomTopic("");
  }

  async function generate() {
    if (customPersona.trim()) {
      const check = checkLabel(customPersona);
      if (!check.ok) {
        setError(`The persona "${customPersona.trim().slice(0, 40)}" ${LABEL_REASON_TEXT[check.reason]}.`);
        return;
      }
    }
    setLoading(true);
    setError(null);
    setNotice(null);
    const res = await suggestPromptsByProfile(orgId, projectId, { topics, persona: activePersona, intent, count });
    setLoading(false);
    setLoaded(true);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setCandidates(res.suggestions);
    setSelected(new Set(res.suggestions.slice(0, cap).map((c) => c.text)));
  }

  function toggle(text: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(text)) next.delete(text);
      else if (next.size < cap) next.add(text);
      return next;
    });
  }

  async function addSelected() {
    const chosen = candidates.filter((c) => selected.has(c.text));
    if (chosen.length === 0) return;
    setAdding(true);
    setError(null);
    setNotice(null);
    const res = await addSuggestedPrompts(orgId, projectId, chosen);
    setAdding(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setCandidates((prev) => prev.filter((c) => !selected.has(c.text)));
    setSelected(new Set());
    setAddedCount((n) => n + res.count);
    if (res.skipped > 0) {
      setNotice(`${res.skipped} prompt${res.skipped === 1 ? " was" : "s were"} not added because you reached your plan's prompt limit.`);
    }
  }

  if (isTrial) {
    return (
      <Card className="p-8 text-center">
        <Sparkles className="mx-auto h-6 w-6 text-text-faint" />
        <p className="mt-3 text-sm leading-relaxed text-text-muted">
          Suggested prompts are available on paid plans.{" "}
          <Link href={`/orgs/${orgId}/billing`} className="font-medium text-signal-strong hover:underline">
            Upgrade
          </Link>{" "}
          to draft prompts by topic, buyer persona and intent.
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      {error && <ErrorBanner message={error} />}
      {notice && <p className="rounded-lg border border-line bg-paper px-3.5 py-2.5 text-sm text-text-muted">{notice}</p>}
      {addedCount > 0 && (
        <p className="rounded-lg bg-signal-wash px-3.5 py-2.5 text-sm text-signal-strong">
          Added {addedCount} prompt{addedCount === 1 ? "" : "s"} so far.
        </p>
      )}

      <Card className="space-y-5 p-5">
        <div>
          <FieldLabel hint={`Up to ${MAX_TOPICS}. Leave empty to let us choose from your category.`}>Topic</FieldLabel>
          <div className="flex flex-wrap items-center gap-1.5">
            {allTopics.map((t) => (
              <Chip key={t} active={topics.includes(t)} onClick={() => toggleTopic(t)} disabled={!topics.includes(t) && topics.length >= MAX_TOPICS}>
                {t}
              </Chip>
            ))}
            <span className="flex w-full items-center gap-1.5 sm:w-auto">
              <input
                value={customTopic}
                onChange={(e) => setCustomTopic(e.target.value.slice(0, MAX_LABEL_LENGTH))}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addCustomTopic();
                  }
                }}
                placeholder="Add a topic"
                aria-label="Add a topic"
                className="h-10 min-w-0 flex-1 rounded-full border border-line bg-paper px-3.5 text-base text-text outline-none focus:border-text-faint sm:h-8 sm:w-36 sm:flex-none sm:px-3 sm:text-xs"
              />
              <button type="button" onClick={addCustomTopic} disabled={!customTopic.trim() || topics.length >= MAX_TOPICS} className="inline-flex min-h-10 items-center px-2 text-xs font-medium text-signal-strong hover:underline disabled:opacity-40 sm:min-h-8">
                Add
              </button>
            </span>
          </div>
        </div>

        <div>
          <FieldLabel hint="Who is asking?">Persona</FieldLabel>
          <div className="flex flex-wrap items-center gap-1.5">
            {PERSONA_PRESETS.map((p) => (
              <Chip
                key={p}
                active={!customPersona.trim() && persona === p}
                onClick={() => {
                  setCustomPersona("");
                  setPersona(persona === p ? null : p);
                }}
              >
                {p}
              </Chip>
            ))}
            <input
              value={customPersona}
              onChange={(e) => setCustomPersona(e.target.value.slice(0, MAX_LABEL_LENGTH))}
              placeholder="Or describe your own"
              aria-label="Custom persona"
              className="h-10 w-full rounded-full border border-line bg-paper px-3.5 text-base text-text outline-none focus:border-text-faint sm:h-8 sm:w-44 sm:px-3 sm:text-xs"
            />
          </div>
        </div>

        <div>
          <FieldLabel hint="What are they trying to do?">Intent</FieldLabel>
          <div className="flex flex-wrap gap-1.5">
            {PROMPT_INTENTS.map((i) => (
              <Chip key={i} active={intent === i} onClick={() => setIntent(intent === i ? null : i)}>
                {intentLabel(i, marketName)}
              </Chip>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-end justify-between gap-3">
          <label className="text-xs text-text-muted">
            <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.1em]">How many</span>
            <select
              value={count}
              onChange={(e) => setCount(Number(e.target.value))}
              className="h-10 rounded-lg border border-line bg-paper px-3 text-base text-text outline-none focus:border-text-faint sm:text-sm"
            >
              {Array.from({ length: MAX_SUGGEST_COUNT }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            onClick={generate}
            disabled={loading || cap === 0}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-text px-4 text-sm font-medium text-paper transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40 sm:h-10 sm:w-auto"
          >
            <Sparkles className="h-4 w-4" />
            {loading ? "Drafting…" : loaded ? "Suggest again" : "Suggest prompts"}
          </button>
        </div>
        {cap === 0 && <p className="text-xs text-text-muted">You&apos;ve reached your plan&apos;s prompt limit, so there is no room to add more.</p>}
      </Card>

      {loading && (
        <div className="grid gap-3 sm:grid-cols-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-16 animate-pulse rounded-xl bg-canvas" />
          ))}
        </div>
      )}

      {loaded && !loading && candidates.length > 0 && (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            {candidates.map((c) => {
              const isSelected = selected.has(c.text);
              return (
                <button
                  key={c.text}
                  type="button"
                  onClick={() => toggle(c.text)}
                  aria-pressed={isSelected}
                  className={`flex items-start justify-between gap-3 rounded-xl border p-4 text-left text-sm transition-colors ${
                    isSelected ? "border-text/30 bg-paper text-text shadow-sm" : "border-line bg-paper text-text-muted hover:border-text-faint"
                  }`}
                >
                  <span className="flex min-w-0 items-start gap-2.5">
                    <span className={`mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded border ${isSelected ? "border-text bg-text text-paper" : "border-line"}`}>
                      {isSelected && <Check className="h-3 w-3" />}
                    </span>
                    <span className="min-w-0 break-words">
                      &quot;{c.text}&quot;
                      <span className="mt-1.5 flex flex-wrap gap-1.5 text-[10px] font-medium text-text-faint">
                        {c.topic && <span className="rounded-full bg-canvas px-2 py-0.5">{c.topic}</span>}
                        {c.persona && <span className="rounded-full bg-canvas px-2 py-0.5">{c.persona}</span>}
                        {c.intent && <span className="rounded-full bg-canvas px-2 py-0.5">{intentLabel(c.intent, marketName)}</span>}
                      </span>
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
            <span className="font-mono text-xs text-text-faint">
              {selected.size}/{Math.min(cap, candidates.length)} selected
            </span>
            <button
              type="button"
              onClick={addSelected}
              disabled={adding || selected.size === 0}
              className="inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-text px-4 py-2 text-sm font-medium text-paper transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-35 sm:min-h-10 sm:w-auto"
            >
              {adding ? "Adding…" : `Add ${selected.size || ""} prompt${selected.size === 1 ? "" : "s"}`}
            </button>
          </div>
          {cap < candidates.length && (
            <p className="text-xs text-text-muted">Your plan has room for {cap} more prompt{cap === 1 ? "" : "s"}, so you can add up to {cap} of these.</p>
          )}
        </>
      )}
    </div>
  );
}

export function AddPromptView({
  orgId,
  projectId,
  brandName,
  isTrial,
  atLimit,
  remaining,
  templates,
  topicOptions,
  marketName,
  gsc,
  initialTab,
}: {
  marketName: string;
  templates: PromptTemplate[];
  topicOptions: string[];
  gsc: GscState;
  /** Opens a tab directly (e.g. back from connecting Search Console). */
  initialTab?: "write" | "ai" | "gsc";
  orgId: string;
  projectId: string;
  brandName: string;
  isTrial: boolean;
  atLimit: boolean;
  remaining: number;
}) {
  const [tab, setTab] = useState<"write" | "ai" | "gsc">(initialTab ?? "write");
  const promptsPath = `/orgs/${orgId}/projects/${projectId}/prompts`;

  const sources = [
    { key: "write" as const, label: "Write your own", description: "A question in your own words, or start from a proven template.", icon: Wrench },
    { key: "ai" as const, label: "Suggest", description: "Ideas drafted for your audience by topic, persona and intent.", icon: Sparkles },
    { key: "gsc" as const, label: "Search Console", description: "Turn the questions people already search for into prompts.", icon: Globe },
  ];
  const active = sources.find((s) => s.key === tab) ?? sources[0];

  return (
    <div className="mx-auto max-w-[1080px] space-y-6">
      <div>
        <Link href={promptsPath} className="inline-flex items-center gap-1.5 text-[12px] text-text-muted hover:text-text">
          <ArrowLeft className="size-3.5" />
          Back to Prompts
        </Link>
        <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-[28px] leading-tight font-semibold tracking-tight text-text">Add prompts</h1>
            <p className="mt-1.5 text-[13px] text-text-muted">Track the questions your customers ask AI about <span className="font-medium text-text">{brandName}</span>.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {Number.isFinite(remaining) && (
              <span className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-[12px] font-medium tabular-nums ${atLimit ? "border-amber/20 bg-amber-wash text-amber" : "border-line bg-paper text-text-muted"}`}>
                <MessageSquare className="size-3.5" />{remaining} slot{remaining === 1 ? "" : "s"} left
              </span>
            )}
            <Link href={promptsPath} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line bg-paper px-3 text-[12px] font-medium text-text hover:border-text-faint/50">
              View prompts<ArrowRight className="size-3.5" />
            </Link>
          </div>
        </div>
      </div>

      {atLimit && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-amber/15 bg-amber-wash/60 px-5 py-4"><div className="flex items-start gap-3"><span className="grid size-9 shrink-0 place-items-center rounded-lg border border-amber/10 bg-paper/75 text-amber"><Lock className="size-4" /></span><div><p className="text-[13px] font-semibold text-text">{isTrial ? `You've used all ${TRIAL_TEMPLATE_LIMIT} trial prompt slots` : "Your workspace has reached its prompt limit"}</p><p className="mt-1 text-[12px] leading-relaxed text-text-muted">You can still explore and preview templates. Upgrade to track more questions.</p></div></div><Link href={`/orgs/${orgId}/billing`} className="inline-flex h-9 shrink-0 items-center gap-2 rounded-lg border border-amber/20 bg-paper px-3.5 text-[12px] font-semibold text-text hover:border-amber/40">Explore plans<ArrowRight className="size-3.5" /></Link></div>
      )}

      <div className="space-y-2.5 border-b border-line pb-5">
        <div role="tablist" aria-label="Choose a prompt source" className="grid grid-cols-3 gap-1 rounded-xl border border-line bg-canvas p-1 sm:inline-grid sm:w-auto">
          {sources.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => setTab(t.key)}
              className={`inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg px-2 py-2 text-[12px] font-medium transition-colors sm:px-4 sm:text-[13px] ${
                tab === t.key ? "bg-paper text-text shadow-sm ring-1 ring-line" : "text-text-muted hover:text-text"
              }`}
            >
              <t.icon className="hidden size-4 sm:block" />
              {t.label}
            </button>
          ))}
        </div>
        <p className="text-[12px] text-text-muted">{active.description}</p>
      </div>

      {tab === "write" && <WriteTab orgId={orgId} projectId={projectId} atLimit={atLimit} templates={templates} />}
      {tab === "ai" && <AiTab orgId={orgId} projectId={projectId} isTrial={isTrial} remaining={remaining} topicOptions={topicOptions} marketName={marketName} />}
      {tab === "gsc" && <GscIdeas orgId={orgId} projectId={projectId} remaining={remaining} state={gsc} />}
    </div>
  );
}

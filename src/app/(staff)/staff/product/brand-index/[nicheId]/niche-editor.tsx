"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Plus, Trash2, Undo2, X } from "lucide-react";
import { Panel, StatusPill } from "@/features/staff/components/ui";
import type { StaffNiche } from "@/server/brand-index/data";
import { questionsNamingBrands } from "@/lib/brand-index/questions";
import { addBrand, ignoreNames, publishMonth, removeBrand, resolveFlagged, saveQuestionSet, unignoreName } from "../actions";

const FLAG_BLOCKS_PUBLISH_AT = 3; // matches lib/brand-index/data.ts (server-only module)

const inputCls = "h-9 min-w-0 rounded-lg border border-line bg-paper px-2.5 text-[13px] text-text";
const primaryBtn = "inline-flex h-9 items-center gap-1.5 rounded-lg bg-text px-4 text-[13px] font-medium text-paper hover:opacity-90 disabled:opacity-40";
const quietBtn = "inline-flex items-center gap-1 rounded-md px-2 py-1 text-[12.5px] font-medium text-text-muted hover:bg-canvas hover:text-text disabled:opacity-40";

type Res = { ok: true } | { ok: false; error: string };

/** Runs a server action, refreshes the page on success and keeps the error to show. */
export function useAction() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (fn: () => Promise<Res>, after?: () => void) =>
    start(async () => {
      setError(null);
      const res = await fn();
      if (!res.ok) return setError(res.error);
      after?.();
      router.refresh();
    });
  return { pending, error, run };
}

export function ErrorNote({ error }: { error: string | null }) {
  return error ? <p className="text-[12.5px] text-red">{error}</p> : null;
}

export function QuestionsEditor({
  nicheId,
  version,
  questions: saved,
  target,
  brands,
}: {
  nicheId: string;
  version: number;
  questions: string[];
  target: number;
  brands: StaffNiche["brands"];
}) {
  const [questions, setQuestions] = useState(saved);
  const [draft, setDraft] = useState("");
  const { pending, error, run } = useAction();
  const changed = questions.length !== saved.length || questions.some((q, i) => q !== saved[i]);
  const naming = new Map(questionsNamingBrands(questions, brands).map((p) => [p.question, p.brand]));

  function add(e: React.FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    if (text.length < 8 || questions.includes(text)) return;
    setQuestions((qs) => [...qs, text]);
    setDraft("");
  }

  return (
    <Panel
      title={`Buyer questions${version ? ` · version ${version}` : " · not approved yet"}`}
      subtitle={`${questions.length} of ${target}. Questions never name a brand. Saving creates a new version; months asked with different versions are not compared.`}
    >
      <div className="space-y-4">
        <ol className="divide-y divide-line">
          {questions.map((q, i) => (
            <li key={q} className="flex items-center gap-3 py-2">
              <span className="w-6 shrink-0 text-right text-[12px] text-text-faint tabular-nums">{i + 1}</span>
              <span className="min-w-0 flex-1 text-[13px] text-text">
                {q}
                {naming.has(q) && <span className="mt-0.5 block text-[12px] text-red">Names {naming.get(q)}. Rewrite it without brand names.</span>}
              </span>
              <button type="button" aria-label={`Remove question ${i + 1}`} onClick={() => setQuestions((qs) => qs.filter((x) => x !== q))} className={quietBtn}>
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ol>
        <form onSubmit={add} className="flex gap-2">
          <label htmlFor="new-question" className="sr-only">
            New question
          </label>
          <input id="new-question" value={draft} maxLength={300} onChange={(e) => setDraft(e.target.value)} placeholder="Write a buyer question (no brand names)" className={`${inputCls} flex-1`} />
          <button type="submit" className={quietBtn}>
            <Plus className="h-3.5 w-3.5" />
            Add
          </button>
        </form>
        <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
          <button
            type="button"
            disabled={pending || questions.length !== target || !changed || naming.size > 0}
            onClick={() => run(() => saveQuestionSet(nicheId, questions))}
            className={primaryBtn}
          >
            {pending ? "Saving…" : version ? `Approve as version ${version + 1}` : "Approve set"}
          </button>
          {naming.size > 0 && (
            <span className="text-[12.5px] text-red">
              {naming.size} question{naming.size === 1 ? "" : "s"} name{naming.size === 1 ? "s" : ""} a brand.
            </span>
          )}
          {questions.length !== target && (
            <span className="text-[12.5px] text-text-muted">
              {questions.length < target ? `Add ${target - questions.length} more.` : `Remove ${questions.length - target}.`}
            </span>
          )}
          {changed && (
            <button type="button" onClick={() => setQuestions(saved)} className={quietBtn}>
              Undo changes
            </button>
          )}
        </div>
        <ErrorNote error={error} />
      </div>
    </Panel>
  );
}

export function BrandListEditor({ nicheId, brands, ignoredNames }: { nicheId: string; brands: StaffNiche["brands"]; ignoredNames: string[] }) {
  const [name, setName] = useState("");
  const [aliases, setAliases] = useState("");
  const { pending, error, run } = useAction();

  function add(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    run(
      () => addBrand(nicheId, name, aliases.split(",")),
      () => {
        setName("");
        setAliases("");
      },
    );
  }

  return (
    <Panel title="Brand list" subtitle="Other names merge into one brand. Changes apply from the next scoring; a removed brand keeps its name in past months.">
      <div className="space-y-4">
        {brands.length === 0 ? (
          <p className="text-[13px] text-text-muted">No brands yet. The first run flags every name it finds, then you add them from Results.</p>
        ) : (
          <ul className="divide-y divide-line">
            {brands.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center gap-2 py-2">
                <span className="text-[13px] font-medium text-text">{b.name}</span>
                {b.aliases.map((a) => (
                  <span key={a} className="rounded-full bg-canvas px-2 py-0.5 text-[11.5px] text-text-muted">
                    {a}
                  </span>
                ))}
                {b.domain && <span className="text-[12px] text-text-faint">{b.domain}</span>}
                <button type="button" disabled={pending} aria-label={`Remove ${b.name}`} onClick={() => run(() => removeBrand(nicheId, b.id))} className={`${quietBtn} ml-auto`}>
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <form onSubmit={add} className="grid gap-2 sm:grid-cols-[1fr_1.4fr_auto]">
          <input id="brand-name" aria-label="Brand name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder="Brand name" className={inputCls} />
          <input id="brand-aliases" aria-label="Other names" value={aliases} onChange={(e) => setAliases(e.target.value)} placeholder="Other names, comma separated" className={inputCls} />
          <button type="submit" disabled={pending} className={quietBtn}>
            <Plus className="h-3.5 w-3.5" />
            Add brand
          </button>
        </form>
        <ErrorNote error={error} />
        {ignoredNames.length > 0 && (
          <div className="border-t border-line pt-4">
            <p className="text-[13px] font-medium text-text">Not a brand · {ignoredNames.length}</p>
            <p className="mt-0.5 text-[12px] text-text-muted">Never flagged or ranked in this niche. Undo to have a name flagged again.</p>
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {ignoredNames.map((n) => (
                <li key={n} className="inline-flex items-center gap-1 rounded-full bg-canvas py-0.5 pr-1 pl-2.5 text-[12px] text-text-muted">
                  {n}
                  <button type="button" disabled={pending} aria-label={`Undo not a brand: ${n}`} onClick={() => run(() => unignoreName(nicheId, n))} className="rounded-full p-0.5 hover:bg-paper hover:text-text">
                    <Undo2 className="h-3 w-3" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Panel>
  );
}

function FlaggedRow({
  nicheId,
  monthKey,
  name,
  seen,
  brands,
  locked,
  selected,
  onSelect,
}: {
  nicheId: string;
  monthKey: string;
  name: string;
  seen: number;
  brands: StaffNiche["brands"];
  locked: boolean;
  selected: boolean;
  onSelect: (on: boolean) => void;
}) {
  const [aliasOf, setAliasOf] = useState("");
  const { pending, error, run } = useAction();
  return (
    <li className="flex flex-wrap items-center gap-2 py-2">
      <label className="flex min-w-0 flex-1 items-center gap-2.5 text-[13px] font-medium text-text">
        <input type="checkbox" checked={selected} onChange={(e) => onSelect(e.target.checked)} className="h-4 w-4" />
        <span className="min-w-0">
          {name} <span className="font-normal text-text-faint">· in {seen} answer{seen === 1 ? "" : "s"}</span>
        </span>
      </label>
      {!locked && (
        <>
          <button type="button" disabled={pending} onClick={() => run(() => resolveFlagged(nicheId, monthKey, name, { kind: "brand" }))} className={quietBtn}>
            <Check className="h-3.5 w-3.5" />
            Add as brand
          </button>
          <label className="sr-only" htmlFor={`alias-${name}`}>
            Same brand as
          </label>
          <select
            id={`alias-${name}`}
            value={aliasOf}
            disabled={pending}
            onChange={(e) => {
              setAliasOf(e.target.value);
              if (e.target.value) run(() => resolveFlagged(nicheId, monthKey, name, { kind: "alias", brandId: e.target.value }));
            }}
            className="h-8 max-w-[160px] rounded-md border border-line bg-paper px-1.5 text-[12.5px] text-text-muted"
          >
            <option value="">Same as…</option>
            {brands.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </>
      )}
      <button type="button" disabled={pending} onClick={() => run(() => ignoreNames(nicheId, [name]))} className={quietBtn}>
        <X className="h-3.5 w-3.5" />
        Not a brand
      </button>
      {error && <span className="basis-full text-[12px] text-red">{error}</span>}
    </li>
  );
}

export function ReviewPanel({ nicheId, month, brands }: { nicheId: string; month: NonNullable<StaffNiche["month"]>; brands: StaffNiche["brands"] }) {
  const [showAll, setShowAll] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const { pending, error, run } = useAction();
  const ignore = useAction();
  const published = month.status === "published";
  const blocking = month.flagged.filter((f) => f.seen >= FLAG_BLOCKS_PUBLISH_AT);
  const shown = showAll ? month.flagged : blocking;
  const minor = month.flagged.length - blocking.length;
  const picked = shown.filter((f) => selected.has(f.name)).map((f) => f.name);
  const toggle = (name: string, on: boolean) =>
    setSelected((cur) => {
      const next = new Set(cur);
      if (on) next.add(name);
      else next.delete(name);
      return next;
    });

  return (
    <div className="space-y-4">
      <Panel
        title="Names to check"
        subtitle={`Named in answers but not on the brand list, so not ranked. Decide every name seen in ${FLAG_BLOCKS_PUBLISH_AT}+ answers before publishing. "Not a brand" is remembered for later months.`}
        action={
          shown.length > 0 ? (
            <div className="flex items-center gap-1">
              <button type="button" onClick={() => setSelected(picked.length === shown.length ? new Set() : new Set(shown.map((f) => f.name)))} className={quietBtn}>
                {picked.length === shown.length ? "Clear selection" : "Select all"}
              </button>
              <button
                type="button"
                disabled={ignore.pending || picked.length === 0}
                onClick={() => ignore.run(() => ignoreNames(nicheId, picked), () => setSelected(new Set()))}
                className={primaryBtn}
              >
                <X className="h-3.5 w-3.5" />
                {ignore.pending ? "Saving…" : `Not a brand${picked.length ? ` (${picked.length})` : ""}`}
              </button>
            </div>
          ) : undefined
        }
      >
        {month.flagged.length === 0 ? (
          <p className="text-[13px] text-chart-positive">All clear.</p>
        ) : (
          <div className="space-y-2">
            {shown.length > 0 && (
              <ul className="divide-y divide-line">
                {shown.map((f) => (
                  <FlaggedRow
                    key={f.name}
                    nicheId={nicheId}
                    monthKey={month.key}
                    name={f.name}
                    seen={f.seen}
                    brands={brands}
                    locked={published}
                    selected={selected.has(f.name)}
                    onSelect={(on) => toggle(f.name, on)}
                  />
                ))}
              </ul>
            )}
            {blocking.length === 0 && !showAll && <p className="text-[13px] text-chart-positive">Nothing blocking.</p>}
            <ErrorNote error={ignore.error} />
            {minor > 0 && (
              <button type="button" onClick={() => setShowAll((v) => !v)} className={quietBtn}>
                {showAll ? "Show only blocking names" : `Show ${minor} name${minor === 1 ? "" : "s"} seen in fewer answers`}
              </button>
            )}
          </div>
        )}
      </Panel>
      <Panel title={`Publish ${month.label}`} subtitle="Customers see the ranking once it's published. Only published months appear in the app.">
        <div className="flex flex-wrap items-center gap-3">
          {published ? (
            <StatusPill tone="green">Published{month.publishedBy ? ` by ${month.publishedBy}` : ""}</StatusPill>
          ) : (
            <button type="button" disabled={pending || blocking.length > 0 || month.rows.length === 0} onClick={() => run(() => publishMonth(nicheId, month.key))} className={primaryBtn}>
              {pending ? "Publishing…" : "Publish month"}
            </button>
          )}
          {!published && blocking.length > 0 && (
            <span className="text-[12.5px] text-text-muted">
              Check {blocking.length} name{blocking.length === 1 ? "" : "s"} first.
            </span>
          )}
        </div>
        <div className="mt-2">
          <ErrorNote error={error} />
        </div>
      </Panel>
    </div>
  );
}

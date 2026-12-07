"use client";

import { useState, useTransition } from "react";
import { deleteTemplate, saveTemplate, setTemplateActive } from "./actions";

export type TemplateRow = { id: string; category: string; text: string; active: boolean };

const field = "h-9 w-full rounded-lg border border-line bg-paper px-3 text-[13px] text-text outline-none placeholder:text-text-faint focus:border-text-faint focus:ring-2 focus:ring-line";

function Row({ t, categories }: { t: TemplateRow; categories: readonly string[] }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(t.text);
  const [category, setCategory] = useState(t.category);
  const [err, setErr] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, after?: () => void) =>
    start(async () => {
      const r = await fn();
      if (r.ok) {
        setErr(null);
        after?.();
      } else setErr(r.error ?? "Failed.");
    });

  return (
    <li className={`rounded-xl border border-line px-3.5 py-3 text-[13px] transition-colors ${t.active ? "bg-paper hover:bg-canvas/50" : "bg-canvas/60"}`}>
      {editing ? (
        <div className="space-y-2">
          <select value={category} onChange={(e) => setCategory(e.target.value)} className={field}>
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <input value={text} onChange={(e) => setText(e.target.value)} maxLength={300} className={field} />
          <div className="flex gap-2">
            <button disabled={busy} onClick={() => run(() => saveTemplate(t.id, category, text), () => setEditing(false))} className="h-8 rounded-lg bg-text px-3 text-[12.5px] font-medium text-paper hover:opacity-90 disabled:opacity-50">
              Save
            </button>
            <button onClick={() => { setEditing(false); setText(t.text); setCategory(t.category); }} className="h-8 rounded-lg border border-line px-3 text-[12.5px] text-text hover:bg-canvas">
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="flex min-w-0 flex-1 items-center gap-2.5">
            <span className={`h-2 w-2 shrink-0 rounded-full ${t.active ? "bg-chart-positive" : "bg-text-faint"}`} title={t.active ? "Active" : "Disabled"} />
            <span className={`min-w-0 ${t.active ? "text-text" : "text-text-muted line-through decoration-text-faint"}`}>{t.text}</span>
          </span>
          <span className="flex shrink-0 gap-1.5 text-[12px]">
            <button onClick={() => setEditing(true)} className="rounded-md border border-line px-2.5 py-1 text-text hover:bg-canvas disabled:opacity-50">Edit</button>
            <button disabled={busy} onClick={() => run(() => setTemplateActive(t.id, !t.active))} className="rounded-md border border-line px-2.5 py-1 text-text hover:bg-canvas disabled:opacity-50">
              {t.active ? "Disable" : "Enable"}
            </button>
            <button disabled={busy} onClick={() => { if (confirm("Delete this template?")) run(() => deleteTemplate(t.id)); }} className="rounded-md border border-line px-2.5 py-1 text-red hover:bg-red-wash disabled:opacity-50">Delete</button>
          </span>
        </div>
      )}
      {err && <p className="mt-1.5 text-[12px] text-red">{err}</p>}
    </li>
  );
}

export function TemplateList({ rows, categories }: { rows: TemplateRow[]; categories: readonly string[] }) {
  return (
    <ul className="space-y-2">
      {rows.map((t) => (
        <Row key={t.id} t={t} categories={categories} />
      ))}
    </ul>
  );
}

export function AddTemplate({ categories }: { categories: readonly string[] }) {
  const [category, setCategory] = useState(categories[0]);
  const [text, setText] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, start] = useTransition();
  return (
    <div className="space-y-2">
      <div className="grid gap-2 sm:grid-cols-[200px_1fr_auto]">
        <select value={category} onChange={(e) => setCategory(e.target.value)} className={field}>
          {categories.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={300} placeholder="What are the best {category} for small teams?" className={field} />
        <button
          disabled={busy}
          onClick={() =>
            start(async () => {
              const r = await saveTemplate(null, category, text);
              if (r.ok) { setText(""); setErr(null); } else setErr(r.error);
            })
          }
          className="h-9 rounded-lg bg-text px-4 text-[13px] font-medium text-paper hover:opacity-90 disabled:opacity-50"
        >
          Add
        </button>
      </div>
      {err && <p className="text-[12px] text-red">{err}</p>}
    </div>
  );
}

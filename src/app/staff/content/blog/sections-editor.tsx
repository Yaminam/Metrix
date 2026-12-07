"use client";

import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import type { BlogSection } from "@/lib/blog-content";

const input = "w-full rounded-lg border border-line bg-paper px-3 py-2 text-[13.5px] text-text outline-none placeholder:text-text-faint focus:border-text-faint focus:ring-2 focus:ring-line";
const label = "text-[11.5px] font-semibold tracking-[0.06em] text-text-muted uppercase";
const mini = "grid h-7 w-7 place-items-center rounded-md border border-line text-text-muted hover:bg-canvas disabled:opacity-30";

export const emptySection = (): BlogSection => ({ heading: "", answer: "", body: [], list: [], quote: "" });

// Structured editor for a post's sections: no JSON to hand-write, and the
// server still validates the shape before anything is saved.
export function SectionsEditor({ sections, onChange }: { sections: BlogSection[]; onChange: (next: BlogSection[]) => void }) {
  const update = (i: number, patch: Partial<BlogSection>) => onChange(sections.map((s, idx) => (idx === i ? { ...s, ...patch } : s)));
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= sections.length) return;
    const next = [...sections];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };

  return (
    <div className="space-y-4">
      {sections.map((s, i) => (
        <div key={i} className="rounded-xl border border-line bg-canvas/40 p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[12.5px] font-semibold text-text-muted">Section {i + 1}</p>
            <div className="flex items-center gap-1.5">
              <button type="button" className={mini} onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move section up">
                <ArrowUp className="h-3.5 w-3.5" />
              </button>
              <button type="button" className={mini} onClick={() => move(i, 1)} disabled={i === sections.length - 1} aria-label="Move section down">
                <ArrowDown className="h-3.5 w-3.5" />
              </button>
              <button type="button" className={`${mini} text-red`} onClick={() => onChange(sections.filter((_, idx) => idx !== i))} aria-label="Delete section">
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="mt-3 space-y-3">
            <div>
              <p className={label}>Heading (a question works best)</p>
              <input value={s.heading} onChange={(e) => update(i, { heading: e.target.value })} className={`${input} mt-1`} />
            </div>
            <div>
              <p className={label}>Direct answer (40–60 words - the part assistants quote)</p>
              <textarea value={s.answer} onChange={(e) => update(i, { answer: e.target.value })} rows={3} className={`${input} mt-1`} />
            </div>
            <div>
              <p className={label}>Body paragraphs (blank line between paragraphs)</p>
              <textarea
                value={(s.body ?? []).join("\n\n")}
                onChange={(e) => update(i, { body: e.target.value.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean) })}
                rows={4}
                className={`${input} mt-1`}
              />
            </div>

            <div>
              <div className="flex items-center justify-between">
                <p className={label}>Cards (optional)</p>
                <button
                  type="button"
                  onClick={() => update(i, { list: [...(s.list ?? []), { title: "", body: "" }] })}
                  className="inline-flex items-center gap-1 text-[12px] font-medium text-text-muted hover:text-text"
                >
                  <Plus className="h-3 w-3" /> Add card
                </button>
              </div>
              {(s.list ?? []).map((item, k) => (
                <div key={k} className="mt-2 grid gap-2 sm:grid-cols-[1fr_2fr_auto]">
                  <input
                    value={item.title}
                    placeholder="Title"
                    onChange={(e) => update(i, { list: (s.list ?? []).map((x, idx) => (idx === k ? { ...x, title: e.target.value } : x)) })}
                    className={input}
                  />
                  <input
                    value={item.body}
                    placeholder="Text"
                    onChange={(e) => update(i, { list: (s.list ?? []).map((x, idx) => (idx === k ? { ...x, body: e.target.value } : x)) })}
                    className={input}
                  />
                  <button type="button" className={`${mini} h-9 w-9 text-red`} onClick={() => update(i, { list: (s.list ?? []).filter((_, idx) => idx !== k) })} aria-label="Remove card">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <div>
              <p className={label}>Pull quote (optional)</p>
              <input value={s.quote ?? ""} onChange={(e) => update(i, { quote: e.target.value })} className={`${input} mt-1`} />
            </div>
          </div>
        </div>
      ))}

      <button
        type="button"
        onClick={() => onChange([...sections, emptySection()])}
        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-dashed border-line px-3.5 text-[13px] font-medium text-text-muted hover:border-text-faint hover:text-text"
      >
        <Plus className="h-3.5 w-3.5" /> Add section
      </button>
    </div>
  );
}

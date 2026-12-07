"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Search, Trophy } from "lucide-react";
import { searchNiches, shortlistNiches, type Niche } from "@/lib/brand-index/industries";

// Brand Index industry picker on the onboarding profile step. Suggestions come from a plain text match on the
// category and description (no AI call; see src/lib/brand-index/industries.ts). The choice is reported through
// onChange and saved when the step is saved (chooseIndexIndustry): a published niche links the brand, anything
// else becomes a request staff see in the control panel.

/** A niche from the list (by name), or an industry the user suggested because theirs isn't listed. */
export type IndustryChoice = { kind: "niche"; name: string } | { kind: "request"; text: string };

export function IndustryPicker({
  category,
  description,
  market,
  onChange,
}: {
  category: string;
  description: string;
  market: string;
  onChange: (choice: IndustryChoice | null) => void;
}) {
  const shortlist = useMemo(() => shortlistNiches(`${category} ${description}`), [category, description]);
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState("");
  const [requested, setRequested] = useState<string | null>(null);
  const results = useMemo(() => searchNiches(query), [query]);

  const [picked, setPicked] = useState<Niche | null>(null);
  const suggestion = shortlist[0] ?? null;
  const selected = picked ?? (chosenId ? (shortlist.find((n) => n.id === chosenId) ?? null) : suggestion);
  const others = shortlist.filter((n) => n.id !== selected?.id).slice(0, 3);
  // Nothing matched: go straight to search, as the plan says, rather than guess.
  const showSearch = searching || !suggestion;

  function choose(n: Niche) {
    setPicked(n);
    setChosenId(n.id);
    setSearching(false);
    setQuery("");
    setRequested(null);
  }

  const reported = requested ? `request:${requested}` : selected ? `niche:${selected.name}` : "";
  useEffect(() => {
    onChange(requested ? { kind: "request", text: requested } : selected ? { kind: "niche", name: selected.name } : null);
    // Report only when the choice itself changes, not on every render of the parent.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reported]);

  return (
    <div className="space-y-3">
      {selected && !showSearch && !requested && (
        <div className="rounded-xl border-2 border-text bg-paper px-4 py-3">
          <p className="text-[12px] text-text-faint">
            {selected.sector} › {selected.industry}
          </p>
          <div className="mt-0.5 flex flex-wrap items-center justify-between gap-2">
            <p className="text-[15px] font-semibold text-text">
              {selected.name} <span className="font-normal text-text-muted">· {market}</span>
            </p>
            <span className="inline-flex items-center gap-1 text-[12px] font-medium text-chart-positive">
              <Check className="h-3.5 w-3.5" />
              {picked ? "Your choice" : "Suggested from your profile"}
            </span>
          </div>
        </div>
      )}

      {!showSearch && others.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[12.5px] text-text-faint">Or:</span>
          {others.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => choose(n)}
              className="rounded-full border border-line bg-paper px-2.5 py-1 text-[12.5px] text-text-muted transition-colors hover:border-text-faint hover:text-text"
            >
              {n.name}
            </button>
          ))}
        </div>
      )}

      {showSearch ? (
        <div className="space-y-2">
          {!suggestion && <p className="text-[12.5px] text-text-muted">We couldn&apos;t tell your industry from the profile. Search for it:</p>}
          <div className="relative">
            <label htmlFor="industry-search" className="sr-only">
              Search industries
            </label>
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-text-faint" />
            <input
              id="industry-search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="e.g. handbags, CRM, project management"
              className="h-10 w-full rounded-xl border border-line bg-paper pr-3 pl-9 text-[14px] text-text outline-none focus:border-text-faint"
            />
          </div>
          {results.length > 0 && (
            <ul className="overflow-hidden rounded-xl border border-line">
              {results.map(({ niche, matched }) => (
                <li key={niche.id}>
                  <button type="button" onClick={() => choose(niche)} className="block w-full border-b border-line px-3 py-2 text-left last:border-b-0 hover:bg-canvas">
                    <span className="block text-[13.5px] font-medium text-text">{niche.name}</span>
                    <span className="block text-[12px] text-text-faint">
                      {niche.sector} › {niche.industry}
                      {matched && <i> · matches &ldquo;{matched}&rdquo;</i>}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {query.trim().length >= 2 && results.length === 0 && <p className="text-[12.5px] text-text-muted">No match in the list.</p>}
          <div className="flex flex-wrap items-center gap-3 text-[12.5px]">
            {query.trim().length >= 2 && (
              <button type="button" onClick={() => setRequested(query.trim().slice(0, 120))} className="font-medium text-text underline-offset-2 hover:underline">
                Can&apos;t find yours? Suggest &ldquo;{query.trim()}&rdquo;
              </button>
            )}
            {suggestion && (
              <button type="button" onClick={() => setSearching(false)} className="text-text-muted hover:text-text">
                Cancel
              </button>
            )}
          </div>
          {requested && (
            <p className="rounded-lg bg-canvas px-3 py-2 text-[12.5px] text-text-muted">
              Thanks. We&apos;ll add &ldquo;{requested}&rdquo; to the Brand Index and your ranking will appear once it&apos;s ready. Or pick the closest match
              from the list instead.
            </p>
          )}
        </div>
      ) : (
        <button type="button" onClick={() => setSearching(true)} className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-text-muted hover:text-text">
          <Search className="h-3.5 w-3.5" />
          Search all industries
        </button>
      )}

      <p className="flex items-start gap-1.5 text-[12px] leading-relaxed text-text-faint">
        <Trophy className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        Your Brand Index ranks you against every brand AI assistants recommend in this industry and market.
      </p>
    </div>
  );
}

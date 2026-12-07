"use client";

import { useEffect, useMemo, useState, useSyncExternalStore, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CornerDownLeft, Search } from "lucide-react";
import { staffGlobalSearch, type SearchResult } from "@/app/(staff)/staff/search-actions";

const noSubscribe = () => () => {};
// Server render says Ctrl; Apple devices switch to the command key once loaded.
function useIsApple() {
  return useSyncExternalStore(noSubscribe, () => /Mac|iPhone|iPad/.test(navigator.platform), () => false);
}

export function StaffSearch() {
  const router = useRouter();
  const isApple = useIsApple();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setQuery("");
        setResults([]);
        setActive(0);
        setOpen((o) => !o);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Debounced server search - every keystroke would hit listUsers() +
  // three table scans, which is wasteful and racy without a cancel token.
  useEffect(() => {
    const q = query.trim();
    const handle = setTimeout(() => {
      if (q.length < 2) {
        setResults([]);
        return;
      }
      startTransition(async () => {
        const r = await staffGlobalSearch(q);
        setResults(r);
        setActive(0);
      });
    }, 200);
    return () => clearTimeout(handle);
  }, [query]);

  const grouped = useMemo(() => {
    const order: SearchResult["group"][] = ["Organisations", "Users", "Projects", "Prompts", "Support"];
    return order.flatMap((g) => results.filter((r) => r.group === g));
  }, [results]);

  function go(result: SearchResult | undefined) {
    if (!result) return;
    setOpen(false);
    router.push(result.href);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-9 w-full min-w-0 max-w-xs items-center gap-2.5 sm:w-64 rounded-xl border border-line bg-canvas/60 pr-1.5 pl-3 text-left text-[13px] text-text-muted transition-colors hover:border-text-faint/60 hover:bg-paper lg:w-80"
      >
        <Search className="h-4 w-4 shrink-0 text-text-faint" />
        <span className="min-w-0 flex-1 truncate">Search orgs, users, projects…</span>
        <kbd className="flex h-6 items-center gap-0.5 rounded-md border border-line bg-paper px-1.5 font-sans text-[11px] font-medium text-text-muted">
          {isApple ? <span className="text-[12px]">⌘</span> : <span>Ctrl&nbsp;</span>}K
        </kbd>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[60] flex items-start justify-center bg-black/25 px-4 pt-[12vh] backdrop-blur-[2px]"
          onMouseDown={() => setOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Search"
            onMouseDown={(e) => e.stopPropagation()}
            className="w-full max-w-[640px] overflow-hidden surface-panel shadow-[0_30px_80px_-20px_rgba(0,0,0,0.35)]"
          >
            <div className="flex items-center gap-3 border-b border-line px-4">
              <Search className="h-4 w-4 shrink-0 text-text-faint" />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setActive((a) => Math.min(a + 1, Math.max(0, grouped.length - 1)));
                  } else if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setActive((a) => Math.max(a - 1, 0));
                  } else if (e.key === "Enter") {
                    e.preventDefault();
                    go(grouped[active]);
                  } else if (e.key === "Escape") {
                    setOpen(false);
                  }
                }}
                placeholder="Search organisations, users, projects, prompts…"
                className="h-14 min-w-0 flex-1 bg-transparent text-[15px] text-text placeholder:text-text-faint focus:outline-none"
              />
              <kbd className="rounded-md border border-line bg-canvas px-1.5 py-0.5 text-[11px] text-text-muted">Esc</kbd>
            </div>

            <div className="max-h-[56vh] overflow-y-auto p-2">
              {query.trim().length < 2 ? (
                <p className="px-3 py-10 text-center text-sm text-text-muted">Type at least 2 characters.</p>
              ) : pending ? (
                <p className="px-3 py-10 text-center text-sm text-text-muted">Searching…</p>
              ) : grouped.length === 0 ? (
                <p className="px-3 py-10 text-center text-sm text-text-muted">No results for &ldquo;{query}&rdquo;</p>
              ) : (
                grouped.map((r, i) => {
                  const showGroup = i === 0 || grouped[i - 1].group !== r.group;
                  const isActive = i === active;
                  return (
                    <div key={`${r.group}:${r.id}`}>
                      {showGroup && (
                        <p className="px-3 pt-2.5 pb-1.5 text-[10.5px] font-semibold tracking-[0.12em] text-text-faint uppercase">{r.group}</p>
                      )}
                      <button
                        type="button"
                        onMouseMove={() => setActive(i)}
                        onClick={() => go(r)}
                        className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition-colors ${
                          isActive ? "bg-canvas text-text" : "text-text-muted"
                        }`}
                      >
                        <span className={`min-w-0 flex-1 truncate ${isActive ? "font-medium" : ""}`}>{r.title}</span>
                        {r.subtitle && <span className="shrink-0 text-xs text-text-faint">{r.subtitle}</span>}
                        {isActive && <CornerDownLeft className="h-3.5 w-3.5 shrink-0 text-text-muted" />}
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

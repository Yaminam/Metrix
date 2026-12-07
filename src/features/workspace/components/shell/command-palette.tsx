"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import { ArrowRight, Building2, CornerDownLeft, Layers, Plus, Search } from "lucide-react";
import { buildNav } from "@/features/workspace/components/shell/app-sidebar-nav";
import { EntityAvatar } from "@/components/ui/entity-avatar";

type Brand = { id: string; brand_name: string; domain?: string | null };

/** Brand sub-routes deeper than one segment that contain no ids. */
const STATIC_DEEP_SUFFIXES = new Set(["/prompts/new", "/reports/dashboard"]);
type Workspace = { id: string; name: string; plan: string };

type Command = {
  id: string;
  group: "Pages" | "Brands" | "Workspaces" | "Actions";
  title: string;
  hint?: string;
  href: string;
  icon: React.ReactNode;
};

/** Fire from anywhere (e.g. the Help menu) to open the palette. */
export const OPEN_COMMAND_PALETTE_EVENT = "visibility-os:open-command-palette";

export function CommandPalette({
  orgId,
  projectBase,
  currentBrandId,
  brands,
  workspaces,
}: {
  orgId: string | null;
  projectBase: string | null;
  currentBrandId: string | null;
  brands: Brand[];
  workspaces: Workspace[];
}) {
  const router = useRouter();
  const pathname = usePathname() ?? "";
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);

  function openPalette() {
    setQuery("");
    setActive(0);
    setOpen(true);
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setQuery("");
        setActive(0);
        setOpen((o) => !o);
      }
    }
    function onOpenEvent() {
      setQuery("");
      setActive(0);
      setOpen(true);
    }
    window.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_COMMAND_PALETTE_EVENT, onOpenEvent);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(OPEN_COMMAND_PALETTE_EVENT, onOpenEvent);
    };
  }, []);

  const commands = useMemo<Command[]>(() => {
    if (!orgId) return [];
    const list: Command[] = [];

    for (const item of buildNav(orgId, projectBase)) {
      const leaves = item.items?.length ? item.items.map((sub) => ({ sub, section: item.title })) : [{ sub: item, section: "" }];
      for (const { sub, section } of leaves) {
        const Icon = sub.icon;
        list.push({
          id: `page:${sub.href}`,
          group: "Pages",
          title: sub.title,
          hint: section || undefined,
          href: sub.href,
          icon: Icon ? <Icon className="h-4 w-4" /> : <ArrowRight className="h-4 w-4" />,
        });
      }
    }

    // Switching brand keeps you on the same section (e.g. Visibility).
    const prefix = currentBrandId ? `/orgs/${orgId}/projects/${currentBrandId}` : null;
    // Only static sub-routes are kept whole; anything deeper (e.g. /prompts/<id>)
    // holds the old brand's ids, so fall back to its first segment.
    const rawSuffix = prefix && pathname.startsWith(prefix) ? pathname.slice(prefix.length) : "";
    const suffix = STATIC_DEEP_SUFFIXES.has(rawSuffix) ? rawSuffix : rawSuffix.match(/^\/[^/]+/)?.[0] ?? "";
    for (const b of brands) {
      list.push({
        id: `brand:${b.id}`,
        group: "Brands",
        title: b.brand_name,
        hint: b.id === currentBrandId ? "Current" : (b.domain ?? undefined),
        href: `/orgs/${orgId}/projects/${b.id}${suffix}`,
        icon: b.domain ? (
          // eslint-disable-next-line @next/next/no-img-element -- tiny remote favicon
          <img src={`https://www.google.com/s2/favicons?sz=64&domain=${b.domain}`} alt="" width={16} height={16} className="h-4 w-4 rounded-[3px]" />
        ) : (
          <Building2 className="h-4 w-4" />
        ),
      });
    }

    for (const w of workspaces) {
      list.push({
        id: `ws:${w.id}`,
        group: "Workspaces",
        title: w.name,
        hint: w.id === orgId ? "Current" : w.plan,
        href: `/orgs/${w.id}`,
        icon: <EntityAvatar name={w.name} size="xs" />,
      });
    }

    list.push(
      { id: "action:new-brand", group: "Actions", title: "Add a brand", href: `/orgs/${orgId}/projects/new`, icon: <Plus className="h-4 w-4" /> },
      { id: "action:all-ws", group: "Actions", title: "All workspaces", href: "/dashboard", icon: <Layers className="h-4 w-4" /> },
    );
    return list;
  }, [orgId, projectBase, currentBrandId, brands, workspaces, pathname]);

  const q = query.trim().toLowerCase();
  const results = q ? commands.filter((c) => c.title.toLowerCase().includes(q) || c.hint?.toLowerCase().includes(q)) : commands;
  const activeIndex = Math.min(active, Math.max(0, results.length - 1));

  function go(cmd: Command | undefined) {
    if (!cmd) return;
    setOpen(false);
    router.push(cmd.href);
  }

  function move(delta: number) {
    if (!results.length) return;
    const next = (activeIndex + delta + results.length) % results.length;
    setActive(next);
    document.getElementById(`cmd-item-${next}`)?.scrollIntoView({ block: "nearest" });
  }

  return (
    <>
      <button
        type="button"
        onClick={openPalette}
        className="group hidden h-9 w-64 items-center gap-2.5 rounded-xl border border-line bg-canvas/70 pr-1.5 pl-3 text-left text-[13px] text-text-muted transition-colors hover:border-signal/30 hover:bg-paper md:flex lg:w-72"
      >
        <Search className="h-4 w-4 shrink-0 text-text-faint group-hover:text-text-muted" />
        <span className="min-w-0 flex-1 truncate">Search pages, brands…</span>
        <kbd className="flex h-6 items-center gap-0.5 rounded-md border border-line bg-paper px-1.5 font-sans text-[11px] font-medium text-text-muted shadow-[0_1px_0_var(--color-line)]">
          <span className="text-[12px]">⌘</span>K
        </kbd>
      </button>
      <button
        type="button"
        onClick={openPalette}
        aria-label="Search"
        className="grid h-8 w-8 place-items-center rounded-lg text-text-muted transition-colors hover:bg-canvas hover:text-text md:hidden"
      >
        <Search className="h-4 w-4" />
      </button>

      {/* Rendered into <body>: the header uses backdrop-filter, which makes it the containing block for
          fixed-position children, so an overlay rendered in place would only cover the header strip. */}
      {open && typeof document !== "undefined" && createPortal(
        <div className="fixed inset-0 z-[60] flex items-start justify-center bg-black/30 px-4 pt-[12vh] backdrop-blur-[3px]" onMouseDown={() => setOpen(false)}>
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
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActive(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    move(1);
                  } else if (e.key === "ArrowUp") {
                    e.preventDefault();
                    move(-1);
                  } else if (e.key === "Enter") {
                    e.preventDefault();
                    go(results[activeIndex]);
                  } else if (e.key === "Escape") {
                    setOpen(false);
                  }
                }}
                placeholder="Search pages, brands, workspaces…"
                className="h-14 min-w-0 flex-1 bg-transparent text-[15px] text-text placeholder:text-text-faint focus:outline-none"
              />
              <kbd className="rounded-md border border-line bg-canvas px-1.5 py-0.5 text-[11px] text-text-muted">Esc</kbd>
            </div>

            <div className="max-h-[56vh] overflow-y-auto p-2">
              {results.length === 0 ? (
                <p className="px-3 py-10 text-center text-sm text-text-muted">No results for &ldquo;{query}&rdquo;</p>
              ) : (
                results.map((cmd, i) => {
                  const showGroup = i === 0 || results[i - 1].group !== cmd.group;
                  const isActive = i === activeIndex;
                  return (
                    <div key={cmd.id}>
                      {showGroup && (
                        <p className="px-3 pt-2.5 pb-1.5 text-[10.5px] font-semibold tracking-[0.12em] text-text-faint uppercase">{cmd.group}</p>
                      )}
                      <button
                        id={`cmd-item-${i}`}
                        type="button"
                        onMouseMove={() => setActive(i)}
                        onClick={() => go(cmd)}
                        className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition-colors ${
                          isActive ? "bg-canvas text-text" : "text-text-muted"
                        }`}
                      >
                        <span
                          className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg border ${
                            isActive ? "border-line bg-paper text-text" : "border-transparent text-text-faint"
                          }`}
                        >
                          {cmd.icon}
                        </span>
                        <span className={`min-w-0 flex-1 truncate ${isActive ? "font-medium" : ""}`}>{cmd.title}</span>
                        {cmd.hint && <span className="shrink-0 text-xs text-text-faint capitalize">{cmd.hint}</span>}
                        {isActive && <CornerDownLeft className="h-3.5 w-3.5 shrink-0 text-text-muted" />}
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            <div className="flex items-center gap-4 border-t border-line bg-canvas/50 px-4 py-2.5 text-[11px] text-text-muted">
              <span className="flex items-center gap-1.5">
                <kbd className="rounded border border-line bg-paper px-1">↑</kbd>
                <kbd className="rounded border border-line bg-paper px-1">↓</kbd>
                navigate
              </span>
              <span className="flex items-center gap-1.5">
                <kbd className="rounded border border-line bg-paper px-1">↵</kbd>
                open
              </span>
              <span className="ml-auto">Metrix</span>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}

import Link from "next/link";
import { ChevronRight, ChevronLeft, ChevronsUpDown, ArrowDown, ArrowUp } from "lucide-react";

type Params = Record<string, string | undefined>;

/** Rebuilds a query string from current params with overrides; undefined drops a key. */
export function hrefWith(base: string, current: Params, overrides: Params) {
  const merged: Params = { ...current, ...overrides };
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(merged)) if (v !== undefined && v !== "") qs.set(k, v);
  const s = qs.toString();
  return s ? `${base}?${s}` : base;
}

export function Pager({
  base,
  params,
  page,
  totalPages,
  total,
  pageSize,
}: {
  base: string;
  params: Params;
  page: number;
  totalPages: number;
  total: number;
  pageSize: number;
}) {
  if (total <= pageSize) return <p className="text-[12px] text-text-faint">{total} result{total === 1 ? "" : "s"}</p>;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  const btn = (disabled: boolean) =>
    `inline-flex h-8 items-center gap-1 rounded-lg border border-line bg-paper px-3 text-[12.5px] font-medium transition-colors ${
      disabled ? "pointer-events-none text-text-faint opacity-60" : "text-text hover:bg-canvas"
    }`;
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-[12.5px] text-text-muted tabular-nums">
        Showing {from}-{to} of {total}
      </span>
      <div className="flex items-center gap-2">
        <Link href={hrefWith(base, params, { page: String(Math.max(1, page - 1)) })} aria-disabled={page <= 1} className={btn(page <= 1)}>
          <ChevronLeft className="h-3.5 w-3.5" />
          Previous
        </Link>
        <Link href={hrefWith(base, params, { page: String(Math.min(totalPages, page + 1)) })} aria-disabled={page >= totalPages} className={btn(page >= totalPages)}>
          Next
          <ChevronRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </div>
  );
}

export function SortTh({
  label,
  field,
  base,
  params,
  sort,
  dir,
  className = "px-4 py-2.5",
}: {
  label: string;
  field: string;
  base: string;
  params: Params;
  sort: string;
  dir: "asc" | "desc";
  className?: string;
}) {
  const active = sort === field;
  const nextDir = active && dir === "asc" ? "desc" : "asc";
  return (
    <th className={`${className} whitespace-nowrap`} aria-sort={active ? (dir === "asc" ? "ascending" : "descending") : "none"}>
      <Link href={hrefWith(base, params, { sort: field, dir: nextDir, page: undefined })} className={`inline-flex items-center gap-1 hover:text-text ${active ? "text-text" : ""}`}>
        {label}
        {active ? (dir === "asc" ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />) : <ChevronsUpDown className="h-3 w-3 opacity-40" />}
      </Link>
    </th>
  );
}

export function Th({ children, className = "px-4 py-2.5" }: { children: React.ReactNode; className?: string }) {
  return <th className={`${className} whitespace-nowrap`}>{children}</th>;
}

export function Breadcrumbs({ trail }: { trail: { label: string; href?: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-3 flex flex-wrap items-center gap-1.5 text-[12.5px] text-text-faint">
      {trail.map((t, i) => (
        <span key={`${t.label}-${i}`} className="inline-flex items-center gap-1.5">
          {i > 0 && <ChevronRight className="h-3 w-3" />}
          {t.href ? (
            <Link href={t.href} className="transition-colors hover:text-text">
              {t.label}
            </Link>
          ) : (
            <span className="text-text-muted">{t.label}</span>
          )}
        </span>
      ))}
    </nav>
  );
}

export function Tabs({ tabs, active, base, params }: { tabs: { key: string; label: string }[]; active: string; base: string; params?: Params }) {
  return (
    <div className="max-w-full overflow-x-auto">
      <div className="inline-flex gap-1 rounded-xl border border-line bg-canvas p-1" role="tablist">
        {tabs.map((t) => (
          <Link
            key={t.key}
            role="tab"
            aria-selected={active === t.key}
            href={hrefWith(base, params ?? {}, { tab: t.key })}
            className={`whitespace-nowrap rounded-lg px-3.5 py-1.5 text-[13px] transition-colors ${
              active === t.key ? "bg-paper font-semibold text-text shadow-[0_1px_2px_rgba(0,0,0,0.08)]" : "font-medium text-text-muted hover:text-text"
            }`}
          >
            {t.label}
          </Link>
        ))}
      </div>
    </div>
  );
}

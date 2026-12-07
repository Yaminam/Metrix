import { CATEGORY_COLORS } from "@/lib/prompts/templates";

export function CategoryDonut({
  segments,
  total,
}: {
  segments: { category: string; count: number; pct: number }[];
  total: number;
}) {
  const r = 52;
  const c = 2 * Math.PI * r;
  const nonZero = segments.filter((s) => s.count > 0);
  // A hairline gap between segments reads cleaner than butted arcs.
  const gap = nonZero.length > 1 ? 2.5 : 0;

  const arcs = nonZero.map((s, i) => {
    const priorPct = nonZero.slice(0, i).reduce((sum, prev) => sum + prev.pct, 0);
    const length = Math.max((s.pct / 100) * c - gap, 0.5);
    return { ...s, dasharray: `${length} ${c - length}`, dashoffset: -(priorPct / 100) * c };
  });

  return (
    <div className="flex flex-wrap items-center gap-4 sm:gap-6">
      <div className="relative mx-auto shrink-0 sm:mx-0">
        <svg width="132" height="132" viewBox="0 0 132 132" className="-rotate-90">
          <circle cx="66" cy="66" r={r} fill="none" stroke="var(--color-canvas)" strokeWidth="16" />
          {arcs.map((a) => (
            <circle
              key={a.category}
              cx="66"
              cy="66"
              r={r}
              fill="none"
              stroke={CATEGORY_COLORS[a.category] ?? "var(--color-text-faint)"}
              strokeWidth="16"
              strokeDasharray={a.dasharray}
              strokeDashoffset={a.dashoffset}
            />
          ))}
        </svg>
        <div className="absolute inset-0 grid place-items-center">
          <div className="text-center">
            <p className="font-display text-2xl leading-none font-bold tracking-tight text-text tabular-nums">{total}</p>
            <p className="mt-1 text-[11px] text-text-muted">prompt{total === 1 ? "" : "s"}</p>
          </div>
        </div>
      </div>

      <ul className="min-w-[180px] flex-1 space-y-2">
        {nonZero.map((s) => (
          <li key={s.category} className="flex items-center justify-between gap-3 text-[13px]">
            <span className="flex min-w-0 items-center gap-2 text-text">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: CATEGORY_COLORS[s.category] ?? "var(--color-text-faint)" }} />
              <span className="truncate">{s.category}</span>
            </span>
            <span className="shrink-0 text-text-muted tabular-nums">
              {s.count} <span className="text-text-faint">· {s.pct}%</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

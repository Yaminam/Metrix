// Shared building blocks for both report types. Every section carries
// `break-inside-avoid` so a printed/PDF page break can never land in the
// middle of a card, a stat tile, or a table row - the standard "half a
// section stranded on the next page" failure mode for HTML-to-PDF reports.

export function ReportSection({
  title,
  subtitle,
  children,
  breakBefore = false,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  breakBefore?: boolean;
}) {
  return (
    <section className={`break-inside-avoid ${breakBefore ? "break-before-page" : ""}`}>
      <div className="flex items-center gap-2.5 border-b border-line pb-2.5">
        <span aria-hidden className="size-2 shrink-0 bg-signal" />
        <h3 className="font-display text-[17px] font-bold tracking-[-0.02em] text-text">{title}</h3>
      </div>
      {subtitle && <p className="mt-2 text-[13px] leading-relaxed text-text-muted">{subtitle}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

const COLS: Record<number, string> = { 3: "sm:grid-cols-3", 4: "sm:grid-cols-4", 5: "sm:grid-cols-5", 6: "sm:grid-cols-3", 8: "sm:grid-cols-4" };

/** Stat tiles. The first stat is the headline figure and gets the Ink tile (with a meter when it is a %). */
export function ReportStatGrid({ stats }: { stats: { label: string; value: string }[] }) {
  return (
    <div className={`grid grid-cols-2 gap-3 break-inside-avoid ${COLS[stats.length] ?? "sm:grid-cols-4"}`}>
      {stats.map((s, i) => {
        const lead = i === 0;
        const pct = lead && s.value.endsWith("%") ? Number.parseFloat(s.value) : NaN;
        return (
          <div
            key={s.label}
            className={`break-inside-avoid rounded-[14px] px-3.5 py-3.5 ${lead ? "bg-[#171A1F] text-white" : "border border-line bg-canvas/70"}`}
          >
            <p className={`text-[11.5px] font-medium ${lead ? "text-[#A4ABB5]" : "text-text-faint"}`}>{s.label}</p>
            <p className={`mt-1.5 font-display text-[24px] font-extrabold leading-none tracking-[-0.03em] tabular-nums ${lead ? "text-white" : "text-text"}`}>
              {s.value}
            </p>
            {Number.isFinite(pct) && (
              <span aria-hidden className="mt-3 block h-1 overflow-hidden rounded-full bg-white/15">
                <span className="block h-full rounded-full bg-signal" style={{ width: `${Math.min(100, Math.max(0, pct))}%` }} />
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** A small inline meter next to a percentage cell. */
function CellBar({ value }: { value: React.ReactNode }) {
  const n = typeof value === "string" || typeof value === "number" ? Number.parseFloat(String(value)) : NaN;
  if (!Number.isFinite(n)) return <>{value}</>;
  return (
    <span className="inline-flex items-center justify-end gap-2.5">
      <span aria-hidden className="hidden h-1.5 w-16 overflow-hidden rounded-full bg-canvas sm:block print:block">
        <span className="block h-full rounded-full bg-signal" style={{ width: `${Math.min(100, Math.max(0, n))}%` }} />
      </span>
      <span className="min-w-[3ch]">{value}</span>
    </span>
  );
}

export function ReportTable({
  columns,
  rows,
}: {
  columns: { key: string; label: string; align?: "left" | "right"; bar?: boolean }[];
  rows: Record<string, React.ReactNode>[];
}) {
  return (
    <table className="w-full border-collapse text-sm">
      <thead>
        <tr>
          {columns.map((c) => (
            <th
              key={c.key}
              className={`border-b border-line pb-2 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-text-faint ${
                c.align === "right" ? "text-right" : "text-left"
              }`}
            >
              {c.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, i) => (
          <tr key={i} className="break-inside-avoid">
            {columns.map((c, ci) => (
              <td
                key={c.key}
                className={`border-b border-line/80 py-2.5 ${c.align === "right" ? "text-right tabular-nums text-text" : "text-left text-text"} ${
                  ci === 0 ? "font-medium" : ""
                }`}
              >
                {c.bar ? <CellBar value={row[c.key]} /> : row[c.key]}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function ReportEmpty({ text }: { text: string }) {
  return <p className="rounded-[14px] border border-dashed border-line bg-canvas/50 px-4 py-6 text-center text-sm text-text-faint">{text}</p>;
}

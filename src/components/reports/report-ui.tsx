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
      <h3 className="text-sm font-semibold uppercase tracking-wide text-text">{title}</h3>
      {subtitle && <p className="mt-0.5 text-xs text-text-muted">{subtitle}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

export function ReportStatGrid({ stats }: { stats: { label: string; value: string }[] }) {
  return (
    <div className="grid grid-cols-3 gap-3 break-inside-avoid sm:grid-cols-5">
      {stats.map((s) => (
        <div key={s.label} className="break-inside-avoid rounded-lg border border-line bg-canvas px-3 py-3">
          <p className="text-[11px] text-text-faint">{s.label}</p>
          <p className="mt-1 font-mono text-lg font-semibold text-text">{s.value}</p>
        </div>
      ))}
    </div>
  );
}

export function ReportTable({
  columns,
  rows,
}: {
  columns: { key: string; label: string; align?: "left" | "right" }[];
  rows: Record<string, React.ReactNode>[];
}) {
  return (
    <table className="w-full border-collapse text-sm">
      <thead>
        <tr>
          {columns.map((c) => (
            <th
              key={c.key}
              className={`border-b border-line pb-2 font-mono text-[10px] font-medium uppercase tracking-wide text-text-faint ${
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
            {columns.map((c) => (
              <td
                key={c.key}
                className={`border-b border-line py-2 text-text ${c.align === "right" ? "text-right font-mono" : "text-left"}`}
              >
                {row[c.key]}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function ReportEmpty({ text }: { text: string }) {
  return <p className="rounded-lg border border-dashed border-line px-4 py-6 text-center text-sm text-text-faint">{text}</p>;
}

// Server-rendered SVG bars. Single series, zero-based axis, labelled ends -
// no client JS, and every bar has a text value for screen readers.
export function BarChart({ title, data, unit = "", color = "var(--color-text)" }: { title: string; data: { label: string; value: number }[]; unit?: string; color?: string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const total = data.reduce((s, d) => s + d.value, 0);
  const W = 600;
  const H = 120;
  const gap = 2;
  const bw = Math.max(2, (W - gap * (data.length - 1)) / Math.max(1, data.length));

  return (
    <figure>
      <figcaption className="flex items-baseline justify-between gap-3">
        <span className="text-[13px] font-semibold text-text">{title}</span>
        <span className="text-[12px] text-text-faint tabular-nums">
          {total}
          {unit} in {data.length} days · peak {max}
        </span>
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H + 18}`} role="img" aria-label={`${title}: ${total} total over ${data.length} days`} className="mt-2 w-full" preserveAspectRatio="none">
        <line x1="0" x2={W} y1={H} y2={H} stroke="var(--color-line)" />
        {data.map((d, i) => {
          const h = d.value === 0 ? 0 : Math.max(2, (d.value / max) * (H - 4));
          return (
            <rect key={d.label} x={i * (bw + gap)} y={H - h} width={bw} height={h} rx="2.5" fill={color} opacity={d.value === 0 ? 0.12 : 0.9}>
              <title>{`${d.label}: ${d.value}`}</title>
            </rect>
          );
        })}
        <text x="0" y={H + 13} fontSize="10" fill="var(--color-text-faint)">
          {data[0]?.label.slice(5)}
        </text>
        <text x={W} y={H + 13} fontSize="10" textAnchor="end" fill="var(--color-text-faint)">
          {data[data.length - 1]?.label.slice(5)}
        </text>
      </svg>
    </figure>
  );
}

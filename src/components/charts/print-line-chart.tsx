// A presentational-only fork of ./line-chart.tsx's SVG math, with the
// pointer-driven hover/tooltip state stripped out entirely. Reports render
// server-side and get exported via the browser's print-to-PDF, so a "use
// client" chart with useRef/useState hover state has nothing to hydrate it
// in that context - this stays a plain function component with no hooks,
// safe anywhere a report is rendered.

export type PrintLineSeries = {
  id: string;
  label: string;
  color: string;
  values: number[];
  emphasize?: boolean;
};

function formatDate(iso: string) {
  const d = new Date(iso + "T00:00:00Z");
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

export function PrintLineChart({
  dates,
  series,
  height = 220,
  yMax = 100,
  yTicks = [0, 25, 50, 75, 100],
  valueSuffix = "%",
}: {
  dates: string[];
  series: PrintLineSeries[];
  height?: number;
  yMax?: number;
  yTicks?: number[];
  valueSuffix?: string;
}) {
  const W = 1000;
  const padTop = 8;
  const padBottom = 8;
  const plotH = height - padTop - padBottom;
  const n = dates.length;

  function xAt(i: number) {
    return n <= 1 ? 0 : (i / (n - 1)) * W;
  }
  function yAt(v: number) {
    return padTop + plotH - (v / yMax) * plotH;
  }
  function pathFor(values: number[]) {
    return values.map((v, i) => `${i === 0 ? "M" : "L"} ${xAt(i).toFixed(2)} ${yAt(v).toFixed(2)}`).join(" ");
  }

  const labelIdxs = n > 1
    ? [0, Math.round((n - 1) * 0.25), Math.round((n - 1) * 0.5), Math.round((n - 1) * 0.75), n - 1]
    : [0];

  return (
    <div>
      <div className="flex gap-2">
        <div className="relative shrink-0" style={{ height, width: 30 }}>
          {yTicks
            .slice()
            .reverse()
            .map((t) => (
              <span
                key={t}
                className="absolute right-0 -translate-y-1/2 font-mono text-[10px] text-text-faint"
                style={{ top: `${(yAt(t) / height) * 100}%` }}
              >
                {t}
                {valueSuffix}
              </span>
            ))}
        </div>

        <div className="relative flex-1">
          <svg viewBox={`0 0 ${W} ${height}`} preserveAspectRatio="none" className="block w-full" style={{ height }}>
            {yTicks.map((t) => (
              <line
                key={t}
                x1={0}
                x2={W}
                y1={yAt(t)}
                y2={yAt(t)}
                stroke="var(--color-chart-grid)"
                strokeWidth={1}
                vectorEffect="non-scaling-stroke"
              />
            ))}

            {series.map((s) => (
              <path
                key={s.id}
                d={pathFor(s.values)}
                fill="none"
                stroke={s.color}
                strokeWidth={s.emphasize ? 3 : 2}
                strokeLinejoin="round"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
              />
            ))}
          </svg>
        </div>
      </div>

      <div className="mt-2 flex justify-between font-mono text-[10px] text-text-faint" style={{ marginLeft: 38 }}>
        {labelIdxs.map((idx, i) => (
          <span key={i}>{formatDate(dates[idx])}</span>
        ))}
      </div>
    </div>
  );
}

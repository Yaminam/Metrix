"use client";

import { useRef, useState } from "react";
import { ChartTooltip, TooltipRow } from "./chart-tooltip";

export type LineSeries = {
  id: string;
  label: string;
  color: string;
  values: number[];
  emphasize?: boolean;
  /** SVG stroke-dasharray, e.g. "6 4", for telling monochrome series apart. */
  dash?: string;
};

function formatDate(iso: string) {
  const d = new Date(iso + "T00:00:00Z");
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

export function LineChart({
  dates,
  series,
  height = 260,
  yMax = 100,
  yTicks = [0, 25, 50, 75, 100],
  valueSuffix = "%",
}: {
  dates: string[];
  series: LineSeries[];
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
  const svgRef = useRef<SVGSVGElement>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  function xAt(i: number) {
    return n <= 1 ? W / 2 : (i / (n - 1)) * W;
  }
  function yAt(v: number) {
    return padTop + plotH - (v / yMax) * plotH;
  }
  function pathFor(values: number[]) {
    return values.map((v, i) => `${i === 0 ? "M" : "L"} ${xAt(i).toFixed(2)} ${yAt(v).toFixed(2)}`).join(" ");
  }

  function handleMove(e: React.PointerEvent<SVGRectElement>) {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const frac = (e.clientX - rect.left) / rect.width;
    const idx = Math.round(frac * (n - 1));
    setHoverIdx(Math.max(0, Math.min(n - 1, idx)));
  }

  const hoverX = hoverIdx !== null ? xAt(hoverIdx) : null;
  // Short ranges would repeat the same index (and so the same date) in every slot; show each date once.
  const labelIdxs = [...new Set([0, Math.round((n - 1) * 0.2), Math.round((n - 1) * 0.4), Math.round((n - 1) * 0.6), Math.round((n - 1) * 0.8), n - 1])];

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
              className="absolute right-0 -translate-y-1/2 font-mono text-[11px] text-text-faint"
              style={{ top: `${(yAt(t) / height) * 100}%` }}
            >
              {t}
              {valueSuffix}
            </span>
          ))}
      </div>

      <div className="relative flex-1">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${height}`}
          preserveAspectRatio="none"
          className="block w-full touch-none"
          style={{ height }}
          onPointerLeave={() => setHoverIdx(null)}
        >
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
              strokeDasharray={s.dash}
              strokeLinejoin="round"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          ))}

          {hoverX !== null && (
            <line
              x1={hoverX}
              x2={hoverX}
              y1={padTop}
              y2={padTop + plotH}
              stroke="var(--color-text-faint)"
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
            />
          )}

          {hoverIdx !== null &&
            series.map((s) => (
              <circle
                key={s.id}
                cx={xAt(hoverIdx)}
                cy={yAt(s.values[hoverIdx])}
                r={4}
                fill={s.color}
                stroke="var(--color-paper)"
                strokeWidth={2}
                vectorEffect="non-scaling-stroke"
              />
            ))}

          <rect x={0} y={0} width={W} height={height} fill="transparent" onPointerMove={handleMove} />
        </svg>

        {/* A line needs two points. With a single day of data, mark each series with a dot instead. */}
        {n === 1 &&
          series.map((s) => (
            <span
              key={s.id}
              aria-hidden
              className="pointer-events-none absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-paper"
              style={{ left: "50%", top: yAt(s.values[0] ?? 0), backgroundColor: s.color }}
            />
          ))}

        {hoverIdx !== null && hoverX !== null && (
          <ChartTooltip x={`${(hoverX / W) * 100}%`} y={24}>
            <p className="mb-1 font-mono text-[11px] text-white/50">{formatDate(dates[hoverIdx])}</p>
            {series.map((s) => (
              <TooltipRow
                key={s.id}
                color={s.color}
                label={s.label}
                value={`${s.values[hoverIdx]}${valueSuffix}`}
              />
            ))}
          </ChartTooltip>
        )}
      </div>
      </div>

      <div className={`mt-2 flex ${labelIdxs.length === 1 ? "justify-center" : "justify-between"} font-mono text-[11px] text-text-faint`} style={{ marginLeft: 38 }}>
        {labelIdxs.map((idx, i) => (
          <span key={i}>{formatDate(dates[idx])}</span>
        ))}
      </div>
    </div>
  );
}

export function ChartLegend({ items }: { items: { color: string; label: string }[] }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
      {items.map((item) => (
        <div key={item.label} className="flex items-center gap-1.5 text-xs text-text-muted">
          <span className="h-0.5 w-3 rounded-full" style={{ backgroundColor: item.color }} />
          {item.label}
        </div>
      ))}
    </div>
  );
}

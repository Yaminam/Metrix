"use client";

import { useRef, useState } from "react";
import { ChartTooltip, TooltipRow } from "./chart-tooltip";

type Band = { id: string; label: string; color: string; values: number[] };

function formatDate(iso: string) {
  const d = new Date(iso + "T00:00:00Z");
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

const Y_TICKS = [0, 50, 100];

export function StackedAreaChart({
  dates,
  bands,
  height = 220,
}: {
  dates: string[];
  bands: Band[];
  height?: number;
}) {
  const W = 1000;
  const n = dates.length;
  const svgRef = useRef<SVGSVGElement>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  function xAt(i: number) {
    return n <= 1 ? 0 : (i / (n - 1)) * W;
  }
  function yAt(v: number) {
    return height - (v / 100) * height;
  }

  const gapPct = 0.6;

  const cumulative: number[][] = dates.map((_, i) => {
    let running = 0;
    return bands.map((b) => {
      running += b.values[i];
      return running;
    });
  });

  function areaPath(bandIdx: number) {
    const top = (i: number) => Math.max(0, cumulative[i][bandIdx] - (bandIdx < bands.length - 1 ? gapPct : 0));
    const bottom = (i: number) => (bandIdx === 0 ? 0 : cumulative[i][bandIdx - 1] + gapPct / 2);
    const topPoints = Array.from({ length: n }, (_, i) => `${i === 0 ? "M" : "L"} ${xAt(i).toFixed(2)} ${yAt(top(i)).toFixed(2)}`);
    const bottomPoints = Array.from({ length: n }, (_, i) => `L ${xAt(n - 1 - i).toFixed(2)} ${yAt(bottom(n - 1 - i)).toFixed(2)}`);
    return [...topPoints, ...bottomPoints, "Z"].join(" ");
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
  const labelIdxs = [0, Math.round((n - 1) * 0.25), Math.round((n - 1) * 0.5), Math.round((n - 1) * 0.75), n - 1];

  return (
    <div>
      <div className="flex gap-2">
        <div className="relative shrink-0" style={{ height, width: 26 }}>
          {Y_TICKS.slice()
            .reverse()
            .map((t) => (
              <span
                key={t}
                className="absolute right-0 -translate-y-1/2 font-mono text-[11px] text-text-faint"
                style={{ top: `${(yAt(t) / height) * 100}%` }}
              >
                {t}%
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
            {Y_TICKS.map((t) => (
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

            {bands.map((b, bi) => (
              <path key={b.id} d={areaPath(bi)} fill={b.color} opacity={0.8} />
            ))}

            {hoverX !== null && (
              <line
                x1={hoverX}
                x2={hoverX}
                y1={0}
                y2={height}
                stroke="rgba(255,255,255,0.5)"
                strokeWidth={1}
                vectorEffect="non-scaling-stroke"
              />
            )}

            <rect x={0} y={0} width={W} height={height} fill="transparent" onPointerMove={handleMove} />
          </svg>

          {hoverIdx !== null && hoverX !== null && (
            <ChartTooltip x={`${(hoverX / W) * 100}%`} y={24}>
              <p className="mb-1 font-mono text-[11px] text-white/50">{formatDate(dates[hoverIdx])}</p>
              {bands.map((b) => (
                <TooltipRow key={b.id} color={b.color} label={b.label} value={`${b.values[hoverIdx]}%`} />
              ))}
            </ChartTooltip>
          )}
        </div>
      </div>

      <div className="mt-2 flex justify-between font-mono text-[11px] text-text-faint" style={{ marginLeft: 34 }}>
        {labelIdxs.map((idx, i) => (
          <span key={i}>{formatDate(dates[idx])}</span>
        ))}
      </div>
    </div>
  );
}

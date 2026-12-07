"use client";

import { useState } from "react";

type Row = { id: string; label: string; value: number; color: string };

export function HorizontalBars({ rows, maxValue }: { rows: Row[]; maxValue?: number }) {
  const max = maxValue ?? Math.max(...rows.map((r) => r.value), 1);
  const [hoverId, setHoverId] = useState<string | null>(null);

  return (
    <div className="space-y-3">
      {rows.map((row) => {
        const pct = Math.max(2, (row.value / max) * 100);
        const hovered = hoverId === row.id;
        return (
          <div
            key={row.id}
            className="cursor-default"
            onPointerEnter={() => setHoverId(row.id)}
            onPointerLeave={() => setHoverId(null)}
          >
            <div className="mb-1 flex items-baseline justify-between text-sm">
              <span className="text-text">{row.label}</span>
              <span className="font-mono font-semibold text-text">{row.value}%</span>
            </div>
            <div className="h-3 w-full overflow-hidden rounded-full bg-canvas">
              <div
                className="h-full rounded-full transition-[width] duration-200"
                style={{
                  width: `${pct}%`,
                  backgroundColor: row.color,
                  opacity: hovered ? 1 : 0.9,
                }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

import type { SnapshotData } from "@/lib/reports/snapshot";

const section = "rounded-[16px] border border-line bg-paper p-5 break-inside-avoid";
const h = "flex items-center gap-2 font-display text-[15px] font-bold tracking-[-0.015em] text-text before:size-2 before:shrink-0 before:bg-signal before:content-['']";
const figure = "mt-3 font-display text-[40px] font-extrabold leading-none tracking-[-0.04em] tabular-nums";

function Delta({ value, unit = " pts", invert = false, onInk = false }: { value: number | null; unit?: string; invert?: boolean; onInk?: boolean }) {
  if (value === null || value === 0) return <span className={onInk ? "text-[#C9CED5]" : "text-text-muted"}>no change</span>;
  const good = invert ? value < 0 : value > 0;
  const tone = onInk ? (good ? "text-[#7FD49A]" : "text-[#F2A0AD]") : good ? "text-chart-positive" : "text-chart-negative";
  return (
    <span className={`font-semibold ${tone}`}>
      {value > 0 ? "+" : ""}
      {value}
      {unit}
    </span>
  );
}

export function SnapshotReportView({ data }: { data: SnapshotData }) {
  const posDelta =
    data.avgPosition.current !== null && data.avgPosition.previous !== null ? Math.round((data.avgPosition.current - data.avgPosition.previous) * 10) / 10 : null;

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="break-inside-avoid rounded-[16px] bg-[#171A1F] p-5 text-white">
          <p className="text-[13px] font-semibold text-[#A4ABB5]">Visibility</p>
          <p className={`${figure} text-white`}>{data.visibility.current === null ? "-" : `${data.visibility.current}%`}</p>
          {data.visibility.current !== null && (
            <span aria-hidden className="mt-4 block h-1 overflow-hidden rounded-full bg-white/15">
              <span className="block h-full rounded-full bg-signal" style={{ width: `${Math.min(100, data.visibility.current)}%` }} />
            </span>
          )}
          <p className="mt-3 text-sm text-[#C9CED5]">
            of answers mention {data.brand} · <Delta value={data.visibility.delta} onInk /> vs previous month
          </p>
        </div>
        <div className={section}>
          <p className="text-[13px] font-semibold text-text-faint">Average position</p>
          <p className={`${figure} text-text`}>{data.avgPosition.current === null ? "-" : `#${data.avgPosition.current}`}</p>
          <p className="mt-1 text-sm text-text-muted">
            when mentioned · <Delta value={posDelta} unit="" invert />
          </p>
        </div>
        <div className={section}>
          <p className="text-[13px] font-semibold text-text-faint">Answers analysed</p>
          <p className={`${figure} text-text`}>{data.answers.current}</p>
          <p className="mt-1 text-sm text-text-muted">{data.answers.previous} the month before</p>
        </div>
      </div>

      <div className={section}>
        <p className={h}>Actions shipped and their measured effect</p>
        {data.actions.shipped.length === 0 ? (
          <p className="mt-2 text-sm text-text-muted">No actions were marked shipped by the end of this month.</p>
        ) : (
          <>
            <p className="mt-1 text-sm text-text-muted">
              {data.actions.improved} of {data.actions.shipped.length} shipped action{data.actions.shipped.length === 1 ? "" : "s"} show a measured improvement on
              their prompts.
            </p>
            <ul className="mt-3 divide-y divide-line">
              {data.actions.shipped.map((a, i) => (
                <li key={i} className="flex flex-wrap items-baseline justify-between gap-3 py-2 text-sm">
                  <span className="text-text">{a.title}</span>
                  {a.delta ? (
                    <span className="text-text-muted">
                      {a.delta.before}% → {a.delta.after}% after {a.delta.afterDays} days (<Delta value={a.delta.delta} />)
                    </span>
                  ) : (
                    <span className="text-text-muted">Measuring</span>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className={section}>
          <p className={h}>Share of voice</p>
          {data.shareOfVoice.length === 0 ? (
            <p className="mt-2 text-sm text-text-muted">No brands were mentioned this month.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {data.shareOfVoice.map((s) => (
                <li key={s.name} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 text-sm">
                  <span className="flex items-center gap-2">
                    <span className="h-2 overflow-hidden rounded-full bg-canvas" style={{ width: "40%" }}>
                      <span className={`block h-full rounded-full ${s.isBrand ? "bg-signal" : "bg-text-faint/50"}`} style={{ width: `${Math.min(100, s.pct)}%` }} />
                    </span>
                    <span className={s.isBrand ? "font-semibold text-text" : "text-text-muted"}>{s.name}</span>
                  </span>
                  <span className="tabular-nums text-text-muted">{s.pct}%</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className={section}>
          <p className={h}>Sources AI assistants cited</p>
          {data.sources.top.length === 0 ? (
            <p className="mt-2 text-sm text-text-muted">No sources were cited this month.</p>
          ) : (
            <ol className="mt-3 space-y-1 text-sm">
              {data.sources.top.map((s, i) => (
                <li key={s.domain} className="flex justify-between gap-3">
                  <span className="text-text">
                    <span className="mr-2 text-text-faint tabular-nums">{i + 1}</span>
                    {s.domain}
                  </span>
                  <span className="text-text-muted tabular-nums">{s.count}</span>
                </li>
              ))}
            </ol>
          )}
          {(data.sources.gained.length > 0 || data.sources.lost.length > 0) && (
            <div className="mt-3 space-y-1 border-t border-line pt-3 text-sm text-text-muted">
              {data.sources.gained.length > 0 && <p>New this month: {data.sources.gained.join(", ")}</p>}
              {data.sources.lost.length > 0 && <p>No longer cited: {data.sources.lost.join(", ")}</p>}
            </div>
          )}
        </div>
      </div>

      {(data.prompts.won.length > 0 || data.prompts.lost.length > 0) && (
        <div className={section}>
          <p className={h}>Prompts that moved</p>
          <ul className="mt-3 space-y-1.5 text-sm">
            {data.prompts.won.map((p) => (
              <li key={`w-${p.text}`} className="text-text">
                <span className="text-chart-positive">▲</span> “{p.text}” <span className="tabular-nums text-text-muted">{p.before}% → {p.after}%</span>
              </li>
            ))}
            {data.prompts.lost.map((p) => (
              <li key={`l-${p.text}`} className="text-text">
                <span className="text-chart-negative">▼</span> “{p.text}” <span className="tabular-nums text-text-muted">{p.before}% → {p.after}%</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <p className="text-xs text-text-faint">
        Visibility is the share of AI answers that mention {data.brand}. Figures are frozen from the answers stored for {data.period.label}; previous-month
        figures cover the calendar month before. Action results compare each action&apos;s prompts before shipping and when re-checked afterwards.
      </p>
    </>
  );
}

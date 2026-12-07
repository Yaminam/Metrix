import Link from "next/link";
import { Eyebrow, panelClass } from "@/features/dashboard/components/metric-bits";
import { filterHref, periodLabel } from "@/lib/metrics/insight-filters";
import { MATRIX_MODES, MATRIX_MODE_LABEL, type MatrixCell, type MatrixMode, type TopicMatrix } from "@/lib/metrics/topic-matrix";

/** Cell tint: stronger with higher visibility. The number is always printed, so colour never carries the meaning alone. */
function tint(pct: number): React.CSSProperties {
  const strength = Math.round(8 + (Math.min(pct, 100) / 100) * 52);
  return { backgroundColor: `color-mix(in srgb, var(--color-chart-positive) ${strength}%, transparent)` };
}

function cellLabel(c: MatrixCell | null, row: string, col: string) {
  return c ? `${row}, ${col}: mentioned in ${c.mentioned} of ${c.total} answers (${c.pct}%)` : `${row}, ${col}: no answers yet`;
}

export function TopicMatrixView({
  matrix,
  mode,
  days,
  params,
}: {
  matrix: TopicMatrix;
  mode: MatrixMode;
  days: number | null;
  params: Record<string, string | undefined>;
}) {
  const onlyNoTopic = matrix.rows.length > 0 && matrix.rows.every((r) => r.topicId === null);

  return (
    <section className={`${panelClass} overflow-hidden`} aria-labelledby="topic-matrix-title">
      <div className="flex flex-wrap items-start justify-between gap-3 p-4 sm:p-6">
        <div className="min-w-0">
          <Eyebrow>Topics</Eyebrow>
          <h2 id="topic-matrix-title" className="mt-1 text-lg font-semibold text-text">
            Visibility by topic
          </h2>
          <p className="mt-1 text-sm text-text-muted">
            Share of answers that mention you, for each topic, {periodLabel(days).toLowerCase()}. Weakest topics come first.
          </p>
        </div>
        <nav aria-label="Matrix columns" className="flex rounded-xl border border-line bg-canvas p-1">
          {MATRIX_MODES.map((m) => (
            <Link
              key={m}
              href={filterHref(params, { matrix: m === "engine" ? undefined : m })}
              scroll={false}
              aria-current={m === mode ? "true" : undefined}
              className={`inline-flex min-h-10 items-center rounded-lg px-3 text-sm font-medium transition-colors ${
                m === mode ? "bg-paper text-text shadow-sm" : "text-text-muted hover:text-text"
              }`}
            >
              {MATRIX_MODE_LABEL[m]}
            </Link>
          ))}
        </nav>
      </div>

      {matrix.rows.length === 0 || matrix.columns.length === 0 ? (
        <p className="border-t border-line px-4 py-8 text-center text-sm text-text-muted sm:px-6">
          No answers to break down yet for this period and engine. Run a check, or widen the filters above.
        </p>
      ) : (
        <>
          {onlyNoTopic && (
            <p className="border-t border-line bg-canvas px-4 py-3 text-sm text-text-muted sm:px-6">
              Your prompts have no topics yet, so everything sits in one row. Add topics when you create prompts to see where you are weak.
            </p>
          )}
          <div className="overflow-x-auto border-t border-line">
            <table className="w-full min-w-[560px] border-separate border-spacing-0 text-sm">
              <thead>
                <tr className="text-left text-xs text-text-muted">
                  <th scope="col" className="sticky left-0 z-10 min-w-40 border-b border-line bg-paper px-4 py-3 font-medium">
                    Topic
                  </th>
                  {matrix.columns.map((c) => (
                    <th key={c.key || "untagged"} scope="col" className="border-b border-line px-2 py-3 text-center font-medium">
                      {c.label}
                    </th>
                  ))}
                  <th scope="col" className="border-b border-line px-4 py-3 text-right font-medium">
                    All
                  </th>
                </tr>
              </thead>
              <tbody>
                {matrix.rows.map((r) => (
                  <tr key={r.topicId ?? "none"}>
                    <th
                      scope="row"
                      className={`sticky left-0 z-10 max-w-56 border-b border-line bg-paper px-4 py-2.5 text-left font-medium ${
                        r.topicId === null ? "text-text-muted italic" : "text-text"
                      }`}
                    >
                      <span className="block truncate" title={r.name}>
                        {r.name}
                      </span>
                    </th>
                    {matrix.columns.map((c) => {
                      const cellData = r.cells[c.key] ?? null;
                      return (
                        <td key={c.key || "untagged"} className="border-b border-line p-1 text-center">
                          {cellData ? (
                            <div
                              className="mx-auto grid h-11 min-w-16 place-items-center rounded-lg px-2 tabular-nums"
                              style={tint(cellData.pct)}
                              title={cellLabel(cellData, r.name, c.label)}
                              aria-label={cellLabel(cellData, r.name, c.label)}
                            >
                              <span className="font-semibold text-text">{cellData.pct}%</span>
                              <span className="-mt-1 text-[10px] leading-none text-text-muted">
                                {cellData.mentioned}/{cellData.total}
                              </span>
                            </div>
                          ) : (
                            <span className="grid h-11 place-items-center text-text-faint" title={cellLabel(null, r.name, c.label)}>
                              <span aria-hidden="true">-</span>
                              <span className="sr-only">No answers yet</span>
                            </span>
                          )}
                        </td>
                      );
                    })}
                    <td className="border-b border-line px-4 py-2.5 text-right font-medium text-text tabular-nums">
                      {r.overall ? `${r.overall.pct}%` : "-"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="border-t border-line px-4 py-3 text-xs text-text-muted sm:px-6">
            Each cell is answers that mention you out of all answers for prompts in that topic. The small numbers show the counts. A dash
            means no answers for that combination.
          </p>
        </>
      )}
    </section>
  );
}

import Link from "next/link";
import { Bot, FileText, Globe2, Percent } from "lucide-react";
import { Card, EmptyState, SectionEyebrow, StatCard } from "@/components/ui/app-kit";
import { UploadPanel } from "@/features/ai-crawlers/components/upload-panel";
import { DeleteUploadButton } from "@/features/ai-crawlers/components/delete-upload-button";
import { CATEGORY_HELP, CATEGORY_LABEL, type BotCategory } from "@/lib/botlogs/bots";
import type { CrawlVsCite } from "@/lib/botlogs/crawl-vs-cite";
import { errorRate, fillDays, trendPercent, vendorFor, type BotSummary } from "@/lib/botlogs/summary";

export type UploadRow = {
  id: string;
  filename: string;
  format: string;
  lines_total: number;
  lines_matched: number;
  period_from: string | null;
  period_to: string | null;
  created_at: string;
};

const nf = new Intl.NumberFormat("en-IN");
const fmt = (n: number) => nf.format(n);
const shortDate = (iso: string | null) => (iso ? new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "");

// Categories are told apart by the label and the number, never by color alone.
const CATEGORY_SHADE: Record<BotCategory, string> = {
  training: "bg-text",
  search: "bg-text-muted",
  "user-action": "bg-text-faint",
  "other-ai": "bg-line",
};

function CategoryPill({ category }: { category: BotCategory }) {
  return (
    <span title={CATEGORY_HELP[category]} className="inline-flex items-center rounded-full border border-line px-2 py-0.5 text-[11.5px] text-text-muted">
      {CATEGORY_LABEL[category]}
    </span>
  );
}

function DayBars({ data }: { data: { day: string; hits: number }[] }) {
  if (data.length === 0) return null;
  const max = Math.max(1, ...data.map((d) => d.hits));
  const w = 640;
  const h = 120;
  const gap = data.length > 60 ? 0 : 2;
  const bw = Math.max(1, w / data.length - gap);
  return (
    <div>
      <svg viewBox={`0 0 ${w} ${h}`} className="h-32 w-full" role="img" aria-label={`AI crawler visits per day, ${data.length} days, highest ${fmt(max)} in a day`} preserveAspectRatio="none">
        {data.map((d, i) => {
          const bh = d.hits === 0 ? 1 : Math.max(2, (d.hits / max) * (h - 4));
          return (
            <rect key={d.day} x={i * (bw + gap)} y={h - bh} width={bw} height={bh} rx={1} fill="var(--color-text)" opacity={d.hits === 0 ? 0.15 : 0.9}>
              <title>{`${d.day}: ${fmt(d.hits)} visits`}</title>
            </rect>
          );
        })}
      </svg>
      <div className="mt-1 flex justify-between text-[11.5px] text-text-faint tabular-nums">
        <span>{shortDate(data[0].day)}</span>
        <span>{shortDate(data[data.length - 1].day)}</span>
      </div>
    </div>
  );
}

function StatusMix({ s2, s3, s4, s5 }: { s2: number; s3: number; s4: number; s5: number }) {
  const parts = [
    { label: "2xx", n: s2 },
    { label: "3xx", n: s3 },
    { label: "4xx", n: s4 },
    { label: "5xx", n: s5 },
  ].filter((p) => p.n > 0);
  return (
    <span className="text-[12px] whitespace-nowrap text-text-muted tabular-nums">
      {parts.map((p, i) => (
        <span key={p.label} className={p.label === "4xx" || p.label === "5xx" ? "font-medium text-red" : ""}>
          {i > 0 ? " · " : ""}
          {p.label} {fmt(p.n)}
        </span>
      ))}
    </span>
  );
}

const DAY_OPTIONS = [7, 30, 90];

export function CrawlersView({
  orgId,
  projectId,
  summary,
  uploads,
  crossCheck,
  days,
}: {
  orgId: string;
  projectId: string;
  summary: BotSummary | null;
  uploads: UploadRow[];
  crossCheck: CrawlVsCite | null;
  days: number;
}) {
  const base = `/orgs/${orgId}/projects/${projectId}`;
  const total = summary?.totals.hits ?? 0;
  const err = summary ? errorRate(summary.totals.errorHits, summary.totals.hits) : 0;

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight text-text">AI crawlers</h1>
          <p className="mt-1 max-w-2xl text-[14px] text-text-muted">
            Which AI crawlers fetched your pages, and whether they got a good response. Built from a server log you upload. Crawlers are identified by their user-agent name only, so treat every count as unverified: a scraper can copy any name, and we do not check the source address.
          </p>
        </div>
        {summary && (
          <nav aria-label="Period" className="flex gap-1 rounded-lg border border-line bg-paper p-1">
            {DAY_OPTIONS.map((d) => (
              <Link
                key={d}
                href={`${base}/ai-crawlers?days=${d}`}
                aria-current={d === days ? "page" : undefined}
                className={`inline-flex h-9 min-w-11 items-center justify-center rounded-md px-3 text-[13px] ${d === days ? "bg-text text-paper" : "text-text-muted hover:text-text"}`}
              >
                {d}d
              </Link>
            ))}
          </nav>
        )}
      </div>

      <UploadPanel orgId={orgId} projectId={projectId} hasData={Boolean(summary)} />

      {!summary && (
        <EmptyState
          title="No AI crawler data yet"
          description="Upload an access log above to see which AI crawlers visit your site, which pages they read and where they hit errors."
        />
      )}

      {summary && (
        <>
          <p className="text-[12.5px] text-text-faint">
            Showing {shortDate(summary.periodFrom)} to {shortDate(summary.periodTo)}, ending on the newest day in your uploads.
          </p>

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="AI bot visits" value={fmt(total)} icon={Bot} />
            <StatCard label="Crawlers seen" value={fmt(summary.totals.bots)} icon={Globe2} />
            <StatCard label="Pages crawled" value={fmt(summary.totals.paths)} icon={FileText} />
            <StatCard label="Error rate" value={`${err}%`} icon={Percent} deltaCaption="4xx and 5xx responses" />
          </div>

          <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <Card className="p-5">
              <SectionEyebrow>Visits per day</SectionEyebrow>
              <div className="mt-3">
                <DayBars data={fillDays(summary.byDay, summary.periodFrom, summary.periodTo)} />
              </div>
            </Card>
            <Card className="p-5">
              <SectionEyebrow>By type of crawler</SectionEyebrow>
              <div className="mt-3 flex h-3 overflow-hidden rounded-full bg-canvas" aria-hidden>
                {summary.byCategory.map((c) => (
                  <div key={c.category} className={CATEGORY_SHADE[c.category]} style={{ width: `${total ? (c.hits / total) * 100 : 0}%` }} />
                ))}
              </div>
              <ul className="mt-3 space-y-2">
                {summary.byCategory.map((c) => (
                  <li key={c.category} className="flex items-start justify-between gap-3 text-[13px]">
                    <span className="min-w-0">
                      <span className="flex items-center gap-2 text-text">
                        <span className={`inline-block h-2.5 w-2.5 shrink-0 rounded-sm ${CATEGORY_SHADE[c.category]}`} aria-hidden />
                        {CATEGORY_LABEL[c.category]}
                      </span>
                      <span className="block text-[12px] text-text-faint">{CATEGORY_HELP[c.category]}</span>
                    </span>
                    <span className="shrink-0 text-text-muted tabular-nums">
                      {fmt(c.hits)} ({total ? Math.round((c.hits / total) * 100) : 0}%)
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          </div>

          <Card className="overflow-hidden">
            <div className="border-b border-line px-5 py-4">
              <SectionEyebrow>Crawlers</SectionEyebrow>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-[13px]">
                <thead className="text-[11.5px] tracking-wide text-text-faint uppercase">
                  <tr>
                    <th className="px-5 py-2.5 font-medium">Crawler</th>
                    <th className="px-3 py-2.5 font-medium">Type</th>
                    <th className="px-3 py-2.5 text-right font-medium">Visits</th>
                    <th className="px-3 py-2.5 text-right font-medium">Trend</th>
                    <th className="px-3 py-2.5 text-right font-medium">Errors</th>
                    <th className="px-5 py-2.5 text-right font-medium">Last seen</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {summary.byBot.map((b) => {
                    const trend = trendPercent(b.hits, b.prev_hits);
                    return (
                      <tr key={b.bot}>
                        <td className="px-5 py-3">
                          <span className="font-medium text-text">{b.bot}</span>
                          <span className="block text-[12px] text-text-faint">{vendorFor(b.bot)}</span>
                        </td>
                        <td className="px-3 py-3">
                          <CategoryPill category={b.category} />
                        </td>
                        <td className="px-3 py-3 text-right text-text tabular-nums">{fmt(b.hits)}</td>
                        <td className="px-3 py-3 text-right text-text-muted tabular-nums">{trend === null ? "n/a" : `${trend > 0 ? "+" : ""}${trend}%`}</td>
                        <td className="px-3 py-3 text-right text-text-muted tabular-nums">{errorRate(b.error_hits, b.hits)}%</td>
                        <td className="px-5 py-3 text-right whitespace-nowrap text-text-muted tabular-nums">{shortDate(b.last_day)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>

          <Card className="overflow-hidden">
            <div className="border-b border-line px-5 py-4">
              <SectionEyebrow>Most crawled pages</SectionEyebrow>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-left text-[13px]">
                <thead className="text-[11.5px] tracking-wide text-text-faint uppercase">
                  <tr>
                    <th className="px-5 py-2.5 font-medium">Page</th>
                    <th className="px-3 py-2.5 text-right font-medium">Visits</th>
                    <th className="px-3 py-2.5 text-right font-medium">Crawlers</th>
                    <th className="px-5 py-2.5 font-medium">Responses</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {summary.topPaths.slice(0, 25).map((p) => (
                    <tr key={p.path}>
                      <td className="max-w-[320px] px-5 py-3 break-all text-text">{p.path}</td>
                      <td className="px-3 py-3 text-right text-text tabular-nums">{fmt(p.hits)}</td>
                      <td className="px-3 py-3 text-right text-text-muted tabular-nums">{p.bots}</td>
                      <td className="px-5 py-3">
                        <StatusMix s2={p.s2} s3={p.s3} s4={p.s4} s5={p.s5} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {summary.otherHits > 0 && (
              <p className="border-t border-line px-5 py-3 text-[12.5px] text-text-muted">
                Other pages: {fmt(summary.otherHits)} visits. These come from pages beyond the most crawled ones in your logs, grouped together to keep the data small.
              </p>
            )}
          </Card>

          {summary.erroringPaths.length > 0 && (
            <Card className="p-5">
              <SectionEyebrow>Crawled but erroring</SectionEyebrow>
              <p className="mt-2 text-[13px] text-text-muted">Pages where at least 30% of crawler visits got a 4xx or 5xx response. A crawler that gets an error usually cannot use the page.</p>
              <ul className="mt-3 divide-y divide-line">
                {summary.erroringPaths.map((p) => (
                  <li key={p.path} className="flex items-start justify-between gap-3 py-2.5 text-[13px]">
                    <span className="min-w-0 break-all text-text">{p.path}</span>
                    <span className="shrink-0 text-red tabular-nums">
                      {fmt(p.error_hits)} of {fmt(p.hits)} errored
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {crossCheck && (
            <Card className="p-5">
              <SectionEyebrow>Crawled vs cited</SectionEyebrow>
              <p className="mt-2 text-[13px] text-text-muted">
                Your pages that AI crawlers read, next to your pages that AI answers actually cited in the last 90 days. A page can be cited from a crawl that happened before your log starts, so &quot;cited but not crawled&quot; is a hint, not proof.
              </p>
              <div className="mt-4 grid gap-5 md:grid-cols-3">
                <PathList title="Crawled, never cited" note="Read by AI bots but not used in an answer yet." rows={crossCheck.crawledNotCited.map((r) => ({ path: r.path, value: `${fmt(r.hits)} visits` }))} />
                <PathList title="Cited, not in this log" note="Cited in answers with no crawler visit in your log." rows={crossCheck.citedNotCrawled.map((r) => ({ path: r.path, value: `${fmt(r.citations)} citations` }))} />
                <PathList title="Crawled and cited" note="Working as intended." rows={crossCheck.both.map((r) => ({ path: r.path, value: `${fmt(r.hits)} visits, ${fmt(r.citations)} cited` }))} />
              </div>
            </Card>
          )}

          <Card className="p-5">
            <SectionEyebrow>Are crawlers allowed in?</SectionEyebrow>
            <p className="mt-2 text-[13px] text-text-muted">
              A crawler in this log reached your server, but your robots.txt can still tell it not to read pages. Check which AI crawlers your robots.txt allows on the{" "}
              <Link href={`${base}/readiness`} className="font-medium text-text underline underline-offset-4">
                AI readiness page
              </Link>
              .
            </p>
          </Card>
        </>
      )}

      {uploads.length > 0 && (
        <Card className="overflow-hidden">
          <div className="border-b border-line px-5 py-4">
            <SectionEyebrow>Uploads</SectionEyebrow>
          </div>
          <ul className="divide-y divide-line">
            {uploads.map((u) => (
              <li key={u.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-[13px]">
                <div className="min-w-0">
                  <p className="truncate font-medium text-text">{u.filename}</p>
                  <p className="text-[12px] text-text-faint">
                    {u.period_from && u.period_to ? `${shortDate(u.period_from)} to ${shortDate(u.period_to)}` : "Period unknown"} · {fmt(u.lines_matched)} AI crawler visits in {fmt(u.lines_total)} lines · {u.format}
                  </p>
                </div>
                <DeleteUploadButton orgId={orgId} projectId={projectId} uploadId={u.id} filename={u.filename} />
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

function PathList({ title, note, rows }: { title: string; note: string; rows: { path: string; value: string }[] }) {
  return (
    <div className="min-w-0">
      <h3 className="text-[13px] font-semibold text-text">{title}</h3>
      <p className="text-[12px] text-text-faint">{note}</p>
      {rows.length === 0 ? (
        <p className="mt-3 text-[12.5px] text-text-muted">None.</p>
      ) : (
        <ul className="mt-2 divide-y divide-line">
          {rows.map((r) => (
            <li key={r.path} className="py-2 text-[12.5px]">
              <span className="block break-all text-text">{r.path}</span>
              <span className="text-text-faint tabular-nums">{r.value}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

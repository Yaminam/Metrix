"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ExternalLink, Search } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { EmptyState } from "@/components/ui/app-kit";
import { FormattedResponse } from "@/components/answer/formatted-response";
import { Eyebrow, SelectMenu, panelClass } from "@/features/dashboard/components/metric-bits";
import { BrandFavicon, EngineBadge, InsightFilters, NoRunsYet, PageHeader, Pager, TypeBadge } from "@/features/dashboard/components/insight-bits";
import { filterHref } from "@/lib/metrics/insight-filters";
import { normaliseSearchQueries, type ChatDetail, type ChatRow, type ChatStats } from "@/lib/metrics/chats";

function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

const SENTIMENT_TONE = { positive: "text-chart-positive", neutral: "text-text-muted", negative: "text-chart-negative" } as const;

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className={`${panelClass} p-4`}>
      <p className="text-xs text-text-muted">{label}</p>
      <p className="font-display mt-1 text-2xl font-semibold tracking-tight text-text tabular-nums">{value}</p>
    </div>
  );
}

function AnswerDrawer({
  detail,
  closeHref,
  brandNames,
  competitorNames,
}: {
  detail: ChatDetail;
  closeHref: string;
  brandNames: string[];
  competitorNames: string[];
}) {
  const router = useRouter();
  const queries = normaliseSearchQueries(detail.search_queries);
  return (
    <Sheet open onOpenChange={(open) => !open && router.push(closeHref, { scroll: false })}>
      <SheetContent side="right" className="w-full overflow-y-auto p-5 data-[side=right]:sm:max-w-2xl">
        <SheetHeader className="p-0 pr-10">
          <SheetTitle className="text-base leading-snug text-text">{detail.prompt_text}</SheetTitle>
          <SheetDescription className="flex flex-wrap items-center gap-2 text-text-muted">
            <EngineBadge engineId={detail.engine_id} />
            <span suppressHydrationWarning>{formatDateTime(detail.run_at)}</span>
            {detail.model && <span className="text-xs">{detail.model}</span>}
          </SheetDescription>
        </SheetHeader>

        <section>
          <Eyebrow>Answer</Eyebrow>
          <div className="mt-3 rounded-xl border border-line bg-canvas p-4">
            {detail.text ? <FormattedResponse text={detail.text} brandNames={brandNames} competitorNames={competitorNames} /> : <p className="text-sm text-text-muted">No answer text was saved.</p>}
          </div>
        </section>

        <section>
          <Eyebrow>Brands found</Eyebrow>
          {detail.brands.length === 0 ? (
            <p className="mt-2 text-sm text-text-muted">No brands were named in this answer.</p>
          ) : (
            <ul className="mt-2 divide-y divide-line">
              {detail.brands.map((b) => (
                <li key={b.name} className="flex items-center gap-3 py-2.5">
                  <BrandFavicon name={b.name} domain={b.domain} size={28} />
                  <div className="min-w-0 flex-1">
                    <p className={`truncate text-sm text-text ${b.kind === "own" ? "font-semibold" : "font-medium"}`}>{b.name}</p>
                    {b.snippet && <p className="truncate text-xs text-text-muted">{b.snippet}</p>}
                  </div>
                  <span className="text-xs text-text-muted tabular-nums">{b.position ? `#${b.position}` : ""}</span>
                  {b.sentiment && <span className={`text-xs font-medium capitalize ${SENTIMENT_TONE[b.sentiment]}`}>{b.sentiment}</span>}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <Eyebrow>Sources ({detail.sources.length})</Eyebrow>
          {detail.sources.length === 0 ? (
            <p className="mt-2 text-sm text-text-muted">This answer did not list any sources.</p>
          ) : (
            <ul className="mt-2 divide-y divide-line">
              {detail.sources.map((s, i) => (
                <li key={`${s.url}-${i}`} className="flex items-center gap-3 py-2.5">
                  <BrandFavicon name={s.domain} domain={s.domain} size={24} />
                  <a href={s.url} target="_blank" rel="noopener noreferrer" className="group min-w-0 flex-1">
                    <span className="flex items-center gap-1.5 text-sm font-medium text-text">
                      <span className="truncate underline-offset-4 group-hover:underline">{s.title || s.domain}</span>
                      <ExternalLink className="h-3.5 w-3.5 shrink-0 text-text-faint" />
                    </span>
                    <span className="block truncate text-xs text-text-muted">{s.domain}</span>
                  </a>
                  {s.domain_type && <TypeBadge type={s.domain_type} />}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <Eyebrow>Background searches</Eyebrow>
          {queries.length === 0 ? (
            <p className="mt-2 text-sm text-text-muted">{detail.web_search ? "No searches were recorded." : "This answer was written without searching the web."}</p>
          ) : (
            <ul className="mt-2 space-y-1.5">
              {queries.map((q, i) => (
                <li key={`${q}-${i}`} className="flex items-start gap-2 text-sm text-text">
                  <Search className="mt-0.5 h-3.5 w-3.5 shrink-0 text-text-faint" />
                  {q}
                </li>
              ))}
            </ul>
          )}
        </section>
      </SheetContent>
    </Sheet>
  );
}

export function ChatsView({
  orgId,
  projectId,
  days,
  engine,
  params,
  prompts,
  promptId,
  mentioned,
  stats,
  rows,
  totalCount,
  page,
  totalPages,
  detail,
  brandNames,
  competitorNames,
}: {
  orgId: string;
  projectId: string;
  days: number | null;
  engine: string | null;
  params: Record<string, string | undefined>;
  prompts: { id: string; text: string }[];
  promptId: string | null;
  mentioned: boolean | null;
  stats: ChatStats;
  rows: ChatRow[];
  totalCount: number;
  page: number;
  totalPages: number;
  detail: ChatDetail | null;
  brandNames: string[];
  competitorNames: string[];
}) {
  const router = useRouter();
  const base = `/orgs/${orgId}/projects/${projectId}`;
  const filtersActive = engine !== null || promptId !== null || mentioned !== null || days !== 30;
  const closeHref = filterHref(params, { chat: undefined });
  const mentionedValue = mentioned === null ? "all" : mentioned ? "yes" : "no";

  return (
    <div className="space-y-5">
      <PageHeader title="Chats" subtitle="Every answer AI engines gave to your prompts, with the sources and brands behind it.">
        <InsightFilters
          days={days}
          engine={engine}
          params={params}
          extra={
            <>
              <SelectMenu
                label={mentioned === null ? "Any mention" : mentioned ? "Mentions you" : "Does not mention you"}
                value={mentionedValue}
                options={[
                  { value: "all", label: "Any mention", href: filterHref(params, { mentioned: undefined, page: undefined, chat: undefined }) },
                  { value: "yes", label: "Mentions you", href: filterHref(params, { mentioned: "yes", page: undefined, chat: undefined }) },
                  { value: "no", label: "Does not mention you", href: filterHref(params, { mentioned: "no", page: undefined, chat: undefined }) },
                ]}
              />
              {prompts.length > 0 && (
                <select
                  aria-label="Filter by prompt"
                  value={promptId ?? "all"}
                  onChange={(e) => router.push(filterHref(params, { prompt: e.target.value, page: undefined, chat: undefined }), { scroll: false })}
                  className="h-9 max-w-56 truncate rounded-xl border border-line bg-paper px-3 text-[13px] font-medium text-text"
                >
                  <option value="all">All prompts</option>
                  {prompts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.text.length > 70 ? `${p.text.slice(0, 70)}...` : p.text}
                    </option>
                  ))}
                </select>
              )}
            </>
          }
        />
      </PageHeader>

      {stats.totalAnswers === 0 && !filtersActive ? (
        <NoRunsYet
          base={base}
          title="Run a check to see the answers AI gives"
          description="Each answer to your prompts is saved here with its sources, the searches behind it and the brands it names."
        />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Total answers" value={String(stats.totalAnswers)} />
            <Stat label="Mention your brand" value={String(stats.answersMentioned)} />
            <Stat label="Used web search" value={`${stats.webSearchPct}%`} />
            <Stat label="Avg. sources per answer" value={String(stats.avgSources)} />
          </div>

          <div className={`${panelClass} p-4 sm:p-6`}>
            {rows.length === 0 ? (
              <EmptyState title="No answers match these filters" description="Try a longer period or clear a filter.">
                <Link href="?" className="text-sm font-medium text-text underline underline-offset-4">
                  Clear filters
                </Link>
              </EmptyState>
            ) : (
              <>
                <div className="flex items-baseline justify-between">
                  <Eyebrow>Answers</Eyebrow>
                  <span className="text-xs text-text-muted tabular-nums">{totalCount} total</span>
                </div>
                <ul className="mt-2 divide-y divide-line">
                  {rows.map((r) => (
                    <li key={r.checkId}>
                      <Link
                        href={filterHref(params, { chat: r.checkId })}
                        scroll={false}
                        className="-mx-2 flex flex-col gap-2 rounded-lg px-2 py-3.5 transition-colors hover:bg-canvas sm:flex-row sm:items-center sm:gap-4"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-text">{r.promptText}</p>
                          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-text-muted">
                            <EngineBadge engineId={r.engineId} />
                            <span className={r.mentioned ? "font-medium text-chart-positive" : ""}>
                              {r.mentioned ? (r.position ? `Mentioned, position ${r.position}` : "Mentioned") : "Not mentioned"}
                            </span>
                            <span>
                              {r.sourceCount} {r.sourceCount === 1 ? "source" : "sources"}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center justify-between gap-4 sm:justify-end">
                          <div className="flex -space-x-1.5" aria-label="Brands in this answer">
                            {r.brands.slice(0, 5).map((b) => (
                              <span key={b.name} title={b.name} className="rounded-md ring-2 ring-paper">
                                <BrandFavicon name={b.name} domain={b.domain} size={24} />
                              </span>
                            ))}
                            {r.brands.length > 5 && (
                              <span className="grid h-6 min-w-6 place-items-center rounded-md border border-line bg-canvas px-1 text-[10px] font-medium text-text-muted ring-2 ring-paper">
                                +{r.brands.length - 5}
                              </span>
                            )}
                          </div>
                          <span suppressHydrationWarning className="w-28 shrink-0 text-right text-xs text-text-faint tabular-nums">
                            {formatDateTime(r.runAt)}
                          </span>
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
                <Pager page={page} totalPages={totalPages} hrefFor={(p) => filterHref(params, { page: p === 1 ? undefined : String(p), chat: undefined })} />
              </>
            )}
          </div>
        </>
      )}

      {detail && <AnswerDrawer key={detail.check_id} detail={detail} closeHref={closeHref} brandNames={brandNames} competitorNames={competitorNames} />}
    </div>
  );
}

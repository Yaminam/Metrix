import { BookOpen, Database, ExternalLink, RefreshCw } from "lucide-react";
import { panelClass, secondaryButtonClass } from "@/features/dashboard/components/metric-bits";
import type { EntityFacts } from "@/server/entity/facts";

function when(iso: string): string {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? new Date(t).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "";
}

function Row({
  icon: Icon,
  label,
  found,
  title,
  url,
  note,
  checked,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  found: boolean;
  title: string | null;
  url: string | null;
  note: string | null;
  checked: string | null;
}) {
  return (
    <li className="flex items-start gap-3 px-4 py-3.5 sm:px-5">
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-text-faint" />
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-semibold text-text">{label}</p>
        {checked === null ? (
          <p className="mt-0.5 text-[13px] text-text-muted">Not checked yet.</p>
        ) : found && title ? (
          <p className="mt-0.5 text-[13px] text-text-muted">
            {url ? (
              <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-text underline underline-offset-4">
                {title}
                <ExternalLink className="h-3 w-3" />
              </a>
            ) : (
              <span className="font-medium text-text">{title}</span>
            )}
            {note ? <span> · {note}</span> : null}
          </p>
        ) : (
          <p className="mt-0.5 text-[13px] text-text-muted">No entry found under this name.</p>
        )}
        {checked ? <p className="mt-0.5 text-[11px] text-text-faint">Checked {when(checked)}</p> : null}
      </div>
    </li>
  );
}

/**
 * Public-knowledge facts about the brand. Wording is deliberately cautious: a match is a
 * candidate to verify, and nothing here claims an entry changes how assistants rank a brand.
 */
export function EntityFactsCard({ brandName, facts, refresh }: { brandName: string; facts: EntityFacts; refresh: () => Promise<void> }) {
  const wp = facts.wikipedia?.fact;
  const wd = facts.wikidata?.fact;
  const wpNote = wp?.exists
    ? [wp.match === "exact" ? "title matches your brand" : "closest result, check it is your brand", wp.disambiguation ? "this is a disambiguation page" : null, wp.description]
        .filter(Boolean)
        .join(" · ")
    : null;
  const wdNote = wd?.exists ? [wd.match === "exact" ? "label matches your brand" : "closest result, check it is your brand", wd.description].filter(Boolean).join(" · ") : null;

  return (
    <div className={`${panelClass} overflow-hidden`}>
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-4 py-3.5 sm:px-5">
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold text-text">Public entity facts</h2>
          <p className="mt-0.5 max-w-xl text-[13px] text-text-muted">
            AI assistants often draw on public reference sources when they describe a company. This shows whether {brandName} appears in two of them. It is
            information, not a guarantee: an entry does not promise a better answer, and a missing one is not a penalty.
          </p>
        </div>
        <form action={refresh}>
          <button type="submit" className={secondaryButtonClass}>
            <RefreshCw className="h-3.5 w-3.5" />
            {facts.wikipedia || facts.wikidata ? "Check again" : "Check now"}
          </button>
        </form>
      </div>
      <ul className="divide-y divide-line">
        <Row
          icon={BookOpen}
          label="Wikipedia"
          found={Boolean(wp?.exists)}
          title={wp?.title ?? null}
          url={wp?.url ?? null}
          note={wpNote}
          checked={facts.wikipedia?.fetchedAt ?? null}
        />
        <Row
          icon={Database}
          label="Wikidata"
          found={Boolean(wd?.exists)}
          title={wd?.label ? `${wd.label} (${wd.id})` : (wd?.id ?? null)}
          url={wd?.url ?? null}
          note={wdNote}
          checked={facts.wikidata?.fetchedAt ?? null}
        />
      </ul>
    </div>
  );
}

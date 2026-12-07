"use client";

import { useState } from "react";
import Link from "next/link";
import { Link2, Unlink, X } from "lucide-react";
import { Panel, PlanPill, StatusPill } from "@/features/staff/components/ui";
import type { IndustryRequest, LinkedProject, NicheOption } from "@/server/brand-index/data";
import { ErrorNote, useAction } from "./[nicheId]/niche-editor";
import { linkProject, resolveRequest } from "./actions";

// Staff linking: which niche a customer's brand is ranked in, and which listed brand is theirs. Customers
// can't change either (0092, 0094); onboarding links a brand to a published niche or files a request here.

const selectCls = "h-8 max-w-[220px] rounded-md border border-line bg-paper px-1.5 text-[12.5px] text-text";
const quietBtn = "inline-flex items-center gap-1 rounded-md px-2 py-1 text-[12.5px] font-medium text-text-muted hover:bg-canvas hover:text-text disabled:opacity-40";
const primaryBtn = "inline-flex h-8 items-center gap-1.5 rounded-lg bg-text px-3 text-[12.5px] font-medium text-paper hover:opacity-90 disabled:opacity-40";

type BrandOption = { id: string; name: string };

function BrandSelect({ id, value, brands, disabled, onPick }: { id: string; value: string | null; brands: BrandOption[]; disabled: boolean; onPick: (v: string | null | "auto") => void }) {
  return (
    <select
      id={id}
      value={value ?? ""}
      disabled={disabled}
      onChange={(e) => onPick(e.target.value === "" ? null : (e.target.value as string))}
      className={selectCls}
    >
      <option value="">Not on the list (not ranked)</option>
      {brands.map((b) => (
        <option key={b.id} value={b.id}>
          {b.name}
        </option>
      ))}
      <option value="auto">Match automatically</option>
    </select>
  );
}

function CustomerRow({ nicheId, c, brands, projectsBase }: { nicheId: string; c: LinkedProject; brands: BrandOption[]; projectsBase: string }) {
  const { pending, error, run } = useAction();
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-2.5">
      <div className="min-w-0 flex-1">
        <Link href={`${projectsBase}/${c.projectId}`} className="text-[13px] font-medium text-text hover:underline">
          {c.brandName}
        </Link>
        <p className="text-[12px] text-text-muted">
          {c.workspace} {c.plan && <PlanPill plan={c.plan} />} {c.domain && <span className="text-text-faint">· {c.domain}</span>}
        </p>
      </div>
      <label htmlFor={`own-${c.projectId}`} className="text-[12px] text-text-muted">
        Their row
      </label>
      <BrandSelect id={`own-${c.projectId}`} value={c.brandId} brands={brands} disabled={pending} onPick={(v) => run(() => linkProject(c.projectId, nicheId, v))} />
      <button type="button" disabled={pending} onClick={() => run(() => linkProject(c.projectId, null, null))} className={quietBtn}>
        <Unlink className="h-3.5 w-3.5" />
        Unlink
      </button>
      {error && <span className="basis-full text-[12px] text-red">{error}</span>}
    </li>
  );
}

/** Niche page, Customers tab: linked brands and the listed brand each one is shown as. */
export function NicheCustomers({ nicheId, customers, brands, projectsBase }: { nicheId: string; customers: LinkedProject[]; brands: BrandOption[]; projectsBase: string }) {
  return (
    <Panel
      title={`Customer brands · ${customers.length}`}
      subtitle={'Brands ranked in this niche. "Their row" is the brand-list entry shown to them as You; customers can\'t change it. Link more brands from a brand\'s page in Projects / Brands.'}
    >
      {customers.length === 0 ? (
        <p className="text-[13px] text-text-muted">No customer brands are linked yet.</p>
      ) : (
        <ul className="divide-y divide-line">
          {customers.map((c) => (
            <CustomerRow key={c.projectId} nicheId={nicheId} c={c} brands={brands} projectsBase={projectsBase} />
          ))}
        </ul>
      )}
    </Panel>
  );
}

function RequestRow({ r, niches }: { r: IndustryRequest; niches: NicheOption[] }) {
  const [nicheId, setNicheId] = useState(r.nicheId ?? "");
  const { pending, error, run } = useAction();
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-2.5">
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-medium text-text">
          {r.brandName} <span className="font-normal text-text-faint">· {r.workspace}</span>
        </p>
        <p className="text-[12px] text-text-muted">
          Asked for <b className="font-medium text-text">{r.asked || "an industry"}</b> · {new Date(r.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
        </p>
      </div>
      <label htmlFor={`req-${r.id}`} className="sr-only">
        Niche for {r.brandName}
      </label>
      <select id={`req-${r.id}`} value={nicheId} disabled={pending} onChange={(e) => setNicheId(e.target.value)} className={selectCls}>
        <option value="">Choose a niche…</option>
        {niches.map((n) => (
          <option key={n.id} value={n.id}>
            {n.label}
            {n.status === "published" ? "" : " (not published)"}
          </option>
        ))}
      </select>
      <button type="button" disabled={pending || !nicheId} onClick={() => run(() => resolveRequest(r.id, nicheId))} className={primaryBtn}>
        <Link2 className="h-3.5 w-3.5" />
        Link
      </button>
      <button type="button" disabled={pending} onClick={() => run(() => resolveRequest(r.id, null))} className={quietBtn} aria-label={`Dismiss request from ${r.brandName}`}>
        <X className="h-3.5 w-3.5" />
        Dismiss
      </button>
      {error && <span className="basis-full text-[12px] text-red">{error}</span>}
    </li>
  );
}

/** Brand Index home: brands waiting for an industry. Linking also matches their row automatically. */
export function IndustryRequests({ requests, niches }: { requests: IndustryRequest[]; niches: NicheOption[] }) {
  if (requests.length === 0) return null;
  return (
    <Panel title={`Brands waiting for their industry · ${requests.length}`} subtitle="Chosen at onboarding but not linked yet: the niche doesn't exist, or isn't published for their market. Link one when it's ready.">
      <ul className="divide-y divide-line">
        {requests.map((r) => (
          <RequestRow key={r.id} r={r} niches={niches} />
        ))}
      </ul>
    </Panel>
  );
}

/** A brand's page in Projects / Brands: its niche and its row on that niche's list. */
export function ProjectIndexPanel({
  projectId,
  nicheId,
  brandId,
  niches,
  brands,
  nicheBase,
}: {
  projectId: string;
  nicheId: string | null;
  brandId: string | null;
  niches: NicheOption[];
  brands: BrandOption[];
  nicheBase: string;
}) {
  const [choice, setChoice] = useState(nicheId ?? "");
  const { pending, error, run } = useAction();
  const current = niches.find((n) => n.id === nicheId);

  return (
    <Panel title="Brand Index" subtitle="The niche this brand is ranked in and which brand-list entry is theirs. Customers can't change either.">
      <div className="space-y-4 text-[13px]">
        <div className="flex flex-wrap items-center gap-2">
          <span className="w-24 text-text-muted">Niche</span>
          {current ? (
            <Link href={`${nicheBase}/${current.id}`} className="font-medium text-text hover:underline">
              {current.label}
            </Link>
          ) : (
            <span className="text-text-muted">Not linked</span>
          )}
          {current && <StatusPill tone={current.status === "published" ? "green" : "amber"}>{current.status === "published" ? "Published" : "Not published"}</StatusPill>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="project-niche" className="w-24 text-text-muted">
            Change to
          </label>
          <select id="project-niche" value={choice} disabled={pending} onChange={(e) => setChoice(e.target.value)} className={selectCls}>
            <option value="">No niche</option>
            {niches.map((n) => (
              <option key={n.id} value={n.id}>
                {n.label}
              </option>
            ))}
          </select>
          <button type="button" disabled={pending || choice === (nicheId ?? "")} onClick={() => run(() => linkProject(projectId, choice || null, choice ? "auto" : null))} className={primaryBtn}>
            {choice ? "Link and match row" : "Unlink"}
          </button>
        </div>
        {nicheId && (
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="project-own-brand" className="w-24 text-text-muted">
              Their row
            </label>
            <BrandSelect id="project-own-brand" value={brandId} brands={brands} disabled={pending} onPick={(v) => run(() => linkProject(projectId, nicheId, v))} />
          </div>
        )}
        <ErrorNote error={error} />
      </div>
    </Panel>
  );
}

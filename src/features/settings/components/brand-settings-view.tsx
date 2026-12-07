"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import Link from "next/link";
import { ArrowRight, BookOpen, Check, ChevronDown, Clock, Globe, Lightbulb, Loader2, Plus, Trash2, X } from "lucide-react";
import { Modal, ModalRow } from "@/components/ui/modal";
import { updateBrandDetails } from "@/app/(workspace)/orgs/[orgId]/projects/[projectId]/brand-settings-actions";
import { deleteProject } from "@/app/(workspace)/orgs/[orgId]/actions";
import { COUNTRY_OPTIONS, TIMEZONE_OPTIONS, countryLabel, timezoneLabel } from "@/config/countries";
import { hostOf } from "@/lib/host";
import { MAX_BRAND_PATHS, normalizePathList } from "@/lib/brand-url";
import { BrandLogo, panelClass } from "@/features/dashboard/components/metric-bits";

const fieldClass =
  "h-11 w-full rounded-xl border border-line bg-canvas/60 px-3.5 text-sm text-text transition-colors placeholder:text-text-faint hover:border-text-faint/60 focus:border-text-faint focus:bg-paper focus:outline-none";
const labelClass = "text-sm font-medium text-text";
const helperClass = "mt-1.5 text-xs text-text-muted";

function SubmitButton({ children, variant = "primary" }: { children: React.ReactNode; variant?: "primary" | "secondary" }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className={
        variant === "primary"
          ? "inline-flex h-10 items-center gap-2 rounded-xl bg-text px-5 text-sm font-medium whitespace-nowrap text-paper shadow-[0_8px_20px_-10px_rgba(23,26,31,0.6)] transition-opacity hover:opacity-90 disabled:cursor-wait disabled:opacity-60"
          : "inline-flex h-11 items-center gap-2 rounded-xl border border-line bg-paper px-5 text-sm font-medium whitespace-nowrap text-text transition-colors hover:bg-canvas disabled:cursor-wait disabled:opacity-60"
      }
    >
      {pending && <Loader2 className="h-4 w-4 animate-spin" />}
      {pending ? "Saving…" : children}
    </button>
  );
}

function Flag({ code }: { code: string }) {
  const [failed, setFailed] = useState(false);
  if (failed || !/^[A-Z]{2}$/.test(code)) return <Globe className="h-4 w-4 text-text-muted" />;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- tiny remote flag, not worth next/image's overhead
    <img
      src={`https://flagcdn.com/w40/${code.toLowerCase()}.png`}
      alt=""
      width={20}
      height={14}
      className="h-3.5 w-5 rounded-[3px] object-cover ring-1 ring-line"
      onError={() => setFailed(true)}
    />
  );
}

function SelectField({
  name,
  value,
  onChange,
  children,
}: {
  name: string;
  value: string;
  onChange: (v: string) => void;
  children: React.ReactNode;
}) {
  return (
    <div className="relative mt-2">
      <select name={name} value={value} onChange={(e) => onChange(e.target.value)} className={`${fieldClass} appearance-none pr-10`}>
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute top-1/2 right-3.5 h-4 w-4 -translate-y-1/2 text-text-muted" />
    </div>
  );
}

export function BrandSettingsView({
  orgId,
  projectId,
  brandName,
  website,
  country,
  timezone,
  aliases: initialAliases,
  brandPaths: initialPaths,
  canManage,
}: {
  orgId: string;
  projectId: string;
  brandName: string;
  website: string | null;
  country: string;
  timezone: string;
  aliases: string[];
  brandPaths: string[];
  canManage: boolean;
}) {
  // Controlled so the preview card reflects edits before they're saved.
  const [name, setName] = useState(brandName);
  const [site, setSite] = useState(website ?? "");
  const [countryCode, setCountryCode] = useState(country);
  const [tz, setTz] = useState(timezone);
  const [aliases, setAliases] = useState(initialAliases);
  const [newAlias, setNewAlias] = useState("");
  const [paths, setPaths] = useState(initialPaths);
  const [newPath, setNewPath] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [confirmText, setConfirmText] = useState("");

  const host = hostOf(site);
  const displayName = name.trim() || "Your brand";

  function addAlias() {
    const v = hostOf(newAlias);
    if (v && !aliases.includes(v)) setAliases([...aliases, v]);
    setNewAlias("");
  }

  function addPath() {
    const next = normalizePathList([...paths, newPath]);
    if (next.length) setPaths(next);
    setNewPath("");
  }

  function removeAlias(a: string) {
    setAliases(aliases.filter((x) => x !== a));
  }

  const tips = [
    { label: "Use your official brand name", done: name.trim().length > 0 },
    { label: "Add your primary website", done: Boolean(host) },
    { label: "Include regional domains as aliases", done: aliases.length > 0 },
    // Only relevant when the brand is a section of a bigger site; shown as done once it is scoped.
    ...(paths.length ? [{ label: "Brand pages scoped inside the site", done: true }] : []),
    { label: "Set the correct country and timezone", done: Boolean(countryCode && tz) },
  ];
  const tipsDone = tips.filter((t) => t.done).length;

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
      {/* Left column */}
      <div className="space-y-5">
        <div className={`${panelClass} p-5 sm:p-6`}>
          <div className="flex items-center gap-4 border-b border-line pb-5">
            <BrandLogo key={host ?? "none"} name={displayName} domain={host} size="lg" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="font-display truncate text-2xl leading-tight font-bold tracking-tight text-text">{displayName}</h2>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-chart-positive/10 px-2.5 py-0.5 text-xs font-medium text-chart-positive">
                  <span className="h-1.5 w-1.5 rounded-full bg-chart-positive" />
                  Active
                </span>
              </div>
              <p className="mt-1 text-[13px] text-text-muted">Manage your core brand information used across all AI checks.</p>
            </div>
          </div>

          <form action={updateBrandDetails.bind(null, orgId, projectId)} className="mt-5 space-y-5">
            <div>
              <label htmlFor="brand_name" className={labelClass}>
                Brand name
              </label>
              <input
                id="brand_name"
                type="text"
                name="brand_name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className={`mt-2 ${fieldClass}`}
              />
              <p className={helperClass}>Enter your brand&apos;s name as it appears in the market.</p>
            </div>

            <div>
              <label htmlFor="website" className={labelClass}>
                Website
              </label>
              <div className="relative mt-2">
                <Globe className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-text-faint" />
                <input
                  id="website"
                  type="text"
                  name="website"
                  value={site}
                  onChange={(e) => setSite(e.target.value)}
                  placeholder="ebay.com"
                  className={`${fieldClass} pl-10`}
                />
              </div>
              <p className={helperClass}>Your brand&apos;s primary website.</p>
            </div>

            <div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className={labelClass}>Country</label>
                  <SelectField name="country" value={countryCode} onChange={setCountryCode}>
                    {COUNTRY_OPTIONS.some((c) => c.code === country) ? null : <option value={country}>{country}</option>}
                    {COUNTRY_OPTIONS.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.label}
                      </option>
                    ))}
                  </SelectField>
                </div>
                <div>
                  <label className={labelClass}>Timezone</label>
                  <SelectField name="timezone" value={tz} onChange={setTz}>
                    {TIMEZONE_OPTIONS.some((t) => t.id === timezone) ? null : <option value={timezone}>{timezone}</option>}
                    {TIMEZONE_OPTIONS.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label}
                      </option>
                    ))}
                  </SelectField>
                </div>
              </div>
              <p className={helperClass}>
                Every AI check runs framed for this market, so results reflect what someone actually searching from here would see instead of a
                generic global answer.
              </p>
            </div>

            <div>
              <p className={labelClass}>Brand pages on this site</p>
              <p className={helperClass}>
                Only if your brand is one section of a larger site, like {host ?? "parent.com"}/your-brand. When set, only these pages (and anything
                under them) count as you; the rest of the site is not your brand. Leave empty if the whole site is yours.
              </p>

              {paths.length > 0 && (
                <ul className="mt-3 space-y-2">
                  {paths.map((p) => (
                    <li key={p} className="flex h-11 items-center gap-3 rounded-xl border border-line bg-paper pr-2 pl-3.5">
                      <span className="min-w-0 flex-1 truncate font-mono text-sm text-text">
                        {host ?? ""}
                        {p}
                      </span>
                      <button
                        type="button"
                        onClick={() => setPaths(paths.filter((x) => x !== p))}
                        className="grid h-8 w-8 place-items-center rounded-lg text-text-faint transition-colors hover:bg-red-wash hover:text-red"
                        aria-label={`Remove ${p}`}
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {paths.map((p) => (
                <input key={p} type="hidden" name="brand_path" value={p} />
              ))}

              {paths.length < MAX_BRAND_PATHS && (
                <div className="mt-3 flex items-center gap-2">
                  <input
                    type="text"
                    value={newPath}
                    onChange={(e) => setNewPath(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addPath();
                      }
                    }}
                    placeholder="Add a path, e.g. /caprese"
                    className={`${fieldClass} flex-1 font-mono`}
                  />
                  <button
                    type="button"
                    onClick={addPath}
                    disabled={!newPath.trim()}
                    className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl border border-line bg-paper px-4 text-sm font-medium text-text transition-colors hover:bg-canvas disabled:cursor-not-allowed disabled:text-text-faint"
                  >
                    <Plus className="h-4 w-4" />
                    Add
                  </button>
                </div>
              )}
              <p className={helperClass}>New checks use this right away. Past results keep how they were measured.</p>
            </div>

            <div>
              <p className={labelClass}>Domain aliases</p>
              <p className={helperClass}>
                Other domains this brand owns (regional sites, subsidiaries) - counted as your own domain in citation tracking.
              </p>

              {aliases.length > 0 && (
                <ul className="mt-3 space-y-2">
                  {aliases.map((a) => (
                    <li key={a} className="flex h-11 items-center gap-3 rounded-xl border border-line bg-paper pr-2 pl-2">
                      <BrandLogo name={a} domain={a} size="sm" />
                      <span className="min-w-0 flex-1 truncate text-sm text-text">{a}</span>
                      <button
                        type="button"
                        onClick={() => removeAlias(a)}
                        className="grid h-8 w-8 place-items-center rounded-lg text-text-faint transition-colors hover:bg-red-wash hover:text-red"
                        aria-label={`Remove ${a}`}
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {aliases.map((a) => (
                <input key={a} type="hidden" name="alias" value={a} />
              ))}

              <div className="mt-3 flex items-center gap-2">
                <input
                  type="text"
                  value={newAlias}
                  onChange={(e) => setNewAlias(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addAlias();
                    }
                  }}
                  placeholder="Add alias, e.g. nike.co.uk"
                  className={`${fieldClass} flex-1`}
                />
                <button
                  type="button"
                  onClick={addAlias}
                  disabled={!newAlias.trim()}
                  className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl border border-line bg-paper px-4 text-sm font-medium text-text transition-colors hover:bg-canvas disabled:cursor-not-allowed disabled:text-text-faint"
                >
                  <Plus className="h-4 w-4" />
                  Add
                </button>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-line pt-5">
              <p className="mr-auto text-xs text-text-faint">Alias changes apply when you save.</p>
              <SubmitButton>Save changes</SubmitButton>
            </div>
          </form>
        </div>

        <div className={`${panelClass} p-5 sm:p-6`}>
          <div className="flex items-start gap-4">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-line text-text">
              <Clock className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-semibold text-text">When this brand is checked</p>
              <p className="mt-1 text-[13px] text-text-muted">
                Checks run only when you start them, from the Run button on your overview. Nothing runs on its own, and you only use credits when you run.
              </p>
            </div>
          </div>
        </div>

        <div className={`${panelClass} border-red/20 p-5 sm:p-6`}>
          <div className="flex items-start gap-4">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-red-wash text-red">
              <Trash2 className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-semibold text-red">Delete this brand</p>
              <p className="mt-1 text-[13px] text-text-muted">Its prompts, runs, citations and competitors are removed permanently. This cannot be undone.</p>
              <button
                type="button"
                onClick={() => setDeleting(true)}
                disabled={!canManage}
                title={canManage ? undefined : "Only an owner or admin can delete a brand"}
                className="mt-4 inline-flex h-10 items-center gap-2 rounded-xl border border-red/30 bg-red-wash px-4 text-sm font-medium text-red transition-colors enabled:hover:border-red disabled:cursor-not-allowed disabled:border-line disabled:bg-canvas disabled:text-text-faint"
              >
                <Trash2 className="h-4 w-4" />
                Delete brand
              </button>
              {!canManage && <p className="mt-2 text-xs text-text-faint">Only an owner or admin can delete a brand.</p>}
            </div>
          </div>
        </div>
      </div>

      {/* Right column */}
      <div className="space-y-5 lg:sticky lg:top-20">
        <div className={`${panelClass} p-5 sm:p-6`}>
          <h3 className="text-[15px] font-semibold text-text">Brand preview</h3>
          <p className="mt-0.5 text-[13px] text-text-muted">How your brand will appear across the platform.</p>
          <div className="relative mt-4 overflow-hidden rounded-2xl border border-line bg-[linear-gradient(135deg,var(--color-canvas)_0%,#e4e4ea_100%)] p-5 dark:bg-[linear-gradient(135deg,var(--color-canvas)_0%,var(--color-paper)_100%)]">
            <div className="flex items-center gap-4">
              <BrandLogo key={host ?? "none"} name={displayName} domain={host} size="lg" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xl font-bold tracking-tight text-text">{displayName}</p>
                <p className="truncate text-sm text-text-muted">{host ? `${host}${paths[0] ?? ""}` : "No website yet"}</p>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-2 rounded-full border border-line bg-paper px-3 py-1 text-xs font-medium text-text">
                <Flag code={countryCode} />
                {countryLabel(countryCode)}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-paper px-3 py-1 text-xs font-medium text-text-muted">
                <Clock className="h-3.5 w-3.5" />
                {timezoneLabel(tz)}
              </span>
              {aliases.length > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-paper px-3 py-1 text-xs font-medium text-text-muted">
                  +{aliases.length} alias{aliases.length === 1 ? "" : "es"}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className={`${panelClass} p-5 sm:p-6`}>
          <div className="flex items-start gap-3.5">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-canvas text-text">
              <Lightbulb className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[15px] font-semibold text-text">Tips</h3>
                <span className="text-xs font-medium text-text-muted tabular-nums">
                  {tipsDone}/{tips.length} done
                </span>
              </div>
              <p className="mt-0.5 text-[13px] text-text-muted">Keep your brand information up to date for more accurate results.</p>
            </div>
          </div>
          <ul className="mt-4 space-y-2.5">
            {tips.map((t) => (
              <li key={t.label} className="flex items-center gap-3 text-sm">
                <span
                  className={`grid h-6 w-6 shrink-0 place-items-center rounded-full ${
                    t.done ? "bg-text text-paper" : "border border-dashed border-text-faint text-transparent"
                  }`}
                >
                  <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                </span>
                <span className={t.done ? "text-text" : "text-text-muted"}>{t.label}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className={`${panelClass} p-5 sm:p-6`}>
          <div className="flex items-start gap-3.5">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-canvas text-text">
              <BookOpen className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h3 className="text-[15px] font-semibold text-text">Need to redo setup?</h3>
              <p className="mt-0.5 text-[13px] text-text-muted">
                Walk back through the brand setup - profile, prompts and engines - without losing your existing data.
              </p>
              <Link
                href={`/orgs/${orgId}/projects/new?resume=${projectId}`}
                className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-text hover:underline"
              >
                Open brand setup
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </div>
      </div>

      <Modal
        open={deleting}
        onClose={() => {
          setDeleting(false);
          setConfirmText("");
        }}
      >
        <div className="border-b border-line px-4 sm:px-6 py-5">
          <h2 className="text-lg font-semibold text-red">Delete &quot;{brandName}&quot;?</h2>
          <p className="mt-1 text-sm leading-relaxed text-text-muted">
            This permanently deletes the brand and every competitor, prompt, and check result tracked under it. This can&apos;t be undone.
          </p>
        </div>

        <form action={deleteProject.bind(null, orgId, projectId)}>
          <ModalRow label="Confirm" helper={`Type "${brandName}" to confirm.`}>
            <input
              type="text"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              placeholder={brandName}
              autoFocus
              className={fieldClass}
            />
          </ModalRow>

          <div className="flex flex-wrap gap-2 items-center justify-between px-4 sm:px-6 py-4">
            <button
              type="button"
              onClick={() => {
                setDeleting(false);
                setConfirmText("");
              }}
              className="inline-flex h-10 items-center rounded-xl border border-line px-4 text-sm font-medium text-text-muted transition-colors hover:bg-canvas hover:text-text"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={confirmText !== brandName}
              className="inline-flex h-10 items-center rounded-xl bg-red px-5 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Delete brand
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

"use client";

import { useState, type MouseEvent } from "react";
import Link from "next/link";
import { useFormStatus } from "react-dom";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  CreditCard,
  Globe2,
  LayoutGrid,
  List,
  LoaderCircle,
  MessageSquare,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import { deleteProject } from "@/app/(workspace)/orgs/[orgId]/actions";
import { ErrorBanner } from "@/components/ui/app-kit";
import { Modal, ModalRow, ModalTitle } from "@/components/ui/modal";
import { EngineLogo } from "@/components/brand/engine-logo";
import { LightHeader } from "./light-header";
import { MARKETED_ENGINES, ENGINE_META } from "@/config/engines";
import { EntityAvatar } from "@/components/ui/entity-avatar";

type Brand = {
  id: string;
  brand_name: string;
  domain: string | null;
  country: string;
  promptCount: number;
  enabledEngineIds: Set<string>;
  setupIncomplete: boolean;
};

const BRAND_GRADIENT = `linear-gradient(100deg, ${ENGINE_META.gemini.colorVar}, ${ENGINE_META.chatgpt.colorVar} 55%, ${ENGINE_META.grok.colorVar})`;
const ACCENTS = MARKETED_ENGINES.map((id) => ENGINE_META[id].colorVar);

function accentFor(name: string) {
  let hash = 0;
  for (const ch of name.trim().toLowerCase()) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return ACCENTS[hash % ACCENTS.length];
}

// "US" -> 🇺🇸; anything that isn't a two-letter code gets no flag.
function flagEmoji(code: string) {
  return /^[A-Za-z]{2}$/.test(code)
    ? String.fromCodePoint(...code.toUpperCase().split("").map((ch) => 0x1f1e6 + ch.charCodeAt(0) - 65))
    : "";
}

function trackSpotlight(event: MouseEvent<HTMLElement>) {
  const rect = event.currentTarget.getBoundingClientRect();
  event.currentTarget.style.setProperty("--mx", `${event.clientX - rect.left}px`);
  event.currentTarget.style.setProperty("--my", `${event.clientY - rect.top}px`);
}

function Meter({ value, color }: { value: number; color: string }) {
  return (
    <span className="mt-3 block h-1.5 overflow-hidden rounded-full bg-line/70">
      <span className="block h-full rounded-full transition-[width] duration-700 ease-out" style={{ width: `${Math.round(Math.min(1, Math.max(0, value)) * 100)}%`, backgroundColor: color }} />
    </span>
  );
}

function UsageTile({ label, children, delay }: { label: string; children: React.ReactNode; delay: number }) {
  return (
    <div className="animate-rise-in surface-panel p-4" style={{ animationDelay: `${delay}ms` }}>
      <p className="text-[11px] font-semibold tracking-[0.12em] text-text-faint uppercase">{label}</p>
      {children}
    </div>
  );
}

// The brand's own site icon when it has a domain, falling back to the
// letter avatar if there's no domain or the icon fails to load.
function BrandMark({ brand, size = "lg" }: { brand: Brand; size?: "md" | "lg" }) {
  const [failed, setFailed] = useState(false);
  const box = size === "lg" ? "h-12 w-12 rounded-[14px]" : "h-10 w-10 rounded-xl";
  if (!brand.domain || failed) return <EntityAvatar name={brand.brand_name} size={size === "lg" ? "xl" : "md"} />;
  return (
    <span className={`grid shrink-0 place-items-center border border-line bg-paper shadow-[0_6px_16px_-10px_rgba(23,26,31,0.5)] ${box}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- remote favicon, not worth next/image's overhead */}
      <img
        src={`https://www.google.com/s2/favicons?sz=64&domain=${brand.domain}`}
        alt=""
        width={size === "lg" ? 24 : 20}
        height={size === "lg" ? 24 : 20}
        className="rounded object-contain"
        onError={() => setFailed(true)}
      />
    </span>
  );
}

function StatusBadge({ incomplete }: { incomplete: boolean }) {
  return incomplete ? (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-wash px-2 py-0.5 text-[11.5px] font-semibold text-amber">
      <span className="h-1.5 w-1.5 rounded-full bg-amber" />
      Setup not finished
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-chart-positive/12 px-2 py-0.5 text-[11.5px] font-semibold text-chart-positive">
      <span className="h-1.5 w-1.5 rounded-full bg-chart-positive" />
      Tracking
    </span>
  );
}

function EngineRow({ enabled }: { enabled: Set<string> }) {
  return (
    <div className="flex items-center gap-1.5">
      {MARKETED_ENGINES.map((id) => {
        const on = enabled.has(id);
        const color = ENGINE_META[id].colorVar;
        return (
          <span
            key={id}
            title={`${ENGINE_META[id].label}${on ? "" : " (off)"}`}
            className={`grid h-8 flex-1 place-items-center rounded-lg border ${on ? "border-transparent" : "border-dashed border-line opacity-40"}`}
            style={on ? { backgroundColor: `color-mix(in srgb, ${color} 12%, transparent)`, boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${color} 35%, transparent)` } : undefined}
          >
            <EngineLogo id={id} variant="brand" className="h-3.5 w-3.5 text-text" />
          </span>
        );
      })}
    </div>
  );
}

// Lives inside the delete <form> so useFormStatus can see the pending submit.
function DeleteBrandButton({ confirmed }: { confirmed: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={!confirmed || pending}
      className="inline-flex h-10 items-center gap-1.5 rounded-full bg-red px-5 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
    >
      {pending ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
      Delete brand
    </button>
  );
}

const menuItemClass =
  "flex w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-sm text-text outline-none hover:bg-canvas data-[highlighted]:bg-canvas";

function BrandMenu({
  orgId,
  brand,
  canManage,
  onDelete,
}: {
  orgId: string;
  brand: Brand;
  canManage: boolean;
  onDelete: () => void;
}) {
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          aria-label={`Options for ${brand.brand_name}`}
          className="pointer-events-auto relative z-10 grid h-8 w-8 shrink-0 place-items-center rounded-lg text-text-faint outline-none transition-colors hover:bg-canvas hover:text-text focus-visible:bg-canvas focus-visible:text-text data-[state=open]:bg-canvas data-[state=open]:text-text"
        >
          <MoreHorizontal className="h-4 w-4" />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={6} className="dropdown-content w-52 rounded-lg border border-line bg-paper p-1.5 shadow-lg">
          {brand.setupIncomplete && (
            <DropdownMenu.Item asChild className={menuItemClass}>
              <Link href={`/orgs/${orgId}/projects/new?resume=${brand.id}`}>
                <ArrowRight className="h-3.5 w-3.5 text-text-faint" />
                Continue setup
              </Link>
            </DropdownMenu.Item>
          )}
          <DropdownMenu.Item asChild className={menuItemClass}>
            <Link href={`/orgs/${orgId}/projects/${brand.id}/settings`}>
              <Pencil className="h-3.5 w-3.5 text-text-faint" />
              Edit brand
            </Link>
          </DropdownMenu.Item>
          <DropdownMenu.Separator className="my-1 border-t border-line" />
          {canManage ? (
            <DropdownMenu.Item
              onSelect={onDelete}
              className="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-sm text-red outline-none hover:bg-red-wash data-[highlighted]:bg-red-wash"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete brand
            </DropdownMenu.Item>
          ) : (
            <p className="px-2.5 py-2 text-xs text-text-faint">Only an owner or admin can delete a brand.</p>
          )}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

export function BrandPicker({
  orgId,
  orgName,
  plan,
  brands,
  canManage,
  usage,
  userEmail,
  error,
}: {
  orgId: string;
  orgName: string;
  plan: string;
  brands: Brand[];
  canManage: boolean;
  usage: { brandsUsed: number; brandsMax: number; promptsUsed: number; promptsMax: number; engineLimit: number };
  userEmail: string;
  error?: string;
}) {
  const [query, setQuery] = useState("");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [deleteTarget, setDeleteTarget] = useState<Brand | null>(null);
  const [confirmText, setConfirmText] = useState("");

  const filtered = brands
    .filter((b) => b.brand_name.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => a.brand_name.localeCompare(b.brand_name));

  const atLimit = usage.brandsUsed >= usage.brandsMax;
  const promptsLeft = Math.max(0, usage.promptsMax - usage.promptsUsed);
  const promptShare = usage.promptsMax > 0 ? promptsLeft / usage.promptsMax : 0;
  const promptColor = promptShare > 0.5 ? "var(--color-chart-positive)" : promptShare > 0.2 ? "var(--color-chart-neutral)" : "var(--color-chart-negative)";
  const planLabel = plan[0].toUpperCase() + plan.slice(1);
  const newBrandHref = `/orgs/${orgId}/projects/new`;
  const billingHref = `/orgs/${orgId}/billing`;

  function closeDelete() {
    setDeleteTarget(null);
    setConfirmText("");
  }

  const resumeHref = (b: Brand) => `/orgs/${orgId}/projects/new?resume=${b.id}`;
  // Unfinished brands open back into onboarding; finished ones open their dashboard.
  const brandHref = (b: Brand) => (b.setupIncomplete ? resumeHref(b) : `/orgs/${orgId}/projects/${b.id}`);

  return (
    <div className="app-atmosphere workspace-ui relative isolate min-h-screen overflow-x-clip">
      <LightHeader
        userEmail={userEmail}
        maxWidth="max-w-6xl"
        middle={
          <>
            <span className="text-text-faint">/</span>
            <span className="max-w-[40vw] truncate text-sm font-medium text-text">{orgName}</span>
            <span className="rounded-md bg-canvas px-1.5 py-0.5 text-[11px] font-medium capitalize text-text-muted ring-1 ring-line ring-inset">{plan}</span>
          </>
        }
      />

      {/* Landing-style backdrop: engine-colour wash + fading hairline grid. */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[620px]">
        <div
          className="absolute inset-0 opacity-[0.12] blur-[90px]"
          style={{
            backgroundImage:
              "radial-gradient(40% 50% at 15% 0%, var(--color-engine-gemini), transparent 60%), radial-gradient(35% 45% at 85% 0%, var(--color-engine-chatgpt), transparent 60%), radial-gradient(40% 50% at 55% 70%, var(--color-engine-grok), transparent 65%)",
          }}
        />
        <div className="absolute inset-0 bg-[linear-gradient(to_right,var(--color-line)_1px,transparent_1px),linear-gradient(to_bottom,var(--color-line)_1px,transparent_1px)] bg-[size:56px_56px] opacity-50 [mask-image:radial-gradient(ellipse_70%_60%_at_40%_0%,black,transparent)]" />
      </div>

      <main className="mx-auto max-w-6xl px-4 pt-8 pb-20 sm:px-6 sm:pt-10">
        {error && (
          <div className="mb-6">
            <ErrorBanner message={error} />
          </div>
        )}

        <Link href="/dashboard" className="inline-flex items-center gap-1.5 rounded-full px-1 text-[13px] font-medium text-text-muted transition-colors hover:text-text">
          <ArrowLeft className="h-3.5 w-3.5" />
          All workspaces
        </Link>

        {/* Header */}
        <section className="animate-rise-in mt-4 flex flex-wrap items-end justify-between gap-6">
          <div className="flex min-w-0 items-center gap-4">
            <EntityAvatar name={orgName} size="xl" />
            <div className="min-w-0">
              <p className="text-[11px] font-semibold tracking-[0.16em] text-text-faint uppercase">Workspace · {planLabel}</p>
              <h1 className="font-display mt-1 flex min-w-0 items-baseline gap-x-[0.25em] text-[32px] leading-[1.05] font-bold tracking-[-0.04em] text-text sm:text-[40px]">
                {/* pb/-mb keep descenders from being clipped by truncate's overflow. */}
                <span className="-mb-[0.1em] min-w-0 truncate pb-[0.1em]">{orgName}</span>{" "}
                <span className="shrink-0 bg-clip-text text-transparent" style={{ backgroundImage: BRAND_GRADIENT }}>
                  brands
                </span>
              </h1>
              <p className="mt-1.5 text-[15px] text-text-muted">Each brand is tracked across the AI assistants you pick for it.</p>
            </div>
          </div>
          <div className="flex flex-col items-start gap-1.5 sm:items-end">
            {atLimit ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled
                  title="Your plan's brand limit is reached"
                  className="inline-flex h-11 cursor-not-allowed items-center gap-2 rounded-full border border-line bg-paper px-5 text-sm font-semibold text-text-faint"
                >
                  <Plus className="h-4 w-4" />
                  New brand
                </button>
                <Link
                  href={billingHref}
                  className="group inline-flex h-11 items-center gap-1.5 rounded-full bg-text px-5 text-sm font-semibold text-paper shadow-[0_14px_30px_-14px_rgba(23,26,31,0.75)] transition-transform active:scale-[0.98]"
                >
                  Upgrade
                  <ArrowUpRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </Link>
              </div>
            ) : (
              <Link
                href={newBrandHref}
                className="group inline-flex h-11 items-center gap-2 rounded-full bg-text px-5 text-sm font-semibold text-paper shadow-[0_14px_30px_-14px_rgba(23,26,31,0.75)] transition-transform active:scale-[0.98]"
              >
                <Plus className="h-4 w-4 transition-transform group-hover:rotate-90" />
                New brand
              </Link>
            )}
            {atLimit && <p className="text-[12.5px] text-text-faint">Your plan&apos;s brand limit is reached.</p>}
          </div>
        </section>

        {/* Usage */}
        <section className="mt-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <UsageTile label="Brands" delay={60}>
            <p className="font-display mt-2 text-[26px] leading-none font-bold tracking-tight text-text tabular-nums">
              {usage.brandsUsed}
              <span className="text-[15px] font-medium text-text-faint"> / {usage.brandsMax}</span>
            </p>
            <Meter value={usage.brandsMax ? usage.brandsUsed / usage.brandsMax : 0} color={atLimit ? "var(--color-chart-neutral)" : "var(--color-engine-gemini)"} />
          </UsageTile>
          <UsageTile label="Prompts left" delay={120}>
            <p className="font-display mt-2 text-[26px] leading-none font-bold tracking-tight text-text tabular-nums">
              {promptsLeft}
              <span className="text-[15px] font-medium text-text-faint"> / {usage.promptsMax}</span>
            </p>
            <Meter value={promptShare} color={promptColor} />
          </UsageTile>
          <UsageTile label="Engines per brand" delay={180}>
            <p className="font-display mt-2 text-[26px] leading-none font-bold tracking-tight text-text tabular-nums">
              {Math.min(usage.engineLimit, MARKETED_ENGINES.length)}
              <span className="text-[15px] font-medium text-text-faint"> of {MARKETED_ENGINES.length}</span>
            </p>
            <div className="mt-3 flex items-center gap-1">
              {MARKETED_ENGINES.map((id, i) => (
                <span
                  key={id}
                  title={ENGINE_META[id].label}
                  className={`grid h-6 w-6 place-items-center rounded-full border ${i < usage.engineLimit ? "border-line bg-paper" : "border-dashed border-line opacity-35"}`}
                >
                  <EngineLogo id={id} variant="brand" className="h-3 w-3 text-text" />
                </span>
              ))}
            </div>
          </UsageTile>
          <UsageTile label="Plan" delay={240}>
            <p className="font-display mt-2 text-[26px] leading-none font-bold tracking-tight text-text">{planLabel}</p>
            <Link href={billingHref} className="mt-3 inline-flex items-center gap-1.5 text-[13px] font-medium text-text-muted transition-colors hover:text-text">
              <CreditCard className="h-3.5 w-3.5" />
              Manage billing
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </UsageTile>
        </section>

        {brands.length === 0 ? (
          <section className="relative isolate mt-10 overflow-hidden rounded-[28px] border border-line bg-paper px-6 py-14 text-center shadow-[0_40px_80px_-56px_rgba(23,26,31,0.45)]">
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0 -z-10 opacity-[0.14] blur-[60px]"
              style={{ backgroundImage: "radial-gradient(50% 60% at 50% 0%, var(--color-engine-gemini), transparent 60%)" }}
            />
            <span className="mx-auto flex w-fit items-center -space-x-2">
              {MARKETED_ENGINES.map((id) => (
                <span key={id} className="grid h-9 w-9 place-items-center rounded-full border border-line bg-paper shadow-[0_6px_14px_-8px_rgba(23,26,31,0.4)]">
                  <EngineLogo id={id} variant="brand" className="h-4 w-4 text-text" />
                </span>
              ))}
            </span>
            <h2 className="font-display mt-6 text-[26px] font-bold tracking-[-0.03em] text-text">Track your first brand</h2>
            <p className="mx-auto mt-2 max-w-md text-[15px] leading-relaxed text-text-muted">
              Add a website and we&apos;ll draft the brand profile, find competitors and ask the AI assistants what they say about it.
            </p>
            <Link
              href={newBrandHref}
              className="group mt-7 inline-flex h-12 items-center gap-2 rounded-full bg-text px-6 text-[15px] font-semibold text-paper shadow-[0_14px_30px_-14px_rgba(23,26,31,0.75)] transition-transform active:scale-[0.98]"
            >
              <Plus className="h-4 w-4" />
              Add a brand
            </Link>
          </section>
        ) : (
          <section className="mt-12">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-[22px] font-bold tracking-[-0.03em] text-text">
                Brands <span className="text-text-faint tabular-nums">{brands.length}</span>
              </h2>
              <div className="flex w-full items-center gap-2 sm:w-auto">
                <div className="relative flex-1 sm:w-64 sm:flex-none">
                  <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-text-faint" />
                  <input
                    type="text"
                    placeholder="Search brands"
                    aria-label="Search brands"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    className="h-10 w-full rounded-full border border-line bg-paper pr-4 pl-10 text-sm text-text shadow-[0_1px_2px_rgba(0,0,0,0.04)] placeholder:text-text-faint focus:border-text-faint focus:outline-none"
                  />
                </div>
                <div role="group" aria-label="View" className="inline-flex shrink-0 rounded-full border border-line bg-paper p-1 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
                  {(
                    [
                      { key: "grid", label: "Grid view", icon: LayoutGrid },
                      { key: "list", label: "List view", icon: List },
                    ] as const
                  ).map(({ key, label, icon: Icon }) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setView(key)}
                      aria-label={label}
                      aria-pressed={view === key}
                      className={`grid h-8 w-8 place-items-center rounded-full transition-colors ${view === key ? "bg-text text-paper" : "text-text-faint hover:text-text"}`}
                    >
                      <Icon className="h-4 w-4" />
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {view === "grid" ? (
              <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {filtered.map((b, i) => {
                  const accent = accentFor(b.brand_name);
                  const flag = flagEmoji(b.country);
                  return (
                    <article
                      key={b.id}
                      onMouseMove={trackSpotlight}
                      className="animate-rise-in group relative flex flex-col overflow-hidden surface-panel transition-[transform,box-shadow,border-color] duration-300 hover:-translate-y-1 hover:border-text-faint/50 hover:shadow-[0_30px_60px_-34px_rgba(23,26,31,0.45)]"
                      style={{ animationDelay: `${120 + i * 60}ms` }}
                    >
                      <div
                        aria-hidden
                        className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
                        style={{ background: `radial-gradient(340px circle at var(--mx, 50%) var(--my, 0%), color-mix(in srgb, ${accent} 12%, transparent), transparent 60%)` }}
                      />
                      <div aria-hidden className="absolute inset-x-0 top-0 h-[3px]" style={{ background: `linear-gradient(90deg, ${accent}, transparent 80%)` }} />
                      {/* Stretched link: the whole card opens the brand. It sits at z-[1] above the
                          (pointer-events-none) content; menu and footer sit above it (z-10). */}
                      <Link href={brandHref(b)} aria-label={`Open ${b.brand_name}`} className="absolute inset-0 z-[1]" />

                      <div className="relative flex items-start gap-3.5 p-5 pb-4">
                        <BrandMark brand={b} />
                        <div className="pointer-events-none min-w-0 flex-1">
                          <p className="truncate text-[17px] font-bold tracking-[-0.02em] text-text">{b.brand_name}</p>
                          <p className="mt-0.5 flex items-center gap-1.5 truncate text-[13px] text-text-muted">
                            <Globe2 className="h-3.5 w-3.5 shrink-0 text-text-faint" />
                            <span className="truncate">{b.domain ?? "No website"}</span>
                          </p>
                        </div>
                        <BrandMenu orgId={orgId} brand={b} canManage={canManage} onDelete={() => setDeleteTarget(b)} />
                      </div>

                      <div className="pointer-events-none relative flex flex-wrap items-center gap-2 px-5">
                        <StatusBadge incomplete={b.setupIncomplete} />
                        <span className="inline-flex items-center gap-1 rounded-full bg-canvas px-2 py-0.5 text-[11.5px] font-medium text-text-muted ring-1 ring-line ring-inset">
                          {flag && <span className="text-[12px] leading-none">{flag}</span>}
                          {b.country}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-canvas px-2 py-0.5 text-[11.5px] font-medium text-text-muted ring-1 ring-line ring-inset tabular-nums">
                          <MessageSquare className="h-3 w-3" />
                          {b.promptCount} prompt{b.promptCount === 1 ? "" : "s"}
                        </span>
                      </div>

                      <div className="pointer-events-none relative px-5 pt-4 pb-5">
                        <div className="mb-2 flex items-center justify-between text-[11px] font-semibold tracking-[0.12em] text-text-faint uppercase">
                          <span>AI assistants</span>
                          <span className="tabular-nums">{b.enabledEngineIds.size}/5</span>
                        </div>
                        <EngineRow enabled={b.enabledEngineIds} />
                      </div>

                      <div className="pointer-events-auto relative z-10 mt-auto flex items-center justify-between gap-3 border-t border-line bg-canvas/50 px-5 py-3">
                        {b.setupIncomplete ? (
                          <>
                            <span className="text-[12.5px] text-text-muted">Pick up where you left off</span>
                            <Link
                              href={resumeHref(b)}
                              className="group/open inline-flex h-9 items-center gap-1.5 rounded-full bg-amber px-4 text-[13px] font-semibold text-white transition-transform active:scale-[0.98]"
                            >
                              Continue setup
                              <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover/open:translate-x-0.5" />
                            </Link>
                          </>
                        ) : (
                          <>
                            <span className="text-[12.5px] text-text-faint">View visibility, prompts and reports</span>
                            <Link
                              href={brandHref(b)}
                              className="group/open inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-text px-4 text-[13px] font-semibold text-paper shadow-[0_10px_24px_-12px_rgba(23,26,31,0.7)] transition-transform active:scale-[0.98]"
                            >
                              Open
                              <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover/open:translate-x-0.5 group-hover/open:-translate-y-0.5" />
                            </Link>
                          </>
                        )}
                      </div>
                    </article>
                  );
                })}

                {!query.trim() &&
                  (atLimit ? (
                    <Link
                      href={billingHref}
                      className="animate-rise-in group flex min-h-[280px] flex-col items-center justify-center gap-4 rounded-2xl border-2 border-dashed border-line p-6 text-center transition-colors hover:border-text-faint hover:bg-paper/70"
                      style={{ animationDelay: `${120 + filtered.length * 60}ms` }}
                    >
                      <span className="grid h-12 w-12 place-items-center rounded-full bg-canvas text-text-muted ring-1 ring-line">
                        <Sparkles className="h-5 w-5" />
                      </span>
                      <div>
                        <p className="text-[15px] font-semibold text-text">Need more brands?</p>
                        <p className="mt-1 text-[13px] text-text-muted">Your {planLabel.toLowerCase()} plan allows {usage.brandsMax}. Upgrade to add more.</p>
                      </div>
                      <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-text">
                        See plans <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                      </span>
                    </Link>
                  ) : (
                    <Link
                      href={newBrandHref}
                      className="animate-rise-in group flex min-h-[280px] flex-col items-center justify-center gap-4 rounded-2xl border-2 border-dashed border-line p-6 text-center transition-colors hover:border-text-faint hover:bg-paper/70"
                      style={{ animationDelay: `${120 + filtered.length * 60}ms` }}
                    >
                      <span className="grid h-12 w-12 place-items-center rounded-full bg-text text-paper shadow-[0_14px_30px_-14px_rgba(23,26,31,0.75)] transition-transform group-hover:rotate-90">
                        <Plus className="h-5 w-5" />
                      </span>
                      <div>
                        <p className="text-[15px] font-semibold text-text">Add a brand</p>
                        <p className="mt-1 text-[13px] text-text-muted">
                          {usage.brandsMax - usage.brandsUsed} of {usage.brandsMax} slot{usage.brandsMax === 1 ? "" : "s"} left on your plan.
                        </p>
                      </div>
                    </Link>
                  ))}
              </div>
            ) : (
              <div className="mt-5 divide-y divide-line overflow-hidden surface-panel">
                {filtered.map((b) => (
                  <div key={b.id} className="relative flex items-center gap-4 px-5 py-4 transition-colors hover:bg-canvas/60">
                    <Link href={brandHref(b)} aria-label={`Open ${b.brand_name}`} className="absolute inset-0" />
                    <BrandMark brand={b} size="md" />
                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 items-center gap-2">
                        <p className="truncate font-semibold text-text">{b.brand_name}</p>
                        <span className="hidden sm:inline-flex">
                          <StatusBadge incomplete={b.setupIncomplete} />
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-[13px] text-text-muted">
                        {b.domain ? `${b.domain} · ` : ""}
                        {flagEmoji(b.country)} {b.country} · {b.promptCount} prompt{b.promptCount === 1 ? "" : "s"}
                      </p>
                    </div>
                    <span className="hidden items-center -space-x-1.5 md:flex">
                      {MARKETED_ENGINES.map((id) => (
                        <span
                          key={id}
                          title={ENGINE_META[id].label}
                          className={`grid h-7 w-7 place-items-center rounded-full border bg-paper ${b.enabledEngineIds.has(id) ? "border-line" : "border-dashed border-line opacity-35"}`}
                        >
                          <EngineLogo id={id} variant="brand" className="h-3.5 w-3.5 text-text" />
                        </span>
                      ))}
                    </span>
                    {b.setupIncomplete ? (
                      <Link
                        href={resumeHref(b)}
                        className="relative z-10 hidden h-8 items-center gap-1 rounded-full bg-amber px-3 text-[12.5px] font-semibold whitespace-nowrap text-white sm:inline-flex"
                      >
                        Continue
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    ) : (
                      <span className="hidden text-text-faint sm:block">
                        <ArrowUpRight className="h-4 w-4" />
                      </span>
                    )}
                    <BrandMenu orgId={orgId} brand={b} canManage={canManage} onDelete={() => setDeleteTarget(b)} />
                  </div>
                ))}
              </div>
            )}

            {filtered.length === 0 && query.trim() && (
              <div className="mt-4 rounded-2xl border border-dashed border-line px-6 py-10 text-center">
                <Search className="mx-auto h-5 w-5 text-text-faint" />
                <p className="mt-3 text-sm font-semibold text-text">No brands match &quot;{query.trim()}&quot;.</p>
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  className="mt-2 text-[13px] font-medium text-text-muted underline decoration-line underline-offset-4 hover:text-text"
                >
                  Clear search
                </button>
              </div>
            )}
          </section>
        )}
      </main>

      <Modal open={deleteTarget !== null} onClose={closeDelete}>
        {deleteTarget && (
          <>
            <div className="border-b border-line px-4 py-5 sm:px-6">
              <ModalTitle>
                <h2 className="text-lg font-semibold text-red">Delete &quot;{deleteTarget.brand_name.trim()}&quot;?</h2>
              </ModalTitle>
              <p className="mt-1 text-sm leading-relaxed text-text-muted">
                This permanently deletes the brand and every competitor, prompt, and check result tracked under it. This can&apos;t be undone.
              </p>
            </div>

            <form action={deleteProject.bind(null, orgId, deleteTarget.id)}>
              <ModalRow label="Confirm" helper={`Type "${deleteTarget.brand_name.trim()}" to confirm.`}>
                <input
                  type="text"
                  value={confirmText}
                  onChange={(e) => setConfirmText(e.target.value)}
                  placeholder={deleteTarget.brand_name.trim()}
                  autoFocus
                  className="w-full rounded-lg border border-line bg-canvas px-3.5 py-2.5 text-sm text-text placeholder:text-text-faint focus:border-signal focus:outline-none"
                />
              </ModalRow>

              <div className="flex flex-wrap items-center justify-end gap-2 px-4 py-4 sm:px-6">
                <button
                  type="button"
                  onClick={closeDelete}
                  className="h-10 rounded-full border border-line px-4 text-sm font-medium text-text-muted transition-colors hover:text-text"
                >
                  Cancel
                </button>
                <DeleteBrandButton confirmed={confirmText.trim() === deleteTarget.brand_name.trim()} />
              </div>
            </form>
          </>
        )}
      </Modal>
    </div>
  );
}

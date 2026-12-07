"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Check, ChevronsUpDown, Plus } from "lucide-react";
import { EntityAvatar } from "@/components/ui/entity-avatar";

type Brand = { id: string; brand_name: string; domain?: string | null };

/** Brand sub-routes deeper than one segment that contain no ids. */
const STATIC_DEEP_SUFFIXES = new Set(["/prompts/new", "/reports/dashboard"]);

function BrandIcon({ name, domain, large = false }: { name: string; domain?: string | null; large?: boolean }) {
  const [failed, setFailed] = useState(false);
  if (!domain || failed) return <EntityAvatar name={name} size={large ? "sm" : "xs"} />;
  return (
    <span
      className={`grid shrink-0 place-items-center border border-line bg-paper ${
        large ? "h-8 w-8 rounded-[9px] shadow-[0_1px_2px_rgba(0,0,0,0.05)]" : "h-6 w-6 rounded-md"
      }`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- tiny remote favicon */}
      <img
        src={`https://www.google.com/s2/favicons?sz=64&domain=${domain}`}
        alt=""
        width={large ? 18 : 14}
        height={large ? 18 : 14}
        className={`${large ? "h-[18px] w-[18px]" : "h-3.5 w-3.5"} rounded-[2px] object-contain`}
        onError={() => setFailed(true)}
      />
    </span>
  );
}

export function BrandSwitcher({
  orgId,
  brands,
  currentBrandId,
  currentBrandName,
  variant = "header",
  onNavigate,
}: {
  orgId: string;
  brands: Brand[];
  currentBrandId: string;
  currentBrandName: string;
  variant?: "header" | "sidebar";
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const prefix = `/orgs/${orgId}/projects/${currentBrandId}`;
  // Switching brand keeps you on the same section (e.g. /visibility).
  // Only static sub-routes are kept whole; anything deeper (e.g. /prompts/<id>)
  // holds the old brand's ids, so fall back to its first segment.
  const rawSuffix = pathname?.startsWith(prefix) ? pathname.slice(prefix.length) : "";
  const suffix = STATIC_DEEP_SUFFIXES.has(rawSuffix) ? rawSuffix : rawSuffix.match(/^\/[^/]+/)?.[0] ?? "";
  const current = brands.find((b) => b.id === currentBrandId);

  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          aria-label={`Switch brand: ${currentBrandName}`}
          className={variant === "sidebar" ? "sidebar-brand-switcher group flex w-full min-w-0 items-center gap-2.5 rounded-[14px] border border-line/80 bg-paper p-3 text-left shadow-[0_2px_8px_-4px_rgb(24_36_59/0.16)] transition-all duration-200 outline-none hover:border-brand/30 hover:shadow-[0_4px_12px_-6px_rgb(17_17_17/0.2)] focus-visible:ring-2 focus-visible:ring-brand/30 data-[state=open]:border-brand/40 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:border-0 group-data-[collapsible=icon]:bg-transparent group-data-[collapsible=icon]:p-0 group-data-[collapsible=icon]:shadow-none" : "group flex h-10 min-w-0 items-center gap-2.5 rounded-xl border border-transparent py-1 pr-1 pl-1 text-left transition-all duration-200 outline-none hover:border-line hover:bg-paper hover:shadow-[0_1px_2px_rgba(0,0,0,0.05)] focus-visible:ring-2 focus-visible:ring-text/15 data-[state=open]:border-line data-[state=open]:bg-paper data-[state=open]:shadow-[0_6px_18px_-8px_rgba(0,0,0,0.2)]"}
        >
          <BrandIcon name={currentBrandName} domain={current?.domain} large />
          <span className={variant === "sidebar" ? "min-w-0 flex-1 leading-tight group-data-[collapsible=icon]:hidden" : "min-w-0 leading-tight"}>
            {variant === "sidebar" && <span className="mb-1 block text-[9px] font-medium uppercase tracking-[0.1em] text-text-faint">Current brand</span>}
            <span className={`block truncate text-[13px] font-semibold tracking-tight text-text ${variant === "header" ? "max-w-[6.5rem] sm:max-w-[10rem]" : ""}`}>{currentBrandName}</span>
            <span className={`mt-1 max-w-[10rem] truncate text-[11px] font-medium text-text-muted ${variant === "sidebar" ? "block" : "hidden sm:block"}`}>
              {current?.domain ?? "Brand"}
            </span>
          </span>
          <span className={`ml-0.5 grid h-7 w-6 shrink-0 place-items-center rounded-lg text-text-faint transition-colors group-hover:bg-canvas group-hover:text-text-muted group-data-[state=open]:bg-canvas group-data-[state=open]:text-text ${variant === "sidebar" ? "group-data-[collapsible=icon]:hidden" : ""}`}>
            <ChevronsUpDown className="h-3.5 w-3.5" />
          </span>
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="start"
          sideOffset={8}
          className="dropdown-content z-50 w-72 rounded-xl border border-line bg-paper p-1.5 shadow-[0_18px_40px_-16px_rgba(0,0,0,0.25)]"
        >
          <p className="px-2.5 pt-1.5 pb-2 text-[10.5px] font-semibold tracking-[0.12em] text-text-faint uppercase">Brands</p>
          {brands.map((brand) => {
            const isCurrent = brand.id === currentBrandId;
            return (
              <DropdownMenu.Item key={brand.id} asChild>
                <Link
                  href={`/orgs/${orgId}/projects/${brand.id}${suffix}`}
                  onClick={onNavigate}
                  className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm outline-none data-[highlighted]:bg-canvas ${isCurrent ? "bg-canvas/70" : ""}`}
                >
                  <BrandIcon name={brand.brand_name} domain={brand.domain} />
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate text-text ${isCurrent ? "font-semibold" : ""}`}>{brand.brand_name}</span>
                    {brand.domain && <span className="block truncate text-[11px] text-text-muted">{brand.domain}</span>}
                  </span>
                  {isCurrent && <Check className="h-4 w-4 shrink-0 text-text" />}
                </Link>
              </DropdownMenu.Item>
            );
          })}

          <DropdownMenu.Separator className="my-1.5 h-px bg-line" />
          <DropdownMenu.Item asChild>
            <Link
              href={`/orgs/${orgId}`}
              onClick={onNavigate}
              className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-text-muted outline-none data-[highlighted]:bg-canvas data-[highlighted]:text-text"
            >
              <Plus className="h-4 w-4" />
              Add or manage brands
            </Link>
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

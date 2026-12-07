"use client";

// Small building blocks shared by the Visibility, Share of Voice and
// Citations pages so the three read as one product.

import { useId, useState } from "react";
import Link from "next/link";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { ArrowDown, ArrowUp, Check, ChevronDown } from "lucide-react";
import { EntityAvatar } from "@/components/ui/entity-avatar";
import { faviconUrl, logoHost } from "@/lib/metrics/insight-filters";

export const panelClass = "surface-panel";
export const menuContentClass = "dropdown-content z-50 min-w-44 rounded-xl border border-line bg-paper p-1.5 shadow-[0_18px_40px_-16px_rgba(23,26,31,0.28)]";
export const menuItemClass =
  "flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-sm text-text outline-none hover:bg-canvas data-[highlighted]:bg-canvas";
export const ghostButtonClass =
  "inline-flex h-9 items-center gap-2 rounded-xl border border-line bg-paper px-3 text-[13px] font-medium text-text shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-colors hover:bg-canvas";
export const secondaryButtonClass =
  "inline-flex h-10 shrink-0 items-center gap-2 rounded-xl border border-line bg-paper px-4 text-sm font-medium text-text shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-colors hover:bg-canvas";

/** Theme-aware grey shades for monochrome multi-series charts. */
export const MONO_SHADES = [
  "color-mix(in srgb, var(--color-text) 55%, transparent)",
  "color-mix(in srgb, var(--color-text) 30%, transparent)",
  "color-mix(in srgb, var(--color-text) 42%, transparent)",
  "color-mix(in srgb, var(--color-text) 22%, transparent)",
  "color-mix(in srgb, var(--color-text) 65%, transparent)",
];

export function Eyebrow({ children }: { children: React.ReactNode }) {
  return <p className="text-[10px] font-semibold tracking-[0.12em] text-text-muted uppercase">{children}</p>;
}

export function DeltaChip({
  value,
  suffix,
  lowerIsBetter = false,
  variant = "chip",
}: {
  value: number | null;
  suffix: string;
  lowerIsBetter?: boolean;
  variant?: "chip" | "text";
}) {
  if (value === null || Number.isNaN(value)) {
    return variant === "text" ? <span className="text-xs text-text-faint">-</span> : null;
  }
  const good = value === 0 || (lowerIsBetter ? value < 0 : value > 0);
  const Icon = value < 0 ? ArrowDown : ArrowUp;
  // Gains wear the brand orange (as on the identity sheet's "+12 pp" pill); losses are rose.
  const tone = good ? "text-signal-strong" : "text-chart-negative";
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 text-xs font-semibold whitespace-nowrap tabular-nums ${tone} ${
        variant === "chip" ? `h-6 rounded-full px-2 ${good ? "bg-signal-wash" : "bg-chart-negative/10"}` : ""
      }`}
    >
      <Icon className="h-3 w-3" strokeWidth={2.5} />
      {Math.abs(value)}
      {suffix}
    </span>
  );
}

export function Sparkline({
  values,
  invert = false,
  stroke = "var(--color-signal)",
  fill = true,
  strokeWidth = 1.5,
  className = "h-12 w-28 sm:w-32",
}: {
  values: number[];
  invert?: boolean;
  stroke?: string;
  fill?: boolean;
  strokeWidth?: number;
  className?: string;
}) {
  const gradientId = `spark-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const line = values
    .map((v, i) => {
      const norm = (v - min) / span;
      const x = (i / (values.length - 1)) * 100;
      const y = 34 - (invert ? 1 - norm : norm) * 28;
      return `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(" ");
  return (
    <svg viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden className={`shrink-0 ${className}`}>
      {fill && (
        <>
          <defs>
            <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" style={{ stopColor: stroke, stopOpacity: 0.2 }} />
              <stop offset="100%" style={{ stopColor: stroke, stopOpacity: 0 }} />
            </linearGradient>
          </defs>
          <path d={`${line} L100 40 L0 40 Z`} fill={`url(#${gradientId})`} />
        </>
      )}
      <path d={line} fill="none" stroke={stroke} strokeWidth={strokeWidth} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function SelectMenu({
  label,
  options,
  value,
  onSelect,
}: {
  label: React.ReactNode;
  options: { value: string; label: string; href?: string }[];
  value: string;
  onSelect?: (value: string) => void;
}) {
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger className={ghostButtonClass}>
        {label}
        <ChevronDown className="h-3.5 w-3.5 text-text-muted" />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={6} className={menuContentClass}>
          {options.map((opt) => {
            const inner = (
              <>
                <Check className={`h-3.5 w-3.5 ${opt.value === value ? "text-text" : "text-transparent"}`} />
                {opt.label}
              </>
            );
            return opt.href ? (
              <DropdownMenu.Item key={opt.value} asChild className={menuItemClass}>
                <Link href={opt.href} scroll={false}>
                  {inner}
                </Link>
              </DropdownMenu.Item>
            ) : (
              <DropdownMenu.Item key={opt.value} className={menuItemClass} onSelect={() => onSelect?.(opt.value)}>
                {inner}
              </DropdownMenu.Item>
            );
          })}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

const LOGO_BOX = { sm: "h-8 w-8 rounded-lg", md: "h-10 w-10 rounded-xl", lg: "h-16 w-16 rounded-2xl" } as const;
const LOGO_IMG = { sm: 18, md: 22, lg: 36 } as const;

/** Favicon tile for a brand or domain, falling back to a letter avatar. */
export function BrandLogo({ name, domain, size = "md" }: { name: string; domain: string | null | undefined; size?: "sm" | "md" | "lg" }) {
  const [failed, setFailed] = useState(false);
  if (!domain || !logoHost(domain) || failed) return <EntityAvatar name={name} size={size === "lg" ? "xl" : size} />;
  return (
    <span
      className={`grid shrink-0 place-items-center border border-line bg-paper ${LOGO_BOX[size]} ${
        size === "lg" ? "shadow-[0_10px_24px_-16px_rgba(23,26,31,0.4)]" : ""
      }`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- remote favicon, not worth next/image's overhead */}
      <img
        src={faviconUrl(domain, 128)}
        alt={`${name} logo`}
        width={LOGO_IMG[size]}
        height={LOGO_IMG[size]}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        className="rounded-[3px] object-contain"
        onError={() => setFailed(true)}
      />
    </span>
  );
}

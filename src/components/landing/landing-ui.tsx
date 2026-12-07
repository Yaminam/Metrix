import Link from "next/link";
import { ArrowRight } from "lucide-react";

/** Shared primitives for the marketing page: one rhythm, one set of buttons. */

export function Container({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`mx-auto w-full max-w-6xl px-5 sm:px-6 lg:px-8 ${className}`}>{children}</div>;
}

/** Accent palette, the engine identity colours, reused as the page's colour system. */
export const ACCENTS = {
  green: "var(--color-engine-chatgpt)",
  blue: "var(--color-engine-gemini)",
  orange: "var(--color-engine-claude)",
  teal: "var(--color-engine-perplexity)",
  purple: "var(--color-engine-grok)",
} as const;

export type AccentKey = keyof typeof ACCENTS;

/** Soft tinted surface for icon tiles, chips and washes. */
export function tint(accent: AccentKey, amount = 12) {
  return `color-mix(in srgb, ${ACCENTS[accent]} ${amount}%, transparent)`;
}

export function Section({
  id,
  children,
  className = "",
  tone = "canvas",
  wash,
  full = false,
}: {
  id?: string;
  children: React.ReactNode;
  className?: string;
  tone?: "canvas" | "paper" | "ink";
  /** Very soft colour bloom behind the section, so pages never read flat grey. */
  wash?: AccentKey;
  /** Force the section to fill the viewport. Off by default: sections size to their content so tall screens get no dead bands. */
  full?: boolean;
}) {
  const toneClass = tone === "paper" ? "bg-paper" : tone === "ink" ? "bg-ink text-white" : "app-atmosphere";
  // Sections fill the screen so each reads as its own scene, but the page
  // scrolls freely, scroll-snapping fought the taller sections.
  const fullClass = full ? "flex min-h-[100svh] flex-col justify-center" : "";
  return (
    <section id={id} className={`relative overflow-hidden py-[clamp(80px,12vh,144px)] short:py-[clamp(48px,8vh,72px)] tiny:py-11 ${fullClass} ${toneClass} ${className}`}>
      {wash && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 -z-0 opacity-[0.55]"
          style={{
            backgroundImage: `radial-gradient(60% 45% at 15% 0%, ${tint(wash, 16)}, transparent 65%), radial-gradient(50% 40% at 90% 20%, ${tint(wash === "blue" ? "teal" : "blue", 12)}, transparent 65%)`,
          }}
        />
      )}
      <div className="relative">{children}</div>
    </section>
  );
}

export function Eyebrow({
  children,
  tone = "light",
  accent,
}: {
  children: React.ReactNode;
  tone?: "light" | "dark";
  accent?: AccentKey;
}) {
  if (accent) {
    return (
      <span
        className="inline-flex items-center gap-2 rounded-full px-3 py-1 text-[11px] font-semibold tracking-[0.14em] uppercase"
        style={{ backgroundColor: tint(accent, 14), color: ACCENTS[accent] }}
      >
        <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: ACCENTS[accent] }} />
        {children}
      </span>
    );
  }
  return (
    <p className={`text-[11px] font-semibold tracking-[0.16em] uppercase ${tone === "dark" ? "text-white/45" : "text-text-faint"}`}>
      {children}
    </p>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  description,
  align = "center",
  tone = "light",
  accent,
  className = "",
  as: Heading = "h2",
}: {
  eyebrow?: string;
  title: React.ReactNode;
  description?: React.ReactNode;
  align?: "center" | "left";
  tone?: "light" | "dark";
  accent?: AccentKey;
  className?: string;
  /** Heading level. A page whose only title is this heading should pass "h1". */
  as?: "h1" | "h2";
}) {
  return (
    <div className={`${align === "center" ? "mx-auto max-w-2xl text-center" : "max-w-2xl"} ${className}`}>
      {eyebrow && (
        <Eyebrow tone={tone} accent={accent}>
          {eyebrow}
        </Eyebrow>
      )}
      <Heading
        className={`mt-3 text-[26px] leading-[1.1] font-medium tracking-[-0.02em] text-balance sm:text-[32px] lg:text-[38px] ${
          tone === "dark" ? "text-white" : "text-text"
        }`}
      >
        {title}
      </Heading>
      {description && (
        <p className={`mt-3 text-[15px] leading-relaxed text-pretty ${tone === "dark" ? "text-white/60" : "text-text-muted"}`}>
          {description}
        </p>
      )}
    </div>
  );
}

const primaryBase =
  "group inline-flex h-12 items-center justify-center gap-2 rounded-full px-6 text-[15px] font-medium transition-all active:scale-[0.98]";

export function CtaPrimary({ href, children, className = "" }: { href: string; children: React.ReactNode; className?: string }) {
  return (
    <Link
      href={href}
      className={`${primaryBase} bg-text text-paper shadow-[0_14px_30px_-14px_rgba(29,29,31,0.75)] hover:shadow-[0_18px_38px_-14px_rgba(29,29,31,0.6)] ${className}`}
    >
      {children}
      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
    </Link>
  );
}

export function CtaGhost({ href, children, className = "" }: { href: string; children: React.ReactNode; className?: string }) {
  return (
    <Link
      href={href}
      className={`${primaryBase} border border-line bg-paper text-text shadow-[0_1px_2px_rgba(0,0,0,0.04)] hover:bg-canvas ${className}`}
    >
      {children}
    </Link>
  );
}

/** Hairline card used across feature sections. */
export function Panel({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`surface-panel ${className}`}>{children}</div>;
}

/** Soft frame for product UI mockups, reads as a screenshot without browser chrome clutter. */
export function ProductFrame({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={`relative overflow-hidden rounded-[20px] border border-line bg-paper shadow-[0_40px_80px_-40px_rgba(29,29,31,0.45),0_8px_24px_-16px_rgba(29,29,31,0.25)] ${className}`}
    >
      <div className="flex items-center gap-2 border-b border-line bg-canvas/70 px-4 py-2.5">
        <span className="h-2.5 w-2.5 rounded-full bg-line" />
        <span className="h-2.5 w-2.5 rounded-full bg-line" />
        <span className="h-2.5 w-2.5 rounded-full bg-line" />
        <span className="mx-auto rounded-md bg-paper px-3 py-0.5 text-[10px] text-text-faint">/dashboard</span>
      </div>
      {children}
    </div>
  );
}

/** Flags a page as draft copy pending legal/company review — never real policy on its own. */
export function DraftNotice({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-amber/30 bg-amber/10 px-4 py-3 text-[13px] leading-relaxed text-text">
      <span className="font-semibold">Draft — pending review.</span> {children}
    </div>
  );
}

/** Faint hairline grid used behind hero / CTA panels. */
export function GridBackdrop({ className = "" }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={`pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,var(--color-line)_1px,transparent_1px),linear-gradient(to_bottom,var(--color-line)_1px,transparent_1px)] bg-[size:56px_56px] opacity-50 ${className}`}
    />
  );
}

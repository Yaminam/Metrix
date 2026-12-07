import Link from "next/link";
import { ArrowRight, ChevronRight } from "lucide-react";
import { LogoMark } from "@/components/brand/logo";
import { cn } from "@/lib/utils";
import "./marketing.css";

/** Shared primitives for the marketing pages: one rhythm, one accent, one set of buttons. */

export function Container({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("mx-auto w-full max-w-6xl px-5 sm:px-6 lg:px-8", className)}>{children}</div>;
}

/**
 * Accent palette. Metrix has one accent (Orange); the other keys map onto Ink and Slate so older
 * callers that cycle through accents stay on brand instead of turning the page into a rainbow.
 */
export const ACCENTS = {
  green: "var(--color-signal-strong)",
  blue: "var(--color-text)",
  orange: "var(--color-signal)",
  teal: "var(--color-text-faint)",
  purple: "var(--color-signal-strong)",
} as const;

export type AccentKey = keyof typeof ACCENTS;

/** Soft tinted surface for icon tiles, chips and washes. */
export function tint(accent: AccentKey, amount = 12) {
  return `color-mix(in srgb, ${ACCENTS[accent]} ${amount}%, transparent)`;
}

type Tone = "canvas" | "paper" | "ink" | "sand" | "cloud";

const TONE_CLASS: Record<Tone, string> = {
  canvas: "mx-warm text-text",
  paper: "bg-paper text-text",
  ink: "mx-ink",
  sand: "mx-sand text-text",
  cloud: "bg-canvas text-text",
};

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
  tone?: Tone;
  /** A soft Orange bloom behind the section's top edge. Any key gives the same brand bloom. */
  wash?: AccentKey;
  /** Force the section to fill the viewport. Off by default: sections size to their content so tall screens get no dead bands. */
  full?: boolean;
}) {
  const fullClass = full ? "flex min-h-[100svh] flex-col justify-center" : "";
  return (
    <section
      id={id}
      className={`relative overflow-hidden py-[clamp(72px,11vh,136px)] short:py-[clamp(48px,8vh,72px)] tiny:py-11 ${fullClass} ${TONE_CLASS[tone]} ${className}`}
    >
      {wash && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 -z-0"
          style={{
            backgroundImage:
              "radial-gradient(55% 40% at 12% 0%, color-mix(in srgb, var(--color-signal) 9%, transparent), transparent 70%)",
          }}
        />
      )}
      <div className="relative">{children}</div>
    </section>
  );
}

/** Section label: a short Orange rule and tracked capitals, as on the landing page. */
export function Eyebrow({
  children,
  tone = "light",
  className = "",
}: {
  children: React.ReactNode;
  tone?: "light" | "dark";
  /** Kept for older callers; every eyebrow now uses the brand accent. */
  accent?: AccentKey;
  className?: string;
}) {
  return (
    <p
      className={`inline-flex items-center gap-2.5 text-[11.5px] font-bold tracking-[0.16em] uppercase ${
        tone === "dark" ? "text-[#FF8A6B]" : "text-signal-strong"
      } ${className}`}
    >
      <span aria-hidden className={`h-[2px] w-5 rounded-full ${tone === "dark" ? "bg-[#F05A36]" : "bg-signal"}`} />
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
        className={`mx-title mt-4 text-[30px] sm:text-[38px] lg:text-[46px] ${tone === "dark" ? "text-white" : "text-text"}`}
      >
        {title}
      </Heading>
      {description && (
        <p
          className={`mt-4 text-[16px] leading-relaxed text-pretty ${align === "center" ? "mx-auto max-w-xl" : "max-w-xl"} ${
            tone === "dark" ? "text-white/65" : "text-text-muted"
          }`}
        >
          {description}
        </p>
      )}
    </div>
  );
}

/** Breadcrumb trail for subpages. The last item is the current page. */
export function Breadcrumbs({ items, tone = "light" }: { items: { label: string; href?: string }[]; tone?: "light" | "dark" }) {
  return (
    <nav aria-label="Breadcrumb" className={`flex flex-wrap items-center gap-1.5 text-[12.5px] ${tone === "dark" ? "text-white/50" : "text-text-faint"}`}>
      {items.map((item, i) => (
        <span key={`${i}-${item.label}`} className="inline-flex items-center gap-1.5">
          {i > 0 && <ChevronRight aria-hidden className="h-3 w-3 opacity-70" />}
          {item.href ? (
            <Link href={item.href} className={`transition-colors ${tone === "dark" ? "hover:text-white" : "hover:text-text"}`}>
              {item.label}
            </Link>
          ) : (
            <span aria-current="page" className={tone === "dark" ? "text-white/80" : "text-text-muted"}>
              {item.label}
            </span>
          )}
        </span>
      ))}
    </nav>
  );
}

/**
 * The opening block of a subpage: warm paper, an eyebrow, a heavy Manrope headline and a lede.
 * `children` sits under the lede (CTAs, meta lines); `aside` takes the right column on desktop.
 */
export function PageHero({
  eyebrow,
  title,
  lede,
  breadcrumbs,
  children,
  aside,
  className = "",
  narrow = false,
}: {
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
  lede?: React.ReactNode;
  breadcrumbs?: { label: string; href?: string }[];
  children?: React.ReactNode;
  aside?: React.ReactNode;
  className?: string;
  /** Single centred-left column for reading pages (legal, about). */
  narrow?: boolean;
}) {
  return (
    <section className={`mx-warm relative overflow-hidden pt-32 pb-14 md:pt-36 md:pb-20 ${className}`}>
      <div aria-hidden className="mx-grid-fade pointer-events-none absolute inset-0" />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-[420px]"
        style={{ backgroundImage: "radial-gradient(48% 70% at 82% 0%, color-mix(in srgb, var(--color-signal) 10%, transparent), transparent 72%)" }}
      />
      <Container className={`relative ${narrow ? "max-w-3xl" : ""}`}>
        {breadcrumbs && <Breadcrumbs items={breadcrumbs} />}
        <div className={`${breadcrumbs ? "mt-8" : ""} ${aside ? "grid gap-12 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:items-center lg:gap-14" : ""}`}>
          <div>
            {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
            <h1 className={`mx-display mt-5 text-text ${narrow ? "text-[38px] sm:text-[50px]" : "text-[40px] sm:text-[52px] lg:text-[56px]"}`}>{title}</h1>
            {lede && <p className="mt-5 max-w-xl text-[17px] leading-relaxed text-pretty text-text-muted">{lede}</p>}
            {children}
          </div>
          {aside}
        </div>
      </Container>
    </section>
  );
}

const ctaBase =
  "group inline-flex h-12 items-center justify-center gap-2 rounded-full px-6 text-[15px] font-semibold transition-[transform,box-shadow,background-color] duration-200 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2";

/** Ink pill with an Orange arrow, the landing page's main action. */
export function CtaPrimary({ href, children, className = "" }: { href: string; children: React.ReactNode; className?: string }) {
  return (
    <Link
      href={href}
      className={`${ctaBase} bg-[linear-gradient(164deg,#3d4248,#171a1f_55%)] text-white shadow-[inset_0_1px_1px_rgba(255,255,255,0.25),0_14px_30px_-14px_rgba(23,26,31,0.8)] hover:shadow-[inset_0_1px_1px_rgba(255,255,255,0.25),0_18px_38px_-14px_rgba(23,26,31,0.7)] dark:bg-[linear-gradient(164deg,#ffffff,#e9eaec)] dark:text-[#171A1F] ${className}`}
    >
      {children}
      <ArrowRight className="h-4 w-4 text-[#F05A36] transition-transform group-hover:translate-x-0.5" />
    </Link>
  );
}

/** Orange pill, for actions on Ink bands. */
export function CtaAccent({ href, children, className = "" }: { href: string; children: React.ReactNode; className?: string }) {
  return (
    <Link
      href={href}
      className={`${ctaBase} bg-[#F05A36] text-white shadow-[inset_0_1px_1px_rgba(255,255,255,0.3),0_16px_34px_-16px_rgba(240,90,54,0.85)] hover:bg-[#E14E2B] ${className}`}
    >
      {children}
      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
    </Link>
  );
}

export function CtaGhost({
  href,
  children,
  className = "",
  tone = "light",
}: {
  href: string;
  children: React.ReactNode;
  className?: string;
  tone?: "light" | "dark";
}) {
  return (
    <Link
      href={href}
      className={`${ctaBase} ${
        tone === "dark"
          ? "border border-white/20 bg-white/[0.04] text-white hover:border-white/35 hover:bg-white/[0.08]"
          : "mx-hairline border bg-paper text-text shadow-[0_1px_2px_rgba(23,26,31,0.05)] hover:border-text/25"
      } ${className}`}
    >
      {children}
    </Link>
  );
}

/** Hairline card used across feature sections. */
export function Panel({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`mx-card ${className}`}>{children}</div>;
}

/** Card header row used on illustrative product cards: Orange mark, brand name, "Illustrative data". */
export function SampleHeader({ brand = "Northwind Running", note = "Illustrative data" }: { brand?: string; note?: string }) {
  return (
    <div className="mx-hairline flex items-center justify-between gap-3 border-b px-5 py-3.5">
      <span className="inline-flex items-center gap-2 text-[14px] font-semibold text-text">
        <LogoMark className="h-[15px] w-auto text-[#F05A36]" />
        {brand}
      </span>
      <span className="text-[11.5px] text-text-faint">{note}</span>
    </div>
  );
}

/** Soft frame for product UI mockups, reads as a screenshot without browser chrome clutter. */
export function ProductFrame({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`mx-card mx-card-lift relative overflow-hidden ${className}`}>
      <div className="mx-hairline flex items-center gap-2 border-b bg-canvas/70 px-4 py-2.5">
        <span className="h-2.5 w-2.5 rounded-full bg-[#F05A36]" />
        <span className="h-2.5 w-2.5 rounded-full bg-text-faint/40" />
        <span className="h-2.5 w-2.5 rounded-full bg-text-faint/40" />
        <span className="mx-auto rounded-md bg-paper px-3 py-0.5 text-[10px] text-text-faint">metrix / dashboard</span>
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
  return <div aria-hidden className={`mx-grid-fade pointer-events-none absolute inset-0 ${className}`} />;
}

/**
 * The closing Ink band used across subpages: a heavy headline, Orange CTA, a ghost link and the
 * oversized Orange mark from the identity sheet.
 */
export function InkCta({
  title,
  body,
  primary,
  secondary,
  note,
}: {
  title: React.ReactNode;
  body?: React.ReactNode;
  primary: { href: string; label: string };
  secondary?: { href: string; label: string };
  note?: React.ReactNode;
}) {
  return (
    <section className="mx-ink overflow-hidden py-[clamp(72px,11vh,128px)]">
      <div aria-hidden className="mx-grid-fade pointer-events-none absolute inset-0" />
      <Container className="relative grid items-center gap-12 lg:grid-cols-[minmax(0,1fr)_auto]">
        <div className="max-w-2xl">
          <h2 className="mx-display text-[38px] text-white sm:text-[52px] lg:text-[60px]">{title}</h2>
          {body && <p className="mt-5 max-w-xl text-[16.5px] leading-relaxed text-white/70">{body}</p>}
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <CtaAccent href={primary.href}>{primary.label}</CtaAccent>
            {secondary && (
              <CtaGhost href={secondary.href} tone="dark">
                {secondary.label}
              </CtaGhost>
            )}
          </div>
          {note && <p className="mt-4 text-[13px] text-white/50">{note}</p>}
        </div>
        <LogoMark className="hidden h-auto w-[220px] text-[#F05A36] lg:block xl:w-[260px]" />
      </Container>
    </section>
  );
}

/**
 * A reading page (legal, policy, about): a narrow warm hero, then the document on white paper set in
 * the `mx-prose` measure. Children are plain sections of h2 / p / ul.
 */
export function DocPage({
  eyebrow,
  title,
  lede,
  meta,
  breadcrumbs,
  children,
}: {
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
  lede?: React.ReactNode;
  meta?: React.ReactNode;
  breadcrumbs?: { label: string; href?: string }[];
  children: React.ReactNode;
}) {
  return (
    <>
      <PageHero narrow eyebrow={eyebrow} title={title} lede={lede} breadcrumbs={breadcrumbs} className="!pb-12 md:!pb-14">
        {meta && <p className="mt-5 text-[13px] text-text-faint">{meta}</p>}
      </PageHero>
      <section className="mx-hairline border-t bg-paper py-14 md:py-20">
        <Container className="max-w-3xl">
          <div className="mx-prose">{children}</div>
        </Container>
      </section>
    </>
  );
}

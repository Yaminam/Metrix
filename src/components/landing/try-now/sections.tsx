import Image from "next/image";
import { MARKETED_ENGINES } from "@/lib/engines";
import { Container, CtaGhost, CtaPrimary, Eyebrow, Section } from "../landing-ui";
import { Parallax, PauseOffscreen, PointerField, RevealHeading } from "./interactions";
import { TryNowHeroPreview } from "./hero-preview";
import { TryNowHeroBackdrop } from "./hero-backdrop";
import { RoleSwitcher } from "./role-switcher";
import { EngineExplorer, type EngineFacts } from "./engine-explorer";
import { SearchShift } from "./search-shift";
import { CapabilitiesBento } from "./capabilities-bento";
import { IndustryExplorer } from "./industry-explorer";
import { TestimonialCarousel } from "./testimonial-carousel";
import { TryNowFinalCtaPanel } from "./final-cta";
import { getPlatformFacts } from "@/lib/marketing-content";
import { SIGNAL_GREEN } from "@/components/brand/logo";

/**
 * Skeleton for /platform/try-now. Section order follows the inspo layout:
 * hero with two CTAs, press strip, logo marquee, role-based feature rows, platform grid,
 * dark stat quote, capability showcase, industry grid, testimonials, (pricing + FAQ from
 * the shared components), final CTA. All copy and visuals are placeholders.
 */

export function TryNowHero({ isAuthenticated }: { isAuthenticated: boolean }) {
  return (
    <section className="app-atmosphere relative overflow-hidden">
      <PointerField className="relative pt-28 pb-16 md:pt-36 md:pb-20">
      <TryNowHeroBackdrop />
      <Container className="relative flex flex-col items-center text-center">
        <Eyebrow accent="green">AI search visibility</Eyebrow>
        <h1 className="mt-5 max-w-3xl text-[38px] leading-[1.05] font-bold tracking-[-0.035em] text-balance text-text sm:text-[58px]">
          Be the brand{" "}
          <span className="relative isolate whitespace-nowrap">
            <span aria-hidden className="absolute inset-x-0 bottom-[0.08em] -z-10 h-[0.32em] rounded-full" style={{ backgroundColor: SIGNAL_GREEN }} />
            AI recommends
          </span>
        </h1>
        <p className="mt-5 text-[18px] font-medium text-text-muted">Track it. Fix it. Get picked by every AI assistant.</p>
        <div className="mt-9 flex w-full max-w-xs flex-col items-stretch gap-3 sm:w-auto sm:max-w-none sm:flex-row sm:items-center">
          {isAuthenticated ? (
            <CtaPrimary href="/dashboard">Open your dashboard</CtaPrimary>
          ) : (
            <>
              <CtaPrimary href="/signup" className="w-full sm:w-auto">
                Try it free
              </CtaPrimary>
              <CtaGhost href="/login" className="w-full sm:w-auto">
                Log in
              </CtaGhost>
            </>
          )}
        </div>
        <Parallax tilt={[3, 4]} className="mt-14 w-full max-w-5xl">
          <TryNowHeroPreview />
        </Parallax>
      </Container>
      </PointerField>
    </section>
  );
}

type Customer = { name: string; logo?: { src: string; width: number; height: number; className: string }; mark?: string };

// Logos are taken from each company's own site (public/logos/customers). Where a site only
// has an icon, the icon sits next to the name.
const CUSTOMERS: Customer[] = [
  { name: "FounderCentral", mark: "/logos/customers/foundercentral-mark.png" },
  { name: "Ongrid", logo: { src: "/logos/customers/ongrid.png", width: 486, height: 160, className: "h-7" } },
  { name: "Ujjwalaa", logo: { src: "/logos/customers/ujjwalaa.png", width: 271, height: 140, className: "h-10" } },
  { name: "Garage Collective", logo: { src: "/logos/customers/garage-collective.png", width: 214, height: 64, className: "h-9" } },
  { name: "Moneygence", logo: { src: "/logos/customers/moneygence.png", width: 278, height: 80, className: "h-9" } },
  { name: "GC Pulse", mark: "/logos/customers/gcpulse-mark.svg" },
  { name: "Sia Solar", logo: { src: "/logos/customers/sia-solar.png", width: 385, height: 160, className: "h-8" } },
  { name: "Garage Productions", logo: { src: "/logos/customers/garage-productions.png", width: 333, height: 160, className: "h-14" } },
  { name: "Utkarsh Small Finance Bank", logo: { src: "/logos/customers/utkarsh.png", width: 798, height: 136, className: "h-8" } },
  { name: "YASA Group", logo: { src: "/logos/customers/yasa-group.png", width: 200, height: 76, className: "h-9" } },
  { name: "Splendor Group", logo: { src: "/logos/customers/splendor-group.png", width: 285, height: 85, className: "h-9" } },
];

function CustomerLogo({ customer: c }: { customer: Customer }) {
  return (
    <li className="flex h-12 shrink-0 items-center px-9 transition duration-300 [@media(hover:hover)]:opacity-60 [@media(hover:hover)]:grayscale [@media(hover:hover)]:hover:opacity-100 [@media(hover:hover)]:hover:grayscale-0 [@media(hover:hover)]:dark:invert [@media(hover:hover)]:dark:hover:invert-0">
      {c.logo ? (
        <Image src={c.logo.src} alt={c.name} width={c.logo.width} height={c.logo.height} className={`${c.logo.className} w-auto`} />
      ) : (
        <span className="flex items-center gap-2.5 text-text">
          {c.mark && <Image src={c.mark} alt="" width={32} height={32} className="h-7 w-7 rounded-lg" />}
          <span className="text-[18px] font-bold tracking-[-0.02em] whitespace-nowrap">{c.name}</span>
        </span>
      )}
    </li>
  );
}

/** Customer marquee; the list is rendered twice so the -50% loop is seamless. */
export function LogoMarquee() {
  return (
    <PauseOffscreen className="border-y border-line bg-paper py-8">
      <Container>
        <p className="text-center text-[13px] text-text-muted">Trusted by teams at</p>
      </Container>
      <div className="mt-6 overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_12%,black_88%,transparent)]">
        <div className="animate-tn-marquee flex w-max">
          <ul className="flex">
            {CUSTOMERS.map((c) => (
              <CustomerLogo key={c.name} customer={c} />
            ))}
          </ul>
          <ul className="flex" aria-hidden>
            {CUSTOMERS.map((c) => (
              <CustomerLogo key={c.name} customer={c} />
            ))}
          </ul>
        </div>
      </div>
    </PauseOffscreen>
  );
}

export function RoleSections() {
  return (
    <Section full={false} tone="paper">
      <Container>
        <RevealHeading
          eyebrow="Built for your team"
          title="One platform for everyone who owns how AI talks about you"
          description="Same data, different jobs. Pick your role to see what you get."
        />
        <RoleSwitcher />
      </Container>
    </Section>
  );
}

const ENGINE_FACTS = Object.fromEntries(MARKETED_ENGINES.map((id) => [id, getPlatformFacts(id)])) as EngineFacts;

/** Interactive engine orbit with per-engine API, models and demo numbers. */
export function PlatformGrid() {
  return (
    <Section full={false}>
      <Container>
        <RevealHeading
          eyebrow="Platforms"
          title="Five assistants. One dashboard."
          description="Each engine is asked through its official API, and the full answer is kept for every check. Tap or hover an engine to look inside."
        />
        <EngineExplorer facts={ENGINE_FACTS} />
      </Container>
    </Section>
  );
}

/** Scroll-driven stat band. */
export function StatQuote() {
  return <SearchShift />;
}

export function CapabilityShowcase() {
  return (
    <Section full={false} tone="paper">
      <Container>
        <RevealHeading
          eyebrow="From insight to action"
          title="Know why AI picks a competitor. Then change it."
          description="Every number comes with the reason behind it and the next step. Pick one to see it work."
        />
        <CapabilitiesBento />
      </Container>
    </Section>
  );
}

export function IndustryGrid() {
  return (
    <Section full={false}>
      <Container>
        <RevealHeading
          eyebrow="Industries"
          title="Every category has its own AI shortlist"
          description="Pick your space to see what buyers ask, what the answers lean on, and what to watch."
        />
        <IndustryExplorer />
      </Container>
    </Section>
  );
}

/** Customer stories. Quotes are slots in testimonial-carousel.tsx until real, approved ones exist. */
export function Testimonials() {
  return (
    <Section full={false} tone="paper">
      <Container>
        <RevealHeading eyebrow="Customers" title="Teams already showing up in AI answers" description="How brands use MentionIndex to get named, ranked and recommended." />
        <TestimonialCarousel />
      </Container>
    </Section>
  );
}

export function TryNowFinalCta({ isAuthenticated }: { isAuthenticated: boolean }) {
  return <TryNowFinalCtaPanel isAuthenticated={isAuthenticated} />;
}

"use client";

import { useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowUpRight } from "lucide-react";
import { MARKETED_ENGINES, ENGINE_META, type MarketedEngineId } from "@/config/engines";
import type { MarketingPageContent } from "@/content/marketing";
import { getExtras, type MarketingExtras } from "@/content/marketing-extras";
import type { PageSeo } from "@/content/marketing-seo";
import { Reveal, RevealGroup, fadeUpItem, EASE, Counter } from "./motion-primitives";
import { EngineLogo } from "@/components/brand/engine-logo";
import { Container, CtaGhost, CtaPrimary, Eyebrow, InkCta, PageHero, SampleHeader, Section } from "./landing-ui";

const SAMPLE_SCORES: Record<MarketedEngineId, number> = {
  chatgpt: 74,
  gemini: 61,
  claude: 55,
  perplexity: 48,
  grok: 33,
};

/** The illustrative product card in the hero: one headline score, then the other engines as bars. */
function HeroCard({ content }: { content: MarketingPageContent }) {
  const focus = content.heroEngineFocus;
  const secondary = MARKETED_ENGINES.filter((id) => id !== focus).slice(0, 3);

  return (
    <Reveal delay={0.12}>
      <div className="relative">
        <span
          aria-hidden
          className="pointer-events-none absolute -inset-6 -z-10 rounded-[36px] blur-3xl"
          style={{ backgroundColor: "color-mix(in srgb, var(--color-signal) 12%, transparent)" }}
        />
        <div className="mx-card mx-card-lift overflow-hidden">
          <SampleHeader />
          <div className="p-6">
            <div className="flex items-center gap-3">
              <span className="mx-hairline grid h-11 w-11 shrink-0 place-items-center rounded-2xl border bg-canvas">
                <EngineLogo id={focus} variant="brand" className="h-5 w-5 text-text" />
              </span>
              <p className="text-[13px] font-semibold text-text-muted">
                {content.heroStatLabel} · {ENGINE_META[focus].label}
              </p>
            </div>
            <p className="mx-display mt-5 flex items-baseline gap-3 text-[68px] text-text tabular-nums">
              <Counter value={content.heroStatValue} suffix="%" />
              <span className="rounded-full bg-signal-wash px-2.5 py-1 text-[13px] font-bold tracking-normal text-signal-strong">+12 pp</span>
            </p>

            <div className="mx-hairline mt-6 space-y-3 border-t pt-5">
              {secondary.map((id, i) => (
                <div key={id} className="flex items-center gap-3">
                  <EngineLogo id={id} variant="brand" className="h-4 w-4 shrink-0" />
                  <span className="w-20 shrink-0 text-[13px] text-text-muted">{ENGINE_META[id].label}</span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-canvas">
                    <motion.div
                      className="h-full rounded-full bg-signal"
                      style={{ opacity: 1 - i * 0.22 }}
                      initial={{ width: 0 }}
                      whileInView={{ width: `${SAMPLE_SCORES[id]}%` }}
                      viewport={{ once: true }}
                      transition={{ duration: 0.8, ease: EASE, delay: i * 0.08 }}
                    />
                  </div>
                  <span className="w-9 shrink-0 text-right text-[12.5px] font-semibold text-text tabular-nums">{SAMPLE_SCORES[id]}%</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </Reveal>
  );
}

function MarketingHero({ content }: { content: MarketingPageContent }) {
  return (
    <PageHero
      breadcrumbs={[{ label: "Home", href: "/" }, { label: content.kicker, href: "/#product" }, { label: content.eyebrow }]}
      eyebrow={content.eyebrow}
      title={content.headline}
      lede={content.subhead}
      aside={<HeroCard content={content} />}
    >
      <div className="mt-8 flex flex-wrap items-center gap-3">
        <CtaPrimary href="/signup">{content.primaryCta}</CtaPrimary>
        <CtaGhost href="/pricing">{content.secondaryCta}</CtaGhost>
      </div>
      <p className="mt-4 text-[13px] text-text-faint">{content.microCopy}</p>
    </PageHero>
  );
}

/**
 * The answer-first block. It states the question the page exists to answer and
 * answers it in one self-contained paragraph, with the supporting facts as
 * separate short statements. This is the part built to be quoted: it is plain
 * server-rendered text, it needs no JavaScript to read, and the same wording is
 * mirrored into the page's JSON-LD so an assistant reading either gets the same
 * answer.
 */
function AnswerSection({ seo }: { seo: PageSeo }) {
  return (
    <Section tone="paper" className="!py-[clamp(64px,9vh,112px)]">
      <Container>
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)] lg:gap-16">
          <div>
            <Eyebrow>Quick answer</Eyebrow>
            <h2 className="mx-title mt-4 text-[30px] text-text sm:text-[40px]">{seo.question}</h2>
            <p className="mt-6 max-w-2xl border-l-2 border-signal pl-5 text-[17px] leading-relaxed text-text">{seo.answer}</p>
          </div>

          <ol className="mx-card divide-y divide-[var(--mx-hair)] self-start">
            {seo.facts.map((fact, i) => (
              <li key={fact} className="flex gap-4 px-6 py-5">
                <span className="font-mono text-[12px] font-semibold text-signal-strong tabular-nums">{String(i + 1).padStart(2, "0")}</span>
                <p className="text-[14.5px] leading-relaxed text-text-muted">{fact}</p>
              </li>
            ))}
          </ol>
        </div>
      </Container>
    </Section>
  );
}

function MetricsSection({ extras }: { extras: MarketingExtras }) {
  return (
    <Section tone="ink" className="!py-[clamp(64px,9vh,112px)]">
      <Container>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <Eyebrow tone="dark">Illustrative data</Eyebrow>
            <h2 className="mx-title mt-4 max-w-xl text-[30px] text-white sm:text-[40px]">{extras.metricsTitle}</h2>
          </div>
          <span className="text-[12.5px] text-white/45">Sample figures, shown for illustration</span>
        </div>

        <RevealGroup className="mt-10 grid gap-px overflow-hidden rounded-[22px] border border-white/10 bg-white/10 sm:grid-cols-2 lg:grid-cols-4">
          {extras.metrics.map((metric, i) => (
            <motion.div key={metric.label} variants={fadeUpItem} className="bg-[#171A1F] p-6">
              <p className="text-[11px] font-bold tracking-[0.14em] text-white/50 uppercase">{metric.label}</p>
              <p className={`mx-display mt-4 text-[46px] tabular-nums ${i === 0 ? "text-[#F05A36]" : "text-white"}`}>{metric.value}</p>
              <p className="mt-3 text-[13.5px] leading-relaxed text-white/60">{metric.note}</p>
            </motion.div>
          ))}
        </RevealGroup>
      </Container>
    </Section>
  );
}

function WhySection({ content }: { content: MarketingPageContent }) {
  return (
    <Section tone="canvas">
      <Container>
        <div className="grid gap-10 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:gap-16">
          <div className="lg:sticky lg:top-28 lg:self-start">
            <Eyebrow>Why it matters</Eyebrow>
            <h2 className="mx-title mt-4 text-[30px] text-text sm:text-[40px]">{content.whyTitle}</h2>
            <p className="mt-4 text-[16px] leading-relaxed text-text-muted">{content.whyIntro}</p>
          </div>

          <RevealGroup className="mx-card divide-y divide-[var(--mx-hair)]">
            {content.whyPoints.map((point, i) => (
              <motion.div key={i} variants={fadeUpItem} className="flex gap-5 px-6 py-6">
                <span className="mx-display w-8 shrink-0 text-[22px] text-signal tabular-nums">{String(i + 1).padStart(2, "0")}</span>
                <p className="text-[15px] leading-relaxed text-text">{point}</p>
              </motion.div>
            ))}
          </RevealGroup>
        </div>
      </Container>
    </Section>
  );
}

function HowSection({ content }: { content: MarketingPageContent }) {
  return (
    <Section tone="paper">
      <Container>
        <div className="max-w-2xl">
          <Eyebrow>How it works</Eyebrow>
          <h2 className="mx-title mt-4 text-[30px] text-text sm:text-[40px]">{content.howTitle}</h2>
          <p className="mt-4 text-[16px] leading-relaxed text-text-muted">{content.howIntro}</p>
        </div>

        <RevealGroup className="mt-12 grid gap-10 md:grid-cols-3 md:gap-8">
          {content.howSteps.map((step, i) => (
            <motion.div key={step.title} variants={fadeUpItem} className="mx-hairline relative border-t pt-6">
              <span aria-hidden className="absolute -top-px left-0 h-[2px] w-12 bg-signal" />
              <p className="font-mono text-[13px] font-semibold text-text-faint">{String(i + 1).padStart(2, "0")}</p>
              <h3 className="mx-title mt-3 text-[22px] text-text">{step.title}</h3>
              <p className="mt-3 text-[15px] leading-relaxed text-text-muted">{step.body}</p>
            </motion.div>
          ))}
        </RevealGroup>

        {content.techPanel && (
          <Reveal delay={0.15} className="mx-card mt-12 overflow-hidden">
            <dl className="divide-y divide-[var(--mx-hair)]">
              {content.techPanel.map((fact) => (
                <div key={fact.label} className="grid gap-1 px-6 py-4 sm:grid-cols-[220px_1fr] sm:gap-6">
                  <dt className="text-[11px] font-bold tracking-[0.14em] text-text-faint uppercase">{fact.label}</dt>
                  <dd className="text-[14.5px] text-text">{fact.value}</dd>
                </div>
              ))}
            </dl>
          </Reveal>
        )}
      </Container>
    </Section>
  );
}

function UseCasesSection({ extras }: { extras: MarketingExtras }) {
  return (
    <Section tone="sand">
      <Container>
        <Eyebrow>Who it&apos;s for</Eyebrow>
        <h2 className="mx-title mt-4 max-w-2xl text-[30px] text-text sm:text-[40px]">{extras.useCasesTitle}</h2>

        <RevealGroup className="mt-10 grid gap-4 md:grid-cols-3">
          {extras.useCases.map((useCase) => (
            <motion.div key={useCase.title} variants={fadeUpItem} className="mx-card p-6">
              <span aria-hidden className="block h-2.5 w-2.5 rounded-[2px] bg-signal" />
              <p className="mt-5 text-[17px] font-bold tracking-[-0.015em] text-text">{useCase.title}</p>
              <p className="mt-2 text-[14.5px] leading-relaxed text-text-muted">{useCase.body}</p>
            </motion.div>
          ))}
        </RevealGroup>
      </Container>
    </Section>
  );
}

function FaqSection({ content }: { content: MarketingPageContent }) {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <Section tone="paper">
      <Container>
        <div className="grid gap-10 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-16">
          <div>
            <Eyebrow>FAQ</Eyebrow>
            <h2 className="mx-title mt-4 text-[30px] text-text sm:text-[40px]">Frequently asked questions</h2>
          </div>

          <ul className="mx-hairline border-b">
            {content.faq.map((item, i) => {
              const isOpen = open === i;
              return (
                <li key={item.q} className="mx-hairline border-t" data-open={isOpen}>
                  <button
                    type="button"
                    onClick={() => setOpen(isOpen ? null : i)}
                    aria-expanded={isOpen}
                    className="flex w-full items-center justify-between gap-5 py-5 text-left font-display text-[17px] font-bold tracking-[-0.015em] text-text"
                  >
                    {item.q}
                    <i aria-hidden className="mx-plus" />
                  </button>
                  {/* The answer stays mounted whether or not the row is open,
                      so crawlers and assistants read every answer on the page
                      instead of only the one that happens to start expanded. */}
                  <motion.div
                    initial={false}
                    animate={{ height: isOpen ? "auto" : 0, opacity: isOpen ? 1 : 0 }}
                    transition={{ duration: 0.28, ease: EASE }}
                    className="overflow-hidden"
                    aria-hidden={!isOpen}
                  >
                    <p className="pr-8 pb-6 text-[15px] leading-relaxed text-text-muted">{item.a}</p>
                  </motion.div>
                </li>
              );
            })}
          </ul>
        </div>
      </Container>
    </Section>
  );
}

function RelatedSection({ content }: { content: MarketingPageContent }) {
  return (
    <Section tone="canvas" className="!py-[clamp(56px,8vh,96px)]">
      <Container>
        <Eyebrow>Keep exploring</Eyebrow>
        <h2 className="mx-title mt-4 text-[26px] text-text sm:text-[32px]">Related pages</h2>

        <RevealGroup className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {content.related.map((link) => (
            <motion.div key={link.href} variants={fadeUpItem}>
              <Link
                href={link.href}
                className="mx-card group flex h-full items-start gap-4 p-5 transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-[var(--mx-lift-shadow)]"
              >
                <span className="mx-hairline grid h-10 w-10 shrink-0 place-items-center rounded-xl border bg-canvas text-text">
                  {link.engineId ? (
                    <EngineLogo id={link.engineId} variant="brand" className="h-[18px] w-[18px]" />
                  ) : (
                    <span aria-hidden className="h-2.5 w-2.5 rounded-[2px] bg-signal" />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold text-text">{link.title}</span>
                  <span className="mt-1 block text-[13px] leading-relaxed text-text-muted">{link.subtitle}</span>
                </span>
                <ArrowUpRight className="h-4 w-4 shrink-0 text-text-faint transition-colors group-hover:text-signal-strong" />
              </Link>
            </motion.div>
          ))}
        </RevealGroup>
      </Container>
    </Section>
  );
}

export function MarketingPage({ content, seo }: { content: MarketingPageContent; seo?: PageSeo }) {
  const extras = getExtras(content.slug);
  return (
    <>
      <MarketingHero content={content} />
      {seo && <AnswerSection seo={seo} />}
      {extras && <MetricsSection extras={extras} />}
      <WhySection content={content} />
      <HowSection content={content} />
      {extras && <UseCasesSection extras={extras} />}
      <FaqSection content={content} />
      <RelatedSection content={content} />
      <InkCta
        title={content.finalCtaTitle}
        body={content.finalCtaBody}
        primary={{ href: "/signup", label: "Get started free" }}
        secondary={{ href: "/pricing", label: "See pricing" }}
        note="Free 7-day trial. No card required."
      />
    </>
  );
}

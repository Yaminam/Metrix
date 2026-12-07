"use client";

import { useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight, ChevronDown, ChevronRight, Users } from "lucide-react";
import { MARKETED_ENGINES, ENGINE_META, type MarketedEngineId } from "@/lib/engines";
import type { MarketingPageContent } from "@/lib/marketing-content";
import { getExtras, type MarketingExtras } from "@/lib/marketing-extras";
import type { PageSeo } from "@/lib/marketing-seo";
import { Reveal, RevealGroup, fadeUpItem, EASE, Counter } from "./motion-primitives";
import { EngineLogo } from "./engine-logo";
import { ACCENTS, Container, Eyebrow, Section, tint, type AccentKey } from "./landing-ui";

const SAMPLE_SCORES: Record<MarketedEngineId, number> = {
  chatgpt: 74,
  gemini: 61,
  claude: 55,
  perplexity: 48,
  grok: 33,
};

const CYCLE: AccentKey[] = ["blue", "purple", "teal", "orange", "green"];

function MarketingHero({ content }: { content: MarketingPageContent }) {
  const focus = content.heroEngineFocus;
  const secondary = MARKETED_ENGINES.filter((id) => id !== focus).slice(0, 3);
  const focusColor = ENGINE_META[focus].colorVar;

  return (
    <section className="relative overflow-hidden bg-canvas pt-28 pb-14 md:pt-32">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 opacity-60"
        style={{
          backgroundImage: `radial-gradient(55% 45% at 12% 0%, ${tint("blue", 14)}, transparent 62%), radial-gradient(45% 40% at 88% 10%, ${tint("purple", 12)}, transparent 62%)`,
        }}
      />

      <Container>
        <nav className="flex items-center gap-1.5 text-[12px] text-text-faint">
          <Link href="/" className="transition-colors hover:text-text">
            Home
          </Link>
          <ChevronRight className="h-3 w-3" />
          <Link href={content.kicker === "Product" ? "/#product" : "/#platforms"} className="transition-colors hover:text-text">
            {content.kicker}
          </Link>
          <ChevronRight className="h-3 w-3" />
          <span className="text-text-muted">{content.eyebrow}</span>
        </nav>

        <div className="mt-7 grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.95fr)] lg:items-center lg:gap-14">
          <Reveal>
            <Eyebrow accent="blue">{content.eyebrow}</Eyebrow>
            <h1 className="mt-3 text-[32px] leading-[1.05] font-bold tracking-[-0.035em] text-balance text-text sm:text-[42px] lg:text-[48px]">
              {content.headline}
            </h1>
            <p className="mt-4 max-w-xl text-[15.5px] leading-relaxed text-pretty text-text-muted">{content.subhead}</p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link
                href="/signup"
                className="group inline-flex h-11 items-center gap-2 rounded-full bg-text px-5 text-[14px] font-semibold text-paper shadow-[0_14px_30px_-14px_rgba(29,29,31,0.75)] transition-transform active:scale-[0.98]"
              >
                {content.primaryCta}
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </Link>
              <Link
                href="/#pricing"
                className="inline-flex h-11 items-center rounded-full border border-line bg-paper px-5 text-[14px] font-medium text-text transition-colors hover:bg-canvas"
              >
                {content.secondaryCta}
              </Link>
            </div>
            <p className="mt-3 text-[12px] text-text-faint">{content.microCopy}</p>
          </Reveal>

          <Reveal delay={0.12}>
            <div className="relative">
              <span
                aria-hidden
                className="pointer-events-none absolute -inset-5 -z-10 rounded-[28px] blur-3xl"
                style={{ backgroundColor: `color-mix(in srgb, ${focusColor} 14%, transparent)` }}
              />
              <div className="surface-panel p-5 shadow-[0_30px_70px_-45px_rgba(29,29,31,0.55)]">
                <div className="flex items-center gap-3">
                  <span
                    className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl"
                    style={{ backgroundColor: `color-mix(in srgb, ${focusColor} 12%, transparent)` }}
                  >
                    <EngineLogo id={focus} variant="brand" className="h-6 w-6 text-text" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[10.5px] font-semibold tracking-[0.14em] text-text-faint uppercase">{content.heroStatLabel}</p>
                    <p className="mt-0.5 text-[26px] leading-none font-bold tracking-tight text-text">
                      <span style={{ color: focusColor }}>
                        <Counter value={content.heroStatValue} suffix="%" />
                      </span>{" "}
                      in {ENGINE_META[focus].label}
                    </p>
                  </div>
                </div>

                <div className="mt-5 space-y-2.5 border-t border-line pt-5">
                  {secondary.map((id, i) => (
                    <div key={id} className="flex items-center gap-3">
                      <EngineLogo id={id} variant="brand" className="h-4 w-4 shrink-0" />
                      <span className="w-20 shrink-0 text-[13px] text-text-muted">{ENGINE_META[id].label}</span>
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-canvas">
                        <motion.div
                          className="h-full rounded-full"
                          style={{ backgroundColor: ENGINE_META[id].colorVar }}
                          initial={{ width: 0 }}
                          whileInView={{ width: `${SAMPLE_SCORES[id]}%` }}
                          viewport={{ once: true }}
                          transition={{ duration: 0.8, ease: EASE, delay: i * 0.08 }}
                        />
                      </div>
                      <span className="w-9 shrink-0 text-right text-[12px] font-semibold text-text tabular-nums">
                        {SAMPLE_SCORES[id]}%
                      </span>
                    </div>
                  ))}
                </div>
                <p className="mt-4 text-[11px] text-text-faint">Sample data shown for illustration.</p>
              </div>
            </div>
          </Reveal>
        </div>
      </Container>
    </section>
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
    <Section full={false} tone="paper" className="!py-12">
      <Container>
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)] lg:gap-14">
          <Reveal>
            <Eyebrow accent="green">Quick answer</Eyebrow>
            <h2 className="mt-3 text-[24px] leading-[1.12] font-bold tracking-[-0.03em] text-balance text-text sm:text-[30px]">
              {seo.question}
            </h2>
            <p className="mt-4 max-w-2xl border-l-2 pl-4 text-[15.5px] leading-relaxed text-text" style={{ borderColor: ACCENTS.green }}>
              {seo.answer}
            </p>
          </Reveal>

          <Reveal delay={0.1}>
            <ul className="space-y-2.5">
              {seo.facts.map((fact, i) => {
                const accent = CYCLE[i % CYCLE.length];
                return (
                  <li key={fact} className="flex gap-3 rounded-xl border border-line bg-canvas p-3.5">
                    <span
                      className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full text-[10px] font-bold"
                      style={{ backgroundColor: tint(accent, 16), color: ACCENTS[accent] }}
                    >
                      {i + 1}
                    </span>
                    <p className="text-[13.5px] leading-relaxed text-text-muted">{fact}</p>
                  </li>
                );
              })}
            </ul>
          </Reveal>
        </div>
      </Container>
    </Section>
  );
}

function WhySection({ content }: { content: MarketingPageContent }) {
  return (
    <Section full={false} tone="paper" className="!py-12">
      <Container>
        <div className="max-w-2xl">
          <Eyebrow accent="orange">Why it matters</Eyebrow>
          <h2 className="mt-3 text-[24px] leading-[1.12] font-bold tracking-[-0.03em] text-balance text-text sm:text-[30px]">
            {content.whyTitle}
          </h2>
          <p className="mt-3 text-[14.5px] leading-relaxed text-text-muted">{content.whyIntro}</p>
        </div>

        <RevealGroup className="mt-8 grid gap-3.5 sm:grid-cols-2">
          {content.whyPoints.map((point, i) => {
            const accent = CYCLE[i % CYCLE.length];
            return (
              <motion.div
                key={i}
                variants={fadeUpItem}
                className="flex gap-3.5 surface-panel p-4 transition-colors hover:border-text-faint/50"
              >
                <span
                  className="grid h-8 w-8 shrink-0 place-items-center rounded-lg font-mono text-[11px] font-bold"
                  style={{ backgroundColor: tint(accent, 14), color: ACCENTS[accent] }}
                >
                  {String(i + 1).padStart(2, "0")}
                </span>
                <p className="text-[13.5px] leading-relaxed text-text-muted">{point}</p>
              </motion.div>
            );
          })}
        </RevealGroup>
      </Container>
    </Section>
  );
}

function HowSection({ content }: { content: MarketingPageContent }) {
  return (
    <Section full={false} className="!py-12" wash="purple">
      <Container>
        <div className="max-w-2xl">
          <Eyebrow accent="purple">How it works</Eyebrow>
          <h2 className="mt-3 text-[24px] leading-[1.12] font-bold tracking-[-0.03em] text-balance text-text sm:text-[30px]">
            {content.howTitle}
          </h2>
          <p className="mt-3 text-[14.5px] leading-relaxed text-text-muted">{content.howIntro}</p>
        </div>

        <RevealGroup className="mt-8 grid gap-3.5 md:grid-cols-3">
          {content.howSteps.map((step, i) => {
            const accent = CYCLE[i % CYCLE.length];
            return (
              <motion.div key={step.title} variants={fadeUpItem} className="surface-panel p-5">
                <span
                  className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10.5px] font-semibold tracking-[0.1em] uppercase"
                  style={{ backgroundColor: tint(accent, 13), color: ACCENTS[accent] }}
                >
                  <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: ACCENTS[accent] }} />
                  Step {String(i + 1).padStart(2, "0")}
                </span>
                <h3 className="mt-3.5 text-[15.5px] font-semibold tracking-tight text-text">{step.title}</h3>
                <p className="mt-1.5 text-[13px] leading-relaxed text-text-muted">{step.body}</p>
              </motion.div>
            );
          })}
        </RevealGroup>

        {content.techPanel && (
          <Reveal delay={0.15} className="mt-4 overflow-hidden surface-panel">
            <div className="divide-y divide-line">
              {content.techPanel.map((fact) => (
                <div key={fact.label} className="grid gap-1 px-5 py-3.5 sm:grid-cols-[200px_1fr] sm:gap-4">
                  <p className="text-[10.5px] font-semibold tracking-[0.14em] text-text-faint uppercase">{fact.label}</p>
                  <p className="text-[13.5px] text-text-muted">{fact.value}</p>
                </div>
              ))}
            </div>
          </Reveal>
        )}
      </Container>
    </Section>
  );
}

function FaqSection({ content }: { content: MarketingPageContent }) {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <Section full={false} tone="paper" className="!py-12">
      <Container>
        <div className="grid gap-8 lg:grid-cols-[280px_minmax(0,1fr)] lg:gap-14">
          <div>
            <Eyebrow accent="blue">FAQ</Eyebrow>
            <h2 className="mt-3 text-[24px] leading-[1.12] font-bold tracking-[-0.03em] text-text sm:text-[30px]">
              Frequently asked questions
            </h2>
          </div>

          <ul className="divide-y divide-line border-y border-line">
            {content.faq.map((item, i) => {
              const isOpen = open === i;
              return (
                <li key={item.q}>
                  <button
                    type="button"
                    onClick={() => setOpen(isOpen ? null : i)}
                    aria-expanded={isOpen}
                    className="flex w-full items-center gap-4 py-4 text-left"
                  >
                    <span
                      className="font-mono text-[11px] tabular-nums"
                      style={{ color: isOpen ? ACCENTS.blue : "var(--color-text-faint)" }}
                    >
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <span className={`min-w-0 flex-1 text-[15px] text-text ${isOpen ? "font-semibold" : "font-medium"}`}>{item.q}</span>
                    <ChevronDown
                      className="h-4 w-4 shrink-0 transition-transform duration-300"
                      style={{
                        color: isOpen ? ACCENTS.blue : "var(--color-text-faint)",
                        transform: isOpen ? "rotate(180deg)" : "none",
                      }}
                    />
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
                    <p
                      className="mb-5 ml-8 border-l-2 pl-4 text-[13.5px] leading-relaxed text-text-muted"
                      style={{ borderColor: tint("blue", 40) }}
                    >
                      {item.a}
                    </p>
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
    <Section full={false} className="!py-12">
      <Container>
        <Eyebrow accent="teal">Keep exploring</Eyebrow>
        <h2 className="mt-3 text-[20px] font-bold tracking-[-0.02em] text-text">Related pages</h2>

        <RevealGroup className="mt-6 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {content.related.map((link, i) => {
            const accent = CYCLE[i % CYCLE.length];
            return (
              <motion.div key={link.href} variants={fadeUpItem}>
                <Link
                  href={link.href}
                  className="group flex h-full items-start gap-3 surface-panel p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-text-faint/50 hover:shadow-[0_14px_30px_-24px_rgba(29,29,31,0.45)]"
                >
                  <span
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-xl"
                    style={{ backgroundColor: tint(accent, 13), color: ACCENTS[accent] }}
                  >
                    {link.engineId ? <EngineLogo id={link.engineId} variant="brand" className="h-4 w-4" /> : <ArrowRight className="h-4 w-4" />}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[14px] font-semibold text-text">{link.title}</span>
                    <span className="mt-0.5 block text-[12.5px] leading-relaxed text-text-muted">{link.subtitle}</span>
                  </span>
                </Link>
              </motion.div>
            );
          })}
        </RevealGroup>
      </Container>
    </Section>
  );
}

function FinalCtaSection({ content }: { content: MarketingPageContent }) {
  return (
    <section className="bg-canvas px-5 pb-12 sm:px-6 lg:px-8">
      <Container className="px-0">
        <Reveal>
          <div className="relative isolate overflow-hidden rounded-[28px] bg-ink px-6 py-12 sm:px-10">
            {/* Colour bloom from the engine palette */}
            <span
              aria-hidden
              className="pointer-events-none absolute inset-0 -z-10 opacity-[0.55] blur-[90px]"
              style={{
                backgroundImage: `radial-gradient(40% 60% at 10% 0%, ${ENGINE_META.gemini.colorVar}, transparent 60%), radial-gradient(40% 60% at 95% 20%, ${ENGINE_META.grok.colorVar}, transparent 60%), radial-gradient(45% 60% at 60% 120%, ${ENGINE_META.perplexity.colorVar}, transparent 60%)`,
              }}
            />
            <span
              aria-hidden
              className="pointer-events-none absolute inset-0 -z-10 bg-[linear-gradient(to_right,rgba(255,255,255,0.05)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.05)_1px,transparent_1px)] bg-[size:48px_48px] [mask-image:radial-gradient(ellipse_60%_70%_at_50%_0%,black,transparent)]"
            />
            <span
              aria-hidden
              className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-white/40 to-transparent"
            />

            <div className="relative grid items-center gap-8 lg:grid-cols-[minmax(0,1fr)_auto]">
              <div>
                <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-[10.5px] font-semibold tracking-[0.14em] text-white/70 uppercase backdrop-blur">
                  <span className="relative flex h-1.5 w-1.5">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-chart-positive opacity-70" />
                    <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-chart-positive" />
                  </span>
                  Free to start
                </span>

                <h2 className="mt-4 max-w-xl text-[26px] leading-[1.08] font-bold tracking-[-0.03em] text-balance text-white sm:text-[34px]">
                  {content.finalCtaTitle}
                </h2>
                <p className="mt-3 max-w-lg text-[15px] leading-relaxed text-white/60">{content.finalCtaBody}</p>

                <div className="mt-7 flex flex-wrap items-center gap-3">
                  <Link
                    href="/signup"
                    className="group inline-flex h-12 items-center gap-2 rounded-full bg-white px-6 text-[15px] font-semibold text-ink shadow-[0_16px_36px_-16px_rgba(255,255,255,0.6)] transition-transform active:scale-[0.98]"
                  >
                    Get started free
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                  </Link>
                  <Link
                    href="/#pricing"
                    className="inline-flex h-12 items-center rounded-full border border-white/15 bg-white/[0.06] px-6 text-[15px] font-medium text-white backdrop-blur transition-colors hover:bg-white/10"
                  >
                    See pricing
                  </Link>
                </div>
                <p className="mt-3 text-[12px] text-white/40">Free 7-day trial. No card required.</p>
              </div>

              {/* Engine rail */}
              <div className="hidden lg:block">
                <p className="mb-3 text-right text-[10.5px] tracking-[0.14em] text-white/35 uppercase">Tracked from day one</p>
                <div className="flex flex-col gap-2">
                  {MARKETED_ENGINES.map((id) => (
                    <span
                      key={id}
                      className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.05] px-3 py-2 backdrop-blur"
                    >
                      <span className="grid h-6 w-6 place-items-center rounded-lg bg-white">
                        <EngineLogo id={id} variant="brand" className="h-3.5 w-3.5 text-ink" />
                      </span>
                      <span className="text-[12.5px] font-medium text-white/75">{ENGINE_META[id].label}</span>
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </Reveal>
      </Container>
    </section>
  );
}

function MetricsSection({ extras }: { extras: MarketingExtras }) {
  return (
    <Section full={false} tone="paper" className="!py-10">
      <Container>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-[20px] font-bold tracking-[-0.02em] text-text sm:text-[24px]">{extras.metricsTitle}</h2>
          <span className="text-[12px] text-text-faint">Sample figures, shown for illustration</span>
        </div>

        <RevealGroup className="mt-6 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {extras.metrics.map((metric, i) => {
            const accent = CYCLE[i % CYCLE.length];
            return (
              <motion.div
                key={metric.label}
                variants={fadeUpItem}
                className="relative overflow-hidden surface-panel p-5"
              >
                <span aria-hidden className="absolute inset-x-0 top-0 h-1" style={{ backgroundColor: ACCENTS[accent] }} />
                <p className="text-[10.5px] font-semibold tracking-[0.12em] text-text-muted uppercase">{metric.label}</p>
                <p className="mt-2.5 text-[28px] leading-none font-bold tracking-tight" style={{ color: ACCENTS[accent] }}>
                  {metric.value}
                </p>
                <p className="mt-2 text-[12.5px] leading-relaxed text-text-muted">{metric.note}</p>
              </motion.div>
            );
          })}
        </RevealGroup>
      </Container>
    </Section>
  );
}

function UseCasesSection({ extras }: { extras: MarketingExtras }) {
  return (
    <Section full={false} className="!py-10" wash="teal">
      <Container>
        <h2 className="text-[20px] font-bold tracking-[-0.02em] text-text sm:text-[24px]">{extras.useCasesTitle}</h2>

        <RevealGroup className="mt-6 grid gap-3.5 md:grid-cols-3">
          {extras.useCases.map((useCase, i) => {
            const accent = CYCLE[(i + 2) % CYCLE.length];
            return (
              <motion.div
                key={useCase.title}
                variants={fadeUpItem}
                className="flex gap-3.5 surface-panel p-5 transition-colors hover:border-text-faint/50"
              >
                <span
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-xl"
                  style={{ backgroundColor: tint(accent, 14), color: ACCENTS[accent] }}
                >
                  <Users className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-[14.5px] font-semibold text-text">{useCase.title}</p>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-text-muted">{useCase.body}</p>
                </div>
              </motion.div>
            );
          })}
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
      <FinalCtaSection content={content} />
      <RelatedSection content={content} />
    </>
  );
}

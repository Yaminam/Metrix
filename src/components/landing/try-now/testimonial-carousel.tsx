"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { AnimatePresence, motion, useInView, useReducedMotion } from "framer-motion";
import { ArrowLeft, ArrowRight, Quote } from "lucide-react";
import { EASE } from "../motion-primitives";

/**
 * Customer stories carousel: each story is the customer's own words (testimonial + result),
 * as supplied and approved. Auto-advances while on screen, pauses on hover; arrows and logo
 * tabs to navigate.
 */

type Story = {
  company: string;
  logo: { src: string; w: number; h: number; className: string; mark?: boolean };
  industry: string;
  quote: string;
  result: string;
  /** Omitted when the quote is attributed to the company rather than a named person. */
  person?: string;
  role?: string;
};

const STORIES: Story[] = [
  {
    company: "Utkarsh Small Finance Bank",
    logo: { src: "/logos/customers/utkarsh.png", w: 798, h: 136, className: "h-8" },
    industry: "Banking & finance",
    quote:
      "Haylow helped us understand how Utkarsh is showing up across AI platforms and where we were missing opportunities. It gave us a clear picture of what customers were seeing.",
    result:
      "Since using Haylow, we’ve seen more customers discover Utkarsh through AI searches. It’s been a really useful addition to how we track our digital visibility.",
    person: "Mr Virender Sharma",
    role: "Head - Micro Banking MB",
  },
  {
    company: "Sia Solar",
    logo: { src: "/logos/customers/sia-solar.png", w: 385, h: 160, className: "h-9" },
    industry: "Energy & home services",
    quote:
      "Haylow helped us see how Sia Solar was showing up when people asked AI about solar companies. We found a few gaps that we wouldn’t have noticed otherwise.",
    result:
      "After working on those areas, we started seeing Sia Solar show up more often in AI recommendations, and we’ve had more people find us through AI.",
    person: "Mr Trishal Chauhan",
    role: "General Manager",
  },
  {
    company: "FounderCentral",
    logo: { src: "/logos/customers/foundercentral-mark.png", w: 96, h: 96, className: "h-9", mark: true },
    industry: "Startups & platforms",
    quote:
      "Haylow helped us understand how FounderCentral was showing up across AI when people were looking for startup and investor platforms. It was eye-opening to see where we were visible and where we weren’t.",
    result:
      "After improving our AI visibility, we started seeing FounderCentral come up more often in relevant searches, which brought more founders and investors to us.",
    person: "Matthew Brown",
    role: "CTO",
  },
  {
    company: "Garage Collective",
    logo: { src: "/logos/customers/garage-collective.png", w: 214, h: 64, className: "h-10" },
    industry: "Agencies & media",
    quote:
      "We knew people were using AI to find businesses like ours, but we had no real idea what they were seeing. The insights from Haylow gave us a much better understanding of how Garage Collective was being represented.",
    result:
      "Once we knew where we were falling short, we could actually work on it. We’ve since seen better visibility in AI recommendations and more people discovering us through them.",
    person: "Mrs. Anjali Chauhan",
    role: "Director",
  },
  {
    company: "Garage Productions",
    logo: { src: "/logos/customers/garage-productions.png", w: 333, h: 160, className: "h-12" },
    industry: "Agencies & media",
    quote:
      "AI was becoming a bigger part of how people find and research companies, but we weren’t sure how Garage Productions was coming across. Seeing those results for ourselves was really useful.",
    result:
      "It helped us make a few changes to our online presence, and we’ve noticed Garage Productions appearing more consistently in relevant AI recommendations since then.",
    person: "Mr. Saurabh Gupta",
    role: "Director",
  },
  {
    company: "Ongrid",
    logo: { src: "/logos/customers/ongrid.png", w: 486, h: 160, className: "h-8" },
    industry: "SaaS & B2B",
    quote:
      "We were already keeping an eye on our online presence, but AI search was a new area for us. Seeing exactly how OnGrid was being described and recommended gave us a completely different perspective.",
    result:
      "We found a few clear gaps and worked on them. Over time, OnGrid started showing up more often for relevant searches, and we began seeing more people discover us through AI.",
    person: "Emily Smith",
    role: "Department Head",
  },
  {
    company: "Moneygence",
    logo: { src: "/logos/customers/moneygence.png", w: 278, h: 80, className: "h-10" },
    industry: "Fintech",
    quote:
      "We wanted to know what AI was telling people about Moneygence when they were looking for financial solutions. The insights gave us a much better understanding of where our brand stood.",
    result:
      "We were able to improve the areas where we were less visible, and Moneygence started appearing more consistently in relevant AI recommendations.",
    person: "Mr. Vinod Kumar",
    role: "Department Head",
  },
  {
    company: "Ujjwalaa",
    logo: { src: "/logos/customers/ujjwalaa.png", w: 271, h: 140, className: "h-10" },
    industry: "D2C & consumer",
    quote:
      "We had a good online presence, but we hadn’t really looked at how Ujjwalaa was showing up in AI results. Seeing it from a customer’s point of view was quite eye-opening.",
    result:
      "It helped us spot where we were missing out and make the right changes. We’re now seeing Ujjwalaa come up more often in relevant AI searches.",
    person: "Mr. Sandeep Jaiswal",
    role: "Brand Manager",
  },
  {
    company: "YASA Group",
    logo: { src: "/logos/customers/yasa-group.png", w: 200, h: 76, className: "h-10" },
    industry: "Real estate",
    quote:
      "We knew AI was becoming part of how people research companies, but we hadn’t really checked how Yasa Group was appearing there. It was interesting to see what came up and where we could improve.",
    result:
      "Once we started working on those gaps, Yasa Group began showing up more consistently in relevant AI searches. It’s given us a much better idea of how people are finding us.",
  },
  {
    company: "Splendor Group",
    logo: { src: "/logos/customers/splendor-group.png", w: 285, h: 85, className: "h-10" },
    industry: "Real estate",
    quote:
      "AI search wasn’t something we were actively tracking before. Seeing how Splendor Group was being mentioned and compared gave us a new perspective on our online presence.",
    result:
      "It helped us identify a few things we could improve, and we’ve since started seeing Splendor Group appear more often in relevant AI searches.",
  },
];

/** First letter of the name, skipping an honorific. */
const initial = (name: string) => name.replace(/^(Mr|Mrs|Ms|Dr)\.?\s+/i, "").charAt(0);

const AUTO_MS = 6500;

function CompanyLogo({ s, className = "" }: { s: Story; className?: string }) {
  if (s.logo.mark) {
    return (
      <span className={`flex items-center gap-2 ${className}`}>
        <Image src={s.logo.src} alt="" width={s.logo.w} height={s.logo.h} className={`${s.logo.className} w-auto rounded-lg`} />
        <span className="text-[17px] font-bold tracking-[-0.02em] text-text">{s.company}</span>
      </span>
    );
  }
  return <Image src={s.logo.src} alt={s.company} width={s.logo.w} height={s.logo.h} className={`${s.logo.className} w-auto dark:invert ${className}`} />;
}

export function TestimonialCarousel() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { margin: "-100px" });
  const reduce = useReducedMotion();
  const [i, setI] = useState(0);
  const [dir, setDir] = useState(1);
  const [hover, setHover] = useState(false);
  const playing = inView && !hover && !reduce;

  const go = (next: number) => {
    setDir(next > i || (i === STORIES.length - 1 && next === 0) ? 1 : -1);
    setI((next + STORIES.length) % STORIES.length);
  };

  useEffect(() => {
    if (!playing) return;
    const id = setTimeout(() => {
      setDir(1);
      setI((x) => (x + 1) % STORIES.length);
    }, AUTO_MS);
    return () => clearTimeout(id);
  }, [playing, i]);

  const s = STORIES[i];

  return (
    <div ref={ref} className="mt-12" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      <div className="surface-panel relative overflow-hidden">
        <div className="grid md:grid-cols-[1fr_340px]">
          {/* Quote */}
          <div className="relative min-h-[340px] overflow-hidden p-7 sm:p-10">
            <Quote aria-hidden className="absolute right-6 bottom-4 h-28 w-28 text-text/[0.04]" />
            <AnimatePresence mode="wait" custom={dir}>
              <motion.figure
                key={s.company}
                custom={dir}
                initial={{ opacity: 0, x: dir * 30 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: dir * -30 }}
                transition={{ duration: 0.4, ease: EASE }}
                className="relative flex h-full flex-col"
              >
                <div className="flex items-center justify-between gap-4">
                  <CompanyLogo s={s} />
                  <span className="hidden rounded-full border border-line px-3 py-1 text-[11.5px] text-text-muted sm:inline">{s.industry}</span>
                </div>
                <blockquote className="mt-6 flex-1 text-[19px] leading-[1.4] sm:mt-8 font-medium tracking-[-0.015em] text-balance text-text sm:text-[26px]">
                  &ldquo;{s.quote}&rdquo;
                </blockquote>
                <figcaption className="mt-8 flex items-center gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-full bg-text text-[13px] font-bold text-paper">{s.person ? initial(s.person) : s.company.charAt(0)}</span>
                  {s.person ? (
                    <span>
                      <span className="block text-[14px] font-semibold text-text">{s.person}</span>
                      <span className="block text-[12.5px] text-text-muted">
                        {s.role ? `${s.role}, ` : ""}
                        {s.company}
                      </span>
                    </span>
                  ) : (
                    <span>
                      <span className="block text-[14px] font-semibold text-text">{s.company}</span>
                      <span className="block text-[12.5px] text-text-muted">{s.industry}</span>
                    </span>
                  )}
                </figcaption>
              </motion.figure>
            </AnimatePresence>
          </div>

          {/* Result tile */}
          <div className="relative flex flex-col justify-between gap-8 overflow-hidden bg-ink p-7 text-white sm:p-8">
            <div aria-hidden className="absolute inset-0 bg-[radial-gradient(80%_60%_at_100%_0%,rgba(255,255,255,0.08),transparent)]" />
            <p className="relative text-[11px] font-semibold tracking-[0.16em] text-white/45 uppercase">Result</p>
            <AnimatePresence mode="wait">
              <motion.div key={s.company} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.35, ease: EASE }} className="relative">
                <span className="inline-block h-1.5 w-8 rounded-full bg-[#C6FF3D]" />
                <p className="mt-4 text-[16.5px] leading-relaxed text-white/90">&ldquo;{s.result}&rdquo;</p>
              </motion.div>
            </AnimatePresence>
            <div className="relative flex gap-2">
              <button type="button" onClick={() => go(i - 1)} aria-label="Previous story" className="grid h-11 w-11 place-items-center rounded-full border border-white/20 transition-colors hover:bg-white/10">
                <ArrowLeft className="h-4 w-4" />
              </button>
              <button type="button" onClick={() => go(i + 1)} aria-label="Next story" className="grid h-11 w-11 place-items-center rounded-full bg-white text-ink transition-transform active:scale-95">
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Logo tabs with progress */}
      <div role="tablist" aria-label="Customer stories" className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-5">
        {STORIES.map((st, k) => {
          const on = k === i;
          return (
            <button
              key={st.company}
              type="button"
              role="tab"
              aria-selected={on}
              aria-label={st.company}
              onClick={() => go(k)}
              className={`relative flex h-16 items-center justify-center overflow-hidden rounded-2xl border px-4 transition-all ${
                on ? "border-text/30 bg-paper opacity-100" : "border-line bg-paper/50 opacity-50 grayscale hover:opacity-80"
              }`}
            >
              <span className="pointer-events-none scale-[0.8]">
                <CompanyLogo s={st} />
              </span>
              {on && (
                <motion.span
                  key={`p-${i}-${playing}`}
                  className="absolute bottom-0 left-0 h-0.5 bg-text"
                  initial={{ width: playing ? "0%" : "100%" }}
                  animate={{ width: "100%" }}
                  transition={{ duration: playing ? AUTO_MS / 1000 : 0, ease: "linear" }}
                />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

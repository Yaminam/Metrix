"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Plus, Search, X } from "lucide-react";
import { LogoMark } from "@/components/brand/logo";
import { Container } from "../landing-ui";
import { EASE } from "../motion-primitives";

/**
 * FAQ for /platform/try-now: category filters, live search with highlighted matches and
 * animated accordions. Copy comes from the shared LANDING_FAQ (passed in), so it can never
 * drift from the home page or the JSON-LD; this file only decides which group each sits in.
 */

type Item = { q: string; a: string };

const GROUPS: { id: string; label: string; match: RegExp }[] = [
  { id: "start", label: "Getting started", match: /free trial|What is AI search|markets/i },
  { id: "data", label: "How the data works", match: /engines|scrape|score|often|consumer app|ROI/i },
  { id: "teams", label: "Competitors & teams", match: /competitor|agency|export/i },
];

function groupOf(q: string) {
  return GROUPS.find((g) => g.match.test(q))?.id ?? "start";
}

function Highlight({ text, term }: { text: string; term: string }) {
  if (!term) return <>{text}</>;
  const parts = text.split(new RegExp(`(${term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "ig"));
  return (
    <>
      {parts.map((p, k) =>
        p.toLowerCase() === term.toLowerCase() ? (
          <mark key={k} className="rounded bg-[#F05A36]/20 px-0.5 text-text">
            {p}
          </mark>
        ) : (
          <span key={k}>{p}</span>
        ),
      )}
    </>
  );
}

export function FaqExplorer({ items }: { items: Item[] }) {
  const [group, setGroup] = useState<string | null>(null);
  const [term, setTerm] = useState("");
  const [open, setOpen] = useState<string | null>(items[0]?.q ?? null);

  const t = term.trim();
  const shown = useMemo(
    () =>
      items.filter(
        (it) => (!group || groupOf(it.q) === group) && (!t || `${it.q} ${it.a}`.toLowerCase().includes(t.toLowerCase())),
      ),
    [items, group, t],
  );
  const count = (id: string) => items.filter((it) => groupOf(it.q) === id).length;

  return (
    <section id="faq" className="relative scroll-mt-20 py-16 md:py-24">
      <Container>
        <div className="grid gap-10 lg:grid-cols-[340px_minmax(0,1fr)] lg:gap-16">
          {/* Left rail */}
          <div className="lg:sticky lg:top-28 lg:self-start">
            <p className="text-[11px] font-semibold tracking-[0.16em] text-text-faint uppercase">FAQ</p>
            <h2 className="mt-3 text-[30px] leading-[1.08] font-bold tracking-[-0.035em] text-balance text-text sm:text-[38px]">
              Questions, answered plainly
            </h2>
            <p className="mt-3 text-[14.5px] leading-relaxed text-text-muted">How the data is collected, what it costs, and what you get.</p>

            <label className="mt-6 flex items-center gap-2.5 rounded-2xl border border-line bg-paper px-4 py-3 focus-within:border-text/40">
              <Search className="h-4 w-4 shrink-0 text-text-faint" />
              <input
                type="search"
                value={term}
                onChange={(e) => setTerm(e.target.value)}
                placeholder="Search questions"
                aria-label="Search questions"
                className="min-w-0 flex-1 bg-transparent text-[16px] text-text outline-none placeholder:text-text-faint [&::-webkit-search-cancel-button]:hidden"
              />
              {term && (
                <button type="button" onClick={() => setTerm("")} aria-label="Clear search" className="-m-2 grid h-9 w-9 place-items-center text-text-faint hover:text-text">
                  <X className="h-4 w-4" />
                </button>
              )}
            </label>

            <div className="mt-4 flex flex-wrap gap-2 lg:flex-col lg:gap-1">
              {[{ id: null as string | null, label: "All questions", n: items.length }, ...GROUPS.map((g) => ({ id: g.id as string | null, label: g.label, n: count(g.id) }))].map((g) => {
                const on = group === g.id;
                return (
                  <button
                    key={g.label}
                    type="button"
                    onClick={() => setGroup(g.id)}
                    aria-pressed={on}
                    className={`relative flex min-h-11 items-center justify-between gap-3 rounded-xl px-3.5 py-2 text-left text-[13.5px] font-medium transition-colors ${
                      on ? "text-paper" : "text-text-muted hover:text-text"
                    }`}
                  >
                    {on && <motion.span layoutId="faq-group" transition={{ duration: 0.3, ease: EASE }} className="absolute inset-0 rounded-xl bg-text" />}
                    <span className="relative">{g.label}</span>
                    <span className={`relative text-[11.5px] tabular-nums ${on ? "text-paper/60" : "text-text-faint"}`}>{g.n}</span>
                  </button>
                );
              })}
            </div>

            <div className="mt-6 hidden rounded-3xl bg-[#171A1F] p-5 text-white lg:block">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-white/10">
                <LogoMark className="h-3.5 w-auto" />
              </span>
              <p className="mt-4 text-[15px] font-semibold">Still deciding?</p>
              <p className="mt-1 text-[13px] leading-relaxed text-white/60">Add one domain and see your real numbers before you pay anything.</p>
              <div className="mt-4 flex gap-2">
                <Link href="/signup" className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white px-4 text-[13px] font-semibold text-[#171A1F]">
                  Try it free <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                <Link href="/contact" className="inline-flex h-9 items-center rounded-full border border-white/20 px-4 text-[13px] font-medium text-white/85 hover:bg-white/10">
                  Ask us
                </Link>
              </div>
            </div>
          </div>

          {/* Questions */}
          <div>
            <ul className="space-y-2.5">
              <AnimatePresence initial={false}>
                {shown.map((it) => {
                  const isOpen = open === it.q;
                  return (
                    <motion.li
                      key={it.q}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.98 }}
                      transition={{ duration: 0.25, ease: EASE }}
                      className={`overflow-hidden rounded-2xl border transition-colors ${isOpen ? "border-text/25 bg-paper shadow-[0_20px_40px_-32px_rgba(23,26,31,0.5)]" : "border-line bg-paper/60 hover:bg-paper"}`}
                    >
                      <button
                        type="button"
                        onClick={() => setOpen(isOpen ? null : it.q)}
                        aria-expanded={isOpen}
                        className="flex w-full items-center gap-4 px-5 py-4 text-left sm:px-6"
                      >
                        <span className="min-w-0 flex-1 text-[15.5px] font-semibold text-text">
                          <Highlight text={it.q} term={t} />
                        </span>
                        <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full transition-all duration-300 ${isOpen ? "rotate-45 bg-text text-paper" : "border border-line text-text-muted"}`}>
                          <Plus className="h-3.5 w-3.5" />
                        </span>
                      </button>
                      <AnimatePresence initial={false}>
                        {(isOpen || (t && shown.length <= 3)) && (
                          <motion.div
                            key="a"
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: "auto", opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.3, ease: EASE }}
                          >
                            <p className="px-5 pb-5 text-[14.5px] leading-relaxed text-text-muted sm:px-6">
                              <Highlight text={it.a} term={t} />
                            </p>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </motion.li>
                  );
                })}
              </AnimatePresence>
            </ul>

            {shown.length === 0 && (
              <div className="rounded-2xl border border-dashed border-line p-8 text-center">
                <p className="text-[15px] font-semibold text-text">No question matches “{t}”.</p>
                <Link href="/contact" className="group mt-2 inline-flex items-center gap-1.5 text-[13.5px] font-medium text-text-muted hover:text-text">
                  Ask us directly <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </Link>
              </div>
            )}
          </div>
        </div>
      </Container>
    </section>
  );
}

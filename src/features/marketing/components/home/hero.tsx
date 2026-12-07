"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { MouseEvent as ReactMouseEvent, MouseEventHandler } from "react";
import { trackEvent } from "@/lib/analytics";
import { jumpToSection } from "./use-glass-nav";
import { HERO, NORTHWIND } from "./content";
import { Mark } from "./mark";

// Ported from framer/code/MetrixHero.tsx. The input group and animated number are adapted from
// VengeanceUI (https://github.com/Ashutoshx7/VengeanceUI, MIT License, Copyright (c) 2025-2026 Ashutoshx7).

/** A bare hostname from whatever a visitor types ("https://Northwind.com/shoes" → "northwind.com"). */
export function parseDomain(raw: string): string | null {
  const value = raw.trim();
  try {
    const url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
    const host = url.hostname.toLowerCase().replace(/\.$/, "");
    const labels = host.split(".");
    const valid =
      !/\s|\\/.test(value) &&
      !(/^\w+:/.test(value) && !/^https?:\/\//i.test(value)) &&
      !url.username &&
      !url.password &&
      labels.length >= 2 &&
      host.length <= 253 &&
      labels.every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label)) &&
      /[a-z]/i.test(labels[labels.length - 1]);
    return valid ? host : null;
  } catch {
    return null;
  }
}

/** Same-page links ("Explore Northwind", "Follow one answer") glide to their section and take focus. */
function followAnswer(event: ReactMouseEvent<HTMLAnchorElement>) {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const url = new URL(event.currentTarget.href);
  if (url.origin !== location.origin || url.pathname !== location.pathname || !url.hash) return;
  if (jumpToSection(url.hash.slice(1), true)) event.preventDefault();
}

function DomainEntry({ ctaLabel }: { ctaLabel: string }) {
  const router = useRouter();
  const field = useRef<HTMLInputElement>(null);
  const id = useId();
  const [error, setError] = useState("");

  function startTrial(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const host = parseDomain(field.current?.value ?? "");
    if (!host) {
      setError("Enter a website such as northwind.com.");
      field.current?.focus();
      return;
    }
    trackEvent("cta_click", { label: "hero_check_my_brand" });
    router.push(`/signup?domain=${encodeURIComponent(host)}`);
  }

  return (
    <form className="mqh-domain" onSubmit={startTrial} noValidate action="/signup" method="GET">
      <div className="mqh-domain-group" role="group" aria-label="Track your brand">
        <label className="mqh-domain-mark" htmlFor={id}>
          <Mark />
          <span className="mqh-sr">Your brand’s website</span>
        </label>
        <input
          id={id}
          ref={field}
          name="domain"
          type="text"
          inputMode="url"
          autoComplete="url"
          spellCheck={false}
          autoCapitalize="none"
          enterKeyHint="go"
          placeholder="Your brand’s website"
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
          onChange={() => error && setError("")}
        />
        <button type="submit" aria-label={ctaLabel} title={ctaLabel}>
          <span aria-hidden="true">↑</span>
        </button>
      </div>
      {error && (
        <span className="mqh-domain-error" id={`${id}-error`} role="alert">
          {error}
        </span>
      )}
    </form>
  );
}

function AnimatedNumber({ value }: { value: number }) {
  // Only digits that change roll in; the first render stays still.
  const [shown, setShown] = useState(value);
  const [changed, setChanged] = useState(false);
  if (shown !== value) {
    setShown(value);
    setChanged(true);
  }
  return (
    <strong className="mqh-count" aria-hidden="true">
      {String(value)
        .split("")
        .map((digit, i) => (
          <span className="mqh-digit" key={i}>
            <span key={digit} className={changed ? "mqh-digit-new" : undefined}>
              {digit}
            </span>
          </span>
        ))}
      %
    </strong>
  );
}

type AnswerPhase = "static" | "waiting" | "ready" | "playing";

function SampleDashboard({ onFollow }: { onFollow: MouseEventHandler<HTMLAnchorElement> }) {
  const months = NORTHWIND.months;
  const answer = useRef<HTMLParagraphElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const played = useRef(false);
  const frame = useRef(0);
  const [answerPhase, setAnswerPhase] = useState<AnswerPhase>("static");
  const [selected, select] = useState(months.length - 1);
  const [introValue, setIntroValue] = useState<number | null>(null);

  // A stacked card can still be below the fold when the chart finishes.
  useEffect(() => {
    if (answerPhase !== "ready" || !answer.current) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) setAnswerPhase((phase) => (phase === "ready" ? "playing" : phase));
      },
      { rootMargin: "-8% 0px -8% 0px", threshold: 0 },
    );
    observer.observe(answer.current);
    return () => observer.disconnect();
  }, [answerPhase]);

  const finish = useCallback(() => {
    cancelAnimationFrame(frame.current);
    if (card.current) delete card.current.dataset.scoreIntro;
    setIntroValue(null);
    setAnswerPhase((phase) => (phase === "waiting" ? "ready" : phase));
  }, []);

  // When the score card first comes into view: count Jan → Apr, draw the trend, then type in the answer.
  useLayoutEffect(() => {
    const el = card.current;
    if (!el) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reduced.matches) return;
    const baseline = months[0].value;
    const latest = months[months.length - 1].value;
    function arrive() {
      if (played.current || reduced.matches || !el) return;
      played.current = true;
      const start = performance.now();
      const duration = window.matchMedia("(max-width: 809px)").matches ? 240 : 420;
      el.dataset.scoreIntro = "count";
      setAnswerPhase("waiting");
      setIntroValue(baseline);
      const count = (now: number) => {
        const t = Math.max(0, Math.min(1, (now - start) / duration));
        if (t < 1) {
          setIntroValue(baseline + Math.floor((latest - baseline) * (1 - (1 - t) * (1 - t))));
          frame.current = requestAnimationFrame(count);
        } else {
          setIntroValue(null);
          el.dataset.scoreIntro = "draw";
        }
      };
      frame.current = requestAnimationFrame(count);
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          observer.disconnect();
          // Let the board settle into place before the number starts moving.
          window.setTimeout(arrive, 260);
        }
      },
      { threshold: 0.35 },
    );
    observer.observe(el);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame.current);
    };
  }, [months]);

  function chooseMonth(index: number) {
    played.current = true;
    finish();
    select(index);
  }

  const month = months[selected];
  const gain = month.value - months[0].value;

  return (
    <figure className="mqh-board" aria-label="Northwind Running example dashboard" data-wire="preview">
      <div className="mqh-top">
        <strong>
          <Mark />
          {NORTHWIND.brand}
        </strong>
        <small>Illustrative data</small>
      </div>
      <div className="mqh-cards">
        <div ref={card} className="mqh-card">
          <div className="mqh-label">Brand visibility · {month.full}</div>
          <div className="mqh-number">
            {introValue === null ? (
              <AnimatedNumber value={month.value} />
            ) : (
              <strong className="mqh-count" aria-hidden="true">
                {introValue}%
              </strong>
            )}
            <span className="mqh-change">{gain ? `+${gain} pp vs Jan` : "January baseline"}</span>
            <span className="mqh-sr" role="status">
              {month.full} visibility: {month.value} percent.
            </span>
          </div>
          <div className="mqh-label">Visibility trend</div>
          <svg
            className="mqh-graph"
            viewBox="0 0 300 50"
            preserveAspectRatio="none"
            role="img"
            aria-label="Illustrative brand visibility rises from January to April"
          >
            <path d="M3 6H297M3 24H297M3 44H297" fill="none" stroke="#e5e6e2" strokeDasharray="2 4" />
            <path className="mqh-trend-fill" d="M4 41 102 30 201 21 296 6V46H4Z" fill="#fbf0e9" />
            <path
              className="mqh-trend-line"
              onAnimationEnd={(e) => {
                if (e.animationName === "mqh-draw-trend") finish();
              }}
              pathLength={1}
              d="M4 41 102 30 201 21 296 6"
              fill="none"
              stroke="#e66d4d"
              strokeWidth="2.4"
              vectorEffect="non-scaling-stroke"
            />
            {months.map((point, i) => (
              <circle
                key={point.short}
                cx={point.x}
                cy={point.y}
                r={i === selected ? 3.4 : 2.3}
                fill={i === selected ? "#a84428" : "#fff"}
                stroke="#bd583a"
                strokeWidth="1.4"
              />
            ))}
          </svg>
          <div className="mqh-months" role="group" aria-label="Inspect visibility by month">
            {months.map((m, i) => (
              <button key={m.short} type="button" aria-label={m.full} aria-pressed={i === selected} onClick={() => chooseMonth(i)}>
                <span>{m.short}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="mqh-card" data-answer-phase={answerPhase} onFocusCapture={() => setAnswerPhase("static")}>
          <div className="mqh-label">Tracked question</div>
          <h2>{NORTHWIND.question}</h2>
          <p ref={answer} className="mqh-answer-copy">
            {NORTHWIND.answerLead}{" "}
            <mark
              data-wire="mention"
              onAnimationEnd={(e) => {
                if (e.animationName === "mqh-mention-in") setAnswerPhase("static");
              }}
            >
              {NORTHWIND.brand}
            </mark>{" "}
            {NORTHWIND.answerTail}
          </p>
          <div className="mqh-tags">
            <span>Position #2</span>
            <span>Positive mention</span>
            <span>2 cited sources</span>
          </div>
          <figcaption>Sample sources: Stride Review and Run Journal</figcaption>
          <Link className="mqh-follow-answer" href="/#how-it-works" onClick={onFollow}>
            Follow one answer <span aria-hidden="true">↓</span>
          </Link>
        </div>
      </div>
    </figure>
  );
}

export function HomeHero({
  isAuthenticated = false,
  deck = HERO.deck,
  ctaLabel = HERO.ctaLabel,
  wire,
}: {
  isAuthenticated?: boolean;
  deck?: string;
  ctaLabel?: string;
  wire?: React.ReactNode;
}) {
  const titleId = useId();
  const preview = useRef<HTMLDivElement>(null);

  // The board lifts into place and the copper thread grows as the hero scrolls away.
  useEffect(() => {
    const el = preview.current;
    if (!el) return;
    const motion = window.matchMedia("(prefers-reduced-motion: no-preference)");
    let frame = 0;
    let nearby = false;
    const clamp = (n: number) => Math.max(0, Math.min(1, n));
    function paint() {
      frame = 0;
      if (!el || !nearby || !motion.matches) return;
      const bounds = el.getBoundingClientRect();
      const view = Math.max(1, window.innerHeight);
      const reveal = clamp((view - bounds.top) / (view * 0.55));
      const thread = clamp((view - bounds.bottom + 100) / (view * 0.26));
      el.style.setProperty("--mqh-lift", `${((1 - reveal) * 14).toFixed(2)}px`);
      el.style.setProperty("--mqh-thread", (0.12 + thread * 0.88).toFixed(3));
      el.setAttribute("data-motion", "");
    }
    const schedule = () => {
      if (nearby && motion.matches && !frame) frame = requestAnimationFrame(paint);
    };
    const preference = () => (motion.matches ? schedule() : el.removeAttribute("data-motion"));
    const observer = new IntersectionObserver(
      (entries) => {
        nearby = entries[0].isIntersecting;
        schedule();
      },
      { rootMargin: "25% 0px" },
    );
    observer.observe(el);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    motion.addEventListener("change", preference);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      motion.removeEventListener("change", preference);
    };
  }, []);

  return (
    <section id="hero" className="mx-section mx-hero" aria-labelledby={titleId}>
      {wire}
      <div className="metrix-quiet-hero">
        <div className="mqh-opening">
          <div className="mqh-art" aria-hidden="true" />
          <div className="mqh-text">
            <h1 id={titleId}>
              <span>See how AI sees </span>
              <span>your brand.</span>
            </h1>
            <p className="mqh-deck">{deck}</p>
            <div className="mqh-actions">
              {isAuthenticated ? (
                <Link href="/dashboard" className="mqh-primary">
                  <Mark />
                  Open your dashboard <span aria-hidden="true">→</span>
                </Link>
              ) : (
                <DomainEntry ctaLabel={ctaLabel} />
              )}
              <Link href="/#example" onClick={followAnswer} className="mqh-example-link">
                Explore Northwind <span aria-hidden="true">↓</span>
              </Link>
            </div>
          </div>
        </div>
        <div ref={preview} className="mqh-preview">
          <div className="mqh-preview-inner" id="example">
            <SampleDashboard onFollow={followAnswer} />
          </div>
          <div className="mqh-connector" aria-hidden="true" />
        </div>
      </div>
    </section>
  );
}

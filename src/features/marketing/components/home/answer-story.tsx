"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { CSSProperties, KeyboardEvent, ReactNode } from "react";
import { NORTHWIND, STORY_CHAPTERS as chapters } from "./content";
import { Mark } from "./mark";

// Ported from framer/code/AnswerStory.tsx. ChapterProgress is adapted from VengeanceUI's progress.tsx
// (https://github.com/Ashutoshx7/VengeanceUI, MIT License, Copyright (c) 2025-2026 Ashutoshx7); the
// scroll-stroke idea comes from the Skiper UI 19 example by @gurvinder-singh02.

/** Wide, tall-enough screens with motion get the pinned walkthrough; everyone else reads it linearly. */
const WIDE_QUERY = "(min-width: 900px) and (min-height: 690px) and (prefers-reduced-motion: no-preference)";

function ChapterProgress({ index }: { index: number }) {
  const value = ((index + 1) / chapters.length) * 100;
  return (
    <div
      className="mx-chapter-progress"
      role="progressbar"
      aria-label="Walkthrough progress"
      aria-valuemin={1}
      aria-valuemax={chapters.length}
      aria-valuenow={index + 1}
      aria-valuetext={chapters[index].step}
    >
      <span style={{ transform: `translateX(-${100 - value}%)` }} />
    </div>
  );
}

function Diagram({ index }: { index: number }) {
  let picture: ReactNode;
  switch (index) {
    case 0:
      picture = (
        <>
          <div className="mx-screen-title">Tracked buyer question</div>
          <p className="mx-question">{NORTHWIND.question}</p>
          <svg className="mx-route" viewBox="0 0 300 33" preserveAspectRatio="none" aria-hidden="true">
            <path d="M150 0V14H50V32M150 14H250V32" />
            <path d="M150 0V32" pathLength={1} />
          </svg>
          <div className="mx-engines">
            <span>ChatGPT</span>
            <span>Gemini</span>
            <span>Perplexity</span>
          </div>
        </>
      );
      break;
    case 1:
      picture = (
        <>
          <div className="mx-screen-title">Brands in this answer</div>
          <div className="mx-answer-rows">
            <div className="mx-answer-row">
              <span className="mx-rank">#1</span>
              <div>
                <strong>Pacer Athletics</strong>
                <small>“offers a cushioned ride”</small>
              </div>
            </div>
            <div className="mx-answer-row is-northwind">
              <span className="mx-rank">#2</span>
              <div>
                <strong>{NORTHWIND.brand}</strong>
                <small>“a strong pick for long training days”</small>
              </div>
            </div>
          </div>
        </>
      );
      break;
    case 2:
      picture = (
        <>
          <div className="mx-screen-title">Citations in the same answer</div>
          <p className="mx-quote">Where the answer sends the runner.</p>
          <div className="mx-sources">
            {["Stride Review", "Run Journal"].map((name, i) => (
              <div className="mx-doc" key={name}>
                <svg className="mx-source-icon" aria-hidden="true" viewBox="0 0 20 20">
                  <path d="M4 2.5h8l4 4v11H4zM12 2.5V7h4M7 11h6M7 14h4" />
                </svg>
                <strong className="mx-source-name">{name}</strong>
                <span className="mx-ref">[{i + 1}]</span>
              </div>
            ))}
          </div>
        </>
      );
      break;
    default:
      picture = (
        <>
          <div className="mx-screen-title">Brand visibility across tracked answers</div>
          <div className="mx-visibility">
            <div>
              <div className="mx-score">64%</div>
              <p className="mx-score-note">64 of 100 answers mention {NORTHWIND.brand}.</p>
            </div>
            <div className="mx-dots" aria-hidden="true">
              {Array.from({ length: 100 }, (_, i) => (
                <i
                  key={i}
                  className={`mx-dot${i < 64 ? " is-hit" : ""}`}
                  style={{ "--mx-delay": `${Math.floor(i / 10) * 28 + (i % 10) * 12}ms` } as CSSProperties}
                />
              ))}
            </div>
          </div>
        </>
      );
  }
  return (
    <div className="mx-paper">
      <div className="mx-toolbar">
        <span className="mx-ws">
          <Mark className="mx-mark" />
          {NORTHWIND.brand}
        </span>
        <small>Illustrative example</small>
      </div>
      <div className="mx-screen">{picture}</div>
    </div>
  );
}

export function AnswerStory() {
  const root = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const pinned = useRef<HTMLDivElement>(null);
  const linear = useRef<HTMLDivElement>(null);
  const chapterNav = useRef<HTMLDivElement>(null);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const chapterId = useId();
  const [reading, setReading] = useState(0);
  const [active, setActive] = useState(0);
  const [seen, setSeen] = useState<number[]>([]);

  useEffect(() => {
    const el = track.current;
    const pin = pinned.current;
    if (!el || !pin) return;
    const mq = window.matchMedia(WIDE_QUERY);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    function sync() {
      frame = 0;
      if (!el || !pin) return;
      if (!mq.matches) {
        const nav = chapterNav.current;
        const container = linear.current;
        if (!nav || !container) return;
        const articles = container.querySelectorAll<HTMLElement>(".mx-reading");
        const probe = (parseFloat(getComputedStyle(nav).top) || 0) + nav.offsetHeight + 24;
        let index = 0;
        for (let i = 1; i < articles.length; i++) {
          if (articles[i].getBoundingClientRect().top > probe) break;
          index = i;
        }
        setReading(index);
        return;
      }
      const start = parseFloat(getComputedStyle(pin).top) || 0;
      const span = Math.max(1, el.offsetHeight - pin.offsetHeight);
      const fraction = Math.max(0, Math.min(1, (start - el.getBoundingClientRect().top) / span));
      const next = Math.min(chapters.length - 1, Math.floor(fraction * chapters.length));
      pin.style.setProperty("--mx-progress", String(Math.min(1, fraction * chapters.length - next)));
      setActive(next);
    }
    const queue = () => {
      if (!frame) frame = requestAnimationFrame(sync);
    };
    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", queue);
    mq.addEventListener("change", queue);
    reduce.addEventListener("change", queue);
    const resize = new ResizeObserver(queue);
    resize.observe(el);
    resize.observe(pin);
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const index = Number((entry.target as HTMLElement).dataset.chapter);
          setSeen((prev) => (prev.includes(index) ? prev : [...prev, index]));
          observer.unobserve(entry.target);
        }
      },
      { threshold: 0.15 },
    );
    root.current?.querySelectorAll(".mx-reading").forEach((n) => observer.observe(n));
    sync();
    return () => {
      window.removeEventListener("scroll", queue);
      window.removeEventListener("resize", queue);
      mq.removeEventListener("change", queue);
      reduce.removeEventListener("change", queue);
      resize.disconnect();
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, []);

  function jump(index: number) {
    const el = track.current;
    const pin = pinned.current;
    if (!el || !pin) return;
    const offset = parseFloat(getComputedStyle(pin).top) || 0;
    const span = Math.max(1, el.offsetHeight - pin.offsetHeight);
    const fraction = (index + 0.18) / chapters.length;
    const top = window.scrollY + el.getBoundingClientRect().top - offset + span * fraction;
    window.scrollTo({ top, behavior: "smooth" });
    setActive(index);
  }

  function handleKey(e: KeyboardEvent<HTMLButtonElement>, index: number) {
    const last = chapters.length - 1;
    const next =
      e.key === "Home"
        ? 0
        : e.key === "End"
          ? last
          : e.key === "ArrowRight"
            ? Math.min(last, index + 1)
            : e.key === "ArrowLeft"
              ? Math.max(0, index - 1)
              : null;
    if (next === null) return;
    e.preventDefault();
    buttons.current[next]?.focus({ preventScroll: true });
    jump(next);
  }

  return (
    <div ref={root} className="mx-story">
      <div className="mx-trail" aria-hidden="true" />
      <header className="mx-story-start mx-in">
        <div>
          <div className="mx-suptitle mx-smallcap">Inside Northwind’s 64% visibility</div>
          <h2 className="mx-title">Follow one AI answer.</h2>
        </div>
        <figure className="mx-saved-answer" aria-label="Northwind’s saved AI answer" data-reveal="">
          <blockquote>
            {NORTHWIND.answerLead} <mark>{NORTHWIND.brand}</mark> {NORTHWIND.answerTail}
          </blockquote>
          <figcaption>
            <span data-answer-rank="">Position #2</span>
            <span data-answer-sources="">Sources · Stride Review and Run Journal</span>
          </figcaption>
        </figure>
      </header>
      <div ref={track} className="mx-track">
        <div ref={pinned} className="mx-pinned">
          <div className="mx-in">
            <div className="mx-desk-layout">
              <div className="mx-story-copy" key={`copy${active}`} aria-live="polite">
                <div className="mx-smallcap">{chapters[active].step}</div>
                <h3 className="mx-chapter-title">{chapters[active].title}</h3>
                <p className="mx-caption">{chapters[active].copy}</p>
              </div>
              <div className="mx-play" key={`diagram${active}`}>
                <Diagram index={active} />
              </div>
            </div>
            <div className="mx-tabs" role="group" aria-label="Story chapters">
              {chapters.map((chapter, index) => (
                <button
                  type="button"
                  key={chapter.step}
                  ref={(b) => {
                    buttons.current[index] = b;
                  }}
                  aria-pressed={active === index}
                  onClick={() => jump(index)}
                  onKeyDown={(e) => handleKey(e, index)}
                >
                  <span>0{index + 1}</span>
                  {chapter.step}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div ref={linear} className="mx-linear mx-in">
          <div className="mx-chapter-nav" ref={chapterNav}>
            <nav aria-label="Follow one answer chapters">
              {chapters.map((c, i) => (
                <a key={c.step} href={`#${chapterId}-${i}`} aria-current={i === reading ? "step" : undefined}>
                  {c.step}
                </a>
              ))}
            </nav>
            <ChapterProgress index={reading} />
          </div>
          {chapters.map((c, i) => (
            <article
              id={`${chapterId}-${i}`}
              tabIndex={-1}
              className={`mx-reading${seen.includes(i) ? " mx-play" : ""}`}
              data-chapter={i}
              key={c.step}
            >
              <div>
                <div className="mx-smallcap">{c.step}</div>
                <h3>{c.title}</h3>
                <p className="mx-caption">{c.copy}</p>
              </div>
              <Diagram index={i} />
            </article>
          ))}
        </div>
      </div>
      <div className="mx-next-bridge">
        <div className="mx-next-card" data-reveal="">
          <div>
            <p className="mx-next-eyebrow">Northwind Running · Illustrative data</p>
            <h3>What about the other 36 answers?</h3>
          </div>
          <div>
            <div className="mx-next-rail" aria-hidden="true">
              <span />
            </div>
            <div className="mx-next-key">
              <div>
                <strong>64</strong>mention Northwind
              </div>
              <div>
                <strong>36</strong>leave it out
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

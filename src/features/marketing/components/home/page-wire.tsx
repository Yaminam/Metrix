"use client";

import { useId, useLayoutEffect, useMemo, useRef, useState } from "react";

// Ported from framer/code/PageWire.tsx. One copper thread runs down the whole home page: each section
// draws its own piece, and adjacent pieces share endpoints, so it reads as a single line. The route
// is measured against real content (anchors), cut out around text and cards (holes), and drawn in
// as you scroll. The scroll-drawn stroke is inspired by Skiper UI 19 by @gurvinder-singh02.

export type WireChapter = "Hero" | "Answer" | "Measures" | "Setup" | "Agency" | "FAQ" | "Trial" | "Footer";

const STORIES: WireChapter[] = ["Hero", "Answer", "Measures", "Setup", "Agency", "FAQ", "Trial", "Footer"];

interface Piece {
  start: number;
  end: number;
  d: string;
}
interface Hole {
  x: number;
  y: number;
  width: number;
  height: number;
  radius: number;
}
interface Layout {
  w: number;
  h: number;
  anchors: Record<string, number>;
  holes: Hole[];
  stickyHoles: Hole[];
}

/** Content each chapter's route bends towards. */
const SELECTORS: Record<WireChapter, Record<string, string>> = {
  Hero: { preview: "[data-wire='preview']", mention: "[data-wire='mention']" },
  Answer: {
    mention: ".mx-saved-answer mark",
    excerpt: ".mx-saved-answer",
    summary: ".mx-next-card",
    sources: '.mx-reading[data-chapter="2"]',
  },
  Measures: { rank: "[data-wire='rank'] h3", sources: "[data-wire='sources'] h3", visibility: "[data-wire='visibility'] h3" },
  Setup: {
    prompt: "[data-wire='prompt']",
    brand: "[data-wire='brand'] h3",
    question: "[data-wire='question'] h3",
    run: "[data-wire='run'] h3",
    steps: "[data-wire='steps']",
    actions: "[data-wire='actions']",
  },
  Agency: { report: "[data-wire='report']" },
  FAQ: { questions: "[data-wire='questions']" },
  Trial: { prompt: "[data-wire='trial-prompt']" },
  Footer: { nav: "[data-wire='nav']" },
};

/** Everything the thread must never cross: it is masked out around these. */
const SHIELD =
  "h1,h2,h3,h4,p,a,button,input,summary,figure,blockquote,.mqh-domain-group,.mx-paper,.mx-next-card,.mx-chapter-nav,.mx-tabs,.mx-suptitle,.mx-smallcap,.mx-clients,.mx-trial-quote,.mx-trial-mark,.mx-measures-card,.mx-missed";

function route({ w, h, anchors }: Layout, chapter: WireChapter): Piece[] {
  const small = w < 700;
  const pieces: Piece[] = [];
  const stops = [0.76, 0.5, 0.32, 0.71, 0.25, 0.72, 0.31, 0.58, 0.12];
  let x = stops[Math.max(0, STORIES.indexOf(chapter))] * w;
  let y = 0;
  // Each cubic ends with a vertical tangent so the next curve joins smoothly.
  function bend(to: number, at: number, depth = 0.53) {
    const endY = Math.min(h, Math.max(y, at));
    const dy = endY - y;
    if (dy < 0.1) return;
    const next = to * w;
    pieces.push({ start: y, end: endY, d: `M ${x} ${y} C ${x} ${y + dy * depth}, ${next} ${endY - dy * depth}, ${next} ${endY}` });
    x = next;
    y = endY;
  }
  const anchor = (key: string, fallback: number) => anchors[key] ?? h * fallback;
  switch (chapter) {
    case "Hero": {
      const board = anchor("preview", 0.56);
      bend(small ? 0.94 : 0.87, board * 0.54);
      bend(small ? 0.14 : 0.32, board - 6, 0.7);
      if (anchors.mention !== undefined && anchors.previewRight !== undefined) {
        bend(Math.min(0.99, (anchors.previewRight + 6) / w), anchors.mention, 0.64);
        bend(small ? 0.91 : 0.83, h - (small ? 42 : 58));
      } else bend(small ? 0.055 : 0.098, h - (small ? 42 : 58));
      bend(0.5, h, 0.77);
      break;
    }
    case "Answer": {
      const b = Math.max(64, Math.min(w * 0.08, 105));
      const end = small ? 0.13 : 0.16;
      pieces.push({
        start: 0,
        end: b,
        d: `M ${x} 0 C ${w * 0.5} ${b * 0.29} ${w * 0.59} ${b * 0.36} ${w * 0.66} ${b * 0.3} C ${w * 0.75} ${b * 0.21} ${w * 0.82} ${b * 0.08} ${w * 0.82} ${b * 0.34} C ${w * 0.82} ${b * 0.6} ${w * 0.66} ${b * 0.64} ${w * 0.65} ${b * 0.4} C ${w * 0.64} ${b * 0.15} ${w * 0.75} ${b * 0.18} ${w * 0.79} ${b * 0.4} C ${w * 0.85} ${b * 0.77} ${w * 0.72} ${b * 0.83} ${w * 0.54} ${b * 0.67} C ${w * 0.35} ${b * 0.52} ${w * end} ${b * 0.45} ${w * end} ${b}`,
      });
      x = w * end;
      y = b;
      if (anchors.mention !== undefined && anchors.excerptLeft !== undefined) {
        bend(Math.max(0.015, (anchors.excerptLeft - 4) / w), anchors.mention, 0.57);
      }
      const summary = anchor("summary", 0.88);
      bend(small ? 0.87 : 0.53, summary * 0.3);
      bend(small ? 0.12 : 0.37, summary * 0.55);
      bend(small ? 0.91 : 0.78, summary * 0.78);
      bend(0.22, summary);
      bend(0.32, h);
      break;
    }
    case "Measures":
      if (["rank", "sources", "visibility"].every((key) => anchors[key] !== undefined)) {
        for (const [i, key] of ["rank", "sources", "visibility"].entries()) {
          const right = Math.max(4, anchors[`${key}Left`] - (small ? 8 : 11));
          const target = anchors[key];
          if (i === 0) {
            bend(right / w, target, 0.55);
            continue;
          }
          const bow = Math.max(3, right - (small ? 8 : 19));
          const dy = target - y;
          if (dy <= 0) continue;
          pieces.push({
            start: y,
            end: target,
            d: `M ${x} ${y} C ${x} ${y + dy * 0.23}, ${bow} ${y + dy * 0.25}, ${bow} ${y + dy * 0.5} S ${right} ${target - dy * 0.22}, ${right} ${target}`,
          });
          x = right;
          y = target;
        }
      } else {
        bend(0.42, h * 0.34);
        bend(0.26, h * 0.74);
      }
      bend(0.71, h, 0.68);
      break;
    case "Setup": {
      const keys = ["prompt", "brand", "question", "run"];
      if (keys.every((key) => anchors[key] !== undefined)) {
        const across = Math.abs(anchors.brand - anchors.question) < 12 && anchors.questionLeft > anchors.brandLeft;
        for (const [slot, key] of keys.entries()) {
          const toX = across && slot > 0 ? anchors[`${key}Left`] + 12 : Math.max(4, anchors[`${key}Left`] - 9);
          const toY = across && slot > 0 ? anchors.steps - 6 : (anchors[key] + anchors[`${key}End`]) / 2;
          const rise = toY - y;
          const path =
            across && slot > 1
              ? `M ${x} ${y} C ${x + (toX - x) * 0.32} ${y - 8}, ${x + (toX - x) * 0.68} ${toY - 8}, ${toX} ${toY}`
              : `M ${x} ${y} C ${x} ${y + rise * 0.45}, ${toX} ${toY - rise * 0.44}, ${toX} ${toY}`;
          pieces.push({ start: y, end: Math.max(y + 1, toY), d: path });
          x = toX;
          y = toY;
        }
      } else bend(small ? 0.1 : 0.91, anchor("steps", 0.45) - 12);
      bend(0.4, anchor("actions", 0.82) + 12);
      bend(0.25, h);
      break;
    }
    case "Agency":
      bend(small ? 0.92 : 0.44, small ? anchor("report", 0.45) - 10 : h * 0.29);
      bend(small ? 0.17 : 0.54, h * 0.67);
      bend(0.72, h, 0.64);
      break;
    case "FAQ":
      if (small) {
        bend(0.96, Math.max(20, anchor("questions", 0.3) - 10));
        bend(0.986, anchor("questionsEnd", 0.83));
        bend(0.31, h, 0.7);
      } else {
        bend(0.31, h * 0.3);
        bend(0.2, h * 0.68);
        bend(0.31, h, 0.65);
      }
      break;
    case "Trial":
      bend(small ? 0.94 : 0.64, anchor("prompt", 0.46) - 6);
      bend(small ? 0.13 : 0.79, h * 0.74);
      bend(0.58, h, 0.66);
      break;
    default:
      bend(small ? 0.91 : 0.72, h * 0.28);
      bend(small ? 0.24 : 0.46, anchor("nav", 0.72) - 4);
      bend(0.12, h - (small ? 9 : 14));
  }
  return pieces;
}

export function PageWire({ chapter }: { chapter: WireChapter }) {
  const svg = useRef<SVGSVGElement>(null);
  const moving = useRef<HTMLElement | null>(null);
  const floating = useRef<SVGGElement>(null);
  const maskId = `wire-${chapter}-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const [layout, setLayout] = useState<Layout>({ w: 390, h: 800, anchors: {}, holes: [], stickyHoles: [] });

  // Measure the route's anchors and the holes around content; re-measure when the section changes.
  useLayoutEffect(() => {
    const el = svg.current;
    if (!el) return;
    const section = el.closest<HTMLElement>("section,footer") ?? el.parentElement;
    if (!section) return;
    let frame = 0;
    let disposed = false;
    function measure() {
      frame = 0;
      if (!el || !section || disposed) return;
      const box = el.getBoundingClientRect();
      if (!box.width || !box.height) return;
      const holes: Hole[] = [];
      const stickyHoles: Hole[] = [];
      const anchors: Record<string, number> = {};
      for (const [name, sel] of Object.entries(SELECTORS[chapter])) {
        const node = section.querySelector<HTMLElement>(sel);
        // Measure resting positions, even if the node is mid-way through its reveal.
        const b = node?.getBoundingClientRect();
        if (!node || !b?.width || !b.height) continue;
        const lift = parseFloat(getComputedStyle(node.closest("[data-reveal]") ?? node).translate.split(" ")[1] ?? "0") || 0;
        anchors[name] = b.top - box.top - lift + (name === "mention" || chapter === "Measures" ? b.height / 2 : 0);
        anchors[`${name}End`] = b.bottom - box.top - lift;
        anchors[`${name}Left`] = b.left - box.left;
        anchors[`${name}Right`] = b.right - box.left;
      }
      moving.current = Array.from(section.querySelectorAll<HTMLElement>(".mx-pinned,.mx-chapter-nav")).find((n) => n.offsetWidth > 0) ?? null;
      const stickyTop = moving.current?.getBoundingClientRect().top ?? 0;
      const covered = new Set<Element>();
      section.querySelectorAll(SHIELD).forEach((node) => {
        if (el.contains(node)) return;
        for (let parent = node.parentElement; parent && parent !== section; parent = parent.parentElement) {
          if (covered.has(parent)) return;
        }
        const r = node.getBoundingClientRect();
        if (!r.width || !r.height) return;
        const sticky = moving.current?.contains(node) ?? false;
        const text = node.matches("p,h1,h2,h3,h4") && !node.querySelector("button,a");
        let rects: DOMRect[] = [r];
        if (text) {
          // Hug the actual lines of text, not the whole block.
          const range = document.createRange();
          range.selectNodeContents(node);
          const lines = Array.from(range.getClientRects()).filter((v) => v.width && v.height);
          if (lines.length) {
            const left = Math.min(...lines.map((l) => l.left));
            const right = Math.max(...lines.map((l) => l.right));
            const top = Math.min(...lines.map((l) => l.top));
            const bottom = Math.max(...lines.map((l) => l.bottom));
            rects = [new DOMRect(left, top, right - left, bottom - top)];
          }
        } else covered.add(node);
        for (const b of rects) {
          const pad = node.matches(".mqh-board") ? 10 : text ? 5 : 3;
          (sticky ? stickyHoles : holes).push({
            x: b.left - box.left - pad,
            y: b.top - (sticky ? stickyTop : box.top) - pad,
            width: b.width + 2 * pad,
            height: b.height + 2 * pad,
            radius: text ? 4 : 6,
          });
        }
      });
      setLayout({ w: box.width, h: box.height, anchors, holes, stickyHoles });
    }
    function schedule() {
      if (!disposed && !frame) frame = requestAnimationFrame(measure);
    }
    measure();
    const ro = new ResizeObserver(schedule);
    ro.observe(el);
    ro.observe(section);
    const mo = new MutationObserver((records) => {
      if (records.some((rec) => !el.contains(rec.target))) schedule();
    });
    mo.observe(section, { subtree: true, childList: true, characterData: true });
    section.addEventListener("toggle", schedule, true);
    section.addEventListener("transitionend", schedule);
    window.addEventListener("resize", schedule);
    document.fonts?.ready.then(schedule).catch(() => undefined);
    return () => {
      disposed = true;
      ro.disconnect();
      mo.disconnect();
      cancelAnimationFrame(frame);
      section.removeEventListener("toggle", schedule, true);
      section.removeEventListener("transitionend", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [chapter]);

  const pieces = useMemo(() => route(layout, chapter), [layout, chapter]);

  // Draw the thread up to a "lead" line that travels down the viewport as you scroll.
  useLayoutEffect(() => {
    const el = svg.current;
    if (!el) return;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const strokes = el.querySelectorAll<SVGPathElement>("[data-ink]");
    let frame = 0;
    function draw() {
      frame = 0;
      if (!el) return;
      const top = el.getBoundingClientRect().top;
      if (floating.current && moving.current) {
        floating.current.setAttribute("transform", `translate(0 ${moving.current.getBoundingClientRect().top - top})`);
      }
      const y = Math.max(0, window.scrollY);
      el.style.setProperty("--wire-reveal", String(Math.min(1, y / 56)));
      const remaining = Math.max(0, document.documentElement.scrollHeight - y - window.innerHeight);
      const lead = Math.max(window.innerHeight * 0.68, window.innerHeight - remaining) - top;
      const entry = chapter === "Hero" ? Math.min(1, y / Math.max(1, window.innerHeight * 0.35)) : 1;
      const cut = y === 0 ? -Infinity : media.matches ? Infinity : lead * entry;
      pieces.forEach((p, i) => {
        const offset = 1 - Math.max(0, Math.min(1, (cut - p.start) / Math.max(1, p.end - p.start)));
        strokes[i]?.style.setProperty("stroke-dashoffset", String(offset));
      });
    }
    const queue = () => {
      if (!frame) frame = requestAnimationFrame(draw);
    };
    draw();
    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", queue);
    media.addEventListener("change", queue);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", queue);
      window.removeEventListener("resize", queue);
      media.removeEventListener("change", queue);
    };
  }, [pieces, chapter]);

  const dark = chapter === "Answer" || chapter === "Footer" || chapter === "Trial";
  const small = layout.w < 700;
  const holes = (list: Hole[]) =>
    list.map((b, i) => <rect key={i} x={b.x} y={b.y} width={b.width} height={b.height} rx={b.radius} fill="black" />);

  return (
    <svg
      ref={svg}
      className="metrix-page-wire"
      data-chapter-wire={chapter}
      aria-hidden="true"
      focusable="false"
      viewBox={`0 0 ${layout.w} ${layout.h}`}
      preserveAspectRatio="none"
      width="100%"
      height="100%"
      overflow="hidden"
    >
      <defs>
        <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width={layout.w} height={layout.h}>
          <rect width="100%" height="100%" fill="white" />
          {holes(layout.holes)}
          <g ref={floating}>{holes(layout.stickyHoles)}</g>
        </mask>
      </defs>
      <g mask={`url(#${maskId})`} style={{ opacity: "var(--wire-reveal, 0)" }}>
        {pieces.map((p, i) => (
          <g key={i} fill="none" strokeLinecap="round">
            <path
              d={p.d}
              stroke={dark ? "#c18a72" : "#b57757"}
              opacity={chapter === "Hero" ? 0 : small ? 0.09 : 0.14}
              strokeWidth="1"
              vectorEffect="non-scaling-stroke"
            />
            <path
              data-ink=""
              d={p.d}
              pathLength={1}
              strokeDasharray="1"
              strokeDashoffset="1"
              stroke={dark ? "#ef9873" : "#bc6b45"}
              opacity={chapter === "Answer" && i === 0 ? 0.87 : small ? 0.46 : 0.64}
              strokeWidth={small ? 1.25 : 1.8}
              vectorEffect="non-scaling-stroke"
            />
          </g>
        ))}
      </g>
    </svg>
  );
}

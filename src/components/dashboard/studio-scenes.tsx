"use client";

import { useEffect, useRef, useState } from "react";
import { useInView, useReducedMotion } from "framer-motion";

/* Shared visuals for the onboarding deck: the fixed grid-floor backdrop whose
   glow takes the active panel's colour, and headlines that decode into view. */

export type SceneMeta = { id: string; label: string; accent: string };

export function SceneField({ accent, accents }: { accent: string; accents?: string[] }) {
  // One pre-drawn glow per accent, cross-faded with opacity only: no
  // per-frame repaint, unlike animating a blurred layer's colour.
  const layers = Array.from(new Set(accents?.length ? accents : [accent]));
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      {layers.map((color) => (
        <div
          key={color}
          className="absolute inset-0 transition-opacity duration-[1200ms] ease-out will-change-[opacity]"
          style={{
            opacity: color === accent ? 1 : 0,
            background: `radial-gradient(40% 45% at 50% 5%, color-mix(in srgb, ${color} 20%, transparent), transparent 70%), radial-gradient(30% 35% at 92% 80%, color-mix(in srgb, ${color} 11%, transparent), transparent 70%)`,
          }}
        />
      ))}
      {/* Floor: the grid moves with a GPU translate, not background-position. */}
      <div className="absolute inset-x-0 bottom-0 h-[30vh] [perspective:520px]">
        <div
          className="absolute inset-x-[-50%] bottom-[-10%] h-[160%] origin-bottom overflow-hidden opacity-70 [transform:rotateX(64deg)]"
          style={{
            maskImage: "linear-gradient(to top, black 5%, transparent 60%)",
            WebkitMaskImage: "linear-gradient(to top, black 5%, transparent 60%)",
          }}
        >
          <div
            className="animate-grid-flow absolute inset-x-0 -top-16 bottom-0 will-change-transform"
            style={{
              backgroundImage:
                "linear-gradient(to right, var(--color-line) 1px, transparent 1px), linear-gradient(to bottom, var(--color-line) 1px, transparent 1px)",
              backgroundSize: "64px 64px",
            }}
          />
        </div>
      </div>
    </div>
  );
}

const GLYPHS = "▚▞▙▟░▒▓01<>/#%&*";

/** Headline that decodes from glitch glyphs into text the first time it's seen. */
export function DecodeText({ text, className = "" }: { text: string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.6 });
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(text);

  useEffect(() => {
    if (!inView || reduce) return;
    let frame = 0;
    const total = 22;
    const timer = window.setInterval(() => {
      frame += 1;
      const revealed = Math.floor((frame / total) * text.length);
      setShown(
        text
          .split("")
          .map((ch, i) => (i < revealed || ch === " " ? ch : GLYPHS[(i * 7 + frame) % GLYPHS.length]))
          .join(""),
      );
      if (frame >= total) {
        window.clearInterval(timer);
        setShown(text);
      }
    }, 32);
    return () => window.clearInterval(timer);
  }, [inView, reduce, text]);

  return (
    <span ref={ref} className={className}>
      <span className="sr-only">{text}</span>
      <span aria-hidden>{shown}</span>
    </span>
  );
}

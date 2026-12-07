import { Parallax } from "./interactions";

/**
 * Ambient backdrop for the /platform/try-now hero, CSS only (keyframes in globals.css).
 * Two monochrome colonnades of rounded bars, the MentionIndex mark's tall/short/tall pill bars
 * turned into 3D columns, recede toward the headline from either side. A height wave runs
 * down each row like a signal meter and the whole scene sways slightly, with film grain on
 * top. No colour: shading is mixed from the text colour, so it works in both themes.
 * Motion is off under prefers-reduced-motion.
 */

const PILLARS = 9;
const WIDTH = 58;
const GAP = 30;

// Lit from the left: highlight, core shadow, reflected light, rim. Reads as a rounded column.
const COLUMN_SHADE =
  "linear-gradient(90deg, color-mix(in srgb, var(--color-text) 7%, transparent) 0%, color-mix(in srgb, var(--color-text) 3%, transparent) 22%, color-mix(in srgb, var(--color-text) 16%, transparent) 58%, color-mix(in srgb, var(--color-text) 8%, transparent) 82%, color-mix(in srgb, var(--color-text) 20%, transparent) 100%)";

const GRAIN =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")";

function Colonnade({ side }: { side: "left" | "right" }) {
  const left = side === "left";
  return (
    <div
      className={`absolute top-[6%] bottom-[14%] w-[52%] ${left ? "left-0" : "right-0"} [perspective:1100px]`}
      style={{ perspectiveOrigin: left ? "100% 45%" : "0% 45%" }}
    >
      <div
        className={`tn-pillars animate-tn-sway absolute inset-y-0 flex items-center ${left ? "left-[-4%] origin-left" : "right-[-4%] origin-right flex-row-reverse"}`}
        style={{
          gap: GAP,
          ["--tn-turn" as string]: left ? "58deg" : "-58deg",
          transform: "rotateY(var(--tn-turn))",
          // Columns fade out as they recede toward the headline.
          maskImage: `linear-gradient(to ${left ? "right" : "left"}, black 25%, transparent 92%)`,
        }}
      >
        {Array.from({ length: PILLARS }, (_, i) => (
          <span
            key={i}
            className="animate-tn-pillar block shrink-0 rounded-full"
            style={{
              width: WIDTH,
              // Alternating tall / short, as in the mark.
              height: i % 2 === 0 ? "100%" : "64%",
              backgroundImage: COLUMN_SHADE,
              boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--color-text) 6%, transparent), 18px 30px 50px -30px color-mix(in srgb, var(--color-text) 35%, transparent)",
              animationDelay: `${-i * 0.45}s`,
            }}
          />
        ))}
      </div>
    </div>
  );
}

export function TryNowHeroBackdrop() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden [mask-image:linear-gradient(to_bottom,black_60%,transparent)]">
      {/* Parallax: drifts against the cursor inside a PointerField, still elsewhere */}
      <Parallax shift={[-24, -12]} className="absolute inset-0 opacity-70 md:opacity-100">
        <Colonnade side="left" />
        <Colonnade side="right" />
      </Parallax>

      {/* Clear the middle so the headline and CTAs read cleanly */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_38%_50%_at_50%_38%,var(--color-canvas),transparent)]" />

      {/* Film grain */}
      <div className="absolute inset-0 opacity-[0.07] dark:opacity-[0.05]" style={{ backgroundImage: GRAIN }} />
    </div>
  );
}

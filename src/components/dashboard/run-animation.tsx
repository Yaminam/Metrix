import { Sparkles } from "lucide-react";
import { EngineLogo } from "@/components/landing/engine-logo";
import type { EngineId } from "@/lib/engines";

const SIZE = 132;
const RADIUS = 50;

/**
 * Shown while a check is running: ripples spread from the centre while the assistants being asked
 * circle it. Pure CSS, decorative, and still (but complete) for people who prefer reduced motion.
 */
export function RunAnimation({ engines }: { engines: string[] }) {
  const ids = engines.slice(0, 6);
  return (
    <div aria-hidden className="relative shrink-0" style={{ width: SIZE, height: SIZE }}>
      {[0, 1, 2].map((i) => (
        <span key={i} className="animate-run-ripple absolute inset-0 rounded-full border border-signal-strong/40" style={{ animationDelay: `${i}s` }} />
      ))}
      <span className="absolute inset-[22px] rounded-full border border-dashed border-line" />

      <span className="animate-run-core absolute top-1/2 left-1/2 grid h-11 w-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-[#111111] text-[#C6FF3D] shadow-[0_0_28px_rgba(198,255,61,0.45)]">
        <Sparkles className="h-5 w-5" />
      </span>

      <span className="animate-run-orbit absolute inset-0">
        {ids.map((id, i) => {
          const angle = (i / ids.length) * 2 * Math.PI - Math.PI / 2;
          const x = SIZE / 2 + RADIUS * Math.cos(angle);
          const y = SIZE / 2 + RADIUS * Math.sin(angle);
          return (
            <span key={id} className="absolute h-7 w-7 -translate-x-1/2 -translate-y-1/2" style={{ left: x, top: y }}>
              {/* Counter-rotates so each logo stays upright while it circles */}
              <span className="animate-run-orbit-reverse grid h-7 w-7 place-items-center rounded-full border border-line bg-paper shadow-sm">
                <EngineLogo id={id as EngineId} variant="brand" className="h-3.5 w-3.5 text-text" />
              </span>
            </span>
          );
        })}
      </span>
    </div>
  );
}

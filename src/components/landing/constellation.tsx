"use client";

import { motion, useReducedMotion } from "framer-motion";
import { MARKETED_ENGINES, ENGINE_META } from "@/lib/engines";

// Ambient signature backdrop for the dark "engine room" chambers (hero +
// closing CTA): five engine-colored nodes in orbit around a central brand
// node, slowly rotating, a literal picture of "one brand, asked across
// five engines at once."
export function Constellation({ className = "", dotColor = "white" }: { className?: string; dotColor?: string }) {
  const reduce = useReducedMotion();
  const cx = 300;
  const cy = 300;
  const r = 210;

  const nodes = MARKETED_ENGINES.map((id, i) => {
    const angle = (-90 + i * (360 / MARKETED_ENGINES.length)) * (Math.PI / 180);
    return {
      id,
      x: cx + r * Math.cos(angle),
      y: cy + r * Math.sin(angle),
      color: ENGINE_META[id].colorVar,
      delay: i * 0.35,
    };
  });

  return (
    <div className={`pointer-events-none select-none ${className}`} aria-hidden>
      <motion.svg
        viewBox="0 0 600 600"
        className="h-full w-full"
        animate={reduce ? undefined : { rotate: 360 }}
        transition={reduce ? undefined : { duration: 90, repeat: Infinity, ease: "linear" }}
        style={{ transformOrigin: "300px 300px" }}
      >
        {nodes.map((n) => (
          <line
            key={`line-${n.id}`}
            x1={cx}
            y1={cy}
            x2={n.x}
            y2={n.y}
            stroke={n.color}
            strokeOpacity={0.25}
            strokeWidth={1}
            strokeDasharray="2 6"
          />
        ))}
        <circle cx={cx} cy={cy} r={7} fill={dotColor} fillOpacity={0.9} />
        <circle cx={cx} cy={cy} r={16} stroke={dotColor} strokeOpacity={0.25} fill="none" />
        {nodes.map((n) => (
          <g key={n.id}>
            <circle cx={n.x} cy={n.y} r={22} fill={n.color} fillOpacity={0.08} />
            <circle
              cx={n.x}
              cy={n.y}
              r={5.5}
              fill={n.color}
              className={reduce ? undefined : "animate-signal-pulse"}
              style={reduce ? undefined : { animationDelay: `${n.delay}s`, transformOrigin: `${n.x}px ${n.y}px` }}
            />
          </g>
        ))}
      </motion.svg>
    </div>
  );
}

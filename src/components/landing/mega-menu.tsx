"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, ChevronDown } from "lucide-react";
import { ENGINE_META, type EngineId } from "@/lib/engines";
import { EASE } from "./motion-primitives";
import { EngineLogo } from "./engine-logo";
import { ACCENTS, tint, type AccentKey } from "./landing-ui";

export type MegaMenuItem = {
  href: string;
  title: string;
  subtitle: string;
  icon?: React.ComponentType<{ className?: string }>;
  engineId?: EngineId;
};

const CYCLE: AccentKey[] = ["blue", "purple", "teal", "orange", "green"];

export function MegaMenu({
  label,
  items,
  columns = 1,
  width = 320,
  triggerClassName = "text-text-muted hover:text-text",
  footer,
}: {
  label: string;
  items: MegaMenuItem[];
  columns?: 1 | 2 | 3;
  width?: number;
  /** Lets the header recolour the trigger when it sits over the dark hero. */
  triggerClassName?: string;
  footer?: { label: string; href: string };
}) {
  const [open, setOpen] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const show = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    setOpen(true);
  };
  const hide = () => {
    closeTimer.current = setTimeout(() => setOpen(false), 120);
  };

  return (
    <div className="relative" onMouseEnter={show} onMouseLeave={hide}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`flex items-center gap-1 text-sm font-medium transition-colors ${triggerClassName}`}
        aria-expanded={open}
      >
        {label}
        <motion.span animate={{ rotate: open ? 180 : 0 }} transition={{ duration: 0.2 }}>
          <ChevronDown className="h-3.5 w-3.5" />
        </motion.span>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.18, ease: EASE }}
            className="absolute top-full left-1/2 z-50 mt-4 -translate-x-1/2 overflow-hidden surface-panel shadow-[0_30px_70px_-24px_rgba(20,22,28,0.35)]"
            style={{ width }}
          >
            <div className={`p-2 ${columns === 3 ? "grid grid-cols-3 gap-1" : columns === 2 ? "grid grid-cols-2 gap-1" : "space-y-0.5"}`}>
              {items.map((item, i) => {
                const accent = CYCLE[i % CYCLE.length];
                const engineColor = item.engineId ? ENGINE_META[item.engineId].colorVar : null;
                const bg = engineColor ? `color-mix(in srgb, ${engineColor} 12%, transparent)` : tint(accent, 13);
                return (
                  <Link
                    key={item.title}
                    href={item.href}
                    onClick={() => setOpen(false)}
                    className="group relative flex items-start gap-3 rounded-xl p-2.5 transition-colors hover:bg-canvas"
                  >
                    <span
                      className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl transition-transform duration-200 group-hover:scale-110"
                      style={{ backgroundColor: bg, color: engineColor ?? ACCENTS[accent] }}
                    >
                      {item.engineId ? (
                        <EngineLogo id={item.engineId} variant="brand" className="h-4 w-4" />
                      ) : item.icon ? (
                        <item.icon className="h-4 w-4" />
                      ) : null}
                    </span>
                    <span className="min-w-0">
                      <span className="flex items-center gap-1 text-[13.5px] leading-snug font-semibold text-text">
                        {item.title}
                        <ArrowRight className="h-3 w-3 shrink-0 -translate-x-1 opacity-0 transition-all duration-200 group-hover:translate-x-0 group-hover:opacity-100" />
                      </span>
                      <span className="mt-0.5 block text-[12px] leading-snug text-text-muted">{item.subtitle}</span>
                    </span>
                  </Link>
                );
              })}
            </div>

            {footer && (
              <Link
                href={footer.href}
                onClick={() => setOpen(false)}
                className="group flex items-center justify-between gap-3 border-t border-line bg-canvas/60 px-4 py-3 transition-colors hover:bg-canvas"
              >
                <span className="text-[12.5px] font-medium text-text">{footer.label}</span>
                <span className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-text">
                  Start free
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </span>
              </Link>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

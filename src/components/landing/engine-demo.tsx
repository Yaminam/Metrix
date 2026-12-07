"use client";

import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { MARKETED_ENGINES, ENGINE_META } from "@/lib/engines";
import { EASE } from "./motion-primitives";

const PROMPT = "best project management tool for remote teams?";

const RESULTS: Record<(typeof MARKETED_ENGINES)[number], { mentioned: boolean; snippet: string }> = {
  chatgpt: { mentioned: true, snippet: "Asana, ClickUp, and Yourbrand stand out for remote teams." },
  gemini: { mentioned: true, snippet: "Yourbrand offers strong async workflows for distributed teams." },
  claude: { mentioned: false, snippet: "Asana, Monday.com, and Trello are the ones people mention most." },
  perplexity: { mentioned: true, snippet: "Yourbrand is frequently cited on G2 threads about remote work." },
  grok: { mentioned: false, snippet: "Notion and ClickUp come up most in these conversations." },
};

export function EngineDemo() {
  const reduce = useReducedMotion();
  const [typed, setTyped] = useState(reduce ? PROMPT.length : 0);
  const [showResults, setShowResults] = useState(reduce ? true : false);

  useEffect(() => {
    if (reduce) return;
    const startDelay = window.setTimeout(() => {
      let i = 0;
      const typer = window.setInterval(() => {
        i += 1;
        setTyped(i);
        if (i >= PROMPT.length) {
          window.clearInterval(typer);
          window.setTimeout(() => setShowResults(true), 350);
        }
      }, 28);
    }, 900);
    return () => window.clearTimeout(startDelay);
  }, [reduce]);

  return (
    <div className="overflow-hidden surface-panel/90 shadow-[0_30px_80px_-24px_rgba(20,22,28,0.35)] backdrop-blur-sm">
      <div className="border-line flex items-center gap-2 border-b px-5 py-3.5">
        <span className="bg-line h-2.5 w-2.5 rounded-full" />
        <span className="bg-line h-2.5 w-2.5 rounded-full" />
        <span className="bg-line h-2.5 w-2.5 rounded-full" />
        <span className="ml-2 font-mono text-[11px] text-text-faint">one prompt · five engines · asked at once</span>
      </div>

      <div className="px-5 py-4">
        <div className="border-line bg-canvas flex items-center gap-2 rounded-lg border px-4 py-3 font-mono text-sm text-text">
          <span className="text-signal">$</span>
          <span>{PROMPT.slice(0, typed)}</span>
          <motion.span
            animate={{ opacity: [1, 0] }}
            transition={{ duration: 0.6, repeat: Infinity, repeatType: "reverse" }}
            className="inline-block h-4 w-[7px] bg-signal"
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 px-5 pb-5 sm:grid-cols-3 lg:grid-cols-5">
        {MARKETED_ENGINES.map((id, i) => {
          const r = RESULTS[id];
          return (
            <motion.div
              key={id}
              initial={{ opacity: 0, y: 18, scale: 0.94 }}
              animate={
                showResults
                  ? { opacity: 1, y: 0, scale: 1 }
                  : { opacity: 0, y: 18, scale: 0.94 }
              }
              transition={{ duration: 0.45, ease: EASE, delay: showResults ? i * 0.12 : 0 }}
              className="border-line bg-canvas relative flex flex-col rounded-xl border p-3.5"
              style={{ borderTopColor: ENGINE_META[id].colorVar, borderTopWidth: 2 }}
            >
              <div className="flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: ENGINE_META[id].colorVar }} />
                <span className="font-mono text-[10px] font-medium uppercase tracking-wide text-text-faint">
                  {ENGINE_META[id].label}
                </span>
              </div>
              <p className="mt-2 line-clamp-3 text-[11px] leading-snug text-text-muted">&quot;{r.snippet}&quot;</p>
              <motion.span
                initial={{ scale: 0, opacity: 0 }}
                animate={showResults ? { scale: 1, opacity: 1 } : { scale: 0, opacity: 0 }}
                transition={{ type: "spring", stiffness: 340, damping: 16, delay: showResults ? i * 0.12 + 0.25 : 0 }}
                className={`mt-2.5 inline-flex w-fit items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px] font-medium ${
                  r.mentioned ? "bg-signal/20 text-signal-strong" : "bg-line text-text-faint"
                }`}
              >
                {r.mentioned ? "mentioned" : "not mentioned"}
              </motion.span>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

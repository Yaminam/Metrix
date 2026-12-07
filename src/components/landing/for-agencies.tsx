"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useInView, useReducedMotion } from "framer-motion";
import { ArrowDownToLine, Building2, Command, FileSpreadsheet, Layers, ShieldCheck, Wallet } from "lucide-react";
import { Container, Section } from "./landing-ui";
import { EASE } from "./motion-primitives";
import { PAPER_GRAIN } from "./paper";

const POINTS: { icon: React.ComponentType<{ className?: string }>; title: string; body: string }[] = [
  { icon: Layers, title: "A workspace per client", body: "Separate brands, prompts and reports." },
  { icon: ShieldCheck, title: "Roles that fit a team", body: "Owners manage billing; the team gets data." },
  { icon: FileSpreadsheet, title: "Deliverables, not screenshots", body: "Branded PDF and CSV your client can act on." },
  { icon: Command, title: "Built for speed", body: "⌘K to any brand or page. Dark mode included." },
  { icon: Wallet, title: "Costs you can see", body: "Real API spend per month, per workspace." },
  { icon: Building2, title: "Multi-brand from day one", body: "A workspace per brand, up to 25 on Agency." },
];

// Fictional clients. Each folder has its own colour and tab position, like a real filing drawer.
const CLIENTS = [
  { name: "Northwind Running", plan: "Pro", brands: 1, score: 62, delta: 24, folder: "#e9d9a8", tab: "#f2e4b8", ink: "#3e8e1e", trend: [38, 44, 41, 49, 53, 58, 62] },
  { name: "Harbor Coffee Co.", plan: "Starter", brands: 1, score: 48, delta: 18, folder: "#f0c3a8", tab: "#f6d3bd", ink: "#c2552d", trend: [30, 33, 37, 35, 41, 45, 48] },
  { name: "Lumen Skincare", plan: "Advanced", brands: 1, score: 71, delta: 19, folder: "#cdbfe8", tab: "#ddd2f2", ink: "#6b46b8", trend: [52, 55, 59, 61, 66, 68, 71] },
];

const TAB_LEFT = ["6%", "36%", "66%"];
const CYCLE_MS = 4200;

function Spark({ values, color }: { values: number[]; color: string }) {
  const min = Math.min(...values) - 4;
  const max = Math.max(...values) + 4;
  const pts = values.map((v, i) => [(i / (values.length - 1)) * 200, 56 - ((v - min) / (max - min)) * 50] as const);
  const d = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  return (
    <svg viewBox="0 -4 200 64" className="h-16 w-full" preserveAspectRatio="none" aria-hidden>
      <motion.path d={`${d} L200,60 L0,60 Z`} fill={color} opacity={0.1} initial={{ opacity: 0 }} animate={{ opacity: 0.1 }} transition={{ delay: 0.4 }} />
      <motion.path
        d={d}
        fill="none"
        stroke={color}
        strokeWidth={2.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.9, ease: EASE }}
      />
    </svg>
  );
}

/** The filing drawer: one folder per client, the front one open with its report pulled out. */
function Drawer() {
  const reduce = useReducedMotion() ?? false;
  const [front, setFront] = useState(0);
  const [paused, setPaused] = useState(false);
  const client = CLIENTS[front];
  const drawerRef = useRef<HTMLDivElement>(null);
  const visible = useInView(drawerRef, { margin: "80px" });

  useEffect(() => {
    if (reduce || paused || !visible) return;
    const id = setTimeout(() => setFront((i) => (i + 1) % CLIENTS.length), CYCLE_MS);
    return () => clearTimeout(id);
  }, [front, paused, reduce, visible]);

  // Back folders keep their order behind the front one.
  const order = CLIENTS.map((_, i) => i).sort((a, b) => (a === front ? 1 : b === front ? -1 : a - b));

  return (
    <div ref={drawerRef} className="relative mx-auto w-full max-w-[520px] pt-12" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <div className="relative h-[340px] sm:h-[350px]">
        {order.map((ci, depth) => {
          const c = CLIENTS[ci];
          const isFront = ci === front;
          const back = order.length - 1 - depth; // 0 = front
          return (
            <motion.div
              key={c.name}
              className="absolute inset-x-0 bottom-0"
              style={{ zIndex: depth + 1 }}
              animate={{ y: back * -26, scale: 1 - back * 0.035 }}
              transition={{ type: "spring", stiffness: 260, damping: 26 }}
            >
              {/* Folder tab: click to pull this client to the front */}
              <button
                type="button"
                onClick={() => setFront(ci)}
                aria-pressed={isFront}
                className="absolute -top-8 z-20 h-9 w-[30%] min-w-[118px] truncate rounded-t-[14px] px-3 text-left text-[12.5px] font-semibold text-text/80 transition-[filter] hover:brightness-95"
                style={{ left: TAB_LEFT[ci], backgroundColor: c.tab }}
              >
                {c.name}
              </button>

              {/* Folder body */}
              <div
                className="relative h-[290px] rounded-[18px] shadow-[0_-1px_0_rgba(255,255,255,0.6)_inset,0_18px_36px_-20px_rgba(29,29,31,0.45)] sm:h-[300px]"
                style={{ backgroundColor: c.folder, backgroundImage: PAPER_GRAIN }}
              >
                <AnimatePresence>
                  {isFront && (
                    <motion.div
                      key={`sheet-${c.name}`}
                      initial={reduce ? false : { y: 40, opacity: 0, rotate: 0 }}
                      animate={{ y: 14, opacity: 1, rotate: -1.5 }}
                      exit={{ y: 40, opacity: 0, transition: { duration: 0.2 } }}
                      transition={{ type: "spring", stiffness: 200, damping: 22, delay: 0.1 }}
                      className="absolute inset-x-5 top-0 z-10 rounded-[14px] border border-line bg-paper p-5 shadow-[0_14px_30px_-16px_rgba(29,29,31,0.5)] sm:inset-x-7"
                      style={{ backgroundImage: PAPER_GRAIN }}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-[10.5px] font-semibold tracking-[0.14em] text-text-faint uppercase">Monthly report</p>
                          <p className="mt-1 truncate text-[17px] font-semibold text-text">{client.name}</p>
                          <p className="text-[12px] text-text-muted">
                            {client.brands} {client.brands === 1 ? "brand" : "brands"} · {client.plan}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-[34px] leading-none font-semibold tracking-tight tabular-nums" style={{ color: client.ink }}>
                            {client.score}%
                          </p>
                          <p className="mt-1 text-[11.5px] text-text-muted">visibility, +{client.delta} pts</p>
                        </div>
                      </div>
                      <div className="mt-4">
                        <Spark values={client.trend} color={client.ink} />
                      </div>
                      <div className="mt-4 flex items-center justify-between gap-3 border-t border-line pt-4">
                        <span className="text-[12px] text-text-muted">Branded PDF + 4 CSV exports</span>
                        <span className="inline-flex items-center gap-1.5 rounded-[10px] bg-text px-3 py-1.5 text-[12.5px] font-semibold text-paper shadow-[0_2px_0_0_#000]">
                          <ArrowDownToLine className="h-3.5 w-3.5" />
                          Export
                        </span>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

export function ForAgencies() {
  return (
    <Section tone="paper">
      <Container>
        <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-center lg:gap-16">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.16em] text-text-faint uppercase">For agencies</p>
            <h2 className="mt-3 text-[30px] leading-[1.08] font-medium tracking-[-0.025em] text-balance text-text sm:text-[40px] lg:text-[44px] short:lg:text-[36px] short:sm:text-[34px] tiny:text-[25px]">
              Run AI visibility for every client from one place
            </h2>
            <p className="mt-4 max-w-md text-[15.5px] leading-relaxed text-pretty text-text-muted">
              One workspace per client, clean separation, and a month-end report that speaks for itself.
            </p>

            <ul className="mt-8 hidden gap-x-8 gap-y-5 lg:grid lg:grid-cols-2 short:mt-6 short:gap-y-3.5">
              {POINTS.map((p) => (
                <li key={p.title} className="flex gap-3">
                  <p.icon className="mt-0.5 h-[18px] w-[18px] shrink-0 text-text" />
                  <span>
                    <span className="block text-[14.5px] font-semibold text-text">{p.title}</span>
                    <span className="mt-0.5 block text-[13px] leading-snug text-text-muted">{p.body}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <Drawer />
        </div>
      </Container>
    </Section>
  );
}

import { MARKETED_ENGINES, ENGINE_META, type MarketedEngineId } from "@/lib/engines";
import { EngineLogo } from "./engine-logo";

const QUESTIONS = [
  "best running shoes for marathon training",
  "which CRM should a small agency use",
  "most durable hiking boots 2026",
  "top project management tools for teams",
  "best affordable espresso machine",
  "which skincare brand is worth the money",
  "alternatives to the big sportswear brands",
  "best budget laptop for students",
  "which bank has the best savings account",
  "good accounting software for freelancers",
  "best noise cancelling headphones under 15k",
  "which electric scooter lasts the longest",
];

type Item = { q: string; engine: MarketedEngineId };

const ITEMS: Item[] = QUESTIONS.map((q, i) => ({ q, engine: MARKETED_ENGINES[i % MARKETED_ENGINES.length] }));
const ROW_A = ITEMS.filter((_, i) => i % 2 === 0);
const ROW_B = ITEMS.filter((_, i) => i % 2 === 1).reverse();

// Bubbles sit at slightly different angles so the rows feel hand-placed, not machine-set.
const TILTS = [-2, 1.5, -1, 2, -1.5, 1];

/** A question as a chat bubble, with the assistant it was asked of stuck on the corner. */
function Bubble({ item, i, tinted }: { item: Item; i: number; tinted: boolean }) {
  const color = ENGINE_META[item.engine].colorVar;
  return (
    <li className="relative shrink-0 pt-2 pl-2" style={{ transform: `rotate(${TILTS[i % TILTS.length]}deg)` }}>
      <span
        className="absolute top-0 left-0 z-[1] grid h-8 w-8 place-items-center rounded-full border-[3px] border-paper text-white"
        style={{ backgroundColor: color }}
        title={ENGINE_META[item.engine].label}
      >
        <EngineLogo id={item.engine} className="h-3.5 w-3.5 text-white" />
      </span>
      <span
        className="block rounded-[20px] rounded-bl-[6px] border border-line py-2.5 pr-5 pl-7 text-[14px] font-medium whitespace-nowrap text-text shadow-[0_3px_0_0_var(--color-line)]"
        style={{ backgroundColor: tinted ? `color-mix(in srgb, ${color} 9%, var(--color-paper))` : "var(--color-paper)" }}
      >
        {item.q}?
      </span>
    </li>
  );
}

function Row({ items, direction, tinted }: { items: Item[]; direction: "left" | "right"; tinted: boolean }) {
  return (
    <div className="pause-on-hover relative overflow-hidden py-2 [contain:layout_paint]">
      <ul className={`flex w-max gap-5 ${direction === "left" ? "animate-marquee-left" : "animate-marquee-right"}`}>
        {[...items, ...items].map((item, i) => (
          <Bubble key={`${item.q}-${i}`} item={item} i={i} tinted={tinted} />
        ))}
      </ul>
    </div>
  );
}

/** Two counter-scrolling rows of the kind of questions people ask AI right now. */
export function PromptTicker() {
  return (
    <section aria-label="Questions people ask AI" className="relative overflow-hidden border-b border-line bg-canvas py-8">
      <div aria-hidden className="pointer-events-none absolute inset-y-0 left-0 z-10 w-16 bg-gradient-to-r from-canvas to-transparent sm:w-32" />
      <div aria-hidden className="pointer-events-none absolute inset-y-0 right-0 z-10 w-16 bg-gradient-to-l from-canvas to-transparent sm:w-32" />

      <p className="relative z-20 mb-4 flex items-center justify-center gap-2 text-[12.5px] font-medium text-text-muted">
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-chart-positive opacity-60" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-chart-positive" />
        </span>
        Right now, people are asking AI&hellip;
      </p>

      <Row items={ROW_A} direction="left" tinted={false} />
      <Row items={ROW_B} direction="right" tinted />
    </section>
  );
}

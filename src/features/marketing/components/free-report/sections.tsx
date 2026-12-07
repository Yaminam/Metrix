import { MARKETED_ENGINES, ENGINE_META, TRIAL_ENGINE_IDS, type MarketedEngineId } from "@/config/engines";
import { displayModelName } from "@/lib/engines/model-tiers";
import { EngineLogo } from "@/components/brand/engine-logo";
import { Container } from "../landing-ui";

/** Small shared pieces for /platform/get-a-free-brand-report. Each larger section lives in its own file here. */

/** Dashed frame standing in for a mockup or illustration that is not built yet (also used by /platform/try-now). */
export function VisualPlaceholder({ label, className = "" }: { label: string; className?: string }) {
  return (
    <div
      className={`grid min-h-[240px] place-items-center rounded-[20px] border border-dashed border-line bg-paper/60 p-6 text-center text-[13px] text-text-faint ${className}`}
    >
      {label}
    </div>
  );
}

const MAKERS: Record<MarketedEngineId, string> = {
  chatgpt: "OpenAI",
  gemini: "Google",
  claude: "Anthropic",
  perplexity: "Perplexity",
  grok: "xAI",
};

/**
 * The five assistants as cards: who makes each one, the model that answers by default (read from the app's
 * own model table, following WEB_SEARCH_MODE the way the connectors do), and which one the free report covers.
 */
export function ReportEngineStrip() {
  return (
    <div className="border-y border-line bg-paper py-10">
      <Container>
        <div className="flex flex-col items-center justify-between gap-2 text-center sm:flex-row sm:text-left">
          <p className="font-mono text-[11.5px] tracking-[0.06em] text-text-muted uppercase">Asked through official APIs. Never scraped.</p>
          <p className="text-[13px] text-text-muted">Free report on ChatGPT · all five on paid plans</p>
        </div>

        {/* Phones: ChatGPT featured, the paid four grouped as slim rows */}
        <div className="mt-6 space-y-2.5 sm:hidden">
          {MARKETED_ENGINES.filter((id) => TRIAL_ENGINE_IDS.includes(id)).map((id) => (
            <div key={id} className="flex items-center gap-3 rounded-2xl border p-4" style={{ borderColor: "color-mix(in srgb, var(--color-engine-gemini) 35%, transparent)", backgroundColor: "color-mix(in srgb, var(--color-engine-gemini) 4%, transparent)" }}>
              <EngineLogo id={id} variant="brand" className="h-7 w-7 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="text-[16px] font-semibold text-text">
                  {ENGINE_META[id].label} <span className="text-[13px] font-normal text-text-muted">by {MAKERS[id]}</span>
                </p>
                <p className="mt-0.5 truncate font-mono text-[11px] text-text-faint">{displayModelName(id)}</p>
              </div>
              <span className="shrink-0 rounded-full px-2 py-0.5 font-mono text-[10px] uppercase" style={{ color: "var(--color-engine-gemini)", backgroundColor: "color-mix(in srgb, var(--color-engine-gemini) 12%, transparent)" }}>
                Free
              </span>
            </div>
          ))}
          <div className="rounded-2xl border border-line">
            <p className="border-b border-line px-4 py-2.5 font-mono text-[10.5px] text-text-faint uppercase">Paid plans add</p>
            <ul className="divide-y divide-line">
              {MARKETED_ENGINES.filter((id) => !TRIAL_ENGINE_IDS.includes(id)).map((id) => (
                <li key={id} className="flex items-center gap-3 px-4 py-3">
                  <EngineLogo id={id} variant="brand" className="h-5 w-5 shrink-0" />
                  <span className="min-w-0 flex-1 text-[14.5px] font-medium text-text">
                    {ENGINE_META[id].label} <span className="text-[12.5px] font-normal text-text-muted">by {MAKERS[id]}</span>
                  </span>
                  <span className="max-w-[44%] truncate font-mono text-[10.5px] text-text-faint">{displayModelName(id)}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Tablet and up: cards */}
        <ul className="mt-6 hidden grid-cols-3 gap-2.5 sm:grid lg:grid-cols-5">
          {MARKETED_ENGINES.map((id) => {
            const free = TRIAL_ENGINE_IDS.includes(id);
            return (
              <li
                key={id}
                className={`group relative overflow-hidden rounded-2xl border bg-paper p-4 transition-[transform,box-shadow,border-color] duration-300 hover:-translate-y-0.5 hover:shadow-[0_18px_36px_-24px_rgba(23,26,31,0.5)] ${
                  free ? "border-[color-mix(in_srgb,var(--color-engine-gemini)_35%,transparent)]" : "border-line hover:border-text/20"
                }`}
              >
                {/* Engine colour wash on hover */}
                <span
                  aria-hidden
                  className="pointer-events-none absolute inset-x-0 top-0 h-16 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
                  style={{ background: `linear-gradient(to bottom, color-mix(in srgb, ${ENGINE_META[id].colorVar} 12%, transparent), transparent)` }}
                />
                <div className="relative flex items-center justify-between">
                  <EngineLogo id={id} variant="brand" className="h-6 w-6" />
                  {free ? (
                    <span className="flex items-center gap-1.5 rounded-full px-2 py-0.5 font-mono text-[10px] uppercase" style={{ color: "var(--color-engine-gemini)", backgroundColor: "color-mix(in srgb, var(--color-engine-gemini) 12%, transparent)" }}>
                      <span className="relative flex h-1.5 w-1.5">
                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-current opacity-60" />
                        <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-current" />
                      </span>
                      Free report
                    </span>
                  ) : (
                    <span className="font-mono text-[10px] text-text-faint uppercase">Paid plans</span>
                  )}
                </div>
                <p className="relative mt-4 text-[16px] font-semibold tracking-[-0.01em] text-text">{ENGINE_META[id].label}</p>
                <p className="relative mt-0.5 text-[12.5px] text-text-muted">by {MAKERS[id]}</p>
                <p className="relative mt-3 truncate border-t border-dashed border-line pt-3 font-mono text-[11px] text-text-faint transition-colors group-hover:text-text-muted">
                  {displayModelName(id)}
                </p>
              </li>
            );
          })}
        </ul>
      </Container>
    </div>
  );
}

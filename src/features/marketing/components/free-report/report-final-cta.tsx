import Link from "next/link";
import { ArrowRight, Globe } from "lucide-react";
import { TRIAL_DEF } from "@/lib/billing/commercials";
import { EngineLogo } from "@/components/brand/engine-logo";
import { Container } from "../landing-ui";
import { GRAIN } from "./textures";

/**
 * Closing call to action for /platform/get-a-free-brand-report: one domain field (opens the brand preview) and a
 * sample AI answer with an empty slot where the visitor's brand could be.
 */

export function ReportFinalCta({ isAuthenticated }: { isAuthenticated: boolean }) {

  return (
    <section className="bg-canvas px-5 pt-4 pb-16 sm:px-6 lg:px-8">
      <Container className="px-0">
        <div className="relative overflow-hidden rounded-[32px] border border-line">
          {/* Backdrop: soft colour fields under grain, washed toward paper so it stays light */}
          <div
            aria-hidden
            className="absolute -inset-[15%]"
            style={{
              backgroundImage:
                "radial-gradient(35% 45% at 15% 30%, #9db8ff, transparent 70%), radial-gradient(35% 40% at 85% 75%, #7fd3c0, transparent 70%), radial-gradient(30% 35% at 70% 10%, #d9c8ff, transparent 70%)",
              filter: "blur(40px)",
              // Own layer: the blur is painted once, not on every scroll frame.
              willChange: "transform",
            }}
          />
          <div aria-hidden className="absolute inset-0 bg-paper/70 dark:bg-paper/80" />
          <div aria-hidden className="pointer-events-none absolute inset-0 opacity-[0.18] mix-blend-overlay" style={{ backgroundImage: GRAIN }} />

          <div className="relative mx-auto flex max-w-2xl flex-col items-center px-6 py-16 text-center sm:py-20">
            <p className="font-mono text-[12px] tracking-[0.08em] text-text-muted uppercase">Your turn</p>
            <h2 className="mt-4 text-[38px] leading-[1.04] font-bold tracking-[-0.045em] text-balance text-text sm:text-[56px]">Be the brand AI recommends.</h2>
            <p className="mt-4 max-w-md text-[16px] leading-relaxed text-text-muted">Start with the truth: what ChatGPT tells your buyers today.</p>

            <div className="mt-9 w-full max-w-[540px]">
              {isAuthenticated ? (
                <Link href="/dashboard" className="group inline-flex h-12 items-center gap-2 rounded-full bg-text px-7 text-[15px] font-semibold text-paper">
                  Open your dashboard
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </Link>
              ) : (
                // Phones: input on top, full-width button below. Tablet up: one pill.
                <form
                  action="/platform/get-a-free-brand-report/report"
                  method="get"
                  className="flex flex-col gap-2 rounded-[22px] border border-line bg-paper p-1.5 shadow-[0_18px_40px_-24px_rgba(23,26,31,0.45)] transition-shadow focus-within:shadow-[0_0_0_5px_rgba(17,17,17,0.06),0_18px_40px_-24px_rgba(23,26,31,0.45)] sm:flex-row sm:items-center sm:rounded-full"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <Globe className="ml-3.5 h-4 w-4 shrink-0 text-text-faint" />
                    <input
                      type="text"
                      name="domain"
                      required
                      maxLength={253}
                      placeholder="yourbrand.com"
                      aria-label="Your website"
                      autoComplete="url"
                      inputMode="url"
                      autoCapitalize="none"
                      spellCheck={false}
                      className="h-11 min-w-0 flex-1 bg-transparent text-[16px] text-text outline-none placeholder:text-text-faint"
                    />
                  </div>
                  <button type="submit" className="group inline-flex h-12 w-full shrink-0 items-center justify-center gap-1.5 rounded-full bg-text px-5 text-[15px] font-semibold text-paper transition-transform active:scale-[0.98] sm:h-11 sm:w-auto sm:text-[14.5px]">
                    Get my free report
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                  </button>
                </form>
              )}
            </div>

            {/* Sample answer with a slot for the visitor's brand */}
            <div className="mt-8 w-full max-w-[540px] rounded-2xl border border-white/60 bg-paper/90 p-4 text-left shadow-[0_20px_50px_-30px_rgba(0,0,0,0.4)] dark:border-white/10">
              <div className="flex items-center gap-2">
                <EngineLogo id="chatgpt" variant="brand" className="h-4 w-4" />
                <span className="text-[12.5px] font-medium text-text">ChatGPT</span>
                <span className="ml-auto font-mono text-[10.5px] text-text-faint">sample answer</span>
              </div>
              <p className="mt-3 text-[14px] leading-[1.7] text-text-muted">
                When buyers ask for the best option in your category, the shortlist reads: <span className="font-medium text-text">Pacer Athletics</span>,{" "}
                <span className="font-medium text-text">Vello</span> and{" "}
                <span className="inline-block min-w-[96px] rounded-md border border-dashed border-text-faint/50 px-1.5 text-center font-mono text-[12px] text-text-faint">
                  your brand?
                </span>
                .
              </p>
            </div>

            <p className="mt-6 font-mono text-[11.5px] text-text-faint">
              Free on ChatGPT · {TRIAL_DEF.days}-day trial · {TRIAL_DEF.prompts} questions · no card
            </p>
          </div>
        </div>
      </Container>
    </section>
  );
}

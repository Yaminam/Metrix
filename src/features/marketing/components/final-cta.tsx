import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { LogoMark } from "@/components/brand/logo";
import { MARKETED_ENGINES, ENGINE_META } from "@/config/engines";
import { Container, GridBackdrop } from "./landing-ui";
import { Reveal } from "./motion-primitives";

export function FinalCta({
  isAuthenticated = false,
  heading = "Find out what AI says about your brand today.",
  body = "One domain is all it takes. We'll draft your prompts, find your competitors and run your first check, free on ChatGPT, with all five assistants on paid plans.",
}: {
  isAuthenticated?: boolean;
  heading?: string;
  body?: string;
}) {
  return (
    <section className="bg-canvas px-5 pb-20 sm:px-6 lg:px-8">
      <Container className="px-0">
        <Reveal>
          <div className="relative overflow-hidden rounded-[28px] border border-line bg-paper px-6 py-16 text-center sm:px-12 md:py-20">
            <GridBackdrop className="[mask-image:radial-gradient(ellipse_60%_60%_at_50%_50%,black,transparent)]" />
            <LogoMark accent={false} className="pointer-events-none absolute -right-10 -bottom-16 hidden h-64 w-auto text-text/[0.04] sm:block" />

            <div className="relative mx-auto max-w-2xl">
              <p className="text-[11px] font-semibold tracking-[0.16em] text-text-faint uppercase">Be seen. Be considered.</p>
              <h2 className="mt-4 text-[36px] leading-[1.05] font-bold tracking-[-0.035em] text-balance text-text sm:text-[52px]">
                {heading}
              </h2>
              <p className="mx-auto mt-5 max-w-xl text-[17px] leading-relaxed text-text-muted">
                {body}
              </p>

              <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
                {isAuthenticated ? (
                  <Link
                    href="/dashboard"
                    className="group inline-flex h-12 items-center gap-2 rounded-full bg-text px-7 text-[15px] font-medium text-paper shadow-[0_14px_30px_-14px_rgba(23,26,31,0.75)] transition-all active:scale-[0.98]"
                  >
                    Open your dashboard
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                  </Link>
                ) : (
                  <>
                    <Link
                      href="/signup"
                      className="group inline-flex h-12 items-center gap-2 rounded-full bg-text px-7 text-[15px] font-medium text-paper shadow-[0_14px_30px_-14px_rgba(23,26,31,0.75)] transition-all active:scale-[0.98]"
                    >
                      Start free
                      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                    </Link>
                    <Link
                      href="/login"
                      className="inline-flex h-12 items-center rounded-full border border-line bg-paper px-7 text-[15px] font-medium text-text transition-colors hover:bg-canvas"
                    >
                      Log in
                    </Link>
                  </>
                )}
              </div>

              <div className="mt-10 flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
                {MARKETED_ENGINES.map((id) => (
                  <span key={id} className="inline-flex items-center gap-1.5 text-[12.5px] text-text-muted">
                    <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: ENGINE_META[id].colorVar }} />
                    {ENGINE_META[id].label}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </Reveal>
      </Container>
    </section>
  );
}

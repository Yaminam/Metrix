import { jsonLdString } from "@/lib/jsonld";
import Link from "next/link";
import { LandingHeader } from "@/features/marketing/components/landing-header";
import { LandingFooter } from "@/features/marketing/components/landing-footer";
import { Container, Section } from "@/features/marketing/components/landing-ui";
import { ErrorBanner, SuccessBanner } from "@/components/ui/app-kit";
import { SITE_URL } from "@/config/site";
import { breadcrumbNode, graph, organizationNode, webPageNode, websiteNode } from "@/lib/seo";
import { joinWaitlist } from "./actions";

export const metadata = {
  title: "Join the waitlist",
  robots: { index: false, follow: true },
  description: "Metrix is launching in India first. Join the waitlist and we will email you the moment AI search visibility tracking opens in your region.",
  alternates: { canonical: `${SITE_URL}/waitlist` },
};

export default async function WaitlistPage(props: { searchParams: Promise<{ joined?: string; error?: string }> }) {
  const { joined, error } = await props.searchParams;
  const jsonLd = graph(
    organizationNode(),
    websiteNode(),
    webPageNode({ url: `${SITE_URL}/waitlist`, name: "Join the waitlist", description: metadata.description }),
    breadcrumbNode([
      { name: "Home", path: "/" },
      { name: "Waitlist", path: "/waitlist" },
    ]),
  );
  return (
    <div className="mx-warm flex min-w-0 flex-1 flex-col">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />
      <LandingHeader />
      <Section full={false} className="pt-28">
        <Container className="max-w-lg">
          <p className="text-[11px] font-semibold tracking-[0.16em] text-text-faint uppercase">Coming soon</p>
          <h1 className="mt-3 text-[30px] leading-[1.1] font-bold tracking-[-0.03em] text-text sm:text-[38px]">
            Coming soon to your area
          </h1>
          <p className="mt-3 text-[14.5px] leading-relaxed text-text-muted">
            Metrix is launching in India first. Leave your email and we&apos;ll tell you the moment it opens in your region.
          </p>

          {joined && (
            <div className="mt-6">
              <SuccessBanner message="You're on the list. We'll email you when Metrix is available." />
            </div>
          )}
          {error && (
            <div className="mt-6">
              <ErrorBanner message={error} />
            </div>
          )}

          {!joined && (
            <form action={joinWaitlist} className="mt-8 space-y-4">
              <div className="absolute -left-[9999px]" aria-hidden="true">
                <label>
                  Website
                  <input type="text" name="website" tabIndex={-1} autoComplete="off" />
                </label>
              </div>
              <label className="block">
                <span className="text-[13px] font-medium text-text">Email</span>
                <input
                  type="email"
                  name="email"
                  required
                  maxLength={254}
                  autoComplete="email"
                  placeholder="you@company.com"
                  className="mt-1.5 h-11 w-full rounded-xl border border-line bg-paper px-3.5 text-[14px] text-text outline-none focus:border-text-faint"
                />
              </label>
              <button
                type="submit"
                className="inline-flex h-11 w-full items-center justify-center rounded-xl bg-text text-[14px] font-medium text-paper transition-opacity hover:opacity-90"
              >
                Join the waitlist
              </button>
              <p className="text-[12px] text-text-faint">
                We use your email only to tell you about availability. See our{" "}
                <Link href="/privacy" className="underline underline-offset-4 hover:text-text">
                  privacy policy
                </Link>
                .
              </p>
            </form>
          )}
        </Container>
      </Section>
      <LandingFooter />
    </div>
  );
}

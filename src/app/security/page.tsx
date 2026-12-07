import { jsonLdString } from "@/lib/jsonld";
import Link from "next/link";
import { LandingHeader } from "@/components/landing/landing-header";
import { LandingFooter } from "@/components/landing/landing-footer";
import { Container, Section } from "@/components/landing/landing-ui";
import { SITE_URL } from "@/lib/site";
import { breadcrumbNode, graph, organizationNode, webPageNode, websiteNode } from "@/lib/seo";

export const metadata = {
  title: "Security",
  description: "How MentionIndex isolates and protects customer data: per-organisation access, encryption in transit and at rest, audited admin access, vulnerability reports.",
  alternates: { canonical: `${SITE_URL}/security` },
};

export default function SecurityPage() {
  const jsonLd = graph(
    organizationNode(),
    websiteNode(),
    webPageNode({
      url: `${SITE_URL}/security`,
      name: "Security",
      description: metadata.description,
      summary: "Tenant isolation, access control, credential handling and what isn't covered yet, in plain terms.",
    }),
    breadcrumbNode([
      { name: "Home", path: "/" },
      { name: "Security", path: "/security" },
    ]),
  );

  return (
    <div className="flex min-w-0 flex-1 flex-col bg-canvas">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />
      <LandingHeader />
      <Section full={false} className="pt-28">
        <Container className="max-w-3xl">
          <p className="text-[11px] font-semibold tracking-[0.16em] text-text-faint uppercase">Legal</p>
          <h1 className="mt-3 text-[32px] leading-[1.1] font-bold tracking-[-0.03em] text-text sm:text-[38px]">
            Security
          </h1>
          <p className="mt-3 text-[13px] text-text-faint">Last updated September 2026.</p>

          <div className="mt-8 space-y-8 text-[14.5px] leading-relaxed text-text-muted">
            <section>
              <h2 className="text-[16px] font-semibold text-text">Tenant isolation</h2>
              <p className="mt-2">
                Every table that holds customer data enforces row-level security in Postgres, scoped to organisation
                membership, in addition to checks the application itself performs. One customer&apos;s data is not
                reachable through another customer&apos;s session, even if a bug in application code got the check
                wrong — the database is the actual backstop, not just the app.
              </p>
            </section>

            <section>
              <h2 className="text-[16px] font-semibold text-text">Access control</h2>
              <p className="mt-2">
                Authentication runs through Supabase Auth (email/password or Google sign-in). Within an organisation,
                owner, admin and member roles govern who can change settings, run checks or delete a brand. Shared
                report links are permission-scoped and revocable, never open by default.
              </p>
            </section>

            <section>
              <h2 className="text-[16px] font-semibold text-text">Credentials and encryption</h2>
              <p className="mt-2">
                AI provider API keys and the database&apos;s privileged service-role key are held server-side only and
                are never sent to the browser. Data at rest is encrypted, a standard part of the managed Postgres
                infrastructure we run on. Connections between your browser and the app are encrypted in transit.
              </p>
            </section>

            <section>
              <h2 className="text-[16px] font-semibold text-text">What we don&apos;t have yet</h2>
              <p className="mt-2">
                Plainly: no formal certification (e.g. SOC 2) exists for this product yet, there is no scheduled
                third-party penetration testing program, and there&apos;s no dedicated incident-response runbook
                beyond the engineering team handling issues directly. If that&apos;s a blocker for your organisation,
                tell us — it&apos;s useful to know what to prioritise.
              </p>
            </section>

            <section>
              <h2 className="text-[16px] font-semibold text-text">Responsible disclosure</h2>
              <p className="mt-2">
                Found a security issue?{" "}
                <Link href="/contact" className="underline underline-offset-4 hover:text-text">
                  Tell us
                </Link>{" "}
                with enough detail to reproduce it. We&apos;ll acknowledge and work on a fix; please don&apos;t access
                or modify data that isn&apos;t yours while investigating.
              </p>
            </section>

            <p className="border-t border-line pt-6 text-[12.5px] text-text-faint">
              This page describes measures actually in place today. It has not been reviewed by a dedicated security
              function and is not a compliance attestation of any kind.
            </p>
          </div>
        </Container>
      </Section>
      <LandingFooter />
    </div>
  );
}

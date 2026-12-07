import { jsonLdString } from "@/lib/jsonld";
import Link from "next/link";
import { LandingHeader } from "@/features/marketing/components/landing-header";
import { LandingFooter } from "@/features/marketing/components/landing-footer";
import { DocPage } from "@/features/marketing/components/landing-ui";
import { SITE_URL } from "@/config/site";
import { breadcrumbNode, graph, organizationNode, webPageNode, websiteNode } from "@/lib/seo";

export const metadata = {
  title: "Security",
  description: "How Metrix isolates and protects customer data: per-organisation access, encryption in transit and at rest, audited admin access, vulnerability reports.",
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
    <div className="mx-warm flex min-w-0 flex-1 flex-col">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />
      <LandingHeader />
      <DocPage eyebrow="Legal" title="Security" meta={<>Last updated September 2026.</>}>
        <section>
          <h2>Tenant isolation</h2>
          <p>
            Every table that holds customer data enforces row-level security in Postgres, scoped to organisation
            membership, in addition to checks the application itself performs. One customer&apos;s data is not
            reachable through another customer&apos;s session, even if a bug in application code got the check
            wrong — the database is the actual backstop, not just the app.
          </p>
        </section>

        <section>
          <h2>Access control</h2>
          <p>
            Authentication runs through Supabase Auth (email/password or Google sign-in). Within an organisation,
            owner, admin and member roles govern who can change settings, run checks or delete a brand. Shared
            report links are permission-scoped and revocable, never open by default.
          </p>
        </section>

        <section>
          <h2>Credentials and encryption</h2>
          <p>
            AI provider API keys and the database&apos;s privileged service-role key are held server-side only and
            are never sent to the browser. Data at rest is encrypted, a standard part of the managed Postgres
            infrastructure we run on. Connections between your browser and the app are encrypted in transit.
          </p>
        </section>

        <section>
          <h2>What we don&apos;t have yet</h2>
          <p>
            Plainly: no formal certification (e.g. SOC 2) exists for this product yet, there is no scheduled
            third-party penetration testing program, and there&apos;s no dedicated incident-response runbook
            beyond the engineering team handling issues directly. If that&apos;s a blocker for your organisation,
            tell us — it&apos;s useful to know what to prioritise.
          </p>
        </section>

        <section>
          <h2>Responsible disclosure</h2>
          <p>
            Found a security issue?{" "}
            <Link href="/contact">
              Tell us
            </Link>{" "}
            with enough detail to reproduce it. We&apos;ll acknowledge and work on a fix; please don&apos;t access
            or modify data that isn&apos;t yours while investigating.
          </p>
        </section>

        <p className="mx-hairline mt-12 border-t pt-6 text-[13px] text-text-faint">
          This page describes measures actually in place today. It has not been reviewed by a dedicated security
          function and is not a compliance attestation of any kind.
        </p>
      </DocPage>
      <LandingFooter />
    </div>
  );
}

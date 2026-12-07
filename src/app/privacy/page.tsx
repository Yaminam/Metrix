import { jsonLdString } from "@/lib/jsonld";
import Link from "next/link";
import { LandingHeader } from "@/components/landing/landing-header";
import { LandingFooter } from "@/components/landing/landing-footer";
import { Container, Section } from "@/components/landing/landing-ui";
import { SITE_URL } from "@/lib/site";
import { LEGAL } from "@/lib/legal";
import { breadcrumbNode, graph, organizationNode, webPageNode, websiteNode } from "@/lib/seo";

export const metadata = {
  title: "Privacy",
  description: "How MentionIndex collects, uses and protects account, brand, prompt and AI answer data, which cookies need consent, and how to use your privacy rights.",
  alternates: { canonical: `${SITE_URL}/privacy` },
};

export default function PrivacyPage() {
  const jsonLd = graph(
    organizationNode(),
    websiteNode(),
    webPageNode({
      url: `${SITE_URL}/privacy`,
      name: "Privacy policy",
      description: metadata.description,
      summary: "What MentionIndex stores, how AI checks work, who can see your data, hosting and subprocessors, and retention.",
    }),
    breadcrumbNode([
      { name: "Home", path: "/" },
      { name: "Privacy", path: "/privacy" },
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
            Privacy policy
          </h1>
          <p className="mt-3 text-[13px] text-text-faint">Last updated September 2026.</p>

          <div className="mt-8 space-y-8 text-[14.5px] leading-relaxed text-text-muted">
            <section>
              <h2 className="text-[16px] font-semibold text-text">What we store</h2>
              <p className="mt-2">
                Your brand profile, the prompts you track, and the full raw response from every AI check — including
                which engine and model answered, the timestamp, and any citations it returned. We store the full
                response deliberately, so you can open the exact answer behind any number in the dashboard rather than
                trust a summary.
              </p>
            </section>

            <section>
              <h2 className="text-[16px] font-semibold text-text">How checks work</h2>
              <p className="mt-2">
                Every check calls the AI provider&apos;s official API directly (OpenAI, Google, Anthropic, Perplexity,
                xAI) with your prompt text. We do not scrape any chat application. Each provider processes that
                request under its own terms and privacy practices, in addition to ours — see their respective policies
                for how they handle API requests.
              </p>
            </section>

            <section>
              <h2 className="text-[16px] font-semibold text-text">Files you upload (optional)</h2>
              <p className="mt-2">
                We do not connect to your Google account and we do not read your Google Search Console or Analytics
                data ourselves. If you choose, you can upload two kinds of file for a brand. A Search Console
                &quot;Queries&quot; export: we keep the query text, clicks, impressions and average position of up to
                500 queries, to suggest prompts and show a demand column. A web server log of AI crawler visits: we
                read the file once, keep only counts per day, crawler name, page path and response class, and discard
                the rest. We never store IP addresses, referrers or query strings from a log, and identifiers that appear inside a page
                path (such as an email address or a long token) are replaced before counting. Both kinds of data are
                kept for a rolling 90 days and you can delete them at any time from the same page.
              </p>
            </section>

            <section>
              <h2 className="text-[16px] font-semibold text-text">Who can see your data</h2>
              <p className="mt-2">
                Data belongs to your organisation and is isolated from every other organisation by row-level security
                enforced in the database itself — not application code filtering alone, so a bug in the app can&apos;t
                leak one customer&apos;s data to another. Within an organisation, owner, admin and member roles control
                access. A report you share via a link is viewable only by someone holding that exact link, and you can
                revoke it at any time.
              </p>
            </section>

            <section>
              <h2 className="text-[16px] font-semibold text-text">Hosting and subprocessors</h2>
              <p className="mt-2">
                The application and database run on Supabase infrastructure (Postgres, Auth), hosted in the
                Asia-Pacific (Singapore) region. The five AI providers we call on your behalf — OpenAI, Google,
                Anthropic, Perplexity and xAI — receive your prompt text as part of each check and act as
                subprocessors for that purpose. Resend delivers our transactional email (such as billing reminders), and Google Analytics and Microsoft Clarity process
                visit data only if you accept analytics cookies. We don&apos;t share your data with any other third party.
              </p>
              <p className="mt-2">
                To decide whether MentionIndex is available in a visitor&apos;s region, we look up the country of the connecting IP address in a
                database that sits on our own server. The IP address is not sent to MaxMind or any other service and is not stored for this
                purpose. This product includes GeoLite2 data created by MaxMind, available from{" "}
                <a href="https://www.maxmind.com" target="_blank" rel="noopener noreferrer" className="underline underline-offset-4 hover:text-text">
                  https://www.maxmind.com
                </a>
                .
              </p>
              <p className="mt-2">
                Brand and website logos in the dashboard are small images that your browser requests from Google&apos;s favicon service. Google
                receives the website name being looked up and your IP address, as with any image request. On the Entity Clarity page, when you ask us to
                check public knowledge sources, our server sends only your brand name to Wikipedia and Wikidata. No account or personal data is included.
              </p>
            </section>

            <section>
              <h2 className="text-[16px] font-semibold text-text">Retention and deletion</h2>
              <p className="mt-2">
                We retain your data for as long as your account is active, so your full check history stays available
                to you. Deleting a brand from the dashboard permanently removes its competitors, prompts and check
                history. You can download a copy of a workspace&apos;s data (Workspace settings → Your data) and delete your account there yourself; this
                permanently removes your login and every workspace you&apos;re the only member of. For anything else, contact us.
              </p>
            </section>

            <section>
              <h2 className="text-[16px] font-semibold text-text">Cookies and analytics</h2>
              <p className="mt-2">
                The site sets the cookies it needs to keep you signed in. If you accept analytics cookies, we also load Google Analytics to
                see which pages are used and where sign-ups come from (IP anonymisation on), and Microsoft Clarity to record anonymous session
                replays and heatmaps — on our public marketing pages only, never inside the signed-in app, report links or staff tools. Nothing from Google loads until you accept, and
                you can change your choice at any time from &ldquo;Cookie settings&rdquo; in the footer.
              </p>
            </section>

            <section>
              <h2 className="text-[16px] font-semibold text-text">Your rights (India&apos;s DPDP Act, 2023)</h2>
              <p className="mt-2">
                If you are in India, you have the right to access the personal data we hold about you, to have it corrected or erased, to
                nominate someone to exercise these rights on your behalf, and to have grievances redressed. We process personal data with
                your consent or for the purposes you would reasonably expect from using the product (such as running your account), and we
                keep it only as long as needed for those purposes or as the law requires. We acknowledge grievances within 48 hours and aim to
                resolve them within 30 days. Our Grievance Officer is {LEGAL.grievanceOfficer}, {LEGAL.grievanceEmail}. If you are not satisfied you may complain to the Data Protection Board of India. Read more on our{" "}
                <Link href="/dpdp" className="underline underline-offset-4 hover:text-text">DPDP Act</Link> page, and our{" "}
                <Link href="/terms" className="underline underline-offset-4 hover:text-text">Terms</Link>,{" "}
                <Link href="/dpa" className="underline underline-offset-4 hover:text-text">DPA</Link> and{" "}
                <Link href="/ai-transparency" className="underline underline-offset-4 hover:text-text">AI transparency</Link> pages.
              </p>
            </section>

            <section>
              <h2 className="text-[16px] font-semibold text-text">Contact</h2>
              <p className="mt-2">
                Questions about this policy, or a data deletion request:{" "}
                <Link href="/contact" className="underline underline-offset-4 hover:text-text">
                  contact us
                </Link>
                .
              </p>
            </section>

            <p className="border-t border-line pt-6 text-[12.5px] text-text-faint">
              This page describes what the product actually does today, in plain terms. It has not been drafted or
              reviewed by legal counsel and isn&apos;t a substitute for that review before relying on it for
              compliance purposes.
            </p>
          </div>
        </Container>
      </Section>
      <LandingFooter />
    </div>
  );
}

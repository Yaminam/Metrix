import { jsonLdString } from "@/lib/jsonld";
import Link from "next/link";
import { LandingHeader } from "@/components/landing/landing-header";
import { LandingFooter } from "@/components/landing/landing-footer";
import { Container, Section } from "@/components/landing/landing-ui";
import { SITE_URL } from "@/lib/site";
import { LEGAL, SUBPROCESSORS, type LegalDoc } from "@/lib/legal";
import { breadcrumbNode, graph, organizationNode, webPageNode, websiteNode } from "@/lib/seo";

export function docMetadata(doc: LegalDoc) {
  return {
    title: `${doc.title} | ${LEGAL.product}`,
    description: doc.description,
    alternates: { canonical: `${SITE_URL}${doc.path}` },
  };
}

export function LegalPage({ doc }: { doc: LegalDoc }) {
  const jsonLd = graph(
    organizationNode(),
    websiteNode(),
    webPageNode({ url: `${SITE_URL}${doc.path}`, name: doc.title, description: doc.description, summary: doc.short }),
    breadcrumbNode([
      { name: "Home", path: "/" },
      { name: "Legal", path: "/legal" },
      { name: doc.title, path: doc.path },
    ]),
  );
  return (
    <div className="flex min-w-0 flex-1 flex-col bg-canvas">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />
      <LandingHeader />
      <Section full={false} className="pt-28">
        <Container className="max-w-3xl">
          <Link href="/legal" className="text-[11px] font-semibold tracking-[0.16em] text-text-faint uppercase hover:text-text">
            Legal
          </Link>
          <h1 className="mt-3 text-[30px] leading-[1.1] font-bold tracking-[-0.03em] text-text sm:text-[38px]">{doc.title}</h1>
          <p className="mt-3 text-[13px] text-text-faint">Last updated {LEGAL.updated}.</p>

          <div className="mt-8 space-y-8 text-[14.5px] leading-relaxed text-text-muted">
            {doc.sections.map((s) => (
              <section key={s.h}>
                <h2 className="text-[16px] font-semibold text-text">{s.h}</h2>
                {s.p?.map((t, i) => (
                  <p key={i} className="mt-2">
                    {t}
                  </p>
                ))}
                {s.ul && (
                  <ul className="mt-2 list-disc space-y-1.5 pl-5">
                    {s.ul.map((t) => (
                      <li key={t}>{t}</li>
                    ))}
                  </ul>
                )}
                {doc.slug === "dpa" && s.h.startsWith("4.") && (
                  <div className="mt-3 overflow-x-auto rounded-xl border border-line bg-paper">
                    <table className="w-full min-w-[520px] text-left text-[13px]">
                      <thead className="border-b border-line text-[11px] tracking-[0.1em] text-text-faint uppercase">
                        <tr>
                          <th className="px-4 py-2.5 font-semibold">Provider</th>
                          <th className="px-4 py-2.5 font-semibold">Purpose</th>
                          <th className="px-4 py-2.5 font-semibold">Region</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line">
                        {SUBPROCESSORS.map((sp) => (
                          <tr key={sp.name}>
                            <td className="px-4 py-2.5 font-medium text-text">{sp.name}</td>
                            <td className="px-4 py-2.5">{sp.purpose}</td>
                            <td className="px-4 py-2.5">{sp.region}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            ))}

            <section>
              <h2 className="text-[16px] font-semibold text-text">Contact and grievances</h2>
              <p className="mt-2">
                Send questions, privacy requests or complaints through our{" "}
                <Link href="/contact" className="underline underline-offset-4 hover:text-text">
                  contact form
                </Link>{" "}
                or email{" "}
                <a href={`mailto:${LEGAL.email}`} className="underline underline-offset-4 hover:text-text">
                  {LEGAL.email}
                </a>
                . We acknowledge grievances within 48 hours and aim to resolve them within 30 days.
              </p>
              <p className="mt-3">
                <span className="font-medium text-text">Grievance Officer:</span> {LEGAL.grievanceOfficer},{" "}
                <a href={`mailto:${LEGAL.grievanceEmail}`} className="underline underline-offset-4 hover:text-text">
                  {LEGAL.grievanceEmail}
                </a>
                .
              </p>
              <p className="mt-3">
                {LEGAL.entity}
                {LEGAL.address ? `, ${LEGAL.address}` : ""}
                {LEGAL.gstin ? `. GSTIN: ${LEGAL.gstin}` : ""}.
              </p>
            </section>

            {doc.note && <p className="border-t border-line pt-6 text-[12.5px] text-text-faint">{doc.note}</p>}
          </div>
        </Container>
      </Section>
      <LandingFooter />
    </div>
  );
}

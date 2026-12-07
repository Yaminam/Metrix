import { jsonLdString } from "@/lib/jsonld";
import Link from "next/link";
import { LandingHeader } from "@/features/marketing/components/landing-header";
import { LandingFooter } from "@/features/marketing/components/landing-footer";
import { DocPage } from "@/features/marketing/components/landing-ui";
import { SITE_URL } from "@/config/site";
import { LEGAL, SUBPROCESSORS, type LegalDoc } from "@/config/legal-entity";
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
    <div className="mx-warm flex min-w-0 flex-1 flex-col">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />
      <LandingHeader />
      <DocPage eyebrow="Legal" title={doc.title} meta={<>Last updated {LEGAL.updated}.</>} breadcrumbs={[{ label: "Home", href: "/" }, { label: "Legal", href: "/legal" }, { label: doc.title }]}>
        {doc.sections.map((s) => (
          <section key={s.h}>
            <h2>{s.h}</h2>
            {s.p?.map((t, i) => (
              <p key={i} className="mt-2">
                {t}
              </p>
            ))}
            {s.ul && (
              <ul>
                {s.ul.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            )}
            {doc.slug === "dpa" && s.h.startsWith("4.") && (
              <div className="mx-hairline mt-4 overflow-x-auto rounded-2xl border bg-paper">
                <table className="w-full min-w-[520px] text-left text-[13px]">
                  <thead className="mx-hairline border-b bg-canvas/60 text-[11px] tracking-[0.12em] text-text-faint uppercase">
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
          <h2>Contact and grievances</h2>
          <p>
            Send questions, privacy requests or complaints through our{" "}
            <Link href="/contact">
              contact form
            </Link>{" "}
            or email{" "}
            <a href={`mailto:${LEGAL.email}`}>
              {LEGAL.email}
            </a>
            . We acknowledge grievances within 48 hours and aim to resolve them within 30 days.
          </p>
          <p className="mt-3">
            <span className="font-medium text-text">Grievance Officer:</span> {LEGAL.grievanceOfficer},{" "}
            <a href={`mailto:${LEGAL.grievanceEmail}`}>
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

        {doc.note && <p className="mx-hairline mt-12 border-t pt-6 text-[13px] text-text-faint">{doc.note}</p>}
      </DocPage>
      <LandingFooter />
    </div>
  );
}

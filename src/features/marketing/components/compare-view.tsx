import { Check } from "lucide-react";
import { Container, InkCta, PageHero } from "@/features/marketing/components/landing-ui";
import { COMPARE_REVIEWED, COMPARE_REVIEWED_LABEL, type CompareEntry } from "@/content/compare";

export function CompareView({ entry }: { entry: CompareEntry }) {
  return (
    <main>
      <PageHero
        breadcrumbs={[{ label: "Home", href: "/" }, { label: "Compare", href: "/compare" }, { label: entry.title }]}
        eyebrow={entry.kicker}
        title={entry.title}
        narrow
        className="!pb-12"
      >
        <p className="mx-card mt-8 border-l-[3px] !border-l-signal p-6 text-[16.5px] leading-relaxed text-text">{entry.answer}</p>
        <p className="mt-4 text-[13px] text-text-faint">
          Last reviewed <time dateTime={COMPARE_REVIEWED}>{COMPARE_REVIEWED_LABEL}</time>. Competitor details change, so check their site
          before you decide.
        </p>
      </PageHero>

      <section className="mx-hairline border-t bg-paper py-14 md:py-20">
        <Container className="max-w-4xl">
          <h2 className="mx-title text-[28px] text-text sm:text-[34px]">What to check on any tool</h2>
          <div className="mx-card mt-6 overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-[14px]">
              <thead className="mx-hairline border-b bg-canvas/60 text-[11px] tracking-[0.12em] text-text-faint uppercase">
                <tr>
                  <th className="px-5 py-3.5 font-bold">Criterion</th>
                  <th className="px-5 py-3.5 font-bold">Why it matters</th>
                  <th className="px-5 py-3.5 font-bold text-signal-strong">Metrix</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--mx-hair)] align-top">
                {entry.rows.map((r) => (
                  <tr key={r.criterion}>
                    <th scope="row" className="w-[22%] px-5 py-4 font-semibold text-text">
                      {r.criterion}
                    </th>
                    <td className="w-[34%] px-5 py-4 text-text-muted">{r.why}</td>
                    <td className="px-5 py-4 text-text">
                      <span className="flex gap-2.5">
                        <Check aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-signal" strokeWidth={2.75} />
                        {r.vos}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mx-prose mt-14">
            {entry.sections.map((s) => (
              <section key={s.heading}>
                <h2>{s.heading}</h2>
                {s.paragraphs.map((t) => (
                  <p key={t}>{t}</p>
                ))}
                {s.bullets && (
                  <ul>
                    {s.bullets.map((b) => (
                      <li key={b}>{b}</li>
                    ))}
                  </ul>
                )}
              </section>
            ))}
          </div>

          <h2 className="mx-title mt-16 text-[28px] text-text sm:text-[34px]">Frequently asked questions</h2>
          <div className="mx-hairline mt-6 border-b">
            {entry.faq.map((f) => (
              <div key={f.q} className="mx-hairline border-t py-6">
                <h3 className="font-display text-[17px] font-bold tracking-[-0.015em] text-text">{f.q}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-text-muted">{f.a}</p>
              </div>
            ))}
          </div>
        </Container>
      </section>

      <InkCta
        title="Run your first check."
        body="Add your brand, keep the questions your buyers ask, and see which answers name you."
        primary={{ href: "/signup", label: "Start the free trial" }}
        secondary={{ href: "/pricing", label: "See pricing" }}
        note="7 days · 20 credits · No card required"
      />
    </main>
  );
}

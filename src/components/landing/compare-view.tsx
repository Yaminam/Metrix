import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Container, Section } from "@/components/landing/landing-ui";
import { COMPARE_REVIEWED, COMPARE_REVIEWED_LABEL, type CompareEntry } from "@/lib/compare-content";

export function CompareView({ entry }: { entry: CompareEntry }) {
  return (
    <main>
      <Section full={false} className="pt-28">
        <Container className="max-w-4xl">
          <p className="text-[11px] font-semibold tracking-[0.16em] text-text-faint uppercase">{entry.kicker}</p>
          <h1 className="mt-3 text-[30px] leading-[1.1] font-bold tracking-[-0.03em] text-text sm:text-[42px]">{entry.title}</h1>
          <p className="mt-5 surface-panel p-5 text-[15.5px] leading-relaxed text-text">{entry.answer}</p>
          <p className="mt-3 text-[12.5px] text-text-faint">
            Last reviewed <time dateTime={COMPARE_REVIEWED}>{COMPARE_REVIEWED_LABEL}</time>. Competitor details change, so check their site
            before you decide.
          </p>

          <h2 className="mt-12 text-[20px] font-semibold tracking-tight text-text">What to check on any tool</h2>
          <div className="mt-4 overflow-x-auto surface-panel">
            <table className="w-full min-w-[720px] text-left text-[13.5px]">
              <thead className="border-b border-line text-[11px] tracking-[0.1em] text-text-faint uppercase">
                <tr>
                  <th className="px-4 py-3 font-semibold">Criterion</th>
                  <th className="px-4 py-3 font-semibold">Why it matters</th>
                  <th className="px-4 py-3 font-semibold">MentionIndex</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line align-top">
                {entry.rows.map((r) => (
                  <tr key={r.criterion}>
                    <th scope="row" className="w-[22%] px-4 py-3 font-medium text-text">
                      {r.criterion}
                    </th>
                    <td className="w-[34%] px-4 py-3 text-text-muted">{r.why}</td>
                    <td className="px-4 py-3 text-text">{r.vos}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-12 space-y-10">
            {entry.sections.map((s) => (
              <section key={s.heading}>
                <h2 className="text-[20px] font-semibold tracking-tight text-text">{s.heading}</h2>
                {s.paragraphs.map((t) => (
                  <p key={t} className="mt-3 text-[14.5px] leading-relaxed text-text-muted">
                    {t}
                  </p>
                ))}
                {s.bullets && (
                  <ul className="mt-3 list-disc space-y-1.5 pl-5 text-[14.5px] leading-relaxed text-text-muted">
                    {s.bullets.map((b) => (
                      <li key={b}>{b}</li>
                    ))}
                  </ul>
                )}
              </section>
            ))}
          </div>

          <h2 className="mt-12 text-[20px] font-semibold tracking-tight text-text">Frequently asked questions</h2>
          <div className="mt-4 divide-y divide-line surface-panel">
            {entry.faq.map((f) => (
              <div key={f.q} className="p-5">
                <h3 className="text-[15px] font-semibold text-text">{f.q}</h3>
                <p className="mt-1.5 text-[14px] leading-relaxed text-text-muted">{f.a}</p>
              </div>
            ))}
          </div>

          <div className="mt-12 flex flex-wrap items-center gap-3">
            <Link
              href="/signup"
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-text px-5 text-[14px] font-medium text-paper transition-opacity hover:opacity-90"
            >
              Start the free trial <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/#pricing" className="text-[14px] font-medium text-text underline underline-offset-4">
              See pricing
            </Link>
          </div>
        </Container>
      </Section>
    </main>
  );
}

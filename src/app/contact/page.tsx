import { Clock, CreditCard, LifeBuoy, Mail, MessageSquare, Sparkles } from "lucide-react";
import { jsonLdString } from "@/lib/jsonld";
import { LandingHeader } from "@/components/landing/landing-header";
import { LandingFooter } from "@/components/landing/landing-footer";
import { Container, Section } from "@/components/landing/landing-ui";
import { ErrorBanner, SuccessBanner } from "@/components/ui";
import { submitContactForm } from "./actions";
import { SITE_URL } from "@/lib/site";
import { LEGAL } from "@/lib/legal";
import { breadcrumbNode, graph, organizationNode, webPageNode, websiteNode } from "@/lib/seo";

export const metadata = {
  title: "Contact",
  description: "Talk to the MentionIndex team. Ask for a demo, get help with AI search visibility tracking, or send a question about plans and data.",
  alternates: { canonical: `${SITE_URL}/contact` },
};

const field =
  "mt-1.5 h-11 w-full rounded-xl border border-line bg-paper px-3.5 text-[14px] text-text transition-[border-color,box-shadow] placeholder:text-text-faint hover:border-text-faint/60 focus:border-text-faint focus:shadow-[0_0_0_3px_var(--color-signal-wash)] focus:outline-none";
const label = "text-[12.5px] font-medium text-text";

export default async function ContactPage(props: { searchParams: Promise<{ sent?: string; error?: string; plan?: string }> }) {
  const { sent, error, plan } = await props.searchParams;
  // "Talk to us" on a plan (e.g. Agency on the pricing page) opens the form with the plan already named.
  const planNames: Record<string, string> = { agency: "Agency", starter: "Starter", pro: "Pro", advanced: "Advanced" };
  const prefill = plan && planNames[plan] ? `Hi, I'd like to talk about the ${planNames[plan]} plan.` : undefined;

  const jsonLd = graph(
    organizationNode(),
    websiteNode(),
    webPageNode({
      url: `${SITE_URL}/contact`,
      name: "Contact MentionIndex",
      description: metadata.description,
    }),
    breadcrumbNode([
      { name: "Home", path: "/" },
      { name: "Contact", path: "/contact" },
    ]),
  );

  const channels = [
    { icon: LifeBuoy, title: "Product help", detail: "Setup, checks, reports and your data.", email: LEGAL.supportEmail },
    { icon: CreditCard, title: "Billing and invoices", detail: "Plans, payments, refunds and invoices.", email: LEGAL.billingEmail },
    { icon: Sparkles, title: "Demos and agencies", detail: "A walkthrough for your team or your clients.", email: LEGAL.supportEmail },
  ];

  return (
    <div className="flex min-w-0 flex-1 flex-col bg-canvas">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />
      <LandingHeader />
      {/* The header floats over the page: leave room for it at every size (Section's own padding is smaller). */}
      <Section full={false} wash="blue" className="!pt-32 !pb-20 md:!pt-40 md:!pb-24">
        <Container className="max-w-6xl">
          <div className="grid gap-12 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-16">
            {/* Left: who to talk to */}
            <div>
              <p className="inline-flex items-center gap-2 rounded-full border border-line bg-paper px-3 py-1 text-[11.5px] font-semibold tracking-[0.12em] text-text-muted uppercase shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
                <MessageSquare className="h-3.5 w-3.5" />
                Contact
              </p>
              <h1 className="mt-5 text-[38px] leading-[1.05] font-bold tracking-[-0.04em] text-balance text-text sm:text-[48px]">Talk to us</h1>
              <p className="mt-4 max-w-md text-[15.5px] leading-relaxed text-text-muted">
                Questions, a demo, help with your account, or anything else. Tell us what you need and a person on the team will reply.
              </p>

              <p className="mt-6 inline-flex items-center gap-2 text-[13px] text-text-muted">
                <Clock className="h-4 w-4" />
                We usually reply within one working day.
              </p>

              <ul className="mt-8 space-y-3">
                {channels.map((c) => (
                  <li key={c.title} className="flex items-start gap-3.5 rounded-2xl border border-line bg-paper/80 p-4 backdrop-blur">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-canvas ring-1 ring-line">
                      <c.icon className="h-4 w-4 text-text" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[14px] font-semibold text-text">{c.title}</span>
                      <span className="mt-0.5 block text-[12.5px] text-text-muted">{c.detail}</span>
                      <a href={`mailto:${c.email}`} className="mt-1.5 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-text underline-offset-4 hover:underline">
                        <Mail className="h-3.5 w-3.5" />
                        {c.email}
                      </a>
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Right: the form */}
            <div className="rounded-[26px] border border-line bg-paper p-6 shadow-[0_40px_80px_-56px_rgba(29,29,31,0.45)] sm:p-8">
              <h2 className="text-[20px] font-semibold tracking-[-0.02em] text-text">Send us a message</h2>
              <p className="mt-1 text-[13px] text-text-muted">All fields except company are required.</p>

              {sent && (
                <div className="mt-5">
                  <SuccessBanner message="Message sent. We'll get back to you soon." />
                </div>
              )}
              {error && (
                <div className="mt-5">
                  <ErrorBanner message={error} />
                </div>
              )}

              <form action={submitContactForm} className="mt-6 space-y-4">
                {/* Honeypot — hidden from real visitors via CSS, not `type="hidden"`,
                    since some bots skip hidden inputs but still autofill visible ones. */}
                <div className="absolute -left-[9999px]" aria-hidden="true">
                  <label htmlFor="website">Website</label>
                  <input type="text" id="website" name="website" tabIndex={-1} autoComplete="off" />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="name" className={label}>Name</label>
                    <input id="name" name="name" required autoComplete="name" placeholder="Your name" className={field} />
                  </div>
                  <div>
                    <label htmlFor="email" className={label}>Email</label>
                    <input id="email" name="email" type="email" required autoComplete="email" placeholder="you@company.com" className={field} />
                  </div>
                </div>

                <div>
                  <label htmlFor="company" className={label}>
                    Company <span className="font-normal text-text-faint">(optional)</span>
                  </label>
                  <input id="company" name="company" autoComplete="organization" placeholder="Company or agency" className={field} />
                </div>

                <div>
                  <label htmlFor="message" className={label}>Message</label>
                  <textarea
                    id="message"
                    name="message"
                    required
                    rows={6}
                    defaultValue={prefill}
                    placeholder="What can we help with?"
                    className={`${field} h-auto resize-y py-3 leading-relaxed`}
                  />
                </div>

                <button
                  type="submit"
                  className="h-12 w-full rounded-xl bg-text text-[14px] font-semibold text-paper shadow-[0_14px_30px_-14px_rgba(29,29,31,0.75)] transition-[opacity,transform] hover:opacity-90 active:scale-[0.99]"
                >
                  Send message
                </button>
                <p className="text-center text-[11.5px] text-text-faint">We only use your details to reply to you.</p>
              </form>
            </div>
          </div>
        </Container>
      </Section>
      <LandingFooter />
    </div>
  );
}

import Link from "next/link";
import type { ReactNode } from "react";
import { EngineLogo } from "@/components/brand/engine-logo";
import { MARKETED_ENGINES, ENGINE_META } from "@/config/engines";
import { AGENCIES, AGENCY_FAQ, MEASURES, NORTHWIND, SETUP, TRIAL } from "./content";
import { LOGO_MARK_PATH } from "@/components/brand/logo";

// The native Framer sections (framer/canvas.json), rebuilt as server components. Motion comes from
// [data-reveal] (see HomeMotion) and the copper wire is passed in by the page.

const MEASURE_ICONS: Record<string, ReactNode> = {
  rank: <path d="M4 16V9m6 7V4m6 12v-5" />,
  sources: <path d="M5 3h7l3 3v11H5zM12 3v3h3M8 10h4M8 13h3" />,
  visibility: <path d="M10 3a7 7 0 1 0 7 7h-7z M12 2.5a6 6 0 0 1 5.5 5.5H12z" />,
};

export function MeasuresSection({ wire }: { wire?: ReactNode }) {
  return (
    <section id="product" className="mx-section mx-measures" aria-labelledby="measures-title">
      {wire}
      <div className="mx-wrap mx-measures-grid">
        <div className="mx-measures-copy" data-reveal="">
          <p className="mx-caps">{MEASURES.eyebrow}</p>
          <h2 id="measures-title" className="mx-h2">
            {MEASURES.title}
          </h2>
          <p className="mx-body">{MEASURES.body}</p>
        </div>
        <div className="mx-measures-card">
          {MEASURES.items.map((item, i) => (
            <div key={item.key} className="mx-measure" data-wire={item.key} data-reveal="" style={{ "--mx-reveal-delay": `${i * 70}ms` } as React.CSSProperties}>
              <h3>
                <span className="mx-measure-icon" aria-hidden="true">
                  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                    {MEASURE_ICONS[item.key]}
                  </svg>
                </span>
                {item.title}
              </h3>
              <p className="mx-body">{item.body}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function SetupSection({ isAuthenticated, wire }: { isAuthenticated: boolean; wire?: ReactNode }) {
  return (
    <section id="brand-setup" className="mx-section mx-setup" aria-labelledby="setup-title">
      {wire}
      <div className="mx-wrap mx-setup-in">
        <div className="mx-missed" data-reveal="">
          <div>
            <p className="mx-kicker">{SETUP.missedLabel}</p>
            <p className="mx-missed-quote" data-wire="prompt">
              “{NORTHWIND.missedQuestion}”
            </p>
          </div>
          <div>
            <p className="mx-missed-label">{SETUP.nextLabel}</p>
            <p className="mx-missed-note">{SETUP.nextBody}</p>
          </div>
        </div>
        <h2 id="setup-title" className="mx-h2" data-reveal="">
          {SETUP.title}
        </h2>
        <ol className="mx-steps" data-wire="steps">
          {SETUP.steps.map((step, i) => (
            <li key={step.key} className="mx-step" data-wire={step.key} data-reveal="" style={{ "--mx-reveal-delay": `${i * 80}ms` } as React.CSSProperties}>
              <span className="mx-step-num">0{i + 1}</span>
              <h3>{step.title}</h3>
              <p className="mx-body">{step.body}</p>
            </li>
          ))}
        </ol>
        <div className="mx-setup-actions" data-wire="actions">
          <Link href={isAuthenticated ? "/dashboard" : "/signup"} className="mx-btn mx-btn-ink">
            {isAuthenticated ? "Open your dashboard" : SETUP.primary}
          </Link>
          <Link href="/#agencies" className="mx-text-link" data-jump="">
            {SETUP.secondary} <span aria-hidden="true">↓</span>
          </Link>
        </div>
      </div>
      <div className="mx-engines-strip">
        <div className="mx-wrap mx-engines-in">
          <p>{SETUP.enginesLabel}</p>
          <ul className="mx-engines-list" data-reveal="">
            {MARKETED_ENGINES.map((id) => (
              <li key={id}>
                <EngineLogo id={id} variant="mono" className="h-[17px] w-[17px]" />
                {ENGINE_META[id].label}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

export function AgenciesSection({ wire }: { wire?: ReactNode }) {
  return (
    <section id="agencies" className="mx-section mx-agencies" aria-labelledby="agencies-title">
      {wire}
      <div className="mx-wrap mx-agencies-grid">
        <div className="mx-agencies-copy" data-reveal="">
          <p className="mx-kicker">{AGENCIES.kicker}</p>
          <h2 id="agencies-title" className="mx-h2">
            {AGENCIES.title}
          </h2>
          <p className="mx-body">{AGENCIES.body}</p>
          <Link href="/contact?plan=agency" className="mx-btn mx-btn-paper">
            {AGENCIES.cta}
          </Link>
        </div>
        <div className="mx-clients" data-wire="report" data-reveal="">
          <p className="mx-clients-title">
            {AGENCIES.cardTitle}
            <small>Illustrative example</small>
          </p>
          {AGENCIES.clients.map((client, i) => (
            <div key={client.name} className="mx-client" data-reveal="" style={{ "--mx-reveal-delay": `${120 + i * 90}ms` } as React.CSSProperties}>
              <span className="mx-client-dot" aria-hidden="true" />
              <div>
                <p className="mx-client-name">{client.name}</p>
                <p className="mx-client-question">{client.quoted ? `“${client.question}”` : client.question}</p>
              </div>
            </div>
          ))}
          <p className="mx-clients-note">
            <span className="mx-client-dot" aria-hidden="true" />
            {AGENCIES.note}
          </p>
          <Link href="/#faq" className="mx-text-link" data-jump="">
            {AGENCIES.link} <span aria-hidden="true">↓</span>
          </Link>
        </div>
      </div>
    </section>
  );
}

export function AgencyFaqSection({ heading = AGENCY_FAQ.title, wire }: { heading?: string; wire?: ReactNode }) {
  return (
    <section id="faq" className="mx-section mx-faq" aria-labelledby="faq-title">
      {wire}
      <div className="mx-wrap mx-faq-grid">
        <div className="mx-faq-intro" data-reveal="">
          <p className="mx-kicker">{AGENCY_FAQ.kicker}</p>
          <h2 id="faq-title" className="mx-h2">
            {heading}
          </h2>
        </div>
        <div className="mx-faq-answers">
          <div className="mtx-faq-list" data-wire="questions">
            {AGENCY_FAQ.items.map((item, index) => (
              <details key={item.q} open={index === 0}>
                <summary>
                  {item.q}
                  <i aria-hidden="true" />
                </summary>
                <p>{item.a}</p>
              </details>
            ))}
          </div>
          <Link href="/#start-tracking" className="mx-text-link" data-jump="">
            {AGENCY_FAQ.link} <span aria-hidden="true">↓</span>
          </Link>
        </div>
      </div>
    </section>
  );
}

export function TrialSection({
  heading = TRIAL.title,
  lead = TRIAL.lead,
  wire,
}: {
  heading?: string;
  lead?: string;
  wire?: ReactNode;
}) {
  return (
    <section id="start-tracking" className="mx-section mx-trial" aria-labelledby="trial-title">
      {wire}
      <div className="mx-wrap mx-trial-grid">
        <div className="mx-trial-copy">
          <h2 id="trial-title" data-reveal="">
            {heading}
          </h2>
          <p>{lead}</p>
          <figure className="mx-trial-quote" data-wire="trial-prompt" data-reveal="">
            <blockquote>“{NORTHWIND.missedQuestion}”</blockquote>
          </figure>
          <p>{TRIAL.after}</p>
        </div>
        <div className="mx-trial-mark" aria-hidden="true" data-reveal="">
          <svg viewBox="0 0 169 136">
            <path fill="currentColor" d={LOGO_MARK_PATH} />
          </svg>
        </div>
      </div>
    </section>
  );
}

/** Trial and agency actions that open the footer on the home page. */
export function TrialActions({ isAuthenticated }: { isAuthenticated: boolean }) {
  return (
    <div className="mx-footer-lead">
      <div data-reveal="">
        <Link href={isAuthenticated ? "/dashboard" : "/signup"} className="mx-btn mx-btn-orange">
          {isAuthenticated ? "Open your dashboard" : TRIAL.primary}
        </Link>
        <p>{TRIAL.primaryNote}</p>
      </div>
      <div data-reveal="" style={{ "--mx-reveal-delay": "90ms" } as React.CSSProperties}>
        <Link href="/contact?plan=agency" className="mx-btn mx-btn-ghost-dark">
          {TRIAL.secondary}
        </Link>
        <p>{TRIAL.secondaryNote}</p>
      </div>
    </div>
  );
}

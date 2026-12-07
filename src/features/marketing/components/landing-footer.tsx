import Link from "next/link";
import type { ReactNode } from "react";
import { MARKETED_ENGINES, ENGINE_META } from "@/config/engines";
import { LOGO_MARK_PATH } from "@/components/brand/logo";
import { CookieSettingsLink } from "./cookie-settings-link";
import "./home/chrome.css";

const COLUMNS: { title: string; links: { label: string; href: string }[] }[] = [
  {
    title: "Product",
    links: [
      { label: "AI visibility tracking", href: "/product/visibility-tracking" },
      { label: "AI rank tracker", href: "/product/rank-tracker" },
      { label: "Brand monitoring", href: "/product/brand-monitoring" },
      { label: "Citation tracking", href: "/product/citation-tracking" },
      { label: "Share of voice", href: "/product/share-of-voice" },
      { label: "Competitor analysis", href: "/product/competitor-analysis" },
    ],
  },
  {
    title: "AI platforms",
    links: MARKETED_ENGINES.map((id) => ({ label: ENGINE_META[id].label, href: `/platforms/${id}` })),
  },
  {
    title: "Company",
    links: [
      { label: "How it works", href: "/#how-it-works" },
      { label: "For agencies", href: "/#agencies" },
      { label: "Blog", href: "/blog" },
      { label: "Compare", href: "/compare" },
      { label: "AI visibility checker", href: "/tools/ai-visibility-checker" },
      { label: "Contact", href: "/contact" },
      { label: "About", href: "/about" },
    ],
  },
  {
    title: "Legal",
    links: [
      { label: "Legal", href: "/legal" },
      { label: "Terms", href: "/terms" },
      { label: "Refund policy", href: "/refunds" },
      { label: "Delivery", href: "/delivery" },
      { label: "DPA", href: "/dpa" },
      { label: "DPDP Act", href: "/dpdp" },
      { label: "AI transparency", href: "/ai-transparency" },
      { label: "SOC 2 readiness", href: "/soc2-readiness" },
      { label: "Security", href: "/security" },
    ],
  },
];

/**
 * The Ink footer from the Framer landing: a sitemap for every marketing page, then the wordmark
 * row with the four primary links. `lead` renders above the sitemap (the home page puts its trial
 * actions there) and `decoration` is an absolutely positioned layer such as the copper wire.
 */
export function LandingFooter({
  isAuthenticated = false,
  lead,
  decoration,
}: {
  isAuthenticated?: boolean;
  lead?: ReactNode;
  decoration?: ReactNode;
}) {
  return (
    <footer id="site-footer" className="mx-footer" data-flush={lead ? undefined : ""}>
      {decoration}
      <div className="mx-footer-in">
        {lead}
        <nav aria-label="Site map" className="mx-footer-map">
          {COLUMNS.map((col) => (
            <div key={col.title}>
              <h2>{col.title}</h2>
              <ul>
                {col.links.map((link) => (
                  <li key={link.label}>
                    <Link href={link.href}>{link.label}</Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
        <div className="mx-footer-bar" data-wire="nav">
          <Link href="/" className="mx-wordmark" aria-label="Metrix home">
            <svg viewBox="0 0 169 136" aria-hidden="true">
              <path fill="currentColor" d={LOGO_MARK_PATH} />
            </svg>
            metrix
          </Link>
          <nav aria-label="Footer" className="mx-footer-links">
            <Link href="/#faq">FAQ</Link>
            <Link href="/pricing">Pricing</Link>
            <Link href="/privacy">Privacy</Link>
            {isAuthenticated ? <Link href="/dashboard">Dashboard</Link> : <Link href="/login">Log in</Link>}
          </nav>
        </div>
        <div className="mx-footer-legal">
          <p>© {new Date().getFullYear()} Metrix · See how AI sees your brand.</p>
          <p>
            This product includes GeoLite2 data created by MaxMind, available from{" "}
            <a href="https://www.maxmind.com" target="_blank" rel="noopener noreferrer">
              https://www.maxmind.com
            </a>
            . <CookieSettingsLink />
          </p>
        </div>
      </div>
    </footer>
  );
}

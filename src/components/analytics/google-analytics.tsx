"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import Script from "next/script";
import { trackEvent } from "@/lib/analytics";

const KEY = "analytics-consent";
export const COOKIE_SETTINGS_EVENT = "visibility-os:cookie-settings";

type Consent = "granted" | "denied" | null;

// Privacy-first: nothing from Google loads until the visitor accepts. With no
// measurement ID configured this renders nothing at all, so dev and any
// unconfigured deploy never load the script or show a banner.
// Never tracked: staff tools, report links (their URL contains a secret
// token) and auth callbacks. Session replay (Clarity) is further limited to
// public marketing pages, because it records what is on screen and the
// signed-in app shows customers' prompts, raw AI answers and brand data.
// The admin panel's URL prefix is server-only, so it cannot be matched here:
// the staff layout marks the document instead (see NoAnalytics, data-no-track).
const NEVER_TRACK = /^\/(staff|reports|auth)(\/|$)/;
const MARKETING = /^\/($|blog|product|platforms?|about|privacy|security|contact|legal|terms|dpa|dpdp|ai-transparency|soc2-readiness)/;

// First-touch campaign data (utm_*, ad click ids, or the referring site), kept in a first-party cookie for 90 days.
// A later checkout copies it into the Dodo metadata, so revenue can be tied back to the campaign that brought the
// visitor. Written only after analytics consent, like everything else here.
const ATTR_COOKIE = "hl_attr";
const ATTR_PARAMS = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "gclid", "fbclid"] as const;

function readCookie(name: string): string | null {
  const hit = document.cookie.split("; ").find((c) => c.startsWith(`${name}=`));
  return hit ? hit.slice(name.length + 1) : null;
}

function captureAttribution() {
  if (readCookie(ATTR_COOKIE)) return;
  const q = new URLSearchParams(window.location.search);
  const a: Record<string, string> = {};
  for (const k of ATTR_PARAMS) {
    const v = q.get(k);
    if (v) a[k] = v.slice(0, 80);
  }
  if (!Object.keys(a).length) {
    let host = "";
    try {
      host = document.referrer ? new URL(document.referrer).hostname : "";
    } catch {
      /* unparsable referrer: treat as direct */
    }
    if (!host || host === window.location.hostname || host.endsWith(`.${window.location.hostname}`)) return;
    a.ref = host.slice(0, 80);
  }
  a.lp = window.location.pathname.slice(0, 80);
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${ATTR_COOKIE}=${encodeURIComponent(JSON.stringify(a))}; path=/; max-age=${90 * 86400}; SameSite=Lax${secure}`;
}

// The login and sign-up server actions leave a short-lived `hl_ev` cookie ("login.password", "sign_up.google",
// "signup_confirmed.email"); report it once and remove it.
function consumeAuthEvent() {
  const raw = readCookie("hl_ev");
  if (!raw) return;
  document.cookie = "hl_ev=; path=/; max-age=0";
  const [name, method] = decodeURIComponent(raw).split(".");
  if (name === "login" || name === "sign_up" || name === "signup_confirmed") trackEvent(name, method ? { method } : undefined);
}

export function GoogleAnalytics() {
  const id = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID;
  const clarityId = process.env.NEXT_PUBLIC_CLARITY_PROJECT_ID;
  const pathname = usePathname() ?? "/";
  const [adminArea, setAdminArea] = useState(false);
  const trackable = !NEVER_TRACK.test(pathname) && !adminArea;
  const replayable = trackable && MARKETING.test(pathname);
  const [consent, setConsent] = useState<Consent>(null);
  const [ready, setReady] = useState(false);
  const [reopened, setReopened] = useState(false);

  useEffect(() => {
    // Deferred: localStorage can't be read during SSR, and reading it
    // synchronously here would be a setState in the effect body.
    const t = setTimeout(() => {
      setAdminArea(document.documentElement.dataset.noTrack === "1");
      try {
        const v = localStorage.getItem(KEY);
        setConsent(v === "granted" || v === "denied" ? v : null);
      } catch {
        /* storage blocked: treat as undecided, never as consent */
      }
      setReady(true);
    }, 0);
    const reopen = () => setReopened(true);
    window.addEventListener(COOKIE_SETTINGS_EVENT, reopen);
    return () => {
      clearTimeout(t);
      window.removeEventListener(COOKIE_SETTINGS_EVENT, reopen);
    };
  }, []);

  // Soft navigation into the admin area (e.g. right after sign-in) must also stop
  // an already-loaded gtag from recording it. The flag is set by the staff layout.
  useEffect(() => {
    const t = setTimeout(() => {
      const inAdmin = document.documentElement.dataset.noTrack === "1";
      setAdminArea(inAdmin);
      if (id) (window as unknown as Record<string, unknown>)[`ga-disable-${id}`] = inAdmin || consent === "denied";
    }, 50);
    return () => clearTimeout(t);
  }, [pathname, id, consent]);

  useEffect(() => {
    if (consent !== "granted" || !trackable) return;
    captureAttribution();
    consumeAuthEvent();
  }, [consent, trackable, pathname]);

  if (!id && !clarityId) return null;

  function choose(value: "granted" | "denied") {
    try {
      localStorage.setItem(KEY, value);
    } catch {
      /* ignore */
    }
    setConsent(value);
    setReopened(false);
    // Withdrawing consent must stop collection now, not just on next load.
    const w = window as unknown as Record<string, unknown> & { clarity?: (...a: unknown[]) => void };
    if (id) w[`ga-disable-${id}`] = value === "denied";
    // Best-effort withdrawal for an already-running Clarity session.
    if (value === "denied") w.clarity?.("consent", false);
  }

  // Nothing is tracked in the admin area, so there is nothing to ask about there.
  const showBanner = ready && !adminArea && (consent === null || reopened);

  return (
    <>
      {consent === "granted" && id && trackable && (
        <>
          <Script src={`https://www.googletagmanager.com/gtag/js?id=${id}`} strategy="afterInteractive" />
          <Script id="ga4-init" strategy="afterInteractive">
            {`
              window.dataLayer = window.dataLayer || [];
              function gtag(){window.dataLayer.push(arguments);}
              window.gtag = gtag;
              gtag('js', new Date());
              gtag('config', '${id}', { anonymize_ip: true });
            `}
          </Script>
        </>
      )}
      {consent === "granted" && clarityId && replayable && (
        <Script id="clarity-init" strategy="afterInteractive">
          {`(function(c,l,a,r,i,t,y){c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);})(window,document,"clarity","script",${JSON.stringify(clarityId)});`}
        </Script>
      )}
      {showBanner && (
        <div role="dialog" aria-label="Cookie preferences" className="fixed inset-x-3 bottom-3 z-[70] mx-auto max-w-xl surface-panel p-4 shadow-[0_20px_60px_-20px_rgba(0,0,0,0.35)] sm:inset-x-auto sm:right-5 sm:bottom-5">
          <p className="text-[13.5px] leading-relaxed text-text">
            We&apos;d like to use analytics cookies (Google Analytics, and Microsoft Clarity for anonymous session replays on our public pages) to understand how the site is used. Nothing from Google or Microsoft is loaded unless you accept. Separately, we count page views with no cookies and no personal data, so we can see which pages are used.
          </p>
          <div className="mt-3 flex items-center gap-2">
            <button type="button" onClick={() => choose("granted")} className="h-9 rounded-full bg-text px-4 text-[13px] font-semibold text-paper hover:opacity-90">
              Accept
            </button>
            <button type="button" onClick={() => choose("denied")} className="h-9 rounded-full border border-line px-4 text-[13px] font-medium text-text hover:bg-canvas">
              Decline
            </button>
            <Link href="/privacy" className="ml-auto text-[12.5px] text-text-muted underline underline-offset-4 hover:text-text">
              Privacy
            </Link>
          </div>
        </div>
      )}
    </>
  );
}

"use client";

// Thin wrapper around gtag so call sites don't touch `window` directly and
// stay safe when GA hasn't loaded (no measurement ID set, an ad-blocker, or
// the script hasn't executed yet) - every call site can fire-and-forget.

// Cookieless first-party counter (no cookie, IP or visitor id; see /api/collect).
// Independent of the consent choice because it stores nothing identifying.
export function sendCounter(event: "pageview" | "cta_click", data: { path?: string; referrer?: string; label?: string } = {}) {
  if (typeof window === "undefined" || navigator.doNotTrack === "1") return;
  try {
    const body = JSON.stringify({ event, path: data.path ?? window.location.pathname, referrer: data.referrer ?? "", label: data.label });
    if (!navigator.sendBeacon?.("/api/collect", new Blob([body], { type: "text/plain" }))) {
      void fetch("/api/collect", { method: "POST", body, keepalive: true });
    }
  } catch {
    /* analytics must never break the page */
  }
}

type Gtag = (...args: unknown[]) => void;

function consentGranted(): boolean {
  try {
    return localStorage.getItem("analytics-consent") === "granted";
  } catch {
    return false;
  }
}

// gtag.js loads after the page does (afterInteractive), so an event fired right at page load, such as the
// login that just redirected here, would otherwise be dropped. With consent given, wait briefly for it.
// Without consent nothing is queued, so a later "Accept" never replays earlier activity.
export function trackEvent(name: string, params?: Record<string, string | number | boolean | object[]>) {
  if (typeof window === "undefined") return;
  if (name === "cta_click") sendCounter("cta_click", { label: String(params?.label ?? "") || undefined });
  const w = window as unknown as { gtag?: Gtag };
  if (typeof w.gtag === "function") return void w.gtag("event", name, params);
  if (!consentGranted()) return;
  let tries = 0;
  const t = setInterval(() => {
    if (typeof w.gtag === "function") {
      clearInterval(t);
      w.gtag("event", name, params);
    } else if (++tries > 40) {
      clearInterval(t);
    }
  }, 250);
}

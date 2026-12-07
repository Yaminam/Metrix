"use client";

import { useEffect } from "react";
import { trackEvent } from "@/lib/analytics";

// Delegated GA4 tracking for the campaign landing pages (/platform/try-now,
// /platform/get-a-free-brand-report), so each CTA does not need its own wrapper.
// - any link click inside the page   -> cta_click (label = link text, plus href and page)
// - the free-report domain form      -> generate_lead (method free_brand_report)
// trackEvent is consent-gated by the GA component, so nothing fires without opt-in.
export function CampaignTracker({ page }: { page: string }) {
  useEffect(() => {
    function onClick(e: MouseEvent) {
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a) return;
      const label = (a.getAttribute("aria-label") || a.textContent || "").replace(/\s+/g, " ").trim().slice(0, 80);
      if (!label) return;
      trackEvent("cta_click", { label, page, href: a.getAttribute("href") ?? "" });
    }
    function onSubmit(e: SubmitEvent) {
      const f = e.target as HTMLFormElement | null;
      if (!f?.action?.includes("/get-a-free-brand-report")) return;
      trackEvent("generate_lead", { method: "free_brand_report", page });
    }
    document.addEventListener("click", onClick);
    document.addEventListener("submit", onSubmit);
    return () => {
      document.removeEventListener("click", onClick);
      document.removeEventListener("submit", onSubmit);
    };
  }, [page]);
  return null;
}

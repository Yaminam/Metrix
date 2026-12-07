"use client";

import { useEffect } from "react";

/** localStorage key the onboarding wizard reads (and clears) to prefill the brand domain. */
export const PENDING_DOMAIN_KEY = "vos:pending-domain";

/** Hands the hero's ?domain= over to onboarding, which runs after signup/confirmation. */
export function PendingDomain({ domain }: { domain?: string }) {
  useEffect(() => {
    const value = typeof domain === "string" ? domain.trim() : "";
    if (!value || value.length > 253) return;
    try {
      window.localStorage.setItem(PENDING_DOMAIN_KEY, value);
    } catch {
      // Storage can be unavailable (private mode, blocked cookies); onboarding just starts blank.
    }
  }, [domain]);

  return null;
}

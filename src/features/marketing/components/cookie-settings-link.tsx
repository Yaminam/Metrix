"use client";

import { COOKIE_SETTINGS_EVENT } from "@/components/analytics/google-analytics";

export function CookieSettingsLink() {
  if (!process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID && !process.env.NEXT_PUBLIC_CLARITY_PROJECT_ID) return null;
  return (
    <button type="button" onClick={() => window.dispatchEvent(new Event(COOKIE_SETTINGS_EVENT))} className="text-[12.5px] text-text-faint underline-offset-4 transition-colors hover:text-text hover:underline">
      Cookie settings
    </button>
  );
}

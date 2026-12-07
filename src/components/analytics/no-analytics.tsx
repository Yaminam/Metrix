"use client";

import { useEffect } from "react";

/**
 * Rendered by the staff layout. Marks the document so the analytics loader
 * (GoogleAnalytics) never runs in the admin area. The loader cannot match the
 * admin URL prefix itself, because that prefix is server-only and must not be
 * shipped to every visitor's browser.
 */
export function NoAnalytics() {
  useEffect(() => {
    document.documentElement.dataset.noTrack = "1";
  }, []);
  return null;
}

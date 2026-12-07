"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { sendCounter } from "@/lib/analytics";

/**
 * Cookieless page-view counter. Runs for every visitor because it stores no
 * identifier (no cookie, IP, or visitor id) and so needs no consent. Honours
 * the browser's Do Not Track setting.
 */
export function SiteCounter() {
  const pathname = usePathname();
  useEffect(() => {
    sendCounter("pageview", { path: pathname, referrer: document.referrer });
  }, [pathname]);
  return null;
}

"use client";

import Link from "next/link";
import { trackEvent } from "@/lib/analytics";

// Thin client wrapper so a server-component page (pricing, etc.) can still
// fire a GA event on a CTA click without becoming a client component itself.
export function TrackedLink({
  href,
  eventName,
  eventParams,
  className,
  children,
}: {
  href: string;
  eventName: string;
  eventParams?: Record<string, string | number | boolean>;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <Link href={href} className={className} onClick={() => trackEvent(eventName, eventParams)}>
      {children}
    </Link>
  );
}

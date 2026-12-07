"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";

// Last-resort boundary: reports the crash and shows plain wording, never the error text.
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", display: "grid", placeItems: "center", minHeight: "100vh", margin: 0, textAlign: "center" }}>
        <div style={{ padding: 24 }}>
          <h1 style={{ fontSize: 24, margin: "0 0 8px" }}>Something went wrong</h1>
          <p style={{ color: "#5d5d5d", margin: "0 0 16px" }}>We have been notified and are looking into it. Please refresh the page.</p>
          {/* Plain anchor on purpose: this boundary replaces the root layout, so the router may be what crashed. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/" style={{ color: "#0d0d0d" }}>Back to home</a>
        </div>
      </body>
    </html>
  );
}

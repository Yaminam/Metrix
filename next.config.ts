import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs";
import { BLOG_REDIRECTS } from "./src/content/blog-redirects";

// Security headers for every response. The CSP is split on purpose:
//  - ENFORCED: the directives that cannot break a page (no framing, no plugins,
//    no <base> hijack). form-action is left out because the Google sign-in form
//    ends in a redirect to another origin, which form-action would block.
//  - REPORT-ONLY: a full script/connect/img allowlist for GA4, Clarity, Sentry
//    and Supabase. It needs 'unsafe-inline' for scripts because Next's own
//    bootstrap scripts and the Clarity snippet are inline; move to nonces before
//    enforcing it. Check the browser console for "[Report Only]" violations.
const supabaseOrigin = (() => {
  try {
    return process.env.NEXT_PUBLIC_SUPABASE_URL ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).origin : "";
  } catch {
    return "";
  }
})();

const ENFORCED_CSP = ["frame-ancestors 'none'", "base-uri 'self'", "object-src 'none'"].join("; ");

const REPORT_ONLY_CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://www.clarity.ms https://*.clarity.ms",
  "frame-src 'none'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  `connect-src 'self' ${supabaseOrigin} https://*.supabase.co wss://*.supabase.co https://www.google-analytics.com https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com https://*.clarity.ms https://c.bing.com https://*.ingest.sentry.io https://*.ingest.de.sentry.io`,
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "object-src 'none'",
].join("; ");

const SECURITY_HEADERS = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Content-Security-Policy", value: ENFORCED_CSP },
  { key: "Content-Security-Policy-Report-Only", value: REPORT_ONLY_CSP },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // The free tool was renamed from "AI readiness checker" to "AI visibility checker" (the phrase people search).
  async redirects() {
    return [
      { source: "/tools/ai-readiness-checker", destination: "/tools/ai-visibility-checker", permanent: true },
      // The pricing comparison was published under the product's old name.
      { source: "/compare/visibility-os-pricing-india", destination: "/compare/metrix-pricing-india", permanent: true },
      { source: "/compare/haylow-pricing-india", destination: "/compare/metrix-pricing-india", permanent: true },
      { source: "/compare/mentionindex-pricing-india", destination: "/compare/metrix-pricing-india", permanent: true },
      // Duplicate blog posts merged into one (see src/content/blog-redirects.ts).
      ...Object.entries(BLOG_REDIRECTS).map(([from, to]) => ({ source: `/blog/${from}`, destination: `/blog/${to}`, permanent: true })),
    ];
  },
  async headers() {
    return [
      { source: "/:path*", headers: SECURITY_HEADERS },
      // A share link carries its token in the URL: never leak it in a Referer.
      { source: "/reports/:path*", headers: [{ key: "Referrer-Policy", value: "no-referrer" }] },
    ];
  },
  // Self-contained server build for running on our own server (see deploy/).
  output: "standalone",
  // Reads its country database from disk at runtime, so it must not be bundled.
  serverExternalPackages: ["geoip-country"],
  experimental: {
    // Next's internal page-data-collection worker pool (jest-worker) forks
    // child Node processes by default. On this machine's Node version those
    // children periodically die with "Jest worker encountered N child
    // process exceptions, exceeding retry limit", crashing the dev overlay.
    // Worker threads run the same work in-process instead of forking, which
    // sidesteps that failure mode.
    workerThreads: true,
    // Next buffers the request body for proxy.ts up to this size and silently truncates
    // beyond it. The AI-crawler log upload accepts up to 25 MB, so the buffer must be a
    // little larger: an oversize upload then arrives as more than 25 MB and is refused
    // by the route instead of being cut short. Server Actions keep their own 1 MB limit.
    proxyClientMaxBodySize: "26mb",
  },
};

// Source maps are uploaded to Sentry only when a build has SENTRY_AUTH_TOKEN,
// so local dev and CI builds without the token are unchanged.
export default process.env.SENTRY_AUTH_TOKEN
  ? withSentryConfig(nextConfig, {
      org: process.env.SENTRY_ORG || "garage-productions-no",
      project: process.env.SENTRY_PROJECT || "visibility-os-web",
      authToken: process.env.SENTRY_AUTH_TOKEN,
      silent: true,
      widenClientFileUpload: true,
      sourcemaps: { deleteSourcemapsAfterUpload: true },
      telemetry: false,
    })
  : nextConfig;

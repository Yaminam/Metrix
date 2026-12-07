import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Script from "next/script";
import { ThemeProvider } from "@/components/theme-provider";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { TooltipProvider } from "@/components/ui/tooltip";
import { GoogleAnalytics } from "@/components/google-analytics";
import { SiteCounter } from "@/components/site-counter";
import { UpgradePromptHost } from "@/components/upgrade-prompt";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// MentionIndex headlines use the same neutral grotesk as the UI, just set
// heavier — the identity is quiet and monochrome, not an expressive display face.
const display = Geist({
  variable: "--font-display",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: `${SITE_NAME}: AI search visibility for brands`, template: `%s | ${SITE_NAME}` },
  description:
    "AI visibility tracker: see how often ChatGPT, Gemini, Claude, Perplexity and Grok mention your brand, with position, sentiment and sources.",
  applicationName: SITE_NAME,
  keywords: ["AI search visibility", "generative engine optimization", "AI brand monitoring", "AEO", "GEO", "AI rank tracking"],
  alternates: { canonical: "/", types: { "application/rss+xml": "/feed.xml" } },
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    locale: "en_IN",
    url: SITE_URL,
    title: `${SITE_NAME}: AI search visibility for brands`,
    description: "Track how AI assistants talk about your brand, straight from the official APIs.",
  },
  twitter: {
    card: "summary_large_image",
    title: `${SITE_NAME}: AI search visibility for brands`,
    description: "Track how AI assistants talk about your brand, straight from the official APIs.",
  },
  robots: { index: true, follow: true },
  // Search Console HTML-tag verification; set NEXT_PUBLIC_GSC_VERIFICATION to the token (content value only).
  verification: process.env.NEXT_PUBLIC_GSC_VERIFICATION ? { google: process.env.NEXT_PUBLIC_GSC_VERIFICATION } : undefined,
};

// Some browser form-filler / password extensions stamp an `fdprocessedid`
// attribute onto every button and input before React hydrates, which React
// then reports as a hydration mismatch. The app never renders it, so strip it
// (now and as it's re-added) before hydration runs.
const STRIP_EXTENSION_ATTRS = `(function(){var A="fdprocessedid";function s(r){if(!r||!r.querySelectorAll)return;if(r.hasAttribute&&r.hasAttribute(A))r.removeAttribute(A);var n=r.querySelectorAll("["+A+"]");for(var i=0;i<n.length;i++)n[i].removeAttribute(A);}s(document.documentElement);new MutationObserver(function(m){for(var i=0;i<m.length;i++){var t=m[i].target;if(m[i].type==="attributes"){t.removeAttribute(A);}else{for(var j=0;j<m[i].addedNodes.length;j++)s(m[i].addedNodes[j]);}}}).observe(document.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:[A]});})();`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${display.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col">
        {/* next/script, not a raw <script>: React never executes script tags it
            renders itself, so the inline version silently did nothing on the
            client. beforeInteractive puts it in the HTML ahead of hydration. */}
        <Script id="strip-extension-attrs" strategy="beforeInteractive">
          {STRIP_EXTENSION_ATTRS}
        </Script>
        <GoogleAnalytics />
        <SiteCounter />
        <ThemeProvider>
          <TooltipProvider delay={200}>{children}</TooltipProvider>
          <UpgradePromptHost />
        </ThemeProvider>
      </body>
    </html>
  );
}

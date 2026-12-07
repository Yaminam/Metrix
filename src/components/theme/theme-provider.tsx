"use client";

import { usePathname } from "next/navigation";
import { ThemeProvider as NextThemesProvider } from "next-themes";

/** Routes that always render in the light theme, whatever the visitor's system or saved preference. */
const LIGHT_ONLY_PREFIXES = ["/platform/"];
/** Exact routes that always render light: the home page sets its own light palette. */
const LIGHT_ONLY_EXACT = ["/"];

export function isLightOnlyPath(pathname: string | null) {
  return !!pathname && (LIGHT_ONLY_EXACT.includes(pathname) || LIGHT_ONLY_PREFIXES.some((p) => pathname.startsWith(p)));
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="light"
      enableSystem
      disableTransitionOnChange
      // Landing pages are designed light-first; forcing it here (not via setTheme) leaves the
      // visitor's saved preference for the rest of the app untouched.
      forcedTheme={isLightOnlyPath(pathname) ? "light" : undefined}
    >
      {children}
    </NextThemesProvider>
  );
}

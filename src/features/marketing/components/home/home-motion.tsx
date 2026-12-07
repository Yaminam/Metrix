"use client";

import { useEffect, type ReactNode } from "react";
import { jumpToSection } from "./use-glass-nav";

/**
 * The home page root. Turns on scroll reveals (`[data-reveal]` → `data-shown` as each enters the
 * viewport; without JS or with reduced motion everything simply shows) and makes in-page links marked
 * `data-jump` glide to their section.
 */
export function HomeMotion({ children }: { children: ReactNode }) {
  useEffect(() => {
    const root = document.querySelector<HTMLElement>(".mx-home");
    if (!root) return;
    root.dataset.motion = "";
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          (entry.target as HTMLElement).dataset.shown = "";
          observer.unobserve(entry.target);
        }
      },
      { threshold: 0.12, rootMargin: "0px 0px -6% 0px" },
    );
    root.querySelectorAll("[data-reveal]").forEach((n) => observer.observe(n));

    function onClick(e: MouseEvent) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>("a[data-jump]") : null;
      if (!link) return;
      const url = new URL(link.href);
      if (url.pathname !== location.pathname || !url.hash) return;
      if (jumpToSection(url.hash.slice(1), e.detail === 0)) e.preventDefault();
    }
    root.addEventListener("click", onClick);
    return () => {
      observer.disconnect();
      root.removeEventListener("click", onClick);
      delete root.dataset.motion;
    };
  }, []);

  return <div className="mx-home">{children}</div>;
}

"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** A section becomes current once its top passes this fraction of the viewport height. */
const READING_LINE = 0.4;
/** After a nav click, the clicked section stays current while the smooth scroll settles. */
const CLICK_HOLD_MS = 900;

/**
 * Marks the link to the section currently in view with aria-current="true" (styled by the links
 * themselves). The links stay server-rendered; this only watches the scroll position.
 */
export function ScrollSpy({ ids, className, children }: { ids: string[]; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    let frame = 0;
    let heldUntil = 0;
    // The element that actually scrolls: the window, or an inner panel of the app shell.
    let scroller: Element = document.scrollingElement ?? document.documentElement;

    const mark = (id: string) => {
      for (const a of root.querySelectorAll<HTMLAnchorElement>("a[href^='#']")) {
        if (a.getAttribute("href") === `#${id}`) a.setAttribute("aria-current", "true");
        else a.removeAttribute("aria-current");
      }
    };

    const update = () => {
      frame = 0;
      if (Date.now() < heldUntil) return;
      const line = window.innerHeight * READING_LINE;
      let current = ids[0];
      for (const id of ids) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= line) current = id;
      }
      // Scrolled all the way down: the last section may never reach the line, so it wins here.
      if (scroller.scrollHeight > scroller.clientHeight && scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 2) {
        current = ids[ids.length - 1];
      }
      mark(current);
    };

    const onScroll = (e: Event) => {
      const target = e.target;
      scroller = target instanceof Element ? target : (document.scrollingElement ?? document.documentElement);
      if (!frame) frame = requestAnimationFrame(update);
    };
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href^='#']");
      const id = a?.getAttribute("href")?.slice(1);
      if (!id || !ids.includes(id)) return;
      mark(id);
      heldUntil = Date.now() + CLICK_HOLD_MS;
    };

    update();
    // Capture phase: also hears an inner scrolling panel (the app shell), not only the window.
    document.addEventListener("scroll", onScroll, { passive: true, capture: true });
    window.addEventListener("resize", update);
    root.addEventListener("click", onClick);
    return () => {
      document.removeEventListener("scroll", onScroll, { capture: true });
      window.removeEventListener("resize", update);
      root.removeEventListener("click", onClick);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [ids]);

  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}

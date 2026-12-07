"use client";

import { useEffect, type RefObject } from "react";

/**
 * The home page chapters, in page order. `target` is the nav destination that lights up while the
 * chapter sits under the bar; `label` is the small caption shown under the mobile wordmark.
 */
export const HOME_CHAPTERS = [
  { id: "hero", label: "", target: "home" },
  { id: "how-it-works", label: "How it works", target: "how-it-works" },
  { id: "product", label: "Product", target: "product" },
  { id: "brand-setup", label: "Brand setup", target: "product" },
  { id: "agencies", label: "For agencies", target: "agencies" },
  { id: "faq", label: "FAQ", target: "faq" },
  { id: "start-tracking", label: "Start tracking", target: "trial" },
  { id: "site-footer", label: "Start tracking", target: "trial" },
] as const;

type Chapter = (typeof HOME_CHAPTERS)[number];

const prefersReducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Smooth-scroll to an in-page section (respecting reduced motion), then move focus there. */
export function jumpToSection(id: string, viaKeyboard = false) {
  const behavior: ScrollBehavior = prefersReducedMotion() ? "auto" : "smooth";
  if (id === "hero" || id === "") {
    window.scrollTo({ top: 0, behavior });
    if (location.hash) history.pushState(history.state, "", location.pathname + location.search);
    return true;
  }
  const target = document.getElementById(id);
  if (!target) return false;
  if (location.hash !== `#${id}`) history.pushState(history.state, "", `${location.pathname}${location.search}#${id}`);
  target.scrollIntoView({ behavior, block: "start" });
  if (viaKeyboard) {
    if (!target.hasAttribute("tabindex")) target.tabIndex = -1;
    target.focus({ preventScroll: true });
  }
  return true;
}

/**
 * Drives the etched-glass bar: a glider pill that follows the hovered link (or rests on the current
 * one), a scroll-spy that marks the chapter under the bar, a faint tint sampled from the surface
 * beneath, and smooth in-page jumps. Everything is written straight to the DOM inside one rAF, so
 * scrolling never re-renders React.
 */
export function useGlassNav(filmRef: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const film = filmRef.current;
    const nav = film?.closest<HTMLElement>("nav");
    if (!film || !nav) return;
    const navEl: HTMLElement = nav;
    const glider = film.querySelector<HTMLElement>(".mx-nav-glider");
    const logo = navEl.querySelector<HTMLElement>("[data-nav-target='home']");
    const desktop = window.matchMedia("(min-width: 810px)");
    const canHover = window.matchMedia("(min-width: 810px) and (any-hover: hover) and (any-pointer: fine)");

    let frame = 0;
    let measurePill = true;
    let placed = false;
    let previousKey = "";
    let previousTint = "";
    let hovered: HTMLAnchorElement | undefined;
    let points: { node: HTMLElement; chapter: Chapter }[] = [];
    const marked = new Set<HTMLAnchorElement>();

    const onHome = () => location.pathname === "/" && Boolean(document.getElementById("hero"));

    function collect() {
      points = onHome()
        ? HOME_CHAPTERS.flatMap((chapter) => {
            const node = document.getElementById(chapter.id);
            return node && node.offsetHeight > 0 ? [{ node, chapter }] : [];
          })
        : [];
    }

    function clearance() {
      const bar = navEl.querySelector<HTMLElement>(".mx-mobile-bar") ?? navEl;
      return Math.max(0, bar.getBoundingClientRect().bottom) + 14;
    }

    function placePill(link?: HTMLAnchorElement) {
      if (!glider) return;
      if (!desktop.matches || !link || !link.offsetWidth) {
        delete glider.dataset.placed;
        delete glider.dataset.glide;
        placed = false;
        return;
      }
      const target = link.getBoundingClientRect();
      const surface = film!.getBoundingClientRect();
      // The wordmark has no link padding, so give it a little air; the dark CTA keeps a narrow glass rim.
      const kind = link.dataset.navTarget === "home" ? "home" : link.dataset.navTarget === "trial" ? "trial" : "section";
      const padX = kind === "home" ? 9 : kind === "trial" ? 3 : 0;
      const padY = kind === "home" ? 5 : kind === "trial" ? 3 : 0;
      if (placed) glider.dataset.glide = "";
      glider.style.transform = `translate3d(${target.left - surface.left - padX}px, ${target.top - surface.top - padY}px, 0)`;
      glider.style.width = `${target.width + 2 * padX}px`;
      glider.style.height = `${target.height + 2 * padY}px`;
      glider.dataset.placed = "";
      placed = true;
    }

    function currentLink(): HTMLAnchorElement | undefined {
      return (
        navEl.querySelector<HTMLAnchorElement>("a[aria-current='location']") ??
        navEl.querySelector<HTMLAnchorElement>("a[aria-current='page']") ??
        undefined
      );
    }

    function markChapter(chapter: Chapter | undefined) {
      const key = chapter?.id ?? "";
      if (key === previousKey) return;
      previousKey = key;
      measurePill = true;
      marked.forEach((a) => a.removeAttribute("aria-current"));
      marked.clear();
      navEl.dataset.mxLabel = chapter?.label ?? "";
      logo?.setAttribute("data-label", chapter?.label ?? "");
      if (!chapter) return;
      for (const a of navEl.querySelectorAll<HTMLAnchorElement>("a[data-nav-target]")) {
        if (a.dataset.navTarget !== chapter.target) continue;
        // The signup CTA is highlighted, not announced as "current location".
        if (chapter.target !== "trial") a.setAttribute("aria-current", "location");
        else a.dataset.trial = "current";
        marked.add(a);
      }
      if (chapter.target !== "trial") navEl.querySelectorAll<HTMLElement>("[data-trial]").forEach((n) => delete n.dataset.trial);
    }

    function sync() {
      frame = 0;
      const box = navEl.getBoundingClientRect();
      if (!box.width) return;
      if (onHome()) {
        if (!points.length) collect();
        const atBottom = window.scrollY > 0 && window.scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
        const edge = clearance() + 2;
        const under = atBottom
          ? points[points.length - 1]
          : ([...points].reverse().find((p) => p.node.getBoundingClientRect().top <= edge) ?? points[0]);
        markChapter(under?.chapter);
      }
      if (measurePill) {
        placePill((canHover.matches && hovered?.isConnected ? hovered : undefined) ?? currentLink());
        measurePill = false;
      }
      // Sample an opaque surface under the middle of the bar for a whisper of tint.
      const y = Math.max(0, Math.min(innerHeight - 1, box.top + Math.min(30, box.height / 2)));
      const header = navEl.closest("header");
      const hit = document
        .elementsFromPoint(Math.min(innerWidth - 1, box.left + box.width * 0.52), y)
        .find((n) => !header?.contains(n) && !n.closest("svg") && /^rgb\(/.test(getComputedStyle(n).backgroundColor));
      const tone = hit ? getComputedStyle(hit).backgroundColor : "transparent";
      if (tone !== previousTint) {
        film!.style.setProperty("--mx-sampled", tone);
        previousTint = tone;
      }
    }

    function queue() {
      if (!frame) frame = requestAnimationFrame(sync);
    }
    function preview(target: EventTarget | null) {
      const anchor = target instanceof Element ? target.closest<HTMLAnchorElement>("a[href]") : null;
      const next = canHover.matches && anchor && navEl.contains(anchor) ? anchor : undefined;
      if (next === hovered) return;
      hovered = next;
      measurePill = true;
      queue();
    }
    const over = (e: PointerEvent) => {
      if (e.pointerType === "mouse" || e.pointerType === "pen") preview(e.target);
    };
    const out = (e: PointerEvent) => {
      if (e.pointerType === "mouse" || e.pointerType === "pen") preview(e.relatedTarget);
    };
    const reset = () => preview(null);
    function resize() {
      measurePill = true;
      collect();
      queue();
    }

    // Same-page section links scroll smoothly instead of jumping.
    function navigate(e: MouseEvent) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>("a[href]") : null;
      if (!link || !navEl.contains(link) || (link.target && link.target !== "_self")) return;
      const url = new URL(link.href, location.href);
      if (url.origin !== location.origin || url.pathname !== location.pathname || !onHome()) return;
      const id = link.dataset.navTarget === "home" && !url.hash ? "hero" : url.hash.slice(1);
      if (!id) return;
      if (jumpToSection(id, e.detail === 0)) {
        e.preventDefault();
        navEl.dispatchEvent(new Event("metrix-section-chosen"));
        hovered = undefined;
        measurePill = true;
        queue();
      }
    }

    const ro = new ResizeObserver(resize);
    ro.observe(navEl);
    ro.observe(document.documentElement);
    navEl.querySelectorAll("a[href]").forEach((a) => ro.observe(a));
    navEl.addEventListener("pointerover", over);
    navEl.addEventListener("pointerout", out);
    navEl.addEventListener("pointercancel", reset);
    navEl.addEventListener("click", navigate, true);
    window.addEventListener("blur", reset);
    canHover.addEventListener("change", reset);
    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", resize);
    window.addEventListener("pageshow", resize);
    document.fonts?.ready.then(resize).catch(() => undefined);
    collect();
    sync();

    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      navEl.removeEventListener("pointerover", over);
      navEl.removeEventListener("pointerout", out);
      navEl.removeEventListener("pointercancel", reset);
      navEl.removeEventListener("click", navigate, true);
      window.removeEventListener("blur", reset);
      canHover.removeEventListener("change", reset);
      window.removeEventListener("scroll", queue);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pageshow", resize);
      marked.forEach((a) => a.removeAttribute("aria-current"));
    };
  }, [filmRef]);
}

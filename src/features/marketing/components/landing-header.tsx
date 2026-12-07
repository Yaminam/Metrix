"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { LOGO_MARK_PATH } from "@/components/brand/logo";
import { useGlassNav } from "./home/use-glass-nav";
import "./home/chrome.css";

type NavItem = { label: string; href: string; target?: string; optional?: boolean };

// Section links are home-page anchors, so they work from any marketing page.
const SECTION_LINKS: NavItem[] = [
  { label: "Product", href: "/#product", target: "product" },
  { label: "How it works", href: "/#how-it-works", target: "how-it-works" },
  { label: "For agencies", href: "/#agencies", target: "agencies", optional: true },
  { label: "FAQ", href: "/#faq", target: "faq", optional: true },
  { label: "Pricing", href: "/pricing" },
];

function Mark() {
  return (
    <svg viewBox="0 0 169 136" aria-hidden="true">
      <path fill="currentColor" d={LOGO_MARK_PATH} />
    </svg>
  );
}

/** Nav links; the glass nav intercepts same-page section links in the capture phase and scrolls instead. */
function NavAnchor({ href, ...props }: React.ComponentProps<"a"> & { href: string }) {
  return <Link href={href} {...props} />;
}

/** The etched glass film behind a nav: grain, a sampled tint and the sliding glider pill. */
function NavGlass() {
  const film = useRef<HTMLDivElement>(null);
  useGlassNav(film);
  return (
    <div ref={film} aria-hidden="true" className="mx-nav-glass">
      <span className="mx-nav-sample" />
      <span className="mx-nav-glider" />
    </div>
  );
}

function useSessionAuthenticated(known: boolean | undefined) {
  // Static marketing pages don't read the session on the server (that would stop them being static),
  // so the bar checks it in the browser: signed-in visitors see "Dashboard" on every page.
  const [session, setSession] = useState(false);
  useEffect(() => {
    if (known !== undefined) return;
    const supabase = createClient();
    let alive = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (alive) setSession(Boolean(data.session));
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => setSession(Boolean(s)));
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, [known]);
  return known ?? session;
}

function MobileGlassMenu({ links, isAuthenticated }: { links: NavItem[]; isAuthenticated: boolean }) {
  const [open, setOpen] = useState(false);
  const nav = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const fold = useRef<HTMLDivElement>(null);
  const id = useId();
  const pathname = usePathname() ?? "";

  useLayoutEffect(() => {
    if (fold.current) fold.current.inert = !open;
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const element = nav.current;
    const outside = (e: PointerEvent) => {
      if (e.target instanceof Node && !element?.contains(e.target)) setOpen(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      setOpen(false);
      toggle.current?.focus({ preventScroll: true });
    };
    const close = () => setOpen(false);
    const desktop = window.matchMedia("(min-width: 810px)");
    element?.addEventListener("metrix-section-chosen", close);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    desktop.addEventListener("change", close);
    window.addEventListener("pagehide", close);
    return () => {
      element?.removeEventListener("metrix-section-chosen", close);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
      desktop.removeEventListener("change", close);
      window.removeEventListener("pagehide", close);
    };
  }, [open]);

  const rows: (NavItem & { secondary?: boolean })[] = [
    ...links,
    ...(isAuthenticated ? [] : [{ label: "Log in", href: "/login", secondary: true }]),
  ];

  return (
    <div className="mx-mobile-shell">
      <nav
        ref={nav}
        aria-label="Mobile navigation"
        className="mx-mobile-nav"
        data-open={open}
        onClickCapture={(e) => {
          if (e.target instanceof Element && e.target.closest("a[href]")) setOpen(false);
        }}
        onBlur={(e) => {
          if (e.relatedTarget instanceof Node && !e.currentTarget.contains(e.relatedTarget)) setOpen(false);
        }}
      >
        <NavGlass />
        <div className="mx-mobile-bar">
          <Link className="mx-mobile-logo" data-nav-target="home" href="/" aria-label="Metrix home">
            <Mark />
            metrix
          </Link>
          {isAuthenticated ? (
            <Link className="mx-mobile-cta" href="/dashboard">
              Dashboard
            </Link>
          ) : (
            <Link className="mx-mobile-cta" data-nav-target="trial" href="/signup">
              Start tracking
            </Link>
          )}
          <button
            type="button"
            ref={toggle}
            className="mx-mobile-toggle"
            aria-expanded={open}
            aria-controls={id}
            aria-label={open ? "Close navigation menu" : "Open navigation menu"}
            onClick={() => setOpen((v) => !v)}
          >
            <span />
            <span />
          </button>
        </div>
        <div id={id} ref={fold} className="mx-mobile-fold" aria-hidden={!open}>
          <div className="mx-mobile-clip">
            <div className="mx-mobile-list" data-lenis-prevent>
              {rows.map((row, i) => {
                const pageCurrent = !row.target && pathname.startsWith(row.href);
                return (
                  <NavAnchor
                    className="mx-mobile-row"
                    key={row.label}
                    href={row.href}
                    data-nav-target={row.target}
                    data-secondary={row.secondary ? "" : undefined}
                    data-first-secondary={row.secondary && !rows[i - 1]?.secondary ? "" : undefined}
                    aria-current={pageCurrent ? "page" : undefined}
                  >
                    {row.label}
                    <span aria-hidden="true" className="mx-mobile-current">
                      Current
                    </span>
                  </NavAnchor>
                );
              })}
            </div>
          </div>
        </div>
      </nav>
    </div>
  );
}

export function LandingHeader({
  isAuthenticated: knownAuthenticated,
}: {
  /** Pass it when the page already knows; otherwise the bar asks the browser's session itself. */
  isAuthenticated?: boolean;
  /** Kept for older call sites; the glass bar now reads over light and dark sections alike. */
  overDark?: boolean;
}) {
  const isAuthenticated = useSessionAuthenticated(knownAuthenticated);
  const pathname = usePathname() ?? "";
  const isCurrentPage = (href: string) => !href.includes("#") && (pathname === href || pathname.startsWith(`${href}/`));

  return (
    <header className="mx-site-header">
      <nav aria-label="Primary navigation" className="mx-nav">
        <NavGlass />
        <Link className="mx-wordmark" data-nav-target="home" href="/" aria-label="Metrix home">
          <Mark />
          metrix
        </Link>
        <div className="mx-nav-links">
          {SECTION_LINKS.map((item) => (
            <NavAnchor
              key={item.label}
              href={item.href}
              className="mx-nav-link"
              data-nav-target={item.target}
              data-optional={item.optional ? "" : undefined}
              aria-current={isCurrentPage(item.href) ? "page" : undefined}
            >
              {item.label}
            </NavAnchor>
          ))}
        </div>
        <div className="mx-nav-account">
          {isAuthenticated ? (
            <Link href="/dashboard" className="mx-nav-cta">
              Dashboard <span aria-hidden="true" className="mx-nav-cta-arrow">→</span>
            </Link>
          ) : (
            <>
              <Link href="/login" className="mx-nav-link" aria-current={isCurrentPage("/login") ? "page" : undefined}>
                Log in
              </Link>
              <Link href="/signup" className="mx-nav-cta" data-nav-target="trial">
                Start tracking <span aria-hidden="true" className="mx-nav-cta-arrow">→</span>
              </Link>
            </>
          )}
        </div>
      </nav>
      <MobileGlassMenu links={SECTION_LINKS} isAuthenticated={isAuthenticated} />
    </header>
  );
}

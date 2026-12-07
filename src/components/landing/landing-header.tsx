"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, ChevronDown, ChevronRight, Eye, TrendingUp, Radar, Quote, PieChart, Users2, Menu, X } from "lucide-react";
import { MegaMenu, type MegaMenuItem } from "./mega-menu";
import { MARKETED_ENGINES, ENGINE_META } from "@/lib/engines";
import { LogoMark, Wordmark } from "@/components/brand/logo";
import { EngineLogo } from "./engine-logo";

const PRODUCT_ITEMS: MegaMenuItem[] = [
  { href: "/product/visibility-tracking", title: "AI Visibility Tracking", subtitle: "How often AI mentions your brand", icon: Eye },
  { href: "/product/rank-tracker", title: "AI Rank Tracker", subtitle: "Your position in AI answers", icon: TrendingUp },
  { href: "/product/brand-monitoring", title: "AI Brand Monitoring", subtitle: "Mentions across every AI assistant", icon: Radar },
  { href: "/product/citation-tracking", title: "Citation Tracking", subtitle: "Which pages AI cites as sources", icon: Quote },
  { href: "/product/share-of-voice", title: "AI Share of Voice", subtitle: "Your visibility vs competitors", icon: PieChart },
  { href: "/product/competitor-analysis", title: "AI Competitor Analysis", subtitle: "Side by side competitor comparison", icon: Users2 },
];

const PLATFORM_SUBTITLES: Record<string, string> = {
  chatgpt: "Your brand in ChatGPT answers",
  gemini: "Visibility in Google Gemini",
  claude: "Mentions in Claude's answers",
  perplexity: "Mentions in Perplexity answers",
  grok: "Grok mentions on X",
};

const PLATFORM_ITEMS: MegaMenuItem[] = MARKETED_ENGINES.map((id) => ({
  href: `/platforms/${id}`,
  title: ENGINE_META[id].label,
  subtitle: PLATFORM_SUBTITLES[id],
  engineId: id,
}));

const NAV_LINKS = [
  { href: "/#pricing", label: "Pricing" },
  { href: "/#faq", label: "FAQ" },
  { href: "/blog", label: "Blog" },
];

const MOBILE_ITEM = { hidden: { opacity: 0, y: -6 }, show: { opacity: 1, y: 0, transition: { duration: 0.3, ease: [0.16, 1, 0.3, 1] as const } } };

/** Mobile menu accordion row: the mega menus expand in place instead of jumping to anchors. */
function MobileSection({
  label,
  open,
  onToggle,
  onDark,
  children,
}: {
  label: string;
  open: boolean;
  onToggle: () => void;
  onDark: boolean;
  children: React.ReactNode;
}) {
  return (
    <motion.li variants={MOBILE_ITEM}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className={`flex h-12 w-full items-center justify-between rounded-2xl px-4 text-left text-[16px] font-medium transition-colors ${
          onDark ? "active:bg-white/10" : "active:bg-canvas"
        }`}
      >
        {label}
        <ChevronDown className={`h-4 w-4 transition-transform duration-300 ${open ? "rotate-180" : ""} ${onDark ? "text-white/40" : "text-text-faint"}`} />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.ul
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            className="overflow-hidden px-1"
          >
            {children}
          </motion.ul>
        )}
      </AnimatePresence>
    </motion.li>
  );
}

function MobileSubLink({ item, onDark, onNavigate, children }: { item: MegaMenuItem; onDark: boolean; onNavigate: () => void; children: React.ReactNode }) {
  return (
    <li>
      <Link
        href={item.href}
        onClick={onNavigate}
        className={`flex min-h-12 items-center gap-3 rounded-2xl px-3 py-2 transition-colors ${onDark ? "active:bg-white/10" : "active:bg-canvas"}`}
      >
        <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl border ${onDark ? "border-white/10 bg-white/5" : "border-line bg-canvas"}`}>
          {children}
        </span>
        <span className="min-w-0">
          <span className="block text-[14.5px] font-medium">{item.title}</span>
          <span className={`block truncate text-[12.5px] ${onDark ? "text-white/50" : "text-text-muted"}`}>{item.subtitle}</span>
        </span>
      </Link>
    </li>
  );
}

export function LandingHeader({
  isAuthenticated: knownAuthenticated,
  overDark = false,
}: {
  /** Pass it when the page already knows; otherwise the bar asks the browser's session itself. */
  isAuthenticated?: boolean;
  /** Set on pages whose hero is dark, so the bar starts as glass-on-ink. */
  overDark?: boolean;
}) {
  // Over a dark hero the bar is glass-on-ink; once you scroll into the light
  // page (or on light pages) it is paper, so it never fights what's behind it.
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const pathname = usePathname() ?? "";
  const [openSection, setOpenSection] = useState<"product" | "platforms" | null>(null);
  // Static marketing pages don't read the session on the server (that would stop them being static),
  // so the bar checks it in the browser: signed-in visitors see "Dashboard" on every page.
  const [sessionAuthenticated, setSessionAuthenticated] = useState(false);
  const isAuthenticated = knownAuthenticated ?? sessionAuthenticated;

  useEffect(() => {
    if (knownAuthenticated !== undefined) return;
    const supabase = createClient();
    let alive = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (alive) setSessionAuthenticated(Boolean(data.session));
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => setSessionAuthenticated(Boolean(session)));
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, [knownAuthenticated]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    // Lock the page behind the open menu; close it if the viewport grows past the mobile breakpoint.
    const root = document.documentElement;
    const prevOverflow = root.style.overflow;
    root.style.overflow = "hidden";
    const mq = window.matchMedia("(min-width: 768px)");
    const onMq = () => {
      if (mq.matches) setMenuOpen(false);
    };
    window.addEventListener("keydown", onKey);
    mq.addEventListener("change", onMq);
    return () => {
      root.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
      mq.removeEventListener("change", onMq);
    };
  }, [menuOpen]);

  const onDark = overDark && !scrolled;
  const link = onDark ? "text-white/65 hover:text-white" : "text-text-muted hover:text-text";
  const activeLink = onDark ? "text-white bg-white/10" : "text-text bg-canvas";
  // Shared padding/hover so dropdown triggers and plain links sit on the same rhythm.
  const navItem = (active = false) =>
    `rounded-full px-3.5 py-2 text-[14px] font-medium transition-colors ${active ? activeLink : link} ${onDark ? "hover:bg-white/10" : "hover:bg-canvas"}`;
  const isActive = (prefix: string) => pathname === prefix || pathname.startsWith(`${prefix}/`);

  return (
    <div className="fixed inset-x-0 top-3 z-50 px-3 md:top-4 md:px-6">
      {/* Floating pill. At the top of the page it is wide and airy; once the page scrolls
          under it, it tightens to a narrower, more solid bar so it reads over any section. */}
      <motion.header
        initial={{ y: -28, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
        className={`mx-auto flex items-center justify-between gap-3 rounded-full border py-1.5 pr-1.5 pl-2 backdrop-blur-xl backdrop-saturate-150 transition-[max-width,background-color,border-color,box-shadow] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] md:pl-2.5 ${
          scrolled ? "max-w-5xl" : "max-w-6xl"
        } ${
          onDark
            ? "border-white/10 bg-white/[0.06] shadow-[0_16px_44px_-22px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.12)]"
            : scrolled || menuOpen
              ? "border-line bg-paper/90 shadow-[0_18px_40px_-20px_rgba(20,22,28,0.35),0_1px_2px_rgba(20,22,28,0.04),inset_0_1px_0_rgba(255,255,255,0.9)]"
              : "border-line/70 bg-paper/70 shadow-[0_10px_30px_-20px_rgba(20,22,28,0.25),inset_0_1px_0_rgba(255,255,255,0.9)]"
        }`}
      >
        <Link href="/" aria-label="MentionIndex home" className="group flex shrink-0 items-center gap-2.5 rounded-full pr-2">
          <span
            className={`grid h-9 w-9 place-items-center rounded-full transition-transform duration-300 group-hover:scale-105 group-hover:-rotate-6 ${
              !onDark
                ? "bg-[#111111] text-white shadow-[0_6px_16px_-8px_rgba(17,17,17,0.8)]"
                : "bg-white text-ink shadow-[0_6px_16px_-8px_rgba(0,0,0,0.9)]"
            }`}
          >
            <LogoMark className="h-3.5 w-auto" />
          </span>
          <span
            className={`text-[15px] font-semibold tracking-[-0.01em] ${!onDark ? "text-text" : "text-white"}`}
          >
            <Wordmark className="text-[17px]" />
          </span>
        </Link>

        <nav aria-label="Main" className="hidden items-center gap-0.5 md:flex">
          <MegaMenu
            label="Product"
            items={PRODUCT_ITEMS}
            columns={2}
            width={560}
            triggerClassName={navItem(isActive("/product"))}
            footer={{ label: "See every feature in the product tour", href: "/#product" }}
          />
          <MegaMenu
            label="AI Platforms"
            items={PLATFORM_ITEMS}
            width={320}
            triggerClassName={navItem(isActive("/platforms"))}
            footer={{ label: "Track all five assistants", href: "/#pricing" }}
          />
          {NAV_LINKS.map((item) => {
            const active = !item.href.includes("#") && isActive(item.href);
            return (
              <Link key={item.label} href={item.href} aria-current={active ? "page" : undefined} className={navItem(active)}>
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-1">
          {isAuthenticated ? (
            <Link
              href="/dashboard"
              className={`group relative inline-flex h-10 items-center gap-1.5 overflow-hidden rounded-full px-5 text-[14px] font-semibold transition-transform active:scale-[0.97] ${
                !onDark
                  ? "bg-text text-paper shadow-[0_10px_24px_-12px_rgba(29,29,31,0.9)]"
                  : "bg-white text-ink shadow-[0_10px_24px_-12px_rgba(255,255,255,0.5)]"
              }`}
            >
              <span className="relative">Dashboard</span>
              <ArrowRight className="relative h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
            </Link>
          ) : (
            <>
              <Link href="/login" className={`hidden sm:inline-flex ${navItem()}`}>
                Log in
              </Link>
              <Link
                href="/signup"
                className={`group relative inline-flex h-10 items-center gap-1.5 overflow-hidden rounded-full px-5 text-[14px] font-semibold transition-transform active:scale-[0.97] ${
                  !onDark
                    ? "bg-text text-paper shadow-[0_10px_24px_-12px_rgba(29,29,31,0.9)]"
                    : "bg-white text-ink shadow-[0_10px_24px_-12px_rgba(255,255,255,0.5)]"
                }`}
              >
                {/* Sheen sweep on hover */}
                <span
                  aria-hidden
                  className="pointer-events-none absolute inset-0 -translate-x-full bg-[linear-gradient(110deg,transparent,rgba(255,255,255,0.35),transparent)] transition-transform duration-700 group-hover:translate-x-full"
                />
                <span className="relative">Start free trial</span>
                <ArrowRight className="relative h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </Link>
            </>
          )}

          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            aria-controls="landing-mobile-menu"
            className={`grid h-10 w-10 place-items-center rounded-full transition-colors md:hidden ${
              onDark ? "text-white/80 hover:bg-white/10 hover:text-white" : "text-text hover:bg-canvas"
            }`}
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={menuOpen ? "x" : "menu"}
                initial={{ rotate: -90, opacity: 0 }}
                animate={{ rotate: 0, opacity: 1 }}
                exit={{ rotate: 90, opacity: 0 }}
                transition={{ duration: 0.18 }}
                className="grid place-items-center"
              >
                {menuOpen ? <X className="h-[18px] w-[18px]" /> : <Menu className="h-[18px] w-[18px]" />}
              </motion.span>
            </AnimatePresence>
          </button>
        </div>
      </motion.header>

      <AnimatePresence>
        {menuOpen && (
          <>
            {/* Scrim: dims the page, tap to close */}
            <motion.button
              type="button"
              aria-label="Close menu"
              tabIndex={-1}
              onClick={() => setMenuOpen(false)}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25 }}
              className="fixed inset-0 -z-10 bg-black/25 md:hidden"
            />
            <motion.nav
              id="landing-mobile-menu"
              aria-label="Main"
              data-lenis-prevent
              initial={{ opacity: 0, y: -12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.98, transition: { duration: 0.18 } }}
              transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
              className={`mx-auto mt-2 flex max-h-[calc(100dvh-5.5rem)] max-w-6xl origin-top flex-col overflow-hidden rounded-[28px] border md:hidden ${
                onDark
                  ? "border-white/10 bg-[#141414] text-white shadow-[0_24px_60px_-24px_rgba(0,0,0,0.8)]"
                  : "border-line bg-paper text-text shadow-[0_24px_60px_-24px_rgba(20,22,28,0.45)]"
              }`}
            >
              <motion.ul
                initial="hidden"
                animate="show"
                variants={{ show: { transition: { staggerChildren: 0.04, delayChildren: 0.05 } } }}
                className="flex-1 overflow-y-auto overscroll-contain p-2"
              >
                <MobileSection
                  label="Product"
                  open={openSection === "product"}
                  onToggle={() => setOpenSection((v) => (v === "product" ? null : "product"))}
                  onDark={onDark}
                >
                  {PRODUCT_ITEMS.map((item) => {
                    const Icon = item.icon;
                    return (
                      <MobileSubLink key={item.href} item={item} onDark={onDark} onNavigate={() => setMenuOpen(false)}>
                        {Icon && <Icon className="h-4 w-4" />}
                      </MobileSubLink>
                    );
                  })}
                </MobileSection>
                <MobileSection
                  label="AI Platforms"
                  open={openSection === "platforms"}
                  onToggle={() => setOpenSection((v) => (v === "platforms" ? null : "platforms"))}
                  onDark={onDark}
                >
                  {PLATFORM_ITEMS.map((item) => (
                    <MobileSubLink key={item.href} item={item} onDark={onDark} onNavigate={() => setMenuOpen(false)}>
                      {item.engineId && <EngineLogo id={item.engineId} variant="brand" className="h-4 w-4" />}
                    </MobileSubLink>
                  ))}
                </MobileSection>
                {NAV_LINKS.map((item) => (
                  <motion.li key={item.label} variants={MOBILE_ITEM}>
                    <Link
                      href={item.href}
                      onClick={() => setMenuOpen(false)}
                      className={`flex h-12 items-center justify-between rounded-2xl px-4 text-[16px] font-medium transition-colors ${
                        onDark ? "active:bg-white/10" : "active:bg-canvas"
                      }`}
                    >
                      {item.label}
                      <ChevronRight className={`h-4 w-4 ${onDark ? "text-white/40" : "text-text-faint"}`} />
                    </Link>
                  </motion.li>
                ))}
              </motion.ul>

              <div className={`border-t p-3 ${onDark ? "border-white/10" : "border-line"}`}>
                <div className="flex gap-2">
                  {!isAuthenticated && (
                    <Link
                      href="/login"
                      onClick={() => setMenuOpen(false)}
                      className={`inline-flex h-12 flex-1 items-center justify-center rounded-full border text-[15px] font-semibold ${
                        onDark ? "border-white/15 text-white" : "border-line text-text"
                      }`}
                    >
                      Log in
                    </Link>
                  )}
                  <Link
                    href={isAuthenticated ? "/dashboard" : "/signup"}
                    onClick={() => setMenuOpen(false)}
                    className={`inline-flex h-12 flex-1 items-center justify-center gap-1.5 rounded-full text-[15px] font-semibold active:scale-[0.98] ${
                      !onDark ? "bg-text text-paper" : "bg-white text-ink"
                    }`}
                  >
                    {isAuthenticated ? "Dashboard" : "Start free trial"}
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
                {!isAuthenticated && (
                  <p className={`mt-2.5 text-center text-[12px] ${onDark ? "text-white/45" : "text-text-faint"}`}>7-day free trial, no card needed</p>
                )}
              </div>
            </motion.nav>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}

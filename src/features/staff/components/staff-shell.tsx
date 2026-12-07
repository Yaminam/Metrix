"use client";


import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X, PanelLeftClose, PanelLeftOpen, ArrowUpRight, LayoutDashboard, LogOut } from "lucide-react";
import { adminSignOut } from "@/app/(staff)/staff-login/actions";
import { STAFF_NAV } from "./staff-nav";
import { StaffSearch } from "./staff-search";
import { Avatar } from "./ui";
import { AppIcon } from "@/components/brand/logo";

/** Swap the canonical "/staff" prefix in nav data for the real admin prefix (passed from the server). */
const withBase = (adminBase: string, href: string) => `${adminBase}${href.slice("/staff".length)}`;

function NavList({ pathname, onNavigate, compact, adminBase }: { pathname: string; onNavigate?: () => void; compact?: boolean; adminBase: string }) {
  function isActive(href: string) {
    if (href === adminBase) return pathname === adminBase;
    return pathname === href || pathname.startsWith(`${href}/`);
  }
  return (
    <nav className="staff-scroll flex-1 space-y-6 overflow-y-auto px-3 py-5" aria-label="Staff navigation">
      {STAFF_NAV.map((section, i) => (
        <div key={section.title ?? `s${i}`}>
          {section.title && !compact && (
            <p className="px-2.5 pb-2 text-[10.5px] font-semibold tracking-[0.14em] text-text-muted uppercase">{section.title}</p>
          )}
          <div className="space-y-0.5">
            {section.items.map((rawItem) => {
              const item = { ...rawItem, href: withBase(adminBase, rawItem.href) };
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onNavigate}
                  title={compact ? item.title : undefined}
                  aria-current={active ? "page" : undefined}
                  className={`relative flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13.5px] transition-colors ${
                    compact ? "justify-center" : ""
                  } ${active ? "bg-paper shadow-sm font-medium text-text" : "text-text-muted hover:bg-paper/60 hover:text-text"}`}
                >
                  {active && !compact && <span aria-hidden className="absolute top-1/2 left-0 h-4 w-[3px] -translate-y-1/2 rounded-r-full bg-brand" />}
                  <item.icon className={`h-4 w-4 shrink-0 ${active ? "text-text" : "text-text-muted"}`} />
                  {!compact && <span className="truncate">{item.title}</span>}
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );
}

function Brand({ compact, adminBase }: { compact?: boolean; adminBase: string }) {
  return (
    <Link href={adminBase} className={`flex items-center gap-2.5 border-b border-line/70 px-4 py-4 ${compact ? "justify-center" : ""}`}>
      <AppIcon className="size-8" />
      {!compact && (
        <span className="leading-tight">
          <span className="block font-display text-[17px] font-extrabold lowercase leading-none tracking-[-0.05em] text-text">Metrix</span>
          <span className="block text-[10.5px] font-medium tracking-[0.14em] text-text-muted uppercase">Admin</span>
        </span>
      )}
    </Link>
  );
}

function SidebarActions({ compact, onNavigate }: { compact?: boolean; onNavigate?: () => void }) {
  const base = `flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13.5px] text-text-muted transition-colors hover:bg-paper/80 hover:text-text ${compact ? "justify-center" : ""}`;
  return (
    <div className="space-y-0.5 border-t border-line/70 px-3 py-3">
      <Link href="/dashboard" onClick={onNavigate} title={compact ? "Go to dashboard (main app)" : undefined} className={base}>
        <LayoutDashboard className="h-4 w-4 shrink-0" />
        {!compact && <span className="flex-1 truncate">Go to dashboard</span>}
        {!compact && <ArrowUpRight className="h-3.5 w-3.5 text-text-muted" />}
      </Link>
      <form action={adminSignOut}>
        <button type="submit" title={compact ? "Log out" : undefined} className={base}>
          <LogOut className="h-4 w-4 shrink-0" />
          {!compact && <span className="truncate">Log out</span>}
        </button>
      </form>
    </div>
  );
}

function UserChip({ email, role, compact }: { email: string; role: string; compact?: boolean }) {
  return (
    <div className={`flex min-w-0 items-center gap-2.5 ${compact ? "justify-center" : ""}`}>
      <Avatar name={email} size={30} />
      {!compact && (
        <div className="min-w-0 leading-tight">
          <p className="truncate text-[12.5px] font-medium text-text">{email}</p>
          <p className="text-[11px] text-text-muted capitalize">{role}</p>
        </div>
      )}
    </div>
  );
}

export function StaffShell({ staffEmail, role, adminBase, children }: { staffEmail: string; role: string; adminBase: string; children: React.ReactNode }) {
  const pathname = usePathname() ?? "";
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    // Deferred so the read isn't a synchronous setState in the effect body;
    // localStorage can't be read during SSR without a hydration mismatch.
    const t = setTimeout(() => {
      try {
        setCollapsed(localStorage.getItem("staff-sidebar-collapsed") === "1");
      } catch {
        /* storage unavailable - default expanded */
      }
    }, 0);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setDrawerOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawerOpen]);

  function toggleCollapsed() {
    setCollapsed((c) => {
      try {
        localStorage.setItem("staff-sidebar-collapsed", c ? "0" : "1");
      } catch {
        /* ignore */
      }
      return !c;
    });
  }

  return (
    <div className="workspace-ui app-atmosphere flex min-h-screen">
      <aside className={`sticky top-3 m-3 hidden h-[calc(100svh-24px)] shrink-0 overflow-hidden rounded-[24px] border border-line bg-paper shadow-[0_8px_28px_rgb(24_36_59/0.07)] transition-[width] md:flex md:flex-col ${collapsed ? "w-[68px]" : "w-64"}`}>
        <Brand compact={collapsed} adminBase={adminBase} />
        <NavList pathname={pathname} compact={collapsed} adminBase={adminBase} />
        <SidebarActions compact={collapsed} />
        <div className={`flex items-center border-t border-line/70 px-3 py-3 ${collapsed ? "flex-col gap-2" : "justify-between gap-2"}`}>
          <UserChip email={staffEmail} role={role} compact={collapsed} />
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-text-muted hover:bg-paper/80 hover:text-text"
          >
            {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          </button>
        </div>
      </aside>

      {drawerOpen && (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="Staff navigation">
          <div className="absolute inset-0 bg-black/30" onClick={() => setDrawerOpen(false)} />
          <aside className="absolute inset-y-3 left-3 flex w-64 max-w-[85vw] flex-col overflow-hidden rounded-[24px] border border-line bg-paper shadow-xl">
            <div className="flex items-center justify-between pr-2">
              <div className="flex-1">
                <Brand adminBase={adminBase} />
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close navigation"
                className="grid h-8 w-8 place-items-center rounded-md text-text-muted hover:bg-paper/80"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <NavList pathname={pathname} onNavigate={() => setDrawerOpen(false)} adminBase={adminBase} />
            <SidebarActions onNavigate={() => setDrawerOpen(false)} />
            <div className="border-t border-line/70 px-4 py-3">
              <UserChip email={staffEmail} role={role} />
            </div>
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 bg-canvas/20 px-4 py-5 backdrop-blur-xl sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation"
              className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-line text-text-muted hover:bg-canvas md:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <StaffSearch />
          </div>
          <div className="flex shrink-0 items-center gap-3">
            <span className="hidden items-center gap-1.5 rounded-full border border-line bg-canvas px-2.5 py-1 text-[11px] font-medium text-text-muted sm:inline-flex">
              <span className={`h-1.5 w-1.5 rounded-full ${process.env.NODE_ENV === "production" ? "bg-chart-positive" : "bg-amber"}`} />
              {process.env.NODE_ENV === "production" ? "Production" : "Development"}
            </span>
            <Link href="/dashboard" className="inline-flex h-8 items-center gap-1 rounded-lg border border-line px-3 text-[12.5px] font-medium text-text transition-colors hover:bg-canvas">
              Open app
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">{children}</main>
      </div>
    </div>
  );
}

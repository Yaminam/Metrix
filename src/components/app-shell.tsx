import Link from "next/link";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { ChevronRight, ChevronsUpDown, CircleHelp, CreditCard, LogOut, Settings, Sparkles } from "lucide-react";
import { CommandPalette } from "@/components/command-palette";
import { HeaderActions } from "@/components/header-actions";
import { SignOutItem } from "@/components/sign-out-item";
import { createClient } from "@/lib/supabase/server";
import { getOrgProjects } from "@/lib/project-context";
import { ThemeToggle } from "@/components/theme-toggle";
import { WorkspaceSwitcher } from "@/components/workspace-switcher";
import { SidebarBrandSwitcher } from "@/components/sidebar-workspace";
import {
  SidebarProvider,
  Sidebar,
  SidebarHeader,
  SidebarContent,
  SidebarFooter,
  SidebarTrigger,
  SidebarInset,
} from "@/components/ui/sidebar";
import { AppSidebarNav } from "@/components/app-sidebar-nav";
import { EntityAvatar } from "@/components/ui/entity-avatar";
import { AppIcon, Wordmark } from "@/components/brand/logo";
import { hostOf } from "@/lib/host";
import { SubscriptionBanner } from "@/components/subscription-banner";
import { CreditsMeter } from "@/components/dashboard/credits-meter";

type Crumb = { label: string; href?: string };
type Workspace = { id: string; name: string; plan: string };
export type NavKey =
  | "overview"
  | "strengths"
  | "brand-index"
  | "visibility"
  | "share-of-voice"
  | "citations"
  | "ranking"
  | "sources"
  | "chats"
  | "runs"
  | "opportunities"
  | "actions"
  | "recommendations"
  | "improvements"
  | "query-fan-out"
  | "entity-clarity"
  | "reports"
  | "brand"
  | "competitors"
  | "prompts"
  | "llms"
  | "readiness"
  | "ai-crawlers"
  | "billing";

function deriveName(email: string) {
  const local = email.split("@")[0] ?? "";
  const cleaned = local.replace(/[._-]+/g, " ").trim();
  const words = cleaned.split(" ").filter(Boolean);
  const name = words.map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");
  const initials =
    words
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase())
      .join("") || "?";
  return { name: name || email, initials };
}

// Server-rendered per request, so reading the clock here is safe.
function daysUntil(iso: string | null | undefined) {
  if (!iso) return null;
  return Math.max(0, Math.ceil((new Date(iso).getTime() - new Date().getTime()) / 86_400_000));
}

export async function AppShell({
  workspace,
  workspaces,
  activeBrandId,
  breadcrumbs,
  userEmail,
  headerRight,
  children,
}: {
  workspace?: { id: string; name: string; plan: string } | null;
  workspaces?: Workspace[];
  activeBrandId?: string;
  /** Kept for callers; the tree nav now derives the active item from the URL. */
  activeNav?: NavKey;
  breadcrumbs: Crumb[];
  userEmail: string;
  headerRight?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { name, initials } = deriveName(userEmail);
  const projectBase = workspace && activeBrandId ? `/orgs/${workspace.id}/projects/${activeBrandId}` : null;

  const supabase = workspace ? await createClient() : null;
  const [brandList, orgRow, brandDomains] =
    supabase && workspace
      ? await Promise.all([
          getOrgProjects(supabase, workspace.id),
          workspace.plan === "trial"
            ? supabase.from("orgs").select("trial_ends_at").eq("id", workspace.id).maybeSingle().then((r) => r.data)
            : Promise.resolve(null),
          supabase
            .from("projects")
            .select("id, domain")
            .eq("org_id", workspace.id)
            .then((r) => (r.data ?? []) as { id: string; domain: string | null }[]),
        ])
      : [[], null, [] as { id: string; domain: string | null }[]];

  const domainById = new Map(brandDomains.map((d) => [d.id, hostOf(d.domain)]));
  const brands = brandList.map((b) => ({ ...b, domain: domainById.get(b.id) ?? null }));

  const currentBrandName =
    activeBrandId && (brands.find((b) => b.id === activeBrandId)?.brand_name ?? breadcrumbs[0]?.label);
  const showBrandSwitcher = Boolean(workspace && activeBrandId && currentBrandName);
  const restBreadcrumbs = showBrandSwitcher ? breadcrumbs.slice(1) : breadcrumbs;
  const pageTitle = restBreadcrumbs.length ? restBreadcrumbs[restBreadcrumbs.length - 1].label : showBrandSwitcher ? "Overview" : breadcrumbs[0]?.label;
  const trialDaysLeft = daysUntil(orgRow?.trial_ends_at);

  return (
    <SidebarProvider className="workspace-ui app-atmosphere" style={{ "--sidebar-width": "18.5rem", "--sidebar-width-icon": "3.5rem" } as React.CSSProperties}>
      <Sidebar variant="floating" collapsible="icon">
        <SidebarHeader className="workspace-sidebar-header gap-4 px-4 pt-5 pb-4 group-data-[collapsible=icon]:px-2">
          <div className="flex items-center gap-1">
            <Link href="/dashboard" className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg px-1 group-data-[collapsible=icon]:px-0">
              <AppIcon className="size-8" />
              <span className="min-w-0 group-data-[collapsible=icon]:hidden"><Wordmark className="block truncate text-[16px] text-text" /><span className="mt-0.5 flex items-center gap-2 text-[10px] text-text-faint">Brand intelligence{workspace && <span className="rounded border border-brand/15 bg-brand-wash px-1.5 text-[8px] font-semibold uppercase text-brand">{workspace.plan}</span>}</span></span>
            </Link>
          </div>

          {workspace && activeBrandId && currentBrandName && <SidebarBrandSwitcher orgId={workspace.id} brands={brands} currentBrandId={activeBrandId} currentBrandName={currentBrandName} />}
        </SidebarHeader>

        <SidebarContent className="px-3 pt-1 pb-3 group-data-[collapsible=icon]:px-2">
          <AppSidebarNav orgId={workspace?.id ?? null} projectBase={projectBase} plan={workspace?.plan ?? null} />
        </SidebarContent>

        <SidebarFooter className="mx-3 gap-2 border-t border-line/70 px-0 pt-3 pb-3 group-data-[collapsible=icon]:mx-2">
          {workspace && <CreditsMeter orgId={workspace.id} />}
          {workspace && trialDaysLeft !== null && (
            <Link
              href={`/orgs/${workspace.id}/billing`}
              className="group/trial flex h-9 items-center gap-2 rounded-xl border border-brand/20 bg-brand-wash pr-2 pl-3 text-text transition-colors hover:border-brand/40 group-data-[collapsible=icon]:hidden"
            >
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-brand" />
              <span className="min-w-0 flex-1 truncate text-[12px]">
                <span className="font-semibold">Trial</span>
                <span className={trialDaysLeft <= 3 ? "text-amber" : "text-text-muted"}>
                  {" "}
                  · {trialDaysLeft} day{trialDaysLeft === 1 ? "" : "s"} left
                </span>
              </span>
              <span className="rounded-full bg-paper/80 px-2 py-0.5 text-[10px] font-semibold">Upgrade</span>
            </Link>
          )}

          <DropdownMenu.Root modal={false}>
            <DropdownMenu.Trigger asChild>
              <button
                type="button"
                aria-label="Open account menu"
                className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl border border-line/70 bg-canvas/50 p-2 text-left transition-colors outline-none hover:border-brand/25 hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-brand/30 data-[state=open]:bg-sidebar-accent group-data-[collapsible=icon]:border-0 group-data-[collapsible=icon]:bg-transparent group-data-[collapsible=icon]:p-0"
              >
                <EntityAvatar name={userEmail} text={initials} size="sm" shape="circle" />
                <span className="min-w-0 flex-1 group-data-[collapsible=icon]:hidden">
                  <span className="block truncate text-[12px] font-semibold text-text">{name}</span>
                  <span className="block truncate text-[11px] text-text-muted">{userEmail}</span>
                </span>
                <ChevronsUpDown className="h-4 w-4 shrink-0 text-text-faint group-data-[collapsible=icon]:hidden" />
              </button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content
                side="top"
                align="start"
                sideOffset={8}
                className="dropdown-content z-[60] w-60 rounded-xl border border-line bg-paper p-1.5 shadow-lg"
              >
                <div className="flex items-center gap-2.5 px-2 py-2">
                  <EntityAvatar name={userEmail} text={initials} size="sm" shape="circle" />
                  <span className="min-w-0">
                    <span className="block truncate text-[13px] font-semibold text-text">{name}</span>
                    <span className="block truncate text-[11px] text-text-muted">{userEmail}</span>
                  </span>
                </div>
                <DropdownMenu.Separator className="my-1 h-px bg-line" />
                {workspace && (
                  <>
                    <DropdownMenu.Item
                      asChild
                      className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-sm text-text outline-none data-[highlighted]:bg-canvas"
                    >
                      <Link href={`/orgs/${workspace.id}/settings`}>
                        <Settings className="h-4 w-4 text-text-muted" />
                        Workspace settings
                      </Link>
                    </DropdownMenu.Item>
                    <DropdownMenu.Item
                      asChild
                      className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-sm text-text outline-none data-[highlighted]:bg-canvas"
                    >
                      <Link href={`/orgs/${workspace.id}/billing`}>
                        <CreditCard className="h-4 w-4 text-text-muted" />
                        Billing
                      </Link>
                    </DropdownMenu.Item>
                    <DropdownMenu.Separator className="my-1 h-px bg-line" />
                  </>
                )}
                <div className="relative">
                  <LogOut className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-text-muted" />
                  <SignOutItem className="w-full cursor-pointer rounded-lg py-2 pr-2.5 pl-8 text-left text-sm text-text outline-none data-[highlighted]:bg-canvas" />
                </div>
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        </SidebarFooter>
      </Sidebar>

      {/* min-w-0: without it this flex item can't shrink below a wide child
          (e.g. the prompts table), which pushes the whole page past the viewport. */}
      <SidebarInset className="min-w-0">
        {/* A floating bar that matches the floating sidebar card: same 12px gap, radius, border and shadow.
            The fade behind it keeps scrolled content from showing a hard edge above the bar. */}
        <header className="sticky top-0 z-30 bg-linear-to-b from-canvas via-canvas/85 to-transparent px-3 pt-3 pb-2 md:pl-0">
          <div className="flex h-14 items-center justify-between gap-2 rounded-[20px] border border-line bg-paper/85 px-2.5 shadow-[var(--surface-shadow)] backdrop-blur-xl sm:gap-4 md:px-3">
          <div className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden text-sm">
            <SidebarTrigger title="Toggle sidebar" className="h-9 w-9 shrink-0 rounded-xl text-text-muted hover:bg-canvas hover:text-text" />
            <span aria-hidden className="h-5 w-px shrink-0 bg-line" />
            {workspace && <WorkspaceSwitcher current={workspace} workspaces={workspaces ?? [workspace]} />}
            {pageTitle && (
              <>
                <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-text-faint/60" />
                <span className="truncate text-[14px] font-semibold tracking-tight text-text">{pageTitle}</span>
              </>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <span className="hidden sm:contents">{headerRight}</span>
            <CommandPalette
              orgId={workspace?.id ?? null}
              projectBase={projectBase}
              currentBrandId={activeBrandId ?? null}
              brands={brands}
              workspaces={workspaces ?? (workspace ? [workspace] : [])}
            />
            <div className="flex items-center gap-0.5 rounded-xl bg-canvas/70 p-0.5">
              <HeaderActions orgId={workspace?.id ?? null} projectBase={projectBase} />
              <span aria-hidden className="mx-0.5 h-4 w-px bg-line" />
              <ThemeToggle variant="light" />
            </div>
          </div>
          </div>
        </header>

        <div className="app-content min-w-0 flex-1 px-4 pt-3 pb-10 sm:px-6 sm:pt-4 md:px-8">
          {workspace && <SubscriptionBanner orgId={workspace.id} />}
          {children}
        </div>
        <footer className="mx-4 flex flex-wrap items-center justify-between gap-2 border-t border-line/70 px-1 py-5 text-[11px] text-text-muted sm:mx-6 md:mx-8">
          <span>MentionIndex · A clearer view of your brand.</span>
          <div className="flex items-center gap-4"><Link href="/privacy" className="hover:text-text">Privacy</Link><Link href="/contact" className="inline-flex items-center gap-1.5 hover:text-text"><CircleHelp className="h-3 w-3" />Help & support</Link></div>
        </footer>
      </SidebarInset>
    </SidebarProvider>
  );
}

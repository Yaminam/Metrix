import Link from "next/link";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { ChevronRight, ChevronsUpDown, CircleHelp, CreditCard, LogOut, Settings, Sparkles } from "lucide-react";
import { CommandPalette } from "@/features/workspace/components/shell/command-palette";
import { HeaderActions } from "@/features/workspace/components/shell/header-actions";
import { SignOutItem } from "@/features/workspace/components/shell/sign-out-item";
import { createClient } from "@/server/supabase/server";
import { getOrgProjects } from "@/server/workspace/project-context";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { WorkspaceSwitcher } from "@/features/workspace/components/shell/workspace-switcher";
import { SidebarBrandSwitcher } from "@/features/workspace/components/shell/sidebar-workspace";
import {
  SidebarProvider,
  Sidebar,
  SidebarHeader,
  SidebarContent,
  SidebarFooter,
  SidebarTrigger,
  SidebarInset,
} from "@/components/ui/sidebar";
import { AppSidebarNav } from "@/features/workspace/components/shell/app-sidebar-nav";
import { EntityAvatar } from "@/components/ui/entity-avatar";
import { AppIcon, LogoMark, Wordmark } from "@/components/brand/logo";
import { hostOf } from "@/lib/host";
import { SubscriptionBanner } from "@/features/workspace/components/shell/subscription-banner";
import { CreditsMeter } from "@/features/workspace/components/shell/credits-meter";

type Crumb = { label: string; href?: string };
type Workspace = { id: string; name: string; plan: string };
type ShellBrand = { id: string; brand_name: string; domain?: string | null };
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

  return (
    <AppShellFrame
      workspace={workspace}
      workspaces={workspaces}
      activeBrandId={activeBrandId}
      brands={brands}
      breadcrumbs={breadcrumbs}
      userEmail={userEmail}
      headerRight={headerRight}
      trialDaysLeft={daysUntil(orgRow?.trial_ends_at)}
      credits={workspace ? <CreditsMeter orgId={workspace.id} /> : null}
      banner={workspace ? <SubscriptionBanner orgId={workspace.id} /> : null}
    >
      {children}
    </AppShellFrame>
  );
}

const menuItemClass = "flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-sm text-text outline-none data-[highlighted]:bg-canvas";

/**
 * The signed-in frame: an Ink sidebar, a floating top bar and the content column. Purely presentational:
 * AppShell loads the data, and the dev previews render it with sample data.
 */
export function AppShellFrame({
  workspace,
  workspaces,
  activeBrandId,
  brands,
  breadcrumbs,
  userEmail,
  headerRight,
  trialDaysLeft,
  credits,
  banner,
  currentPath,
  children,
}: {
  workspace?: Workspace | null;
  workspaces?: Workspace[];
  activeBrandId?: string;
  brands: ShellBrand[];
  breadcrumbs: Crumb[];
  userEmail: string;
  headerRight?: React.ReactNode;
  trialDaysLeft: number | null;
  credits?: React.ReactNode;
  banner?: React.ReactNode;
  /** Only for design previews: the path the sidebar should treat as current. */
  currentPath?: string;
  children: React.ReactNode;
}) {
  const { name, initials } = deriveName(userEmail);
  const projectBase = workspace && activeBrandId ? `/orgs/${workspace.id}/projects/${activeBrandId}` : null;
  const currentBrandName =
    activeBrandId && (brands.find((b) => b.id === activeBrandId)?.brand_name ?? breadcrumbs[0]?.label);
  const showBrandSwitcher = Boolean(workspace && activeBrandId && currentBrandName);
  const restBreadcrumbs = showBrandSwitcher ? breadcrumbs.slice(1) : breadcrumbs;
  const pageTitle = restBreadcrumbs.length ? restBreadcrumbs[restBreadcrumbs.length - 1].label : showBrandSwitcher ? "Overview" : breadcrumbs[0]?.label;

  return (
    <SidebarProvider className="workspace-ui app-atmosphere" style={{ "--sidebar-width": "17.5rem", "--sidebar-width-icon": "3.5rem" } as React.CSSProperties}>
      {/* The sidebar is an Ink panel in both themes: `dark` scopes the dark tokens to it. */}
      <Sidebar variant="floating" collapsible="icon" className="dark">
        <SidebarHeader className="workspace-sidebar-header gap-4 px-4 pt-5 pb-3 group-data-[collapsible=icon]:px-2">
          <Link
            href="/dashboard"
            aria-label="Metrix home"
            className="flex min-w-0 items-center gap-2.5 rounded-xl px-1 outline-none focus-visible:ring-2 focus-visible:ring-signal/50 group-data-[collapsible=icon]:px-0"
          >
            <AppIcon className="size-8 rounded-[9px]" />
            <span className="min-w-0 group-data-[collapsible=icon]:hidden">
              <Wordmark className="block truncate text-[21px] text-white" />
              <span className="mt-1 flex items-center gap-2 text-[9.5px] font-semibold tracking-[0.16em] text-white/45 uppercase">
                AI visibility
                {workspace && <span className="rounded-full bg-signal/15 px-1.5 py-px text-[8.5px] tracking-[0.12em] text-signal-strong">{workspace.plan}</span>}
              </span>
            </span>
          </Link>

          {workspace && activeBrandId && currentBrandName && <SidebarBrandSwitcher orgId={workspace.id} brands={brands} currentBrandId={activeBrandId} currentBrandName={currentBrandName} />}
        </SidebarHeader>

        <SidebarContent className="px-3 pt-1 pb-3 group-data-[collapsible=icon]:px-2">
          <AppSidebarNav orgId={workspace?.id ?? null} projectBase={projectBase} plan={workspace?.plan ?? null} currentPath={currentPath} />
        </SidebarContent>

        <SidebarFooter className="relative mx-3 gap-2 border-t border-white/[0.07] px-0 pt-3 pb-3 group-data-[collapsible=icon]:mx-2">
          {credits}
          {workspace && trialDaysLeft !== null && (
            <Link
              href={`/orgs/${workspace.id}/billing`}
              className="group/trial flex h-9 items-center gap-2 rounded-xl border border-signal/25 bg-signal/10 pr-1.5 pl-3 text-text transition-colors hover:border-signal/50 group-data-[collapsible=icon]:hidden"
            >
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-signal" />
              <span className="min-w-0 flex-1 truncate text-[12px]">
                <span className="font-semibold">Trial</span>
                <span className={trialDaysLeft <= 3 ? "text-amber" : "text-text-muted"}>
                  {" "}
                  · {trialDaysLeft} day{trialDaysLeft === 1 ? "" : "s"} left
                </span>
              </span>
              <span className="rounded-full bg-signal px-2 py-0.5 text-[10px] font-semibold text-white">Upgrade</span>
            </Link>
          )}

          <DropdownMenu.Root modal={false}>
            <DropdownMenu.Trigger asChild>
              <button
                type="button"
                aria-label="Open account menu"
                className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl border border-white/[0.07] bg-white/[0.03] p-2 text-left transition-colors outline-none hover:border-white/15 hover:bg-white/[0.06] focus-visible:ring-2 focus-visible:ring-signal/50 data-[state=open]:bg-white/[0.06] group-data-[collapsible=icon]:border-0 group-data-[collapsible=icon]:bg-transparent group-data-[collapsible=icon]:p-0"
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
                className="dropdown-content z-[60] w-60 rounded-2xl border border-line bg-paper p-1.5 shadow-[0_24px_48px_-20px_rgba(23,26,31,0.35)]"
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
                    <DropdownMenu.Item asChild className={menuItemClass}>
                      <Link href={`/orgs/${workspace.id}/settings`}>
                        <Settings className="h-4 w-4 text-text-muted" />
                        Workspace settings
                      </Link>
                    </DropdownMenu.Item>
                    <DropdownMenu.Item asChild className={menuItemClass}>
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
        {/* A floating bar beside the floating sidebar: same gap, radius and shadow. The fade behind it keeps
            scrolled content from showing a hard edge above the bar. */}
        <header className="sticky top-0 z-30 bg-linear-to-b from-canvas via-canvas/85 to-transparent px-3 pt-3 pb-2 md:pl-1">
          <div className="flex h-14 items-center justify-between gap-2 rounded-[18px] border border-line bg-paper/85 px-2.5 shadow-[var(--surface-shadow)] backdrop-blur-xl sm:gap-4 md:px-3">
            <div className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden text-sm">
              <SidebarTrigger title="Toggle sidebar" className="h-9 w-9 shrink-0 rounded-xl text-text-muted hover:bg-canvas hover:text-text" />
              <span aria-hidden className="h-5 w-px shrink-0 bg-line" />
              {workspace && <WorkspaceSwitcher current={workspace} workspaces={workspaces ?? [workspace]} />}
              {pageTitle && (
                <>
                  <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-text-faint/60" />
                  <span className="truncate font-display text-[15px] font-bold tracking-[-0.02em] text-text">{pageTitle}</span>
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
              <div className="flex items-center gap-0.5 rounded-xl border border-line/70 bg-canvas/70 p-0.5">
                <HeaderActions orgId={workspace?.id ?? null} projectBase={projectBase} />
                <span aria-hidden className="mx-0.5 h-4 w-px bg-line" />
                <ThemeToggle variant="light" />
              </div>
            </div>
          </div>
        </header>

        <div className="app-content min-w-0 flex-1 px-4 pt-3 pb-10 sm:px-6 sm:pt-4 md:px-8">
          {banner}
          {children}
        </div>
        <footer className="mx-4 flex flex-wrap items-center justify-between gap-2 border-t border-line/70 px-1 py-5 text-[11px] text-text-muted sm:mx-6 md:mx-8">
          <span className="inline-flex items-center gap-2">
            <LogoMark className="h-2.5 w-auto text-signal" />
            <span>
              <span className="font-display font-extrabold tracking-[-0.04em] text-text">metrix</span> · See how AI sees your brand.
            </span>
          </span>
          <div className="flex items-center gap-4">
            <Link href="/privacy" className="hover:text-text">
              Privacy
            </Link>
            <Link href="/contact" className="inline-flex items-center gap-1.5 hover:text-text">
              <CircleHelp className="h-3 w-3" />
              Help & support
            </Link>
          </div>
        </footer>
      </SidebarInset>
    </SidebarProvider>
  );
}

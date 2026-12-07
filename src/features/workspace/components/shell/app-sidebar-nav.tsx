"use client";

import { Award, Bot, Trophy, Building2, CreditCard, SlidersHorizontal, Eye, FileText, Fingerprint, GitBranch, Globe, History, LayoutGrid, Lightbulb, ListChecks, ListOrdered, ListTodo, MessageSquare, MessagesSquare, PieChart, Quote, ScanSearch, TrendingUp, Users } from "lucide-react";
import { SidebarLight, type NavItem } from "@/components/ui/sidebar-light";
import { useSidebar } from "@/components/ui/sidebar";
import { strengthsAllowed } from "@/lib/metrics/strengths";
import { indexAccess } from "@/lib/brand-index/access";

// Icons stay on the client; only workspace and route strings cross the server boundary.
export function buildNav(orgId: string, projectBase: string | null, plan?: string | null): NavItem[] {
  const workspace: NavItem = {
    title: "Manage",
    href: "#",
    items: [
      { title: "Settings & team", href: `/orgs/${orgId}/settings`, icon: Building2 },
      { title: "Plans & billing", href: `/orgs/${orgId}/billing`, icon: CreditCard },
    ],
  };
  if (!projectBase) return [workspace];
  return [
    { title: "Overview", href: projectBase, icon: LayoutGrid, exact: true },
    { title: "What you do better", href: `${projectBase}/strengths`, icon: Award, locked: !strengthsAllowed(plan) },
    { title: "Brand Index", href: `${projectBase}/brand-index`, icon: Trophy, locked: indexAccess(plan) === "locked" },
    {
      title: "Performance", href: "#", icon: PieChart, collapsible: true, defaultOpen: true, items: [
        { title: "Visibility", href: `${projectBase}/visibility`, icon: Eye },
        { title: "Share of voice", href: `${projectBase}/share-of-voice`, icon: PieChart },
        { title: "Ranking", href: `${projectBase}/ranking`, icon: ListOrdered },
        { title: "Engines", href: `${projectBase}/engines`, icon: Bot },
      ],
    },
    {
      title: "Research", href: "#", icon: ScanSearch, collapsible: true, items: [
        { title: "Prompts", href: `${projectBase}/prompts`, icon: MessageSquare },
        { title: "Competitors", href: `${projectBase}/competitors`, icon: Users },
        { title: "Sources", href: `${projectBase}/sources`, icon: Globe },
        { title: "Citations", href: `${projectBase}/citations`, icon: Quote },
      ],
    },
    {
      title: "Growth", href: "#", icon: TrendingUp, collapsible: true, items: [
        { title: "Actions", href: `${projectBase}/actions`, icon: ListChecks },
        { title: "Recommendations", href: `${projectBase}/recommendations`, icon: TrendingUp },
        { title: "Improvements", href: `${projectBase}/improvements`, icon: ListTodo },
        { title: "AI readiness", href: `${projectBase}/readiness`, icon: ScanSearch },
        { title: "Reports", href: `${projectBase}/reports`, icon: FileText },
      ],
    },
    {
      title: "Advanced tools", href: "#", icon: GitBranch, collapsible: true, items: [
        { title: "Query fan-out", href: `${projectBase}/query-fan-out`, icon: GitBranch },
        { title: "Entity clarity", href: `${projectBase}/entity-clarity`, icon: Fingerprint },
        { title: "Opportunities", href: `${projectBase}/opportunities`, icon: Lightbulb },
        { title: "AI crawlers", href: `${projectBase}/ai-crawlers`, icon: Bot },
        { title: "Chats", href: `${projectBase}/chats`, icon: MessagesSquare },
        { title: "Run history", href: `${projectBase}/runs`, icon: History },
      ],
    },
    {
      ...workspace,
      items: [{ title: "Brand settings", href: `${projectBase}/settings`, icon: SlidersHorizontal }, ...workspace.items!],
    },
  ];
}

// Account pages (e.g. /billing) belong to no workspace.
const ACCOUNT_NAV: NavItem[] = [
  { title: "All workspaces", href: "/dashboard", icon: LayoutGrid, exact: true },
  { title: "Plans & billing", href: "/billing", icon: CreditCard },
];

export function AppSidebarNav({ orgId, projectBase, plan, currentPath }: { orgId: string | null; projectBase: string | null; plan?: string | null; currentPath?: string }) {
  const { state, isMobile, setOpenMobile } = useSidebar();
  return <SidebarLight items={orgId ? buildNav(orgId, projectBase, plan) : ACCOUNT_NAV} collapsed={state === "collapsed" && !isMobile} onNavigate={() => { if (isMobile) setOpenMobile(false); }} currentPath={currentPath} />;
}

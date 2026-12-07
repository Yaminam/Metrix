import type { LucideIcon } from "lucide-react";
import {
  LayoutDashboard,
  Building2,
  Users,
  FolderKanban,
  ListChecks,
  Gauge,
  FileText,
  Newspaper,
  PenSquare,
  TrendingUp,
  Server,
  ShieldCheck,
  KeyRound,
  Settings,
  Inbox,
  CreditCard,
  ListPlus,
  Wallet,
  Trophy,
} from "lucide-react";

export type StaffNavItem = { title: string; href: string; icon: LucideIcon };
export type StaffNavSection = { title: string | null; items: StaffNavItem[] };

// Hrefs use the canonical "/staff" prefix; StaffShell swaps in the real (server-only)
// admin prefix at render time so it never ships in the client bundle.
// Mirrors the admin control plane's information architecture 1:1 - every
// leaf here is a real route (some are honest "not built yet" stubs, never a
// 404 and never fabricated data). Keep this the single source of truth for
// both the sidebar and the global search page list.
export const STAFF_NAV: StaffNavSection[] = [
  { title: null, items: [{ title: "Overview", href: "/staff", icon: LayoutDashboard }] },
  {
    title: "Customers",
    items: [
      { title: "Organisations", href: `/staff/organizations`, icon: Building2 },
      { title: "Users", href: `/staff/users`, icon: Users },
      { title: "Billing", href: `/staff/billing`, icon: CreditCard },
    ],
  },
  {
    title: "Product",
    items: [
      { title: "Projects / Brands", href: `/staff/product/projects`, icon: FolderKanban },
      { title: "Checks", href: `/staff/product/checks`, icon: ListChecks },
      { title: "Usage", href: `/staff/product/usage`, icon: Gauge },
      { title: "Prompt Templates", href: `/staff/product/prompt-templates`, icon: FileText },
      { title: "Brand Index", href: `/staff/product/brand-index`, icon: Trophy },
    ],
  },
  {
    title: "Content",
    items: [
      { title: "Blog Posts", href: `/staff/content/blog`, icon: Newspaper },
      { title: "Site Copy", href: `/staff/content/site-copy`, icon: PenSquare },
    ],
  },
  {
    title: "Growth",
    items: [
      { title: "Analytics", href: `/staff/growth/analytics`, icon: TrendingUp },
      { title: "Waitlist", href: `/staff/growth/waitlist`, icon: ListPlus },
    ],
  },
  { title: "Support", items: [{ title: "Inbox", href: `/staff/support`, icon: Inbox }] },
  {
    title: "Operations",
    items: [
      { title: "Scheduler & Errors", href: `/staff/operations`, icon: Server },
      { title: "Spend", href: `/staff/spend`, icon: Wallet },
    ],
  },
  {
    title: "Security",
    items: [
      { title: "Audit Log", href: `/staff/security/audit`, icon: ShieldCheck },
      { title: "Staff Access", href: `/staff/security/staff-access`, icon: KeyRound },
    ],
  },
  { title: "Settings", items: [{ title: "Settings", href: `/staff/settings`, icon: Settings }] },
];

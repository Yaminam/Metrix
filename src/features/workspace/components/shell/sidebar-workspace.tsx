"use client";

import { BrandSwitcher } from "@/features/workspace/components/shell/brand-switcher";
import { useSidebar } from "@/components/ui/sidebar";

export function SidebarBrandSwitcher(props: { orgId: string; brands: { id: string; brand_name: string; domain?: string | null }[]; currentBrandId: string; currentBrandName: string }) {
  const { isMobile, setOpenMobile } = useSidebar();
  return <BrandSwitcher {...props} variant="sidebar" onNavigate={() => { if (isMobile) setOpenMobile(false); }} />;
}

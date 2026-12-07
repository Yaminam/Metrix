"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { cn } from "@/lib/utils"
import { ChevronDown, Lock } from "lucide-react"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"

export interface NavItem {
  title: string
  href: string
  icon?: React.ComponentType<{ className?: string }>
  items?: NavItem[]
  /** Only highlight on an exact path match (e.g. a section root). Defaults to prefix matching. */
  exact?: boolean
  /** Secondary destinations can be collapsed without hiding active pages. */
  collapsible?: boolean
  defaultOpen?: boolean
  /** A paid feature the current plan doesn't include: shown with a lock, still clickable (it opens a teaser). */
  locked?: boolean
}

interface SidebarLightProps {
  items: NavItem[]
  className?: string
  collapsed?: boolean
  onNavigate?: () => void
  /** Overrides the router path for highlighting (design previews render outside the real routes). */
  currentPath?: string
}

function isActivePath(pathname: string, item: NavItem) {
  if (!pathname || item.href === "#") return false
  if (pathname === item.href) return true
  return !item.exact && pathname.startsWith(`${item.href}/`)
}

interface NavItemRendererProps {
  item: NavItem
  pathname: string
  collapsed: boolean
  onNavigate?: () => void
}

function NavItemRenderer({ item, pathname, collapsed, onNavigate }: NavItemRendererProps) {
  const hasChildren = item.items && item.items.length > 0
  const isActive = isActivePath(pathname, item)

  // Parent item with children (section header)
  if (hasChildren) {
    const containsActive = item.items!.some((sub) => isActivePath(pathname, sub))
    const heading = (
        <div
          className={cn(
            "flex items-center gap-2.5 px-3 pt-2.5 pb-2 text-[10px] font-semibold tracking-[0.14em] uppercase text-white/35 group-data-[collapsible=icon]:hidden",
            item.collapsible && "min-h-[38px] text-[13px] tracking-normal text-text-muted normal-case group-open/nav:text-[10px] group-open/nav:uppercase group-open/nav:tracking-[0.14em] group-open/nav:text-white/35"
          )}
        >
          {item.icon && <item.icon className="mx-1 size-4 shrink-0 group-open/nav:hidden" />}
          <span className="shrink-0">{item.title}</span>
          <span className="flex-1" />
          {item.collapsible && <ChevronDown className="h-3 w-3 -rotate-90 transition-transform duration-200 group-open/nav:rotate-0" />}
        </div>
    )
    const children = (
        <div
          className={cn(
            "space-y-0.5"
          )}
        >
          {item.items!.map((subItem, index) => (
            <NavItemRenderer
              key={subItem.href !== "#" ? subItem.href : `${subItem.title}-${index}`}
              item={subItem}
              pathname={pathname}
              collapsed={collapsed}
              onNavigate={onNavigate}
            />
          ))}
        </div>
    )
    return item.collapsible && !collapsed ? (
      <details key={containsActive ? "active" : "inactive"} open={containsActive || item.defaultOpen || undefined} className="group/nav pt-2">
        <summary className="cursor-pointer list-none rounded-lg transition-colors hover:bg-white/[0.04]">{heading}</summary>
        {children}
      </details>
    ) : <div className={cn("pt-1.5 first:pt-0", collapsed && "mt-2 border-t border-white/[0.07] pt-2 first:mt-0 first:border-0")}>{heading}{children}</div>
  }

  // Leaf item (link)
  const link = (
    <Link
      href={item.href}
      title={item.title}
      aria-current={isActive ? "page" : undefined}
      onClick={onNavigate}
      className={cn(
        "workspace-navigation-link group/nav-link relative flex min-h-[38px] items-center gap-2.5 rounded-[10px] border border-transparent px-2.5 py-1 text-[13px] font-medium transition-colors duration-150",
        "group-data-[collapsible=icon]:size-9 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:p-0",
        isActive
          ? "font-semibold"
          : "text-text-muted hover:bg-white/[0.06] hover:text-white"
      )}
    >
      {item.icon && (
        <span className={cn("nav-icon grid size-6 shrink-0 place-items-center rounded-md transition-colors", isActive ? "bg-white/15" : "text-text-faint")}><item.icon className="size-4" /></span>
      )}
      <span className="truncate group-data-[collapsible=icon]:hidden">{item.title}</span>
      {item.locked && <Lock aria-label="Upgrade to unlock" className="ml-auto size-3.5 shrink-0 text-text-faint group-data-[collapsible=icon]:hidden" />}
    </Link>
  )
  return collapsed ? <Tooltip><TooltipTrigger render={link} /><TooltipContent side="right" sideOffset={12}>{item.title}</TooltipContent></Tooltip> : link
}

function SidebarLight({ items, className, collapsed = false, onNavigate, currentPath }: SidebarLightProps) {
  const routerPath = usePathname() ?? ""
  const pathname = currentPath ?? routerPath

  return (
    <aside className={cn("w-full", className)}>
      <TooltipProvider delay={200}><nav aria-label="Workspace navigation" className="space-y-0.5">
        {items.map((item, index) => (
          <NavItemRenderer
            key={item.href !== "#" ? item.href : `${item.title}-${index}`}
            item={item}
            pathname={pathname}
            collapsed={collapsed}
            onNavigate={onNavigate}
          />
        ))}
      </nav></TooltipProvider>
    </aside>
  )
}

export { SidebarLight }
export type { SidebarLightProps }

export default SidebarLight

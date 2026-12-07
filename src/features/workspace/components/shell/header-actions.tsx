"use client";

import Link from "next/link";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Bell, BellOff, CreditCard, HelpCircle, Search, TrendingUp } from "lucide-react";
import { OPEN_COMMAND_PALETTE_EVENT } from "@/features/workspace/components/shell/command-palette";

const iconButtonClass =
  "grid h-8 w-8 place-items-center rounded-lg text-text-muted transition-colors outline-none hover:bg-canvas hover:text-text focus-visible:ring-2 focus-visible:ring-text/15 data-[state=open]:bg-canvas data-[state=open]:text-text";
const menuClass = "dropdown-content z-50 rounded-xl border border-line bg-paper p-1.5 shadow-[0_18px_40px_-16px_rgba(0,0,0,0.25)]";
const itemClass = "flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-text outline-none data-[highlighted]:bg-canvas";

export function HeaderActions({ orgId, projectBase }: { orgId: string | null; projectBase: string | null }) {
  return (
    <>
      <DropdownMenu.Root modal={false}>
        <DropdownMenu.Trigger aria-label="Help" className={iconButtonClass}>
          <HelpCircle className="h-4 w-4" />
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content align="end" sideOffset={8} className={`${menuClass} w-64`}>
            <p className="px-2.5 pt-1.5 pb-2 text-[10.5px] font-semibold tracking-[0.12em] text-text-faint uppercase">Help</p>
            <DropdownMenu.Item className={itemClass} onSelect={() => window.dispatchEvent(new Event(OPEN_COMMAND_PALETTE_EVENT))}>
              <Search className="h-4 w-4 text-text-muted" />
              <span className="flex-1">Search &amp; jump to</span>
              <kbd className="rounded-md border border-line bg-canvas px-1.5 text-[11px] text-text-muted">⌘K</kbd>
            </DropdownMenu.Item>
            {projectBase && (
              <DropdownMenu.Item asChild className={itemClass}>
                <Link href={`${projectBase}/recommendations`}>
                  <TrendingUp className="h-4 w-4 text-text-muted" />
                  How to improve visibility
                </Link>
              </DropdownMenu.Item>
            )}
            {orgId && (
              <DropdownMenu.Item asChild className={itemClass}>
                <Link href={`/orgs/${orgId}/billing`}>
                  <CreditCard className="h-4 w-4 text-text-muted" />
                  Plans &amp; billing
                </Link>
              </DropdownMenu.Item>
            )}
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>

      <DropdownMenu.Root modal={false}>
        <DropdownMenu.Trigger aria-label="Notifications" className={iconButtonClass}>
          <Bell className="h-4 w-4" />
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content align="end" sideOffset={8} className={`${menuClass} w-80 p-0`}>
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <p className="text-sm font-semibold text-text">Notifications</p>
            </div>
            <div className="flex flex-col items-center px-6 py-8 text-center">
              <span className="grid h-11 w-11 place-items-center rounded-full bg-canvas text-text-muted">
                <BellOff className="h-5 w-5" />
              </span>
              <p className="mt-3 text-sm font-medium text-text">You&apos;re all caught up</p>
              <p className="mt-1 text-xs text-text-muted">Run results and visibility alerts will show up here.</p>
            </div>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
    </>
  );
}

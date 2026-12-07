"use client";

import Link from "next/link";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Check, ChevronsUpDown, Layers } from "lucide-react";
import { EntityAvatar } from "@/components/ui/entity-avatar";

type Workspace = { id: string; name: string; plan: string };

export function WorkspaceSwitcher({
  current,
  workspaces,
}: {
  current: { id: string; name: string; plan: string };
  workspaces: Workspace[];
}) {
  const list = workspaces.some((w) => w.id === current.id) ? workspaces : [current, ...workspaces];

  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          className="group flex h-9 min-w-0 items-center gap-2 rounded-xl py-1 pr-1.5 pl-1 text-left transition-colors duration-200 outline-none hover:bg-canvas focus-visible:ring-2 focus-visible:ring-signal/30 data-[state=open]:bg-canvas"
        >
          <EntityAvatar name={current.name} size="sm" />
          <span className="hidden max-w-[12rem] truncate text-[13.5px] font-medium tracking-tight text-text-muted group-hover:text-text sm:block lg:max-w-[16rem]">{current.name}</span>
          <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-text-faint transition-colors group-hover:text-text-muted" />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="start"
          sideOffset={8}
          className="dropdown-content z-50 w-72 rounded-xl border border-line bg-paper p-1.5 shadow-[0_18px_40px_-16px_rgba(0,0,0,0.25)]"
        >
          <p className="px-2.5 pt-1.5 pb-2 text-[10.5px] font-semibold tracking-[0.12em] text-text-faint uppercase">Workspaces</p>
          {list.map((ws) => {
            const isCurrent = ws.id === current.id;
            return (
              <DropdownMenu.Item key={ws.id} asChild>
                <Link
                  href={`/orgs/${ws.id}`}
                  className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm outline-none data-[highlighted]:bg-canvas ${isCurrent ? "bg-canvas/70" : ""}`}
                >
                  <EntityAvatar name={ws.name} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate text-text ${isCurrent ? "font-semibold" : ""}`}>{ws.name}</span>
                    <span className="block text-[11px] text-text-muted capitalize">{ws.plan} plan</span>
                  </span>
                  {isCurrent && <Check className="h-4 w-4 shrink-0 text-text" />}
                </Link>
              </DropdownMenu.Item>
            );
          })}

          <DropdownMenu.Separator className="my-1.5 h-px bg-line" />
          <DropdownMenu.Item asChild>
            <Link
              href="/dashboard"
              className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-text-muted outline-none data-[highlighted]:bg-canvas data-[highlighted]:text-text"
            >
              <Layers className="h-4 w-4" />
              All workspaces
            </Link>
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

import Link from "next/link";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { SignOutItem } from "@/features/workspace/components/shell/sign-out-item";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { EntityAvatar } from "@/components/ui/entity-avatar";
import { AppIcon, Wordmark } from "@/components/brand/logo";
import { CreditCard, UserRound } from "lucide-react";

const MENU_ITEM = "flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-text outline-none hover:bg-canvas data-[highlighted]:bg-canvas";

function deriveInitials(email: string) {
  const local = email.split("@")[0] ?? "";
  const parts = local.replace(/[._-]+/g, " ").trim().split(" ").filter(Boolean);
  return parts.slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "?";
}

export function LightHeader({
  middle,
  userEmail,
  maxWidth = "max-w-4xl",
}: {
  middle?: React.ReactNode;
  userEmail: string;
  /** Match the page's content width so the header lines up with it. */
  maxWidth?: string;
}) {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-paper/80 px-4 backdrop-blur-xl sm:px-6">
      <div className={`mx-auto flex h-[72px] ${maxWidth} items-center justify-between gap-3`}>
        <div className="flex min-w-0 items-center gap-3">
          <Link href="/dashboard" className="flex shrink-0 items-center gap-2.5">
            <AppIcon className="size-8" />
            <Wordmark className="hidden text-[16px] text-text sm:inline" />
          </Link>
          {middle}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <ThemeToggle variant="light" />
          <span aria-hidden className="h-5 w-px bg-line" />

          <DropdownMenu.Root modal={false}>
            <DropdownMenu.Trigger asChild>
              <button
                type="button"
                aria-label="Account menu"
                className="rounded-full p-0.5 transition-shadow hover:shadow-[0_0_0_3px_var(--color-signal-wash)]"
              >
                <EntityAvatar name={userEmail} text={deriveInitials(userEmail)} size="sm" shape="circle" />
              </button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content
                align="end"
                sideOffset={8}
                className="dropdown-content w-60 rounded-xl border border-line bg-paper p-1.5 shadow-[0_20px_50px_-20px_rgba(23,26,31,0.35)]"
              >
                <div className="flex items-center gap-2.5 px-2.5 py-2">
                  <EntityAvatar name={userEmail} text={deriveInitials(userEmail)} size="sm" shape="circle" />
                  <div className="min-w-0">
                    <p className="text-[11px] text-text-faint">Signed in as</p>
                    <p className="truncate text-sm font-medium text-text">{userEmail}</p>
                  </div>
                </div>
                <DropdownMenu.Separator className="my-1 border-t border-line" />
                <DropdownMenu.Item asChild className={MENU_ITEM}>
                  <Link href="/account"><UserRound className="h-4 w-4 text-text-muted" />Manage account</Link>
                </DropdownMenu.Item>
                <DropdownMenu.Item asChild className={MENU_ITEM}>
                  <Link href="/billing"><CreditCard className="h-4 w-4 text-text-muted" />Plans & billing</Link>
                </DropdownMenu.Item>
                <DropdownMenu.Separator className="my-1 border-t border-line" />
                <SignOutItem className="w-full cursor-pointer rounded-md px-2.5 py-2 text-left text-sm text-text outline-none hover:bg-canvas data-[highlighted]:bg-canvas" />
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        </div>
      </div>
    </header>
  );
}

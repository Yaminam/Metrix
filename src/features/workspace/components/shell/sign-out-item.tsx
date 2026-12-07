"use client";

import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { signOut } from "@/app/(auth)/login/actions";

// Deliberately not <DropdownMenu.Item asChild><form action={signOut}>...
// Radix closes (unmounts) the dropdown content as soon as an Item is
// selected, which happens before the browser finishes a native form
// submission triggered by that same click - the submit silently never
// reaches the server. Calling the server action directly from onSelect
// sidesteps that race entirely.
export function SignOutItem({ className }: { className?: string }) {
  return (
    <DropdownMenu.Item
      className={className}
      onSelect={(event) => {
        event.preventDefault();
        void signOut();
      }}
    >
      Sign out
    </DropdownMenu.Item>
  );
}

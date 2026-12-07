import type { ComponentType, ReactNode } from "react";
import { ScrollSpy } from "./scroll-spy";

// Shared building blocks for settings-style pages (/account, workspace settings):
// a sticky section nav and cards with a header per section.

export type SettingsNavItem = { id: string; label: string; icon: ComponentType<{ className?: string }>; danger?: boolean };

export function SettingsNav({ items, label = "Sections" }: { items: readonly SettingsNavItem[]; label?: string }) {
  return (
    <nav aria-label={label} className="hidden lg:block">
      {/* Full height, so the list inside can stay pinned while the page scrolls. */}
      <ScrollSpy ids={items.map((s) => s.id)} className="h-full">
        <ul className="sticky top-28 space-y-1">
          {items.map((s) => (
            <li key={s.id}>
              <a
                href={`#${s.id}`}
                className={`relative flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13.5px] font-medium transition-colors hover:bg-paper aria-[current=true]:bg-paper aria-[current=true]:shadow-[0_1px_2px_rgba(0,0,0,0.05)] aria-[current=true]:ring-1 aria-[current=true]:ring-line before:absolute before:top-1/2 before:left-0 before:h-4 before:w-[3px] before:-translate-y-1/2 before:rounded-full before:opacity-0 before:transition-opacity aria-[current=true]:before:opacity-100 ${
                  s.danger
                    ? "text-red/75 hover:text-red aria-[current=true]:text-red before:bg-red"
                    : "text-text-muted hover:text-text aria-[current=true]:text-text before:bg-text"
                }`}
              >
                <s.icon className="h-4 w-4" />
                {s.label}
              </a>
            </li>
          ))}
        </ul>
      </ScrollSpy>
    </nav>
  );
}

export function SettingsSection({
  id,
  title,
  description,
  action,
  children,
  tone,
}: {
  id: string;
  title: string;
  description: string;
  action?: ReactNode;
  children: ReactNode;
  tone?: "danger";
}) {
  return (
    <section id={id} className={`scroll-mt-28 overflow-hidden rounded-[22px] border bg-paper shadow-[0_24px_48px_-40px_rgba(29,29,31,0.45)] ${tone === "danger" ? "border-red/25" : "border-line"}`}>
      <header className={`flex flex-wrap items-start justify-between gap-3 border-b px-6 py-5 sm:px-7 ${tone === "danger" ? "border-red/15 bg-red-wash/40" : "border-line"}`}>
        <div>
          <h2 className={`text-[16px] font-semibold tracking-[-0.01em] ${tone === "danger" ? "text-red" : "text-text"}`}>{title}</h2>
          <p className="mt-0.5 text-[13px] text-text-muted">{description}</p>
        </div>
        {action}
      </header>
      <div className="px-6 py-6 sm:px-7">{children}</div>
    </section>
  );
}

export function SettingsRow({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="grid gap-3 py-5 first:pt-0 last:pb-0 sm:grid-cols-[200px_1fr] sm:gap-8">
      <div>
        <p className="text-[13px] font-medium text-text">{label}</p>
        {hint && <p className="mt-1 text-[12px] leading-relaxed text-text-muted">{hint}</p>}
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

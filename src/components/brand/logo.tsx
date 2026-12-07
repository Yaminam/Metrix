import { SITE_NAME } from "@/lib/site";

// MentionIndex identity. The mark is the app-icon glyph: two tall rounded bars with a shorter Signal Green
// bar between them. The outer bars use currentColor (ink on light surfaces, white on dark); the middle
// bar is Signal Green (#C6FF3D). Faint background watermarks pass accent={false} so the green does not
// show through at full strength.

export const SIGNAL_GREEN = "#C6FF3D";

export function LogoMark({ className = "h-3.5 w-auto", accent = true }: { className?: string; accent?: boolean }) {
  return (
    <svg viewBox="0 0 24 20" fill="none" aria-hidden className={className}>
      <rect x="1.5" y="1" width="5" height="18" rx="2.5" fill="currentColor" />
      <rect x="17.5" y="1" width="5" height="18" rx="2.5" fill="currentColor" />
      <rect x="9.75" y="6" width="4.5" height="8" rx="2.25" fill={accent ? SIGNAL_GREEN : "currentColor"} />
    </svg>
  );
}

/** Brand wordmark. Inherits font size and colour. */
export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`font-medium tracking-[-0.02em] ${className}`}>
      {SITE_NAME}
    </span>
  );
}

/** Mark + wordmark, as used in page headers. */
export function Logo({
  className = "",
  markClassName = "h-3.5 w-auto",
  textClassName = "text-[16px]",
}: {
  className?: string;
  markClassName?: string;
  textClassName?: string;
}) {
  return (
    <span className={`inline-flex items-center gap-2 text-text ${className}`}>
      <LogoMark className={markClassName} />
      <Wordmark className={textClassName} />
    </span>
  );
}

/** The app icon: ink tile with the mark. For headers and sidebars. */
export function AppIcon({ className = "size-8" }: { className?: string }) {
  return (
    <span className={`grid shrink-0 place-items-center rounded-[10px] bg-[#111111] text-white shadow-[0_4px_10px_-4px_rgba(17,17,17,0.5)] ring-1 ring-white/10 ${className}`}>
      <LogoMark className="h-[45%] w-auto" />
    </span>
  );
}

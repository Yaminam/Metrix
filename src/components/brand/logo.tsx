import { SITE_NAME } from "@/config/site";

// Metrix identity. The mark is two interlocking angled blocks (an abstract "M" read as a rising signal).
// It uses currentColor: Ink on light surfaces, white on Ink, Ink on Orange. The wordmark is lowercase
// Manrope ExtraBold with tight tracking.

export const BRAND_ORANGE = "#F05A36";
export const BRAND_INK = "#171A1F";

/** Path data for the mark, shared with OG images, emails and the favicon. viewBox 0 0 169 136. */
export const LOGO_MARK_PATH = "M0 47 48 0H110V47H70L0 117ZM169 20V88L122 136H56V88H101Z";

export function LogoMark({ className = "h-3.5 w-auto" }: { className?: string; accent?: boolean }) {
  return (
    <svg viewBox="0 0 169 136" fill="none" aria-hidden className={className}>
      <path fill="currentColor" d={LOGO_MARK_PATH} />
    </svg>
  );
}

/** Brand wordmark. Inherits font size and colour. */
export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`font-display font-extrabold lowercase leading-none tracking-[-0.055em] ${className}`}>
      {SITE_NAME}
    </span>
  );
}

/** Mark + wordmark, as used in page headers. */
export function Logo({
  className = "",
  markClassName = "h-3.5 w-auto",
  textClassName = "text-[18px]",
}: {
  className?: string;
  markClassName?: string;
  textClassName?: string;
}) {
  return (
    <span className={`inline-flex items-center gap-[0.4em] text-text ${className}`}>
      <LogoMark className={markClassName} />
      <Wordmark className={textClassName} />
    </span>
  );
}

/** The app icon: Orange tile with the Ink mark, as on the identity sheet. For headers and sidebars. */
export function AppIcon({ className = "size-8" }: { className?: string }) {
  return (
    <span
      className={`grid shrink-0 place-items-center rounded-[10px] bg-[#F05A36] text-[#171A1F] shadow-[0_4px_12px_-5px_rgba(240,90,54,0.7)] ring-1 ring-black/5 ${className}`}
    >
      <LogoMark className="h-[48%] w-auto" />
    </span>
  );
}

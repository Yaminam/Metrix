import { SITE_NAME } from "@/lib/site";

// A brief MentionIndex splash on every load. Pure CSS (no JS), so it shows the instant the HTML arrives,
// plays while the page hydrates, then fades out and stops catching clicks. Styles live in globals.css.
export function Splash() {
  return (
    <div aria-hidden className="hl-splash">
      <div className="hl-splash-tile">
        <svg viewBox="0 0 24 20" fill="none" className="hl-splash-mark">
          <rect className="hl-bar hl-bar-l" x="1.5" y="1" width="5" height="18" rx="2.5" fill="#ffffff" />
          <rect className="hl-bar hl-bar-r" x="17.5" y="1" width="5" height="18" rx="2.5" fill="#ffffff" />
          <rect className="hl-bar hl-bar-m" x="9.75" y="6" width="4.5" height="8" rx="2.25" fill="#C6FF3D" />
        </svg>
      </div>
      <span className="hl-splash-word">
        {SITE_NAME}
      </span>
    </div>
  );
}

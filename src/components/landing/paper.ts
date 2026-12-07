// The landing page's "paper" material: a faint grain and a soft lifted shadow, shared by the hero
// copy, the answer stack and the section cards so they read as one set of physical objects.

export const PAPER_GRAIN =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='120' height='120' filter='url(%23n)' opacity='0.035'/%3E%3C/svg%3E\")";

export const PAPER_SHADOW = "shadow-[0_1px_0_rgba(255,255,255,0.9)_inset,0_1px_2px_rgba(29,29,31,0.06),0_8px_18px_-10px_rgba(29,29,31,0.25)]";

export const PAPER_SHADOW_LIFTED =
  "shadow-[0_1px_0_rgba(255,255,255,0.9)_inset,0_2px_4px_rgba(29,29,31,0.04),0_24px_48px_-20px_rgba(29,29,31,0.28),0_60px_90px_-50px_rgba(29,29,31,0.35)]";

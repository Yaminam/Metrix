// Letter avatar for workspaces, brands and people. Each name maps to a fixed
// deep, muted tone (hashed, so the same name always gets the same colour),
// finished like a small enamel tile: soft top-left light, a bottom inner
// shadow, a bright top edge and a hairline outer ring.

const TONES: [string, string][] = [
  ["#46464d", "#18181b"], // graphite
  ["#2f5f52", "#0f2620"], // deep emerald
  ["#3b4a7a", "#141a36"], // midnight indigo
  ["#6a4a34", "#26170d"], // espresso
  ["#56407a", "#1e1330"], // plum
  ["#2f5870", "#0e202c"], // deep ocean
  ["#6e3544", "#281016"], // wine
  ["#55603f", "#1d2214"], // olive
];

const SIZES = {
  xs: "h-6 w-6 text-[10px]",
  sm: "h-8 w-8 text-[12.5px]",
  md: "h-10 w-10 text-sm",
  lg: "h-11 w-11 text-[15px]",
  xl: "h-12 w-12 text-base",
} as const;

const RADII: Record<keyof typeof SIZES, string> = {
  xs: "rounded-[7px]",
  sm: "rounded-[9px]",
  md: "rounded-[11px]",
  lg: "rounded-xl",
  xl: "rounded-[14px]",
};

function hashName(name: string) {
  let hash = 0;
  for (const ch of name.trim().toLowerCase()) {
    hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  }
  return hash;
}

export function EntityAvatar({
  name,
  text,
  size = "md",
  shape = "rounded",
  className = "",
}: {
  /** Drives the colour, and the letter when `text` isn't given. */
  name: string;
  /** Override the displayed characters (e.g. two-letter initials). */
  text?: string;
  size?: keyof typeof SIZES;
  shape?: "rounded" | "circle";
  className?: string;
}) {
  const [from, to] = TONES[hashName(name) % TONES.length];
  const label = text ?? (name.trim()[0]?.toUpperCase() || "?");
  const radius = shape === "circle" ? "rounded-full" : RADII[size];

  return (
    <span
      aria-hidden
      className={`relative grid shrink-0 place-items-center overflow-hidden font-semibold tracking-tight text-white ${SIZES[size]} ${radius} ${className}`}
      style={{
        backgroundImage: `radial-gradient(120% 120% at 25% 15%, ${from} 0%, ${to} 78%)`,
        boxShadow: `0 0 0 1px rgba(0,0,0,0.08), 0 6px 14px -8px ${to}`,
      }}
    >
      {/* Soft light from the top-left */}
      <span className="pointer-events-none absolute inset-0 bg-[radial-gradient(90%_70%_at_20%_0%,rgba(255,255,255,0.22),transparent_60%)]" />
      {/* Bright top edge + subtle bottom depth */}
      <span className="pointer-events-none absolute inset-0 rounded-[inherit] shadow-[inset_0_1px_0_rgba(255,255,255,0.22),inset_0_-2px_4px_rgba(0,0,0,0.25)]" />
      {/* Hairline inner ring keeps edges crisp on dark backgrounds */}
      <span className="pointer-events-none absolute inset-0 rounded-[inherit] ring-1 ring-white/10 ring-inset" />
      <span className="relative drop-shadow-[0_1px_1px_rgba(0,0,0,0.35)]">{label}</span>
    </span>
  );
}

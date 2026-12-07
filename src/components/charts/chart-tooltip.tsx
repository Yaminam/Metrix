export function ChartTooltip({
  x,
  y,
  align = "center",
  children,
}: {
  x: number | string;
  y: number | string;
  align?: "center" | "left" | "right";
  children: React.ReactNode;
}) {
  const translateX = align === "left" ? "0%" : align === "right" ? "-100%" : "-50%";
  return (
    <div
      className="pointer-events-none absolute z-10 min-w-max rounded-lg border border-line bg-ink px-3 py-2 text-xs text-white shadow-lg"
      style={{
        left: x,
        top: y,
        transform: `translate(${translateX}, -100%) translateY(-10px)`,
      }}
    >
      {children}
    </div>
  );
}

export function TooltipRow({
  color,
  label,
  value,
}: {
  color?: string;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center gap-2 py-0.5">
      {color && (
        <span className="h-0.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: color }} />
      )}
      <span className="text-white/60">{label}</span>
      <span className="ml-auto pl-3 font-mono font-semibold text-white">{value}</span>
    </div>
  );
}

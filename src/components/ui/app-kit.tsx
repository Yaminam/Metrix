import { PlanLimitWatcher } from "@/components/billing/upgrade-prompt";

export function ErrorBanner({ message }: { message: string }) {
  return (
    <>
      <p role="alert" className="rounded-xl border border-red/15 bg-red-wash px-3.5 py-2.5 text-sm text-red">{message}</p>
      {/* A plan-limit error also opens the "Upgrade your account" popup. */}
      <PlanLimitWatcher message={message} />
    </>
  );
}

export function SuccessBanner({ message }: { message: string }) {
  return (
    <p className="rounded-xl border border-chart-positive/20 bg-chart-positive/8 px-3.5 py-2.5 text-sm text-chart-positive">
      {message}
    </p>
  );
}

export function EmptyState({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-line bg-canvas/40 px-6 py-10 text-center">
      <span aria-hidden className="mx-auto mb-3 grid h-9 w-9 place-items-center rounded-xl border border-line bg-paper shadow-[var(--surface-shadow)]">
        <svg viewBox="0 0 169 136" className="h-3.5 w-auto text-signal" fill="currentColor">
          <path d="M0 47 48 0H110V47H70L0 117ZM169 20V88L122 136H56V88H101Z" />
        </svg>
      </span>
      <p className="font-display text-[15px] font-bold tracking-[-0.01em] text-text">{title}</p>
      <p className="mx-auto mt-1 max-w-sm text-sm text-text-muted">{description}</p>
      {children && <div className="mt-4">{children}</div>}
    </div>
  );
}

export function Card({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`surface-panel ${className}`}>
      {children}
    </div>
  );
}

export function SectionEyebrow({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-text-muted">
      {children}
    </p>
  );
}

export function DeltaBadge({ value, invert = false }: { value: number; invert?: boolean }) {
  const isUp = value >= 0;
  const isGood = invert ? !isUp : isUp;
  return (
    <span
      className={`inline-flex items-center gap-0.5 font-mono text-xs font-semibold ${
        isGood ? "text-signal-strong" : "text-chart-negative"
      }`}
    >
      {isUp ? "↑" : "↓"} {Math.abs(value)}%
    </span>
  );
}

export function StatCard({
  label,
  value,
  icon: Icon,
  delta,
  invertDelta,
  deltaCaption,
  children,
}: {
  label: string;
  value: string;
  icon?: React.ComponentType<{ className?: string }>;
  delta?: number;
  invertDelta?: boolean;
  deltaCaption?: string;
  children?: React.ReactNode;
}) {
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          {Icon && (
            <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-canvas text-text-faint">
              <Icon className="h-3.5 w-3.5" />
            </span>
          )}
          <SectionEyebrow>{label}</SectionEyebrow>
        </div>
        {delta !== undefined && <DeltaBadge value={delta} invert={invertDelta} />}
      </div>
      <p className="mt-3 font-display text-3xl font-bold tracking-[-0.03em] text-text tabular-nums">{value}</p>
      {deltaCaption && <p className="mt-0.5 text-xs text-text-faint">{deltaCaption}</p>}
      {children && <div className="mt-3">{children}</div>}
    </Card>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="inline-flex rounded-xl border border-line bg-paper p-1">
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          onClick={() => onChange(opt.value)}
          aria-pressed={value === opt.value}
          className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
            value === opt.value
              ? "bg-text text-paper shadow-sm"
              : "text-text-muted hover:text-text"
          }`}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

export function ToolbarSelect({ label }: { label: string }) {
  return (
    <button
      type="button"
      className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-paper px-3 py-2 text-sm text-text hover:border-text-faint"
    >
      {label}
      <span className="text-text-faint">▾</span>
    </button>
  );
}

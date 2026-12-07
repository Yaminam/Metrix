import type { ComponentType, ReactNode } from "react";
import { ArrowDownRight, ArrowUpRight, Inbox } from "lucide-react";

/**
 * Admin design system. Server-safe (no hooks), token-based colours so it follows
 * light and dark themes. Every admin page should be built from these pieces:
 * PageHeader, KpiCard, Panel, table classes, StatusPill, charts, EmptyState.
 */

// ---------- Layout ----------
export function PageHeader({ title, description, actions, meta }: { title: string; description?: ReactNode; actions?: ReactNode; meta?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-[24px] leading-tight font-bold tracking-[-0.02em] text-text sm:text-[28px]">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-[13.5px] leading-relaxed text-text-muted">{description}</p>}
        {meta && <div className="mt-2 flex flex-wrap items-center gap-2">{meta}</div>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Panel({
  title,
  subtitle,
  action,
  children,
  className = "",
  flush,
}: {
  title?: ReactNode;
  subtitle?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  /** No inner padding (tables that run edge to edge). */
  flush?: boolean;
}) {
  return (
    <section className={`overflow-hidden surface-panel shadow-[0_1px_2px_rgba(0,0,0,0.03)] ${className}`}>
      {(title || action) && (
        <header className="flex flex-wrap items-start justify-between gap-2 border-b border-line px-5 py-3.5">
          <div className="min-w-0">
            {title && <h2 className="text-[14px] font-semibold tracking-tight text-text">{title}</h2>}
            {subtitle && <p className="mt-0.5 text-[12.5px] text-text-muted">{subtitle}</p>}
          </div>
          {action && <div className="shrink-0 text-[12.5px]">{action}</div>}
        </header>
      )}
      <div className={flush ? "" : "p-5"}>{children}</div>
    </section>
  );
}

export function EmptyState({ title, hint, icon: Icon = Inbox }: { title: string; hint?: string; icon?: ComponentType<{ className?: string }> }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
      <span className="grid h-10 w-10 place-items-center rounded-full bg-canvas text-text-faint">
        <Icon className="h-5 w-5" />
      </span>
      <p className="mt-3 text-[13.5px] font-medium text-text">{title}</p>
      {hint && <p className="mt-1 max-w-sm text-[12.5px] text-text-muted">{hint}</p>}
    </div>
  );
}

// ---------- KPI ----------
type Tone = "neutral" | "good" | "warn" | "bad";
const TONE_TEXT: Record<Tone, string> = { neutral: "text-text", good: "text-chart-positive", warn: "text-amber", bad: "text-red" };
const TONE_TILE: Record<Tone, string> = {
  neutral: "bg-canvas text-text",
  good: "bg-chart-positive/10 text-chart-positive",
  warn: "bg-amber-wash text-amber",
  bad: "bg-red-wash text-red",
};

export function Delta({ value, suffix = "%", invert }: { value: number | null; suffix?: string; invert?: boolean }) {
  if (value === null || !Number.isFinite(value)) return <span className="text-[11.5px] text-text-faint">no prior data</span>;
  const up = value > 0;
  const flat = value === 0;
  const good = flat ? null : invert ? !up : up;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={`inline-flex items-center gap-0.5 text-[11.5px] font-semibold tabular-nums ${flat ? "text-text-faint" : good ? "text-chart-positive" : "text-red"}`}>
      {!flat && <Icon className="h-3 w-3" />}
      {up ? "+" : ""}
      {value}
      {suffix}
    </span>
  );
}

export function KpiCard({
  label,
  value,
  icon: Icon,
  tone = "neutral",
  hint,
  delta,
  spark,
  sparkColor = "var(--color-text)",
}: {
  label: string;
  value: ReactNode;
  icon?: ComponentType<{ className?: string }>;
  tone?: Tone;
  hint?: ReactNode;
  delta?: ReactNode;
  spark?: number[];
  sparkColor?: string;
}) {
  return (
    <div className="relative overflow-hidden surface-panel p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="text-[12px] font-medium text-text-muted">{label}</p>
        {Icon && (
          <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${TONE_TILE[tone]}`}>
            <Icon className="h-4 w-4" />
          </span>
        )}
      </div>
      <p className={`mt-2 text-[28px] leading-none font-bold tracking-[-0.02em] tabular-nums ${TONE_TEXT[tone]}`}>{value}</p>
      <div className="mt-2.5 flex items-center justify-between gap-3 text-[12px] text-text-muted">
        <span className="flex items-center gap-2">
          {delta}
          {hint && <span className="text-text-faint">{hint}</span>}
        </span>
        {spark && spark.length > 1 && <MiniSpark values={spark} color={sparkColor} />}
      </div>
    </div>
  );
}

export function MiniSpark({ values, color = "var(--color-text)", w = 84, h = 28 }: { values: number[]; color?: string; w?: number; h?: number }) {
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const span = Math.max(1, max - min);
  const step = w / Math.max(1, values.length - 1);
  const pts = values.map((v, i) => [i * step, h - 2 - ((v - min) / span) * (h - 4)] as const);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const id = `ms-${Math.abs(values.reduce((a, v, i) => a + v * (i + 3), 0)) % 99991}`;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h} aria-hidden className="shrink-0">
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.22" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${line} L${w},${h} L0,${h} Z`} fill={`url(#${id})`} />
      <path d={line} fill="none" stroke={color} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// ---------- Status ----------
const PILL: Record<string, string> = {
  green: "bg-chart-positive/10 text-chart-positive",
  amber: "bg-amber-wash text-amber",
  red: "bg-red-wash text-red",
  blue: "bg-engine-gemini/10 text-engine-gemini",
  purple: "bg-engine-grok/10 text-engine-grok",
  gray: "bg-canvas text-text-muted",
};
const DOT: Record<string, string> = { green: "bg-chart-positive", amber: "bg-amber", red: "bg-red", blue: "bg-engine-gemini", purple: "bg-engine-grok", gray: "bg-text-faint" };

export function StatusPill({ tone = "gray", children, dot = true }: { tone?: keyof typeof PILL; children: ReactNode; dot?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11.5px] font-medium whitespace-nowrap ${PILL[tone]}`}>
      {dot && <span className={`h-1.5 w-1.5 rounded-full ${DOT[tone]}`} />}
      {children}
    </span>
  );
}

const AVATAR_TINTS = ["#fdeee9", "#eef0f3", "#e7ecf2", "#fbf1e3", "#f3f4f6", "#f6e6e0"];
export function Avatar({ name, size = 28 }: { name: string; size?: number }) {
  const initials = name.split(/[\s@._-]+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("") || "?";
  const tint = AVATAR_TINTS[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % AVATAR_TINTS.length];
  return (
    <span className="grid shrink-0 place-items-center rounded-full font-semibold text-ink" style={{ width: size, height: size, background: tint, fontSize: size * 0.38 }}>
      {initials}
    </span>
  );
}

export function PlanPill({ plan }: { plan: string }) {
  const tone = plan === "trial" ? "gray" : plan === "starter" ? "blue" : plan === "pro" ? "purple" : plan === "agency" ? "amber" : "green";
  return <StatusPill tone={tone} dot={false}>{plan.charAt(0).toUpperCase() + plan.slice(1)}</StatusPill>;
}

// ---------- Tables ----------
/** Wrap a <table> in this. Scrolls sideways on small screens. */
export function TableWrap({ children }: { children: ReactNode }) {
  return <div className="overflow-x-auto">{children}</div>;
}
export const tableClass = "w-full min-w-[560px] text-left text-[13px]";
export const theadClass = "border-b border-line bg-canvas/60 text-[11px] font-semibold tracking-[0.08em] text-text-muted uppercase";
export const thClass = "px-4 py-2.5 whitespace-nowrap";
export const tbodyClass = "divide-y divide-line";
export const trClass = "transition-colors hover:bg-canvas/50";
export const tdClass = "px-4 py-3 align-middle text-text";
export const tdMutedClass = "px-4 py-3 align-middle text-text-muted";

// ---------- Charts ----------
type Point = { label: string; value: number };

export function AreaChart({ data, color = "var(--color-text)", height = 180, unit = "", ariaLabel }: { data: Point[]; color?: string; height?: number; unit?: string; ariaLabel: string }) {
  // The SVG stretches to the panel width, so all text sits in HTML around it and never distorts.
  const W = 640;
  const H = height;
  const padT = 8;
  const max = Math.max(1, ...data.map((d) => d.value));
  const niceMax = max <= 4 ? max : Math.ceil(max / 4) * 4;
  const step = W / Math.max(1, data.length - 1);
  const y = (v: number) => padT + (1 - v / niceMax) * (H - padT - 1);
  const pts = data.map((d, i) => [i * step, y(d.value)] as const);
  const line = pts.map(([x, yy], i) => `${i ? "L" : "M"}${x.toFixed(1)},${yy.toFixed(1)}`).join(" ");
  const id = `area-${Math.abs(data.reduce((a, d, i) => a + d.value * (i + 2), 0) + data.length) % 99991}`;
  const ticks = [1, 0.5, 0].map((t) => Math.round(niceMax * t));
  const last = pts[pts.length - 1];
  const dates = data.length > 2 ? [data[0], data[Math.floor((data.length - 1) / 2)], data[data.length - 1]] : data;
  const short = (label: string) => {
    const d = new Date(`${label}T00:00:00`);
    return Number.isNaN(d.getTime()) ? label : d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  };
  return (
    <div className="flex gap-2">
      <div className="flex shrink-0 flex-col justify-between text-right text-[10.5px] text-text-faint tabular-nums" style={{ height, paddingTop: padT - 6 }}>
        {ticks.map((t) => (
          <span key={t} className="leading-none">{t}</span>
        ))}
      </div>
      <div className="min-w-0 flex-1">
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={ariaLabel} className="block w-full overflow-visible" preserveAspectRatio="none" style={{ height }}>
          <defs>
            <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor={color} stopOpacity="0.22" />
              <stop offset="1" stopColor={color} stopOpacity="0" />
            </linearGradient>
          </defs>
          {ticks.map((t) => (
            <line key={t} x1={0} x2={W} y1={y(t)} y2={y(t)} stroke="var(--color-line)" strokeDasharray={t === 0 ? undefined : "3 4"} vectorEffect="non-scaling-stroke" />
          ))}
          {data.length > 1 && <path d={`${line} L${W},${y(0)} L0,${y(0)} Z`} fill={`url(#${id})`} />}
          <path d={line} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          {pts.map(([x], i) => (
            <rect key={data[i].label} x={x - step / 2} y={0} width={step} height={H} fill="transparent">
              <title>{`${short(data[i].label)}: ${data[i].value}${unit}`}</title>
            </rect>
          ))}
        </svg>
        {last && (
          <div className="relative -mt-px h-0">
            <span
              className="absolute block h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-paper"
              style={{ left: "100%", top: -(H - last[1]), background: color }}
            />
          </div>
        )}
        <div className="mt-1.5 flex justify-between text-[10.5px] text-text-faint">
          {dates.map((d) => (
            <span key={d.label}>{short(d.label)}</span>
          ))}
        </div>
      </div>
    </div>
  );
}

export function ColumnChart({ data, color = "var(--color-text)", height = 160, ariaLabel }: { data: Point[]; color?: string; height?: number; ariaLabel: string }) {
  // Bars stretch with the panel; the date labels are HTML so they never distort.
  const W = 640;
  const H = height - 18;
  const max = Math.max(1, ...data.map((d) => d.value));
  const gap = 3;
  const bw = Math.max(3, (W - gap * (data.length - 1)) / Math.max(1, data.length));
  const short = (label: string) => {
    const d = new Date(`${label}T00:00:00`);
    return Number.isNaN(d.getTime()) ? label : d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  };
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={ariaLabel} className="block w-full" preserveAspectRatio="none" style={{ height: H }}>
        <line x1="0" x2={W} y1={H} y2={H} stroke="var(--color-line)" vectorEffect="non-scaling-stroke" />
        {data.map((d, i) => {
          const h = d.value === 0 ? 0 : Math.max(2, (d.value / max) * (H - 6));
          return (
            <rect key={d.label} x={i * (bw + gap)} y={H - h} width={bw} height={h} rx="2.5" fill={color} opacity={d.value === 0 ? 0.12 : 0.9}>
              <title>{`${short(d.label)}: ${d.value}`}</title>
            </rect>
          );
        })}
      </svg>
      <div className="mt-1.5 flex justify-between text-[10.5px] text-text-faint">
        <span>{data[0] ? short(data[0].label) : ""}</span>
        <span>{data.length > 1 ? short(data[data.length - 1].label) : ""}</span>
      </div>
    </div>
  );
}

export function Donut({ segments, size = 132, center }: { segments: { label: string; value: number; color: string }[]; size?: number; center?: ReactNode }) {
  const total = segments.reduce((s, x) => s + x.value, 0);
  const r = 46;
  const c = 2 * Math.PI * r;
  let offset = 0;
  return (
    <div className="flex flex-wrap items-center gap-5">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg viewBox="0 0 120 120" width={size} height={size} role="img" aria-label={`Breakdown: ${segments.map((s) => `${s.label} ${s.value}`).join(", ")}`}>
          <circle cx="60" cy="60" r={r} fill="none" stroke="var(--color-line)" strokeWidth="14" />
          {total > 0 &&
            segments.map((s) => {
              const len = (s.value / total) * c;
              const el = (
                <circle key={s.label} cx="60" cy="60" r={r} fill="none" stroke={s.color} strokeWidth="14" strokeDasharray={`${Math.max(0, len - 1.5)} ${c - Math.max(0, len - 1.5)}`} strokeDashoffset={-offset} transform="rotate(-90 60 60)">
                  <title>{`${s.label}: ${s.value}`}</title>
                </circle>
              );
              offset += len;
              return el;
            })}
        </svg>
        <div className="absolute inset-0 grid place-items-center text-center">{center}</div>
      </div>
      <ul className="min-w-[140px] flex-1 space-y-1.5 text-[13px]">
        {segments.map((s) => (
          <li key={s.label} className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2 text-text-muted">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} />
              {s.label}
            </span>
            <span className="font-semibold text-text tabular-nums">{s.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function BarList({ rows, color = "var(--color-text)", unit = "" }: { rows: { label: ReactNode; value: number; sub?: ReactNode; color?: string }[]; color?: string; unit?: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="space-y-3">
      {rows.map((r, i) => (
        <li key={i}>
          <div className="flex items-baseline justify-between gap-3 text-[13px]">
            <span className="min-w-0 truncate text-text">{r.label}</span>
            <span className="shrink-0 font-semibold text-text tabular-nums">
              {r.value}
              {unit}
              {r.sub && <span className="ml-2 font-normal text-text-faint">{r.sub}</span>}
            </span>
          </div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-canvas">
            <div className="h-full rounded-full" style={{ width: `${Math.max(2, (r.value / max) * 100)}%`, background: r.color ?? color }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function ChartLegend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-text-muted">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full" style={{ background: i.color }} />
          {i.label}
        </li>
      ))}
    </ul>
  );
}

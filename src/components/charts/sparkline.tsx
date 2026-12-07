// Compact trend line. Daily visibility values swing hard (a prompt is either
// mentioned or not on a given day), so raw points read as noise at this size:
// values are averaged into a handful of buckets and drawn as a smooth curve
// with a soft fill, which shows direction without pretending to be precise.

/** Averages values down to at most `max` buckets, preserving overall shape. */
function bucket(values: number[], max: number): number[] {
  if (values.length <= max) return values;
  const size = values.length / max;
  return Array.from({ length: max }, (_, i) => {
    const slice = values.slice(Math.floor(i * size), Math.max(Math.floor((i + 1) * size), Math.floor(i * size) + 1));
    return slice.reduce((sum, v) => sum + v, 0) / slice.length;
  });
}

/** Catmull-Rom through the points, emitted as cubic béziers. */
function smoothPath(points: [number, number][], minY: number, maxY: number) {
  if (points.length < 2) return "";
  const clamp = (y: number) => Math.min(maxY, Math.max(minY, y));
  let d = `M${points[0][0].toFixed(2)},${points[0][1].toFixed(2)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] ?? p2;
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = clamp(p1[1] + (p2[1] - p0[1]) / 6);
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = clamp(p2[1] - (p3[1] - p1[1]) / 6);
    d += ` C${c1x.toFixed(2)},${c1y.toFixed(2)} ${c2x.toFixed(2)},${c2y.toFixed(2)} ${p2[0].toFixed(2)},${p2[1].toFixed(2)}`;
  }
  return d;
}

/** Stable per-instance id (no hooks - this file is imported by server components too). */
function gradientId(values: number[], color: string) {
  let hash = 0;
  for (const ch of `${color}|${values.join(",")}`) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return `spark-${hash.toString(36)}`;
}

export function Sparkline({
  values,
  color,
  height = 36,
  maxPoints = 12,
  fill = true,
  endDot = true,
}: {
  values: number[];
  color: string;
  height?: number;
  /** Noisy daily series are averaged down to this many points. */
  maxPoints?: number;
  fill?: boolean;
  endDot?: boolean;
}) {
  const W = 200;
  const pad = 4;

  if (values.length === 0) {
    return <svg viewBox={`0 0 ${W} ${height}`} className="block w-full" style={{ height }} />;
  }

  const series = bucket(values, maxPoints);
  const min = Math.min(...series);
  const max = Math.max(...series);
  const range = Math.max(max - min, 1);
  const top = pad;
  const bottom = height - pad;

  // A single point, or a flat line, draws as a calm baseline rather than a spike.
  if (series.length === 1 || max === min) {
    const y = height / 2;
    return (
      <svg viewBox={`0 0 ${W} ${height}`} preserveAspectRatio="none" className="block w-full" style={{ height }}>
        <line x1={0} x2={W} y1={y} y2={y} stroke={color} strokeWidth={1.75} strokeLinecap="round" opacity={0.45} vectorEffect="non-scaling-stroke" />
      </svg>
    );
  }

  const points: [number, number][] = series.map((v, i) => [
    (i / (series.length - 1)) * W,
    bottom - ((v - min) / range) * (bottom - top),
  ]);
  const line = smoothPath(points, top, bottom);
  const id = gradientId(series, color);
  const last = points[points.length - 1];

  return (
    <svg viewBox={`0 0 ${W} ${height}`} preserveAspectRatio="none" className="block w-full overflow-visible" style={{ height }}>
      {fill && (
        <>
          <defs>
            <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.22} />
              <stop offset="100%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <path d={`${line} L${W},${height} L0,${height} Z`} fill={`url(#${id})`} />
        </>
      )}
      <path d={line} fill="none" stroke={color} strokeWidth={1.75} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      {endDot && (
        <circle cx={last[0]} cy={last[1]} r={2.5} fill={color} stroke="var(--color-paper)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
      )}
    </svg>
  );
}

export function SentimentMeter({
  positive,
  neutral,
  negative,
}: {
  positive: number;
  neutral: number;
  negative: number;
}) {
  return (
    <div className="flex h-2 w-full overflow-hidden rounded-full">
      <div style={{ width: `${positive}%`, backgroundColor: "var(--color-chart-positive)" }} />
      <div style={{ width: `${neutral}%`, backgroundColor: "var(--color-chart-neutral)" }} />
      <div style={{ width: `${negative}%`, backgroundColor: "var(--color-chart-negative)" }} />
    </div>
  );
}

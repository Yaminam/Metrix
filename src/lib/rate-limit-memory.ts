// Per-process fixed-window limiter used only when the database limiter errors.
// It is weaker than the shared one (each server instance counts on its own), but
// unlike failing open it still stops a brute-force loop while the database is down.
const buckets = new Map<string, { count: number; resetAt: number }>();
const MAX_KEYS = 5000;

export function memoryRateLimit(key: string, max: number, windowSeconds: number, now = Date.now()): boolean {
  if (buckets.size > MAX_KEYS) {
    for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k);
    // Still full of live keys: drop the oldest half rather than growing without bound.
    if (buckets.size > MAX_KEYS) {
      let i = 0;
      for (const k of buckets.keys()) {
        if (i++ >= MAX_KEYS / 2) break;
        buckets.delete(k);
      }
    }
  }
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowSeconds * 1000 });
    return true;
  }
  bucket.count += 1;
  return bucket.count <= max;
}

/** Test helper. */
export function resetMemoryRateLimit() {
  buckets.clear();
}

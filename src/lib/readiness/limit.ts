// In-memory rate limit for the public checker. Per process, which is enough here:
// the goal is to stop one connection using the tool as a scanner or a crawler proxy,
// not to be an exact global counter. Nothing about the domain is stored.

const HOUR_MS = 3_600_000;
const PER_IP = 8;
const GLOBAL = 300;

const perIp = new Map<string, number[]>();
let global: number[] = [];

function prune(list: number[], now: number) {
  while (list.length && now - list[0] > HOUR_MS) list.shift();
}

/** Records one attempt. Returns false when the caller is over a limit. */
export function allowReadinessCheck(ip: string, now = Date.now()): boolean {
  prune(global, now);
  if (global.length >= GLOBAL) return false;
  const list = perIp.get(ip) ?? [];
  prune(list, now);
  if (list.length >= PER_IP) {
    perIp.set(ip, list);
    return false;
  }
  list.push(now);
  perIp.set(ip, list);
  global.push(now);
  // Keep the map from growing without bound.
  if (perIp.size > 5000) {
    for (const [k, v] of perIp) {
      prune(v, now);
      if (!v.length) perIp.delete(k);
    }
  }
  return true;
}

export function resetReadinessLimits() {
  perIp.clear();
  global = [];
}

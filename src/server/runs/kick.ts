import "server-only";
/**
 * Asks the app to continue a run in a fresh request. Fire-and-forget: the worker
 * route holds the connection open for the whole slice, so we only wait long enough
 * to notice an immediate connection failure. Returns false when it could not be sent.
 */
export function workerUrl(): string {
  const base = (process.env.NEXT_PUBLIC_SITE_URL || "").replace(/\/$/, "") || `http://127.0.0.1:${process.env.PORT || 3000}`;
  return `${base}/api/runs/worker`;
}

export async function kickWorker(runId: string): Promise<boolean> {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    console.error("kickWorker: CRON_SECRET is not set");
    return false;
  }
  return new Promise<boolean>((resolve) => {
    const timer = setTimeout(() => resolve(true), 1000);
    fetch(workerUrl(), {
      method: "POST",
      headers: { authorization: `Bearer ${secret}`, "content-type": "application/json" },
      body: JSON.stringify({ runId }),
    })
      .then((res) => {
        // Only an early rejection (bad secret, wrong route) reaches here before the timer.
        if (!res.ok) {
          clearTimeout(timer);
          console.error("kickWorker: worker answered", res.status);
          resolve(false);
        }
      })
      .catch((err) => {
        clearTimeout(timer);
        console.error("kickWorker failed:", err instanceof Error ? err.message : err);
        resolve(false);
      });
  });
}

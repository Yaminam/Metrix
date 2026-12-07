// PostgREST puts `.in()` filter values in the request URL. A few hundred UUIDs
// push that URL past the gateway's size limit and the request fails outright
// ("fetch failed" after a long wait), which silently empties whatever relied
// on it. Split large id lists into several smaller requests and merge rows.

const DEFAULT_CHUNK_SIZE = 100;

type RowsResult<T> = { data: T[] | null; error: unknown };
type CountResult = { count: number | null; error: unknown };

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/** Runs `query` once per chunk of `ids` and concatenates the returned rows. */
export async function selectInChunks<T>(
  ids: string[],
  query: (chunkIds: string[]) => PromiseLike<RowsResult<T>>,
  chunkSize = DEFAULT_CHUNK_SIZE,
): Promise<T[]> {
  if (ids.length === 0) return [];
  const results = await Promise.all(chunk(ids, chunkSize).map((c) => query(c)));
  return results.flatMap((r) => r.data ?? []);
}

/** Runs a `{ count: "exact", head: true }` query once per chunk and sums the counts. */
export async function countInChunks(
  ids: string[],
  query: (chunkIds: string[]) => PromiseLike<CountResult>,
  chunkSize = DEFAULT_CHUNK_SIZE,
): Promise<number> {
  if (ids.length === 0) return 0;
  const results = await Promise.all(chunk(ids, chunkSize).map((c) => query(c)));
  return results.reduce((sum, r) => sum + (r.count ?? 0), 0);
}

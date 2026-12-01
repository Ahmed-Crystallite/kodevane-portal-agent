/**
 * A run that is still "queued" or "running" after this long has stopped (the GitHub job has a
 * 10 minute timeout, plus time waiting behind another run). Pages show it as stopped, and the next
 * "Run now" marks it failed so it never blocks the demo.
 */
export const STALE_MS = 20 * 60_000;

export function isStale(run: { status: string; created_at: string }, now = Date.now()) {
  return (run.status === "queued" || run.status === "running") && now - new Date(run.created_at).getTime() > STALE_MS;
}

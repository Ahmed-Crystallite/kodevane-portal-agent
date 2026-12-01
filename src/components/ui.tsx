import type { RunRow } from "@/lib/db";
import { isStale } from "@/lib/stale";

type Shown = RunRow["status"] | "stalled";

const STATUS: Record<Shown, { label: string; cls: string }> = {
  queued: { label: "Starting", cls: "text-info" },
  running: { label: "Running", cls: "text-info" },
  succeeded: { label: "Done", cls: "text-ok" },
  failed: { label: "Failed", cls: "text-bad" },
  awaiting_approval: { label: "Needs OK", cls: "text-warn" },
  stalled: { label: "Stopped", cls: "text-bad" },
};

/** True while a run is genuinely in progress (not one that stopped without reporting back). */
export function isLive(run: Pick<RunRow, "status" | "created_at">) {
  return (run.status === "queued" || run.status === "running") && !isStale(run);
}

/** A small inked status mark, like a stamp on a ledger line. */
export function StatusMark({ run, big = false }: { run: Pick<RunRow, "status" | "created_at">; big?: boolean }) {
  const shown: Shown = isStale(run) ? "stalled" : run.status;
  const s = STATUS[shown];
  if (big) {
    return (
      <span className={`stamp rotate-[-3deg] px-3 py-1.5 text-sm ${s.cls}`}>
        {isLive(run) && <span className="size-2 animate-pulse rounded-full bg-current" aria-hidden />}
        {s.label}
      </span>
    );
  }
  return <span className={`mark ${s.cls}`}>{s.label}</span>;
}

export const TRIGGER: Record<RunRow["trigger"], string> = {
  schedule: "Daily schedule",
  manual: "Run now",
  approval: "After approval",
};

/** "3 min ago" style time, rendered on the server. */
export function ago(iso: string, now = Date.now()) {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} d ago`;
}

export function duration(run: Pick<RunRow, "started_at" | "finished_at">) {
  if (!run.started_at || !run.finished_at) return null;
  const s = Math.round((new Date(run.finished_at).getTime() - new Date(run.started_at).getTime()) / 1000);
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`;
}

/** Docket number shown for a run: the first 8 characters of its id. */
export const docketNo = (id: string) => id.slice(0, 8).toUpperCase();

/** "2026-11-28 06:15 UTC" */
export const stamp = (iso: string) => `${new Date(iso).toISOString().slice(0, 16).replace("T", " ")} UTC`;

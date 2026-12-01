/**
 * Runs only when the GitHub job failed or was cancelled before the agent could report back
 * (e.g. the install step broke, or the job hit its timeout). Marks the run and its approval as failed,
 * so the dashboard does not show it as still running.
 */
import { createClient } from "@supabase/supabase-js";

const runId = process.env.RUN_ID ?? "";
const approvalId = process.env.APPROVAL_ID ?? "";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

if (url && key && uuid.test(runId)) {
  const db = createClient(url, key, { auth: { persistSession: false } });
  await db
    .from("pa_runs")
    .update({ status: "failed", error: "The cloud job stopped before the agent finished.", finished_at: new Date().toISOString() })
    .eq("id", runId)
    .in("status", ["queued", "running"]);
  if (uuid.test(approvalId)) await db.from("pa_approvals").update({ status: "failed" }).eq("id", approvalId).eq("status", "approved");
  console.log(`Marked run ${runId} as failed.`);
}

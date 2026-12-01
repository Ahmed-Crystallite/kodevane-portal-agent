"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { dispatchAgent } from "@/lib/github";
import { allow, allowIp } from "@/lib/ratelimit";
import { SEED_STOCK } from "@/lib/seed";
import { STALE_MS } from "@/lib/stale";

export type ActionState = { error?: string; ok?: string } | undefined;

/**
 * Marks runs that stopped without reporting back (e.g. the cloud job never started) as failed,
 * then says whether a run is still genuinely in progress.
 */
async function busy() {
  const cutoff = new Date(Date.now() - STALE_MS).toISOString();
  await db()
    .from("pa_runs")
    .update({ status: "failed", error: "The run stopped without reporting back.", finished_at: new Date().toISOString() })
    .in("status", ["queued", "running"])
    .lt("created_at", cutoff);
  await db().from("pa_approvals").update({ status: "failed" }).eq("status", "approved").lt("decided_at", cutoff);
  const { count } = await db().from("pa_runs").select("id", { count: "exact", head: true }).in("status", ["queued", "running"]);
  return (count ?? 0) > 0;
}

/** Cloud runs a day for the whole demo (runs from "Run now" and from approvals). Keeps GitHub minutes and AI spend bounded. */
const DAILY_RUNS = 30;

/** Inserts a run row. A unique index allows only one queued or running run, so two clicks cannot start two runs. */
async function claimRun(trigger: "manual" | "approval") {
  const { data, error } = await db().from("pa_runs").insert({ trigger }).select("id").single();
  if (error?.code === "23505") return { busy: true as const };
  if (error || !data) return { error: "Could not start the agent. Try again in a minute." };
  return { id: data.id as string };
}

/** "Run the agent now" on the dashboard. */
export async function runNow(): Promise<ActionState> {
  if (await busy()) return { error: "The agent is already running. Open the run below to watch it." };
  if (!(await allowIp("run:ip", 60 * 60, 3))) return { error: "You have started a few runs already. Try again in an hour, or open a recent run below." };
  if (!(await allow("agent:all", "day", 24 * 60 * 60, DAILY_RUNS))) return { error: "The demo has reached today's run limit. Open a recent run below, or come back tomorrow." };

  const run = await claimRun("manual");
  if ("busy" in run) return { error: "The agent is already running. Open the run below to watch it." };
  if ("error" in run) return { error: run.error };
  const failed = await dispatchAgent({ run_id: run.id });
  if (failed) {
    await db().from("pa_runs").update({ status: "failed", error: failed, finished_at: new Date().toISOString() }).eq("id", run.id);
    return { error: failed };
  }
  redirect(`/runs/${run.id}`);
}

/** Switches the portal between its classic layout and the redesign. */
export async function setLayout(_: ActionState, formData: FormData): Promise<ActionState> {
  const layout = formData.get("layout") === "redesign" ? "redesign" : "classic";
  if (!(await allowIp("layout:ip", 10 * 60, 20))) return { error: "Too many switches. Try again in a few minutes." };
  const { error } = await db().from("pa_settings").update({ layout, updated_at: new Date().toISOString() }).eq("id", 1);
  if (error) return { error: "Could not switch the layout." };
  revalidatePath("/");
  return { ok: layout === "redesign" ? "The portal now uses its redesign. Run the agent to watch it adapt." : "The portal is back to its classic layout." };
}

/** Puts the demo stock back to its starting numbers, so there is something to restock. */
export async function resetStock(): Promise<ActionState> {
  if (!(await allowIp("reset:ip", 60 * 60, 4)) || !(await allow("reset:all", "day", 24 * 60 * 60, 40))) return { error: "Stock was reset a lot recently. Try again later." };
  const now = new Date().toISOString();
  const results = await Promise.all(
    SEED_STOCK.map((s) => db().from("pa_stock").update({ qty: s.qty, updated_at: now, updated_by: "reset" }).eq("sku", s.sku)),
  );
  if (results.some((r) => r.error)) return { error: "Could not reset the stock." };
  revalidatePath("/");
  return { ok: "Stock is back to its starting levels. A few items are below their reorder level again, so the next run will ask to restock them." };
}

const decision = z.object({ id: z.uuid(), approve: z.enum(["yes", "no"]) });

/** A person approves or rejects the restock the agent prepared. Approval starts a new run that posts it. */
export async function decide(_: ActionState, formData: FormData): Promise<ActionState> {
  const p = decision.safeParse({ id: formData.get("id"), approve: formData.get("approve") });
  if (!p.success) return { error: "Invalid request." };
  if (!(await allowIp("decide:ip", 60 * 60, 6))) return { error: "Too many decisions from here. Try again later." };
  const now = new Date().toISOString();

  if (p.data.approve === "no") {
    const { data: row } = await db()
      .from("pa_approvals")
      .update({ status: "rejected", decided_at: now })
      .eq("id", p.data.id)
      .eq("status", "pending")
      .select("id, run_id")
      .maybeSingle();
    if (!row) return { error: "This request was already decided." };
    await db().from("pa_runs").update({ status: "succeeded" }).eq("id", row.run_id).eq("status", "awaiting_approval");
    revalidatePath("/");
    return { ok: "Rejected. Nothing was changed in the portal." };
  }

  if (await busy()) return { error: "The agent is busy right now. Approve again in a minute." };
  if (!(await allow("agent:all", "day", 24 * 60 * 60, DAILY_RUNS))) return { error: "The demo has reached today's run limit. Come back tomorrow." };

  // Take the single active-run slot first, then decide; only a pending request can be approved, and only once.
  const run = await claimRun("approval");
  if ("busy" in run) return { error: "The agent is busy right now. Approve again in a minute." };
  if ("error" in run) return { error: run.error };
  const { data: row } = await db()
    .from("pa_approvals")
    .update({ status: "approved", decided_at: now, executed_run_id: run.id })
    .eq("id", p.data.id)
    .eq("status", "pending")
    .select("id, run_id")
    .maybeSingle();
  if (!row) {
    await db().from("pa_runs").delete().eq("id", run.id);
    return { error: "This request was already decided." };
  }
  await db().from("pa_runs").update({ status: "succeeded" }).eq("id", row.run_id).eq("status", "awaiting_approval");

  const failed = await dispatchAgent({ run_id: run.id, approval_id: row.id });
  if (failed) {
    await db().from("pa_runs").update({ status: "failed", error: failed, finished_at: new Date().toISOString() }).eq("id", run.id);
    await db().from("pa_approvals").update({ status: "failed" }).eq("id", row.id);
    return { error: failed };
  }
  redirect(`/runs/${run.id}`);
}

import "server-only";
import { connection } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export type Layout = "classic" | "redesign";

export type StockRow = {
  sku: string;
  name: string;
  qty: number;
  reorder_level: number;
  reorder_qty: number;
  updated_at: string;
  updated_by: string;
};

export type OrderOut = { po: string; placed: string; customer: string; sku: string; qty: number; price: number; total: number; status: string };

export type RestockLine = { sku: string; name: string; qty: number; reorder_level: number; add: number };

export type RunRow = {
  id: string;
  trigger: "schedule" | "manual" | "approval";
  status: "queued" | "running" | "succeeded" | "failed" | "awaiting_approval";
  layout: Layout | null;
  orders_count: number | null;
  healed_count: number;
  sheet_rows: number | null;
  error: string | null;
  output: { orders?: OrderOut[]; lowStock?: RestockLine[]; restocked?: RestockLine[] } | null;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
};

export type StepRow = {
  id: number;
  run_id: string;
  idx: number;
  name: string;
  status: "ok" | "healed" | "retried" | "failed" | "skipped";
  detail: string | null;
  screenshot: string | null;
  ms: number | null;
  created_at: string;
};

export type ApprovalRow = {
  id: string;
  run_id: string;
  action: "restock";
  payload: RestockLine[];
  status: "pending" | "approved" | "rejected" | "done" | "failed";
  decided_at: string | null;
  executed_run_id: string | null;
  created_at: string;
};

let client: SupabaseClient | undefined;

/** Server-side Supabase client with the secret key. Never import this into client components. */
export function db() {
  if (!client) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SECRET_KEY;
    if (!url || !key) throw new Error("Supabase is not configured (NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY).");
    client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  }
  return client;
}

export async function getLayout(): Promise<Layout> {
  await connection(); // the layout can change at any moment, so pages that use it render per request
  const { data } = await db().from("pa_settings").select("layout").eq("id", 1).maybeSingle();
  return data?.layout === "redesign" ? "redesign" : "classic";
}

/** Public URL of a step screenshot in the run-shots bucket. */
export function shotUrl(path: string | null) {
  if (!path) return null;
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/run-shots/${path}`;
}

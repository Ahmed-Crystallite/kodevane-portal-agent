"use server";

import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { allowIp } from "@/lib/ratelimit";
import { endSession, getRole, same, startSession } from "@/lib/session";

/** Login form. The classic and redesigned layouts name their fields differently. */
export async function login(formData: FormData) {
  const user = String(formData.get("userid") ?? formData.get("email") ?? "").trim().toLowerCase();
  const pass = String(formData.get("pwd") ?? formData.get("passcode") ?? "");
  // Per network (IPv6 by /64). The password is long and random, so guessing is hopeless even across many
  // networks; a global cap would only let someone lock the agent out.
  if (!(await allowIp("portal:login", 10 * 60, 10))) redirect("/portal/login?e=busy");
  const okUser = same(user, (process.env.PORTAL_USER ?? "").toLowerCase());
  const okPass = same(pass, process.env.PORTAL_PASSWORD ?? "");
  if (!process.env.PORTAL_PASSWORD || !okUser || !okPass) redirect("/portal/login?e=bad");
  await startSession("agent");
  redirect("/portal");
}

/** "Look inside the portal" on the dashboard: a read-only session for website visitors. */
export async function visit() {
  if (!(await allowIp("portal:visit", 10 * 60, 30))) redirect("/?e=busy");
  await startSession("viewer");
  redirect("/portal");
}

export async function logout() {
  await endSession();
  redirect("/portal/login");
}

/** Goods received: adds units to a SKU. Only the agent's session may post. */
export async function receiveStock(formData: FormData) {
  if ((await getRole()) !== "agent") redirect("/portal/stock?e=readonly");
  const sku = String(formData.get("sku") ?? formData.get("item") ?? "");
  const add = Number(formData.get("qty") ?? formData.get("units") ?? "");
  if (!/^[A-Z]{2}-\d{3}$/.test(sku) || !Number.isInteger(add) || add < 1 || add > 10000) redirect("/portal/stock?e=invalid");
  if (!(await allowIp("portal:receive", 10 * 60, 60))) redirect("/portal/stock?e=busy");

  const { data: row } = await db().from("pa_stock").select("qty").eq("sku", sku).maybeSingle();
  if (!row) redirect("/portal/stock?e=invalid");
  const qty = Math.min(100000, row.qty + add);
  const { error } = await db().from("pa_stock").update({ qty, updated_at: new Date().toISOString(), updated_by: "agent" }).eq("sku", sku);
  if (error) redirect("/portal/stock?e=failed");
  redirect(`/portal/stock?ok=${sku}&n=${add}`);
}

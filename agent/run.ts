/**
 * The portal agent. Run with: node --experimental-strip-types agent/run.ts
 *
 * Daily sync: log in, open Orders, copy every order from every page, check the numbers,
 * append new rows to Google Sheets, then read Inventory and ask for approval to restock what is low.
 * Approval run (APPROVAL_ID set): log in and post the approved stock receipts, then verify them.
 */
import { createClient } from "@supabase/supabase-js";
import { chromium, type Page } from "playwright";
import { find, mapColumns, readCount, usage } from "./heal.ts";
import { Recorder, type StepCtx } from "./recorder.ts";

type Order = { po: string; placed: string; customer: string; sku: string; qty: number; price: number; total: number; status: string };
type Line = { sku: string; name: string; qty: number; reorder_level: number; add: number };

function need(key: string) {
  const v = process.env[key];
  if (!v) throw new Error(`Missing environment variable ${key}.`);
  return v;
}

const SITE = need("SITE_URL").replace(/\/$/, "");
const db = createClient(need("NEXT_PUBLIC_SUPABASE_URL"), need("SUPABASE_SECRET_KEY"), { auth: { persistSession: false } });

const num = (s: string) => Number(s.replace(/[^0-9.-]/g, ""));

/** Uses a control found by `find`, recording on the step whether AI had to locate it. */
async function act(page: Page, ctx: StepCtx, task: string, action: "click" | "fill" | "select", known: string[], value?: string, secret = false) {
  const f = await find(page, task, action, known, { secret });
  if (!f) throw new Error(`Nothing to ${task}.`);
  if (f.healed) ctx.healed(f.how);
  if (action === "click") await f.loc.click();
  else if (action === "fill") await f.loc.fill(value ?? "");
  else await f.loc.selectOption(value ?? "");
}

async function readTable(page: Page) {
  // The data table is the one with a header row (the classic layout also uses tables for page layout).
  const table = page.locator("table:has(> thead)").last();
  const headers = (await table.locator("thead th").allInnerTexts()).map((h) => h.trim());
  const rows = await table.locator("tbody tr").evaluateAll((trs) => trs.map((tr) => [...tr.querySelectorAll("td")].map((td) => (td.textContent ?? "").trim())));
  return { headers, rows };
}

async function login(rec: Recorder, page: Page) {
  await rec.step("Open the portal and sign in", async (ctx) => {
    await page.goto(`${SITE}/portal/login`, { waitUntil: "load" });
    // The password goes from the secret store straight into the field. It is never logged or sent to the AI model.
    await act(page, ctx, "type the user ID or email to sign in", "fill", ["#userid"], need("PORTAL_USER"));
    await act(page, ctx, "type the password", "fill", ["#pwd"], need("PORTAL_PASSWORD"), true);
    await act(page, ctx, "submit the sign-in form", "click", ['input[type="submit"][value="Sign In"]']);
    await page.waitForURL((u) => !u.pathname.endsWith("/login"), { timeout: 15_000 }).catch(() => {});
    if (page.url().includes("/login")) throw new Error("The portal did not accept the login.");
    ctx.note("Signed in with credentials from the secret store.");
  }, { retries: 0 });
}

async function syncOrders(rec: Recorder, page: Page, runId: string) {
  await rec.step("Open the orders list", async (ctx) => {
    await act(page, ctx, "open the list of today's purchase orders", "click", ['a:text-is("Orders")']);
    await page.waitForURL(/\/portal\/orders/, { timeout: 15_000 });
  });

  const expected = await rec.step("Read how many orders there are today", async (ctx) => {
    const c = await readCount(page, [/Records\s+\d+\s*-\s*\d+\s+of\s+(\d+)/i], "the total number of orders today");
    if (c.healed) ctx.healed(`AI read the total from the page text: ${c.value}.`);
    else ctx.note(`The page says ${c.value} orders.`);
    return c.value;
  });

  const orders: Order[] = [];
  let pageNo = 1;
  while (true) {
    const got = await rec.step(`Copy orders from page ${pageNo}`, async (ctx) => {
      const { headers, rows } = await readTable(page);
      const cols = await mapColumns(headers, {
        po: { known: ["PO #"], meaning: "purchase order number" },
        placed: { known: ["Date"], meaning: "date and time the order was placed" },
        customer: { known: ["Customer"], meaning: "customer or buyer name" },
        sku: { known: ["Item"], meaning: "item code / SKU" },
        qty: { known: ["Qty"], meaning: "quantity ordered" },
        price: { known: ["Unit Price"], meaning: "price per unit" },
        total: { known: ["Amount"], meaning: "order total amount" },
        status: { known: ["Status"], meaning: "order status" },
      });
      if (cols.healed) ctx.healed(cols.how);
      else if (cols.how.startsWith("Reused")) ctx.note(`${cols.how}.`);
      const m = cols.map;
      const list = rows.map((r) => ({
        po: r[m.po],
        placed: r[m.placed],
        customer: r[m.customer],
        sku: r[m.sku],
        qty: num(r[m.qty]),
        price: num(r[m.price]),
        total: num(r[m.total]),
        status: r[m.status],
      }));
      ctx.note(`${list.length} rows.`);
      return list;
    });
    orders.push(...got);
    if (orders.length >= expected) break;

    const moved = await rec.step(`Go to page ${pageNo + 1}`, async (ctx) => {
      const f = await find(page, "go to the next page of orders (older orders)", "click", ['a:text-is("Next >")'], { optional: true });
      if (!f) return false;
      if (f.healed) ctx.healed(f.how);
      const before = page.url();
      await f.loc.click();
      await page.waitForURL((u) => u.toString() !== before, { timeout: 15_000 });
      return true;
    });
    if (!moved) break;
    pageNo += 1;
    if (pageNo > 20) throw new Error("Too many pages; stopping to be safe.");
  }

  const clean = await rec.step("Check the numbers", async (ctx) => {
    const seen = new Set<string>();
    const problems: string[] = [];
    const unique = orders.filter((o) => (seen.has(o.po) ? false : (seen.add(o.po), true)));
    if (unique.length !== orders.length) problems.push(`${orders.length - unique.length} duplicate rows removed`);
    for (const o of unique) {
      if (!/^PO-\d{6}-\d{3}$/.test(o.po)) problems.push(`odd order number ${o.po}`);
      if (Math.abs(o.qty * o.price - o.total) > 0.011) problems.push(`${o.po} total does not add up`);
    }
    if (unique.length !== expected) throw new Error(`Copied ${unique.length} orders but the portal says ${expected}.`);
    const bad = problems.filter((p) => !p.includes("duplicate"));
    if (bad.length) throw new Error(`Data check failed: ${bad.slice(0, 3).join("; ")}.`);
    ctx.note(`${unique.length} orders, every total re-added and matches.${problems.length ? ` ${problems.join("; ")}.` : ""}`);
    return unique;
  }, { retries: 0, shot: false });

  const added = await (async () => {
    const url = process.env.SHEET_WEBHOOK_URL;
    if (!url) {
      await rec.skipped("Save new orders to Google Sheets", "No sheet connected.");
      return null;
    }
    return rec.step("Save new orders to Google Sheets", async (ctx) => {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ secret: need("SHEET_WEBHOOK_SECRET"), runId, rows: clean }),
        redirect: "follow",
      });
      const body = (await res.json().catch(() => null)) as { added?: number; skipped?: number; error?: string } | null;
      if (!res.ok || !body || body.error || typeof body.added !== "number") throw new Error(body?.error ?? `The sheet answered ${res.status}.`);
      ctx.note(`${body.added} new rows added, ${body.skipped ?? 0} already in the sheet.`);
      return body.added;
    }, { shot: false });
  })();

  return { orders: clean, added };
}

async function readStock(rec: Recorder, page: Page) {
  await rec.step("Open the inventory page", async (ctx) => {
    await act(page, ctx, "open the inventory / stock levels page", "click", ['a:text-is("Inventory")']);
    await page.waitForURL(/\/portal\/stock/, { timeout: 15_000 });
  });
  return rec.step("Read stock levels", async (ctx) => {
    const { headers, rows } = await readTable(page);
    const cols = await mapColumns(headers, {
      sku: { known: ["SKU"], meaning: "item code / SKU" },
      name: { known: ["Description"], meaning: "product name or description" },
      qty: { known: ["On Hand"], meaning: "units currently in stock" },
      level: { known: ["Reorder Level"], meaning: "minimum / reorder level" },
    });
    if (cols.healed) ctx.healed(cols.how);
    const m = cols.map;
    const stock = rows.map((r) => ({ sku: r[m.sku], name: r[m.name], qty: num(r[m.qty]), reorder_level: num(r[m.level]) }));
    const low = stock.filter((s) => s.qty < s.reorder_level);
    ctx.note(`${stock.length} items, ${low.length} below the reorder level${low.length ? `: ${low.map((s) => s.sku).join(", ")}` : ""}.`);
    return stock;
  });
}

/** Proposes receipts that bring each low item to twice its reorder level, rounded up to 10. */
function restockPlan(stock: { sku: string; name: string; qty: number; reorder_level: number }[]): Line[] {
  return stock
    .filter((s) => s.qty < s.reorder_level)
    .map((s) => ({ ...s, add: Math.ceil((s.reorder_level * 2 - s.qty) / 10) * 10 }));
}

async function postReceipts(rec: Recorder, page: Page, lines: Line[]) {
  const done: Line[] = [];
  for (const l of lines) {
    await rec.step(`Post receipt: ${l.sku} +${l.add}`, async (ctx) => {
      const before = (await readStockQty(page, l.sku)) ?? 0;
      await act(page, ctx, "choose which item received stock", "select", ["select#sku"], l.sku);
      await act(page, ctx, "type the quantity received", "fill", ["input#qty"], String(l.add));
      const url = page.url();
      await act(page, ctx, "submit the stock receipt", "click", ['input[type="submit"][value="Post Receipt"]']);
      await page.waitForURL((u) => u.toString() !== url && u.searchParams.get("ok") === l.sku, { timeout: 15_000 });
      const after = await readStockQty(page, l.sku);
      if (after !== before + l.add) throw new Error(`Expected ${before + l.add} on hand after the receipt, the portal shows ${after}.`);
      ctx.note(`On hand went from ${before} to ${after}. Verified in the portal.`);
    }, { retries: 0 });
    done.push(l);
  }
  return done;
}

async function readStockQty(page: Page, sku: string) {
  const { headers, rows } = await readTable(page);
  const cols = await mapColumns(headers, {
    sku: { known: ["SKU"], meaning: "item code / SKU" },
    qty: { known: ["On Hand"], meaning: "units currently in stock" },
  });
  const row = rows.find((r) => r[cols.map.sku] === sku);
  return row ? num(row[cols.map.qty]) : null;
}

async function alert(subject: string, text: string) {
  const key = process.env.RESEND_API_KEY;
  const to = process.env.ALERT_EMAIL;
  if (!key || !to) return;
  await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: "Portal Agent <onboarding@resend.dev>", to: [to], subject, text }),
  }).catch(() => {});
}

const KEEP_DAYS = 30;
const STALE_MINUTES = 20; // same as src/lib/stale.ts

/** Marks runs that never reported back as failed, and deletes runs and screenshots older than KEEP_DAYS. */
async function prune() {
  const now = Date.now();
  const stale = new Date(now - STALE_MINUTES * 60_000).toISOString();
  await db
    .from("pa_runs")
    .update({ status: "failed", error: "The run stopped without reporting back.", finished_at: new Date().toISOString() })
    .in("status", ["queued", "running"])
    .lt("created_at", stale);
  await db.from("pa_approvals").update({ status: "failed" }).eq("status", "approved").lt("decided_at", stale);

  const cutoff = new Date(now - KEEP_DAYS * 86_400_000).toISOString();
  const { data: old } = await db.from("pa_runs").select("id").lt("created_at", cutoff).limit(200);
  for (const { id } of old ?? []) {
    const { data: files } = await db.storage.from("run-shots").list(id, { limit: 100 });
    if (files?.length) await db.storage.from("run-shots").remove(files.map((f) => `${id}/${f.name}`));
  }
  // Steps and approvals go with their run (on delete cascade).
  if (old?.length) await db.from("pa_runs").delete().in("id", old.map((r) => r.id));
  if (old?.length) console.log(`Removed ${old.length} runs older than ${KEEP_DAYS} days.`);
}

async function main() {
  const approvalId = process.env.APPROVAL_ID || "";
  let runId = process.env.RUN_ID || "";
  if (!runId) {
    // Daily schedule: tidy up first, then take the single "active run" slot.
    await prune();
    const { data, error } = await db.from("pa_runs").insert({ trigger: "schedule" }).select("id").single();
    if (error?.code === "23505") {
      console.log("Another run is in progress; skipping the scheduled run.");
      return;
    }
    if (error || !data) throw new Error(`Could not create the run: ${error?.message}`);
    runId = data.id;
  }
  const { data: settings } = await db.from("pa_settings").select("layout").eq("id", 1).maybeSingle();
  await db.from("pa_runs").update({ status: "running", started_at: new Date().toISOString(), layout: settings?.layout ?? null }).eq("id", runId);

  const browser = await chromium.launch();
  // A fresh, isolated session for every run, allowed to talk to the portal only.
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  const origin = new URL(SITE).origin;
  await context.route("**/*", (route) => (new URL(route.request().url()).origin === origin ? route.continue() : route.abort()));
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);
  const rec = new Recorder(db, runId, page);

  try {
    if (approvalId) {
      const { data: appr } = await db.from("pa_approvals").select("*").eq("id", approvalId).maybeSingle();
      if (!appr || appr.status !== "approved" || appr.executed_run_id !== runId) throw new Error("This restock is not approved for this run.");
      await login(rec, page);
      await rec.step("Open the inventory page", async (ctx) => {
        await act(page, ctx, "open the inventory / stock levels page", "click", ['a:text-is("Inventory")']);
        await page.waitForURL(/\/portal\/stock/, { timeout: 15_000 });
      });
      const done = await postReceipts(rec, page, appr.payload as Line[]);
      await db.from("pa_approvals").update({ status: "done" }).eq("id", approvalId);
      await db
        .from("pa_runs")
        .update({ status: "succeeded", healed_count: rec.healedCount, output: { restocked: done }, finished_at: new Date().toISOString() })
        .eq("id", runId);
    } else {
      await login(rec, page);
      const { orders, added } = await syncOrders(rec, page, runId);
      const stock = await readStock(rec, page);
      const plan = restockPlan(stock);
      let status: "succeeded" | "awaiting_approval" = "succeeded";
      if (plan.length) {
        await rec.step("Ask a person to approve the restock", async (ctx) => {
          // Older requests nobody answered are replaced by this one.
          const { data: old } = await db.from("pa_approvals").update({ status: "rejected", decided_at: new Date().toISOString() }).eq("status", "pending").select("run_id");
          if (old?.length) await db.from("pa_runs").update({ status: "succeeded" }).in("id", old.map((o) => o.run_id)).eq("status", "awaiting_approval");
          const { error } = await db.from("pa_approvals").insert({ run_id: runId, action: "restock", payload: plan });
          if (error) throw new Error(error.message);
          ctx.note(`Prepared receipts for ${plan.map((p) => `${p.sku} +${p.add}`).join(", ")}. Nothing is posted until someone approves.`);
        }, { shot: false });
        status = "awaiting_approval";
      }
      await db
        .from("pa_runs")
        .update({
          status,
          orders_count: orders.length,
          sheet_rows: added,
          healed_count: rec.healedCount,
          output: { orders, lowStock: plan },
          finished_at: new Date().toISOString(),
        })
        .eq("id", runId);
    }
    console.log(`Run ${runId} finished. AI healing: ${usage.calls} calls, ${usage.tokens} tokens.`);
  } catch (e) {
    const message = (e as Error).message ?? String(e);
    await db.from("pa_runs").update({ status: "failed", error: message.slice(0, 500), healed_count: rec.healedCount, finished_at: new Date().toISOString() }).eq("id", runId);
    if (approvalId) await db.from("pa_approvals").update({ status: "failed" }).eq("id", approvalId);
    await alert("Portal agent run failed", `${message}\n\n${SITE}/runs/${runId}`);
    console.error(message);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
}

await main();

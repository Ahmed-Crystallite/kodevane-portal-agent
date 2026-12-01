/** Records each step of a run: status, details, timing and a screenshot, so the dashboard can replay it. */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Page } from "playwright";

type Status = "ok" | "healed" | "retried" | "failed" | "skipped";

export type StepCtx = {
  /** Adds a line to the step's description. */
  note: (line: string) => void;
  /** Marks the step as healed with AI and records how. */
  healed: (how: string) => void;
};

export class Recorder {
  idx = 0;
  healedCount = 0;
  db: SupabaseClient;
  runId: string;
  page: Page;

  constructor(db: SupabaseClient, runId: string, page: Page) {
    this.db = db;
    this.runId = runId;
    this.page = page;
  }

  private async shot(idx: number) {
    try {
      // Screenshots are public, so every field a value can be typed into is blacked out.
      const fields = this.page.locator('input:not([type="submit"]):not([type="button"]):not([type="hidden"]), textarea');
      const buf = await this.page.screenshot({ type: "jpeg", quality: 55, mask: [fields], maskColor: "#2a2622" });
      const path = `${this.runId}/${String(idx).padStart(2, "0")}.jpg`;
      const { error } = await this.db.storage.from("run-shots").upload(path, buf, { contentType: "image/jpeg", upsert: true });
      return error ? null : path;
    } catch {
      return null;
    }
  }

  private async save(idx: number, name: string, status: Status, detail: string, ms: number, withShot = true) {
    const screenshot = withShot ? await this.shot(idx) : null;
    await this.db.from("pa_steps").insert({ run_id: this.runId, idx, name, status, detail: detail.slice(0, 1200) || null, screenshot, ms });
    console.log(`[step ${idx}] ${status.toUpperCase()} ${name}${detail ? ` | ${detail}` : ""}`);
  }

  /** Runs one step, retrying once on failure. A step that still fails stops the run. */
  async step<T>(name: string, fn: (ctx: StepCtx) => Promise<T>, opts: { retries?: number; shot?: boolean } = {}): Promise<T> {
    const idx = ++this.idx;
    const started = Date.now();
    const retries = opts.retries ?? 1;
    let lastError: unknown;
    for (let attempt = 0; attempt <= retries; attempt++) {
      const notes: string[] = [];
      let healed = false;
      const ctx: StepCtx = {
        note: (l) => notes.push(l),
        healed: (how) => {
          healed = true;
          notes.push(how);
        },
      };
      try {
        const result = await fn(ctx);
        if (healed) this.healedCount += 1;
        const status: Status = healed ? "healed" : attempt > 0 ? "retried" : "ok";
        if (attempt > 0) notes.push(`First try failed: ${String((lastError as Error)?.message ?? lastError).slice(0, 200)}`);
        await this.save(idx, name, status, notes.join(" "), Date.now() - started, opts.shot ?? true);
        return result;
      } catch (e) {
        lastError = e;
        if (attempt < retries) await this.page.waitForTimeout(1500);
      }
    }
    const message = (lastError as Error)?.message ?? String(lastError);
    await this.save(idx, name, "failed", message, Date.now() - started);
    throw new Error(`${name}: ${message}`);
  }

  async skipped(name: string, why: string) {
    await this.save(++this.idx, name, "skipped", why, 0, false);
  }
}

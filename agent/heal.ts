/**
 * Self-healing element lookup.
 *
 * Each action first tries the selectors the agent was written with. When none match (the portal
 * changed), it lists the visible controls on the page and asks an OpenAI model which one does the job.
 * The model only sees labels, names and button texts: never typed values, never the password.
 */
import OpenAI from "openai";
import type { ElementHandle, Locator, Page } from "playwright";

/** A control the agent can use: a Locator for known selectors, the exact element for AI picks. */
export type Found = { loc: Locator | ElementHandle; healed: boolean; how: string };

const MODEL = process.env.OPENAI_MODEL || "gpt-5-mini";
let client: OpenAI | null | undefined;
function ai() {
  if (client === undefined) client = process.env.OPENAI_API_KEY ? new OpenAI() : null;
  return client;
}

/** Selectors for controls the AI found earlier in this run, by page and task. */
const memo = new Map<string, string>();
const CSS_ESCAPE = (s: string) => s.replace(/[^a-zA-Z0-9_-]/g, (c) => `\\${c}`);

/** Tokens used by healing in this run, reported in the run log. */
export const usage = { calls: 0, tokens: 0 };

async function ask<T>(system: string, user: unknown, schema: Record<string, unknown>): Promise<T> {
  const c = ai();
  if (!c) throw new Error("The page changed and AI healing is switched off (no OPENAI_API_KEY).");
  const res = await c.chat.completions.create({
    model: MODEL,
    messages: [
      { role: "system", content: system },
      { role: "user", content: JSON.stringify(user) },
    ],
    response_format: { type: "json_schema", json_schema: { name: "answer", strict: true, schema } },
  });
  usage.calls += 1;
  usage.tokens += res.usage?.total_tokens ?? 0;
  const text = res.choices[0]?.message?.content;
  if (!text) throw new Error("The AI model returned no answer.");
  return JSON.parse(text) as T;
}

type Control = {
  i: number;
  tag: string;
  type: string | null;
  name: string | null;
  id: string | null;
  text: string | null;
  label: string | null;
  placeholder: string | null;
  disabled: boolean;
};

const CONTROLS = "a,button,input,select,textarea,[role=button],[role=link],[role=tab]";

/**
 * Visible controls on the page. `i` is each control's position in document order among all
 * CONTROLS matches, so the answer can be clicked with locator(CONTROLS).nth(i) without
 * changing the page (tagging the DOM would interfere with the site's own scripts).
 */
async function controls(page: Page): Promise<Control[]> {
  return page.evaluate((selector) => {
    const els = [...document.querySelectorAll<HTMLElement>(selector)]
      .map((el, i) => ({ el, i }))
      .filter(({ el }) => {
        const r = el.getBoundingClientRect();
        const s = getComputedStyle(el);
        return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none" && el.getAttribute("type") !== "hidden";
      })
      .slice(0, 150);
    return els.map(({ el, i }) => {
      const input = el as HTMLInputElement;
      const isButtonInput = el.tagName === "INPUT" && (input.type === "submit" || input.type === "button");
      const labels = (el as HTMLInputElement).labels;
      return {
        i,
        tag: el.tagName.toLowerCase(),
        type: el.getAttribute("type"),
        name: el.getAttribute("name"),
        id: el.id || null,
        // Button captions only. Values typed into fields are never collected.
        text: (isButtonInput ? input.value : el.innerText || "").trim().slice(0, 80) || null,
        label: (labels?.[0]?.innerText ?? el.getAttribute("aria-label") ?? "").trim().slice(0, 80) || null,
        placeholder: el.getAttribute("placeholder"),
        disabled: Boolean((el as HTMLButtonElement).disabled),
      };
    });
  }, CONTROLS);
}

/**
 * Finds the control for a task. `known` are the selectors the agent was written with.
 * Returns null only when `optional` is set and nothing on the page fits (e.g. no "next page" on the last page).
 * `secret: true` marks a field that receives a password: only a password input is accepted, so a
 * wrong AI pick can never put the password into a visible field. Without it, password inputs are refused.
 */
export async function find(
  page: Page,
  task: string,
  action: "click" | "fill" | "select",
  known: string[],
  { optional = false, secret = false }: { optional?: boolean; secret?: boolean } = {},
): Promise<Found | null> {
  const memoKey = `${new URL(page.url()).pathname}|${task}`;
  const remembered = memo.get(memoKey);
  for (const sel of remembered ? [remembered, ...known] : known) {
    const loc = page.locator(sel).first();
    if ((await loc.count()) === 0 || !(await loc.isVisible())) continue;
    if (action === "fill" && secret !== ((await loc.getAttribute("type")) === "password")) continue;
    return { loc, healed: false, how: sel === remembered ? "reused" : sel };
  }

  const list = await controls(page);
  const answer = await ask<{ index: number | null; reason: string }>(
    "You help a browser automation agent whose page layout changed. Pick the one control that performs the task. " +
      "Answer null if no control fits (for example, no next-page control on the last page). Be strict: a wrong click is worse than null.",
    { task, action, page: { title: await page.title(), path: new URL(page.url()).pathname }, controls: list },
    {
      type: "object",
      properties: { index: { type: ["integer", "null"] }, reason: { type: "string" } },
      required: ["index", "reason"],
      additionalProperties: false,
    },
  );
  const pick = answer.index == null ? undefined : list.find((c) => c.i === answer.index);
  const isPassword = pick?.tag === "input" && pick.type === "password";
  const fits =
    pick &&
    !pick.disabled &&
    (action !== "fill" || ((pick.tag === "input" || pick.tag === "textarea") && secret === isPassword)) &&
    (action !== "select" || pick.tag === "select");
  if (!pick || !fits) {
    if (optional) return null;
    throw new Error(`Could not find the control to ${task}. ${answer.reason}`);
  }
  const desc = pick.label ?? pick.text ?? pick.placeholder ?? pick.name ?? pick.tag;
  console.log(`  AI picked "${desc}" for "${task}": ${answer.reason}`);
  // Remember a stable selector for the rest of the run, so the same control is not looked up twice.
  const stable = pick.id ? `#${CSS_ESCAPE(pick.id)}` : pick.name ? `${pick.tag}[name="${pick.name}"]` : pick.text ? `${pick.tag}:text-is("${pick.text.replaceAll('"', '\\"')}")` : null;
  if (stable) memo.set(memoKey, stable);
  // Same query and index as controls(), so it is exactly the element the model chose.
  const handle = await page.evaluateHandle(({ selector, i }) => document.querySelectorAll(selector)[i] ?? null, { selector: CONTROLS, i: pick.i });
  const el = handle.asElement();
  if (!el) throw new Error(`The control to ${task} disappeared from the page.`);
  return { loc: el, healed: true, how: `AI found "${desc}".` };
}

/** Column mappings the AI worked out in this run, reused when the same table appears again. */
const learned = new Map<string, Record<string, number>>();

/** Maps table headers to the fields the agent needs. Known names first, AI for anything renamed. */
export async function mapColumns<F extends string>(
  headers: string[],
  fields: Record<F, { known: string[]; meaning: string }>,
): Promise<{ map: Record<F, number>; healed: boolean; how: string }> {
  const key = `${headers.join("|")}#${Object.keys(fields).join(",")}`;
  const seen = learned.get(key);
  if (seen) return { map: seen as Record<F, number>, healed: false, how: "Reused the column match learned earlier in this run" };
  const result = await matchColumns(headers, fields);
  if (result.healed) learned.set(key, result.map);
  return result;
}

async function matchColumns<F extends string>(
  headers: string[],
  fields: Record<F, { known: string[]; meaning: string }>,
): Promise<{ map: Record<F, number>; healed: boolean; how: string }> {
  const norm = (s: string) => s.trim().toLowerCase();
  const map = {} as Record<F, number>;
  const missing: F[] = [];
  for (const f of Object.keys(fields) as F[]) {
    const i = headers.findIndex((h) => fields[f].known.some((k) => norm(k) === norm(h)));
    if (i >= 0) map[f] = i;
    else missing.push(f);
  }
  if (missing.length === 0) return { map, healed: false, how: "Columns matched by name" };

  const properties = Object.fromEntries(missing.map((f) => [f, { type: ["integer", "null"] }]));
  const answer = await ask<Record<string, number | null>>(
    "Table columns were renamed or reordered. For each field, give the 0-based index of the column that holds it, or null if no column does.",
    { headers: headers.map((h, i) => ({ i, h })), fields: Object.fromEntries(missing.map((f) => [f, fields[f].meaning])) },
    { type: "object", properties, required: missing, additionalProperties: false },
  );
  const used = new Set(Object.values(map));
  for (const f of missing) {
    const i = answer[f];
    if (i == null || i < 0 || i >= headers.length || used.has(i)) throw new Error(`Could not find the "${fields[f].meaning}" column.`);
    map[f] = i;
    used.add(i);
  }
  return { map, healed: true, how: `AI matched renamed columns: ${missing.map((f) => `${f} = "${headers[map[f]]}"`).join(", ")}.` };
}

/** Reads a number the page shows in a sentence (e.g. "47 orders today"). Regex first, AI if the wording changed. */
export async function readCount(page: Page, patterns: RegExp[], what: string): Promise<{ value: number; healed: boolean }> {
  const full = await page.locator("body").innerText();
  for (const p of patterns) {
    const m = full.match(p);
    if (m) return { value: Number(m[1]), healed: false };
  }
  // Table rows come out tab-separated; leave them out so the sentences around the table fit.
  const text = full
    .split("\n")
    .filter((l) => l.trim() && !l.includes("\t"))
    .join("\n")
    .slice(0, 2000);
  const answer = await ask<{ value: number | null }>(
    `Read ${what} from this page text. Answer null if the page does not say.`,
    { text },
    { type: "object", properties: { value: { type: ["integer", "null"] } }, required: ["value"], additionalProperties: false },
  );
  if (answer.value == null) throw new Error(`The page does not show ${what}.`);
  return { value: answer.value, healed: true };
}

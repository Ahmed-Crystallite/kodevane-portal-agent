import "server-only";
import { headers } from "next/headers";
import { createHash } from "node:crypto";
import { db } from "./db";

/**
 * The caller's network. On Vercel x-real-ip is set by the platform and cannot be spoofed.
 * IPv6 addresses are cut to their /64, since one home or server usually owns a whole /64.
 */
async function clientIp() {
  const h = await headers();
  const ip = (h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown").slice(0, 64).toLowerCase();
  if (!ip.includes(":")) return ip;
  const [head, tail = ""] = ip.split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const full = ip.includes("::") ? [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right] : left;
  return `${full.slice(0, 4).map((g) => g || "0").join(":")}::/64`;
}

/** Fixed-window limit kept in Postgres. Fails closed: a database error blocks the request. */
export async function allow(bucket: string, id: string, windowSeconds: number, max: number) {
  const { data, error } = await db().rpc("hit_rate_limit", { p_key: `${bucket}:${id}`.slice(0, 200), p_window_seconds: windowSeconds, p_max: max });
  if (Math.random() < 0.02) void db().from("rate_limits").delete().lt("reset_at", new Date(Date.now() - 86_400_000).toISOString());
  if (error) {
    console.error("[ratelimit]", error.message);
    return false;
  }
  return data === true;
}

/** Limit by the caller's IP; only a salted hash of it is stored. */
export async function allowIp(bucket: string, windowSeconds: number, max: number) {
  const ip = createHash("sha256").update(`${await clientIp()}:${process.env.SESSION_SECRET ?? ""}`).digest("hex").slice(0, 24);
  return allow(bucket, ip, windowSeconds, max);
}

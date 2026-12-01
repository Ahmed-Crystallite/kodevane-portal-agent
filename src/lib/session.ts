import "server-only";
import { cookies } from "next/headers";
import { createHmac, timingSafeEqual } from "node:crypto";

/** Signed portal session. "agent" can post stock receipts; "viewer" (website visitors) can only look. */
export type Role = "agent" | "viewer";
const COOKIE = "halden_session";
const TTL = 60 * 60; // one hour

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("SESSION_SECRET must be at least 32 characters.");
  return s;
}

const sign = (payload: string) => createHmac("sha256", secret()).update(payload).digest("base64url");

export async function startSession(role: Role) {
  const payload = Buffer.from(JSON.stringify({ r: role, e: Math.floor(Date.now() / 1000) + TTL })).toString("base64url");
  (await cookies()).set(COOKIE, `${payload}.${sign(payload)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/portal",
    maxAge: TTL,
  });
}

export async function endSession() {
  (await cookies()).delete({ name: COOKIE, path: "/portal" });
}

export async function getRole(): Promise<Role | null> {
  const raw = (await cookies()).get(COOKIE)?.value;
  if (!raw) return null;
  const [payload, mac] = raw.split(".");
  if (!payload || !mac) return null;
  const a = Buffer.from(mac);
  const b = Buffer.from(sign(payload));
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString()) as { r: Role; e: number };
    if (data.e < Date.now() / 1000) return null;
    return data.r === "agent" ? "agent" : "viewer";
  } catch {
    return null;
  }
}

/** Constant-time compare for the login form (hashing first makes the lengths equal). */
export function same(a: string, b: string) {
  const x = createHmac("sha256", "compare").update(a).digest();
  const y = createHmac("sha256", "compare").update(b).digest();
  return timingSafeEqual(x, y);
}

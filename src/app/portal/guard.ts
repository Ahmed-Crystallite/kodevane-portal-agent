import "server-only";
import { redirect } from "next/navigation";
import { getLayout } from "@/lib/db";
import { getRole } from "@/lib/session";

/** Every portal page needs a session; sends visitors without one to the login page. */
export async function portalContext() {
  const [role, layout] = await Promise.all([getRole(), getLayout()]);
  if (!role) redirect("/portal/login");
  return { role, layout };
}

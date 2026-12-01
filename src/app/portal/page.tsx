import type { Metadata } from "next";
import Link from "next/link";
import { ordersFor, todayUtc } from "@/lib/orders";
import { PortalShell } from "./shell";
import { portalContext } from "./guard";

// Same segment as the portal layout, so its title template does not apply here.
export const metadata: Metadata = { title: { absolute: "Home · Halden Supply portal" } };

export default async function PortalHome() {
  const { role, layout } = await portalContext();
  const count = ordersFor(todayUtc()).length;

  return (
    <PortalShell layout={layout} role={role} active="home">
      {layout === "redesign" ? (
        <>
          <h1 className="hs-new-h1">Overview</h1>
          <p>
            You have <b>{count}</b> purchase orders today. Open <Link href="/portal/orders">Purchase orders</Link> to review them.
          </p>
        </>
      ) : (
        <>
          <h1 className="hs-h1">Welcome, Trade Partner</h1>
          <p>
            There are <b>{count}</b> new orders for today. Select <b>Orders</b> from the Main Menu to view them.
          </p>
          <p className="hs-small">System notice: scheduled maintenance every Sunday 02:00 to 04:00. Exports to Excel are not available.</p>
        </>
      )}
    </PortalShell>
  );
}

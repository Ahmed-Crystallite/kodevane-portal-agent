import Link from "next/link";
import type { ReactNode } from "react";
import type { Layout } from "@/lib/db";
import type { Role } from "@/lib/session";
import { logout } from "./actions";

/**
 * Chrome of the demo supplier portal. "classic" is the layout the agent was written for;
 * "redesign" renames the menu, buttons, fields and columns so the agent has to adapt.
 */
export function PortalShell({ layout, role, active, children }: { layout: Layout; role: Role; active: "home" | "orders" | "stock"; children: ReactNode }) {
  const viewer = role === "viewer" && (
    <p className="hs-note">
      You are looking around as a visitor. Only the agent&apos;s account can post stock receipts. <Link href="/">← Back to the Kodevane demo</Link>
    </p>
  );

  if (layout === "redesign") {
    return (
      <div className="hs hs-new">
        <header className="hs-new-top">
          <span className="hs-new-brand">halden<b>supply</b></span>
          <nav className="hs-new-tabs" aria-label="Portal">
            <Link href="/portal" className={active === "home" ? "on" : ""}>Overview</Link>
            <Link href="/portal/orders" className={active === "orders" ? "on" : ""}>Purchase orders</Link>
            <Link href="/portal/stock" className={active === "stock" ? "on" : ""}>Stock levels</Link>
          </nav>
          <form action={logout}>
            <button type="submit" className="hs-new-link">Log out</button>
          </form>
        </header>
        <main className="hs-new-main">
          {viewer}
          {children}
        </main>
        <footer className="hs-foot">Halden Supply is a fictional company. Demo portal by Kodevane.</footer>
      </div>
    );
  }

  return (
    <div className="hs hs-classic">
      <table className="hs-frame" cellPadding={0} cellSpacing={0}>
        <tbody>
          <tr>
            <td colSpan={2} className="hs-banner">
              <span className="hs-logo">HALDEN SUPPLY</span> <span className="hs-sub">Trade Partner Portal v3.2</span>
              <form action={logout} className="hs-signout">
                <input type="submit" value="Sign Out" className="hs-btn" />
              </form>
            </td>
          </tr>
          <tr>
            <td className="hs-menu">
              <div className="hs-menu-title">Main Menu</div>
              <Link href="/portal" className={active === "home" ? "sel" : ""}>Home</Link>
              <Link href="/portal/orders" className={active === "orders" ? "sel" : ""}>Orders</Link>
              <Link href="/portal/stock" className={active === "stock" ? "sel" : ""}>Inventory</Link>
              <span className="hs-menu-off">Invoices</span>
              <span className="hs-menu-off">Returns (RMA)</span>
              <span className="hs-menu-off">Account</span>
            </td>
            <td className="hs-body">
              {viewer}
              {children}
            </td>
          </tr>
        </tbody>
      </table>
      <footer className="hs-foot">Halden Supply is a fictional company. Demo portal by Kodevane. Best viewed in Internet Explorer 8 or later.</footer>
    </div>
  );
}

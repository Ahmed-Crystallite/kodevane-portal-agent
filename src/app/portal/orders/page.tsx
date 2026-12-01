import type { Metadata } from "next";
import Link from "next/link";
import { money, ordersFor, PAGE_SIZE, todayUtc } from "@/lib/orders";
import { PortalShell } from "../shell";
import { portalContext } from "../guard";

export const metadata: Metadata = { title: "Orders" };

export default async function OrdersPage({ searchParams }: PageProps<"/portal/orders">) {
  const { role, layout } = await portalContext();
  const all = ordersFor(todayUtc());
  const pages = Math.max(1, Math.ceil(all.length / PAGE_SIZE));
  const raw = Number((await searchParams).page ?? 1);
  const page = Number.isInteger(raw) && raw >= 1 && raw <= pages ? raw : 1;
  const rows = all.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const from = (page - 1) * PAGE_SIZE + 1;
  const to = from + rows.length - 1;

  if (layout === "redesign") {
    return (
      <PortalShell layout={layout} role={role} active="orders">
        <h1 className="hs-new-h1">Purchase orders</h1>
        <p className="hs-new-muted">
          {all.length} orders today, showing {from} to {to}
        </p>
        <div className="hs-new-tablewrap">
          <table className="hs-new-table">
            <thead>
              <tr>
                <th>Order ref</th>
                <th>Buyer</th>
                <th>SKU</th>
                <th>Units</th>
                <th>Total ($)</th>
                <th>Price ($)</th>
                <th>Placed</th>
                <th>State</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((o) => (
                <tr key={o.po}>
                  <td>{o.po}</td>
                  <td>{o.customer}</td>
                  <td>{o.sku}</td>
                  <td>{o.qty}</td>
                  <td>{money(o.total)}</td>
                  <td>{money(o.price)}</td>
                  <td>{o.placed}</td>
                  <td><span className={`hs-pill hs-pill-${o.status.toLowerCase()}`}>{o.status}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="hs-new-pager">
          {page > 1 && <Link href={`/portal/orders?page=${page - 1}`} className="hs-new-link">Newer orders</Link>}
          {page < pages && <Link href={`/portal/orders?page=${page + 1}`} className="hs-new-btn">Older orders</Link>}
        </div>
      </PortalShell>
    );
  }

  return (
    <PortalShell layout={layout} role={role} active="orders">
      <h1 className="hs-h1">Open Orders: {todayUtc()}</h1>
      <table className="hs-grid">
        <thead>
          <tr>
            <th>PO #</th>
            <th>Date</th>
            <th>Customer</th>
            <th>Item</th>
            <th>Description</th>
            <th>Qty</th>
            <th>Unit Price</th>
            <th>Amount</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((o) => (
            <tr key={o.po}>
              <td>{o.po}</td>
              <td>{o.placed}</td>
              <td>{o.customer}</td>
              <td>{o.sku}</td>
              <td>{o.item}</td>
              <td className="r">{o.qty}</td>
              <td className="r">{money(o.price)}</td>
              <td className="r">{money(o.total)}</td>
              <td>{o.status}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="hs-pager">
        Records {from} - {to} of {all.length}
        {page > 1 && <Link href={`/portal/orders?page=${page - 1}`}>&lt; Prev</Link>}
        {page < pages && <Link href={`/portal/orders?page=${page + 1}`}>Next &gt;</Link>}
      </div>
    </PortalShell>
  );
}

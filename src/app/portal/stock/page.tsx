import type { Metadata } from "next";
import { db, type StockRow } from "@/lib/db";
import { PortalShell } from "../shell";
import { portalContext } from "../guard";
import { receiveStock } from "../actions";

export const metadata: Metadata = { title: "Inventory" };

const ERRORS: Record<string, string> = {
  readonly: "Visitors cannot post receipts.",
  invalid: "Check the item and quantity.",
  busy: "Too many receipts. Please wait a few minutes.",
  failed: "The receipt could not be saved.",
};

export default async function StockPage({ searchParams }: PageProps<"/portal/stock">) {
  const { role, layout } = await portalContext();
  const sp = await searchParams;
  const { data } = await db().from("pa_stock").select("*").order("sku");
  const stock = (data ?? []) as StockRow[];
  const error = typeof sp.e === "string" ? ERRORS[sp.e] : undefined;
  // Only a real SKU and quantity are echoed back, so a crafted link cannot put other text on the page.
  const ok = typeof sp.ok === "string" && /^[A-Z]{2}-\d{3}$/.test(sp.ok) && typeof sp.n === "string" && /^\d{1,5}$/.test(sp.n) ? `${sp.ok} +${sp.n}` : undefined;
  const readOnly = role !== "agent";

  if (layout === "redesign") {
    return (
      <PortalShell layout={layout} role={role} active="stock">
        <h1 className="hs-new-h1">Stock levels</h1>
        {ok && <p className="hs-ok">Saved. {ok}</p>}
        {error && <p className="hs-err">{error}</p>}
        <div className="hs-new-tablewrap">
          <table className="hs-new-table">
            <thead>
              <tr>
                <th>Item code</th>
                <th>Product</th>
                <th>In stock</th>
                <th>Min level</th>
              </tr>
            </thead>
            <tbody>
              {stock.map((s) => (
                <tr key={s.sku}>
                  <td>{s.sku}</td>
                  <td>{s.name}</td>
                  <td className={s.qty < s.reorder_level ? "hs-low" : ""}>{s.qty}</td>
                  <td>{s.reorder_level}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <form action={receiveStock} className="hs-new-card hs-new-inline">
          <h2>Record a delivery</h2>
          <label htmlFor="item">Product</label>
          <select id="item" name="item" disabled={readOnly}>
            {stock.map((s) => (
              <option key={s.sku} value={s.sku}>{s.sku} · {s.name}</option>
            ))}
          </select>
          <label htmlFor="units">Units delivered</label>
          <input id="units" name="units" type="number" min={1} max={10000} required disabled={readOnly} />
          <button type="submit" className="hs-new-btn" disabled={readOnly}>Save receipt</button>
        </form>
      </PortalShell>
    );
  }

  return (
    <PortalShell layout={layout} role={role} active="stock">
      <h1 className="hs-h1">Inventory On Hand</h1>
      {ok && <p className="hs-ok">Receipt posted successfully: {ok}</p>}
      {error && <p className="hs-err">{error}</p>}
      <table className="hs-grid">
        <thead>
          <tr>
            <th>SKU</th>
            <th>Description</th>
            <th>On Hand</th>
            <th>Reorder Level</th>
            <th>Last Updated</th>
          </tr>
        </thead>
        <tbody>
          {stock.map((s) => (
            <tr key={s.sku}>
              <td>{s.sku}</td>
              <td>{s.name}</td>
              <td className={`r ${s.qty < s.reorder_level ? "hs-low" : ""}`}>{s.qty}</td>
              <td className="r">{s.reorder_level}</td>
              <td>{s.updated_at.slice(0, 16).replace("T", " ")}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <form action={receiveStock} className="hs-login">
        <fieldset>
          <legend>Receive Stock</legend>
          <table>
            <tbody>
              <tr>
                <td><label htmlFor="sku">Item:</label></td>
                <td>
                  <select id="sku" name="sku" disabled={readOnly}>
                    {stock.map((s) => (
                      <option key={s.sku} value={s.sku}>{s.sku} - {s.name}</option>
                    ))}
                  </select>
                </td>
              </tr>
              <tr>
                <td><label htmlFor="qty">Quantity:</label></td>
                <td><input id="qty" name="qty" type="text" size={8} required disabled={readOnly} /></td>
              </tr>
              <tr>
                <td />
                <td><input type="submit" value="Post Receipt" className="hs-btn" disabled={readOnly} /></td>
              </tr>
            </tbody>
          </table>
        </fieldset>
      </form>
    </PortalShell>
  );
}

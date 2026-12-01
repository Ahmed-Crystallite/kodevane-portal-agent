/**
 * Today's purchase orders in the demo portal. They are generated from the date, so every day
 * brings a new set and every visitor sees the same list (no database needed).
 */
export type Order = { po: string; placed: string; customer: string; sku: string; item: string; qty: number; price: number; total: number; status: string };

export const ITEMS: { sku: string; item: string; price: number }[] = [
  { sku: "CB-104", item: "Kraft shipping box, medium", price: 0.84 },
  { sku: "CB-118", item: "Kraft shipping box, large", price: 1.12 },
  { sku: "TP-201", item: "Packing tape, 48mm", price: 2.35 },
  { sku: "BW-310", item: "Bubble wrap roll, 50m", price: 18.9 },
  { sku: "LB-422", item: "Thermal shipping labels, 500", price: 11.4 },
  { sku: "MP-515", item: "Mailer pouch, padded", price: 0.62 },
  { sku: "GL-630", item: "Nitrile gloves, box of 100", price: 7.25 },
  { sku: "PL-702", item: "Pallet wrap, 23 micron", price: 14.6 },
];

const CUSTOMERS = [
  "Fernhill Home Goods",
  "Corbel & Lane",
  "Northgate Pet Supply",
  "Marlow Craft Co.",
  "Tidewell Outdoors",
  "Ashby Print Studio",
  "Little Orchard Toys",
  "Quayside Coffee",
  "Brightwater Skincare",
  "Holloway Books",
  "Pinecrest Kitchenware",
  "Saltmarsh Apparel",
];
const STATUSES = ["Pending", "Pending", "Packed", "Shipped"];

/** Small seeded PRNG (mulberry32) so a date always produces the same orders. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function todayUtc(now = new Date()) {
  return now.toISOString().slice(0, 10);
}

export function ordersFor(date: string): Order[] {
  const r = rng(Number(date.replaceAll("-", "")));
  const count = 41 + Math.floor(r() * 16); // 41 to 56 orders a day
  const ymd = date.slice(2).replaceAll("-", "");
  const out: Order[] = [];
  let minutes = 6 * 60 + 40;
  for (let i = 0; i < count; i++) {
    minutes += 4 + Math.floor(r() * 14);
    const it = ITEMS[Math.floor(r() * ITEMS.length)];
    const qty = it.price > 10 ? 1 + Math.floor(r() * 12) : (2 + Math.floor(r() * 30)) * 10;
    const hh = String(Math.min(23, Math.floor(minutes / 60))).padStart(2, "0");
    const mm = String(minutes % 60).padStart(2, "0");
    out.push({
      po: `PO-${ymd}-${String(i + 1).padStart(3, "0")}`,
      placed: `${date} ${hh}:${mm}`,
      customer: CUSTOMERS[Math.floor(r() * CUSTOMERS.length)],
      sku: it.sku,
      item: it.item,
      qty,
      price: it.price,
      total: Math.round(qty * it.price * 100) / 100,
      status: STATUSES[Math.floor(r() * STATUSES.length)],
    });
  }
  return out.reverse(); // newest first, like most portals
}

export const PAGE_SIZE = 20;

export const money = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

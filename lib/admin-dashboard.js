// Admin dashboard figures (pure: no database), worked out on the server from the order documents
// so the browser never downloads every order. Used by /api/admin/dashboard and tested in
// tests/admin-dashboard.test.mjs.
//
// Money rules:
//   - Only paid orders count: not pending checkouts, not cancelled orders, not stand-in orders
//     made on a test machine without Stripe (paymentMethod "mock_stripe").
//   - A mixed cart is saved as several parts (-SINALITE, -CUSTOM, -APPAREL) that share
//     parentOrderId; their totals are shares of what was paid, so adding the parts up gives the
//     checkout once. "Orders" counts checkouts, not parts.
//   - Revenue = product sales after discounts, before shipping and tax. Shipping charged and tax
//     collected are reported next to it, not in it.
//   - Days are counted in Toronto time.
// Work-waiting counts use the same rules as the Orders page tabs they link to (paid = not pending,
// test orders included, because those tabs show them too).
import { orderKind, isApparelItem } from "./order-splitter.js";
import { isClosedStatus } from "./apparel-orders.js";
import { blanksOrdered, isSsItem } from "./ss-orders.js";
import { printTabOf } from "./print-order-tabs.js";

export const DAY_MS = 24 * 60 * 60 * 1000;
export const DASHBOARD_RANGES = [7, 30, 90];
const TZ = "America/Toronto";
const dayKeyFmt = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });

/** Milliseconds from a Firestore Timestamp (Admin or JSON form), Date, number or ISO string. */
export function toMs(v) {
  if (!v) return NaN;
  if (typeof v === "number") return v;
  if (v instanceof Date) return v.getTime();
  if (typeof v.toMillis === "function") return v.toMillis();
  const secs = v.seconds ?? v._seconds;
  if (typeof secs === "number") return secs * 1000 + Math.round((v.nanoseconds ?? v._nanoseconds ?? 0) / 1e6);
  const t = Date.parse(v);
  return Number.isFinite(t) ? t : NaN;
}

export const dayKey = (ms) => dayKeyFmt.format(new Date(ms));

/** The Toronto calendar day `back` days before the day of `ms` (calendar steps, so DST never skips or repeats a day). */
export function dayKeyBefore(ms, back) {
  const [y, m, d] = dayKey(ms).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d - back)).toISOString().slice(0, 10);
}
const cents = (v) => Math.round((parseFloat(v) || 0) * 100);
const dollars = (c) => Math.round(c) / 100;

// Print orders: the Orders page's "completed or inactive" statuses. Apparel orders: only completed,
// delivered and cancelled are closed (lib/apparel-orders.js isClosedStatus), as on the Apparel Orders page.
const CLOSED = new Set(["completed", "delivered", "shipped", "ready_to_pickup", "ready_for_pickup", "cancelled"]);
const statusOf = (o) => String(o?.status || "").toLowerCase();

/** Money taken for this order: paid, not cancelled or refunded, and not a test-machine stand-in. */
export function isPaid(o) {
  if (!o) return false;
  if (o.paymentStatus === "pending" || statusOf(o) === "payment_pending") return false;
  if (o.paymentStatus === "refunded" || statusOf(o) === "cancelled" || statusOf(o) === "refunded") return false;
  if (o.paymentMethod === "mock_stripe") return false;
  return true;
}

export const isTestOrder = (o) => o?.paymentMethod === "mock_stripe";

/** Counts as paid on the Orders page (its isPaidOrder): anything not waiting for payment. */
export const isPaidForWork = (o) => Boolean(o) && o.paymentStatus !== "pending" && statusOf(o) !== "payment_pending";

/** Finished or cancelled: nothing left to do on it (same rules as the Orders page tabs). */
export function isClosed(o) {
  if (orderKind(o) === "apparel") return isClosedStatus(o?.status);
  return CLOSED.has(statusOf(o));
}

/** Product sales of one order (part) after its discount, in cents. */
function revenueCents(o) {
  const t = o?.totals || {};
  if (t.discountedSubtotal !== undefined && t.discountedSubtotal !== null && t.discountedSubtotal !== "") return cents(t.discountedSubtotal);
  return Math.max(0, cents(t.subtotal) - cents(t.discount));
}

const checkoutKey = (o) => String(o?.parentOrderId || o?.id || "");
const kindGroup = (o) => (orderKind(o) === "apparel" ? "apparel" : "print");
const whenMs = (o) => { const p = toMs(o?.paidAt); return Number.isFinite(p) ? p : toMs(o?.createdAt); };

/** Paid parts grouped into checkouts: [{ key, at, parts, revenue, shipping, tax, total, print, apparel }]. */
export function groupCheckouts(orders) {
  const map = new Map();
  for (const o of orders || []) {
    if (!isPaid(o)) continue;
    const key = checkoutKey(o);
    if (!key) continue;
    const at = whenMs(o);
    const g = map.get(key) || { key, at: Infinity, parts: [], revenue: 0, shipping: 0, tax: 0, total: 0, print: 0, apparel: 0 };
    const r = revenueCents(o);
    g.parts.push(o);
    if (Number.isFinite(at)) g.at = Math.min(g.at, at);
    g.revenue += r;
    g.shipping += cents(o.totals?.shipping);
    g.tax += cents(o.totals?.tax);
    g.total += cents(o.totals?.grandTotal);
    g[kindGroup(o)] += r;
    map.set(key, g);
  }
  return [...map.values()].filter((g) => Number.isFinite(g.at));
}

const pctChange = (now, before) => (before > 0 ? Math.round(((now - before) / before) * 1000) / 10 : null);

function customerOf(o) {
  const a = o?.shippingAddress || {};
  const name = [a.ShipFName, a.ShipLName].filter(Boolean).join(" ").trim();
  return (a.ShipCompany || a.company || "").trim() || name || "Guest";
}

const KIND_LABEL = { print: "Print", custom_print: "In-house print", apparel: "Apparel" };

/**
 * Everything the dashboard shows.
 * orders: order documents (each with id); abandoned: the start times (ms) of unfinished checkouts
 * (pendingOrders) over the last 90 days, counted over the chosen range (a number is used as is);
 * days: length of the period; now: ms.
 */
export function summarizeDashboard({ orders = [], abandoned = 0, days = 30, now = Date.now() } = {}) {
  const span = DASHBOARD_RANGES.includes(days) ? days : 30;
  // The period is whole Toronto days: today and the span-1 days before it.
  const dayKeys = [];
  for (let i = span - 1; i >= 0; i--) dayKeys.push(dayKeyBefore(now, i));
  const inPeriod = new Set(dayKeys);
  const prevKeys = new Set();
  for (let i = 2 * span - 1; i >= span; i--) prevKeys.add(dayKeyBefore(now, i));

  const checkouts = groupCheckouts(orders);
  const cur = checkouts.filter((g) => inPeriod.has(dayKey(g.at)));
  const prev = checkouts.filter((g) => prevKeys.has(dayKey(g.at)));
  const sum = (list, k) => list.reduce((n, g) => n + g[k], 0);

  const revenue = sum(cur, "revenue");
  const prevRevenue = sum(prev, "revenue");
  const aov = cur.length ? revenue / cur.length : 0;
  const prevAov = prev.length ? prevRevenue / prev.length : 0;

  const byDay = new Map(dayKeys.map((d) => [d, { day: d, print: 0, apparel: 0 }]));
  for (const g of cur) {
    const d = byDay.get(dayKey(g.at));
    d.print += g.print;
    d.apparel += g.apparel;
  }

  // Best sellers in the period, by product sales (line price × quantity, before discounts).
  const products = new Map();
  for (const g of cur) {
    for (const part of g.parts) {
      for (const i of part.items || []) {
        const name = String(i?.name || "Unnamed product").slice(0, 120);
        const p = products.get(name) || { name, revenue: 0, quantity: 0, apparel: isApparelItem(i) };
        p.revenue += cents((parseFloat(i?.price) || 0) * (parseInt(i?.quantity, 10) || 1));
        p.quantity += parseInt(i?.quantity, 10) || 1;
        products.set(name, p);
      }
    }
  }
  const topProducts = [...products.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 5)
    .map((p) => ({ ...p, revenue: dollars(p.revenue) }));

  // Work waiting, over all paid orders that are still open (any date).
  const open = (orders || []).filter((o) => isPaidForWork(o) && !isClosed(o));
  const todo = {
    // The Print Orders tabs these rows link to (lib/print-order-tabs.js), so the numbers match:
    // proofs = Submitted to SinaLite, toSinalite = Pending.
    proofs: (orders || []).filter((o) => isPaidForWork(o) && orderKind(o) !== "apparel" && printTabOf(o) === "sinalite").length,
    toSinalite: (orders || []).filter((o) => isPaidForWork(o) && orderKind(o) !== "apparel" && printTabOf(o) === "pending").length,
    blanks: open.filter((o) => orderKind(o) === "apparel" && (o.items || []).some(isSsItem) && !blanksOrdered(o)).length, // sent from here or marked "Blanks Ordered"
    apparelOpen: open.filter((o) => orderKind(o) === "apparel").length,
    // Abandoned checkouts started in the chosen range (whole Toronto days, like the other figures):
    // unfinished checkouts (abandoned: their start times in ms) plus unpaid order documents.
    abandoned: Array.isArray(abandoned)
      ? abandoned.filter((ms) => Number.isFinite(ms) && inPeriod.has(dayKey(ms))).length +
        (orders || []).filter((o) => !isPaidForWork(o) && Number.isFinite(toMs(o?.createdAt)) && inPeriod.has(dayKey(toMs(o.createdAt)))).length
      : Math.max(0, parseInt(abandoned, 10) || 0),
  };

  const recent = checkouts.sort((a, b) => b.at - a.at).slice(0, 8).map((g) => {
    const first = g.parts[0];
    const kinds = [...new Set(g.parts.map((p) => orderKind(p)))];
    const apparelPart = g.parts.find((p) => orderKind(p) === "apparel");
    const printPart = g.parts.find((p) => orderKind(p) !== "apparel");
    const paidTotal = first.parentTotals?.grandTotal !== undefined ? cents(first.parentTotals.grandTotal) : g.total;
    return {
      id: g.key,
      code: first.orderCode || g.key.slice(0, 8),
      customer: customerOf(first),
      kind: kinds.map((k) => KIND_LABEL[k] || k).join(" + "),
      status: g.parts.every(isClosed) ? "Done" : "Open",
      total: dollars(paidTotal),
      at: new Date(g.at).toISOString(),
      day: dayKey(g.at),
      href: printPart ? `/admin/orders?type=print&order=${encodeURIComponent(printPart.id)}` : `/admin/orders/apparel/${encodeURIComponent(apparelPart.id)}`,
    };
  });

  return {
    days: span,
    today: dayKey(now),
    yesterday: dayKeyBefore(now, 1),
    from: dayKeys[0],
    to: dayKeys[dayKeys.length - 1],
    revenue: dollars(revenue),
    orders: cur.length,
    aov: dollars(aov),
    shipping: dollars(sum(cur, "shipping")),
    tax: dollars(sum(cur, "tax")),
    print: dollars(sum(cur, "print")),
    apparel: dollars(sum(cur, "apparel")),
    change: { revenue: pctChange(revenue, prevRevenue), orders: pctChange(cur.length, prev.length), aov: pctChange(aov, prevAov) },
    previous: { revenue: dollars(prevRevenue), orders: prev.length },
    series: [...byDay.values()].map((d) => ({ day: d.day, print: dollars(d.print), apparel: dollars(d.apparel) })),
    topProducts,
    todo,
    recent,
    // Test checkouts in this period (counted once per checkout), left out of the money figures.
    testOrdersLeftOut: new Set((orders || []).filter((o) => isTestOrder(o) && Number.isFinite(whenMs(o)) && inPeriod.has(dayKey(whenMs(o)))).map(checkoutKey)).size,
  };
}

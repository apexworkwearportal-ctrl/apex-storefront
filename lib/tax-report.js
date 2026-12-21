// Admin → Tax report (pure: no database): sales tax collected per month and per province, from
// the saved order documents, for filing returns. Used by /api/admin/tax-report and tested in
// tests/tax-surfaces.test.mjs.
//
// Rules:
//   - Only paid orders count. Not counted: checkouts waiting for payment, and tests (Stripe test
//     sessions "cs_test_…", and stand-in orders made on a test machine, paymentMethod "mock_stripe").
//   - Cancelled or refunded orders are listed in their own columns, never mixed into the totals.
//   - Every saved order document is counted once. A mixed cart is saved as parts (-SINALITE,
//     -CUSTOM, -APPAREL) whose own taxBreakdown is their share of the checkout; the parts are added
//     up (never parentTaxBreakdown / parentTotals), so a split checkout is counted exactly once.
//     "Orders" counts checkouts (parts of one checkout = one order); "parts" counts documents.
//   - Orders from 2026-12-20 on use their saved taxBreakdown (GST, HST with its federal and
//     provincial parts, BC PST, SK PST, MB RST, QST). Older orders (no breakdown) have one GST/HST
//     amount (5%, 13% or 15% before 2026-12-17, then a flat 13%): it is in its own column.
//   - The month is the Toronto calendar month the order was paid (paidAt, else confirmedAt, else
//     createdAt). All sums are in integer cents.
import { isTaxBreakdown, normalizeProvince, PICKUP_PROVINCE, DEFAULT_PROVINCE_TAX, PROVINCE_CODES } from "./tax.js";
import { toMs, dayKey } from "./admin-dashboard.js";

const cents = (v) => Math.round((parseFloat(v) || 0) * 100);
const dollars = (c) => Math.round(c) / 100;
const statusOf = (o) => String(o?.status || "").toLowerCase();

/** The columns of the report, in order (all money, in cents while adding up). */
export const TAX_COLUMNS = Object.freeze([
  { key: "taxable", label: "Taxable sales" },
  { key: "gst", label: "GST" },
  { key: "hst", label: "HST" },
  { key: "hstFederal", label: "HST federal part" },
  { key: "hstProvincial", label: "HST provincial part" },
  { key: "bcPst", label: "BC PST" },
  { key: "skPst", label: "SK PST" },
  { key: "mbRst", label: "MB RST" },
  { key: "qst", label: "QST" },
  { key: "legacyHst", label: "Older orders (GST/HST, one line)" },
  { key: "gstHstToCra", label: "GST/HST total (CRA)" },
  { key: "totalTax", label: "Total tax" },
  { key: "grandTotal", label: "Total charged" },
]);

const zero = () => Object.fromEntries(TAX_COLUMNS.map((c) => [c.key, 0]));
const addInto = (acc, f) => { for (const c of TAX_COLUMNS) acc[c.key] += f[c.key]; return acc; };

/** True for a test order: Stripe test session, or a stand-in made without Stripe. */
export function isTestTaxOrder(o) {
  return o?.paymentMethod === "mock_stripe" || String(o?.stripeSessionId || "").startsWith("cs_test_");
}

/** "test" | "unpaid" | "cancelled" | "paid" */
export function taxReportStatus(o) {
  if (isTestTaxOrder(o)) return "test";
  if (o?.paymentStatus === "pending" || statusOf(o) === "payment_pending" || o?.isPendingCollection) return "unpaid";
  const s = statusOf(o);
  if (o?.paymentStatus === "refunded" || s === "cancelled" || s === "canceled" || s === "refunded") return "cancelled";
  return "paid";
}

const isPickupOrder = (o) => Boolean(o?.isPickup || o?.fulfillmentMethod === "pickup" || /pickup/i.test(String(o?.shippingAddress?.ShipMethod || "")));

/** The province an order was taxed in ("ON", "BC" …, or "" when an old order doesn't say). */
export function taxProvinceOf(o) {
  if (isTaxBreakdown(o?.taxBreakdown)) return o.taxBreakdown.province;
  if (isPickupOrder(o)) return PICKUP_PROVINCE;
  return normalizeProvince(o?.shippingAddress?.ShipState) || "";
}

/** One order's figures, in cents (its own share only: never the parent's whole checkout). */
export function orderTaxFigures(o) {
  const f = zero();
  const t = o?.totals || {};
  f.grandTotal = cents(t.grandTotal);
  const b = o?.taxBreakdown;
  if (isTaxBreakdown(b)) {
    f.taxable = cents(b.taxableBase);
    for (const l of b.lines) {
      const a = cents(l.amount);
      if (l.code === "GST") f.gst += a;
      else if (l.code === "HST") { f.hst += a; f.hstFederal += cents(l.federalPart); f.hstProvincial += cents(l.provincialPart); }
      else if (l.code === "QST") f.qst += a;
      else if (l.code === "RST") f.mbRst += a;
      else if (l.code === "PST" && b.province === "BC") f.bcPst += a;
      else if (l.code === "PST" && b.province === "SK") f.skPst += a;
      f.totalTax += a;
    }
  } else {
    const discounted = t.discountedSubtotal !== undefined ? cents(t.discountedSubtotal) : Math.max(0, cents(t.subtotal) - cents(t.discount));
    f.taxable = discounted + cents(t.shipping);
    f.legacyHst = cents(t.tax);
    f.totalTax = f.legacyHst;
  }
  f.gstHstToCra = f.gst + f.hst + f.legacyHst;
  return f;
}

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * The report for paid orders whose Toronto pay day is from `from` to `to` (inclusive, "YYYY-MM-DD").
 * Money in the result is in dollars (numbers, 2 decimals).
 */
export function buildTaxReport(orders, { from, to } = {}) {
  if (!DAY_RE.test(String(from || "")) || !DAY_RE.test(String(to || "")) || from > to) {
    return { error: "Choose a start date on or before the end date." };
  }
  const months = new Map(); // "2026-12" -> { paid, cancelled, checkouts: Set, cancelledCheckouts: Set, parts, cancelledParts }
  const provinces = new Map(); // code -> { figures, checkouts: Set, parts }
  const total = zero();
  const totalCheckouts = new Set();
  const cancelledTotal = zero();
  const cancelledCheckouts = new Set();
  const cancelledList = [];
  const excluded = { test: 0, unpaid: 0, noDate: 0 };
  let parts = 0;
  let cancelledParts = 0;

  for (const o of orders || []) {
    if (!o) continue;
    const status = taxReportStatus(o);
    const ms = toMs(o.paidAt || o.confirmedAt || o.createdAt);
    if (!Number.isFinite(ms)) { if (status !== "test" && status !== "unpaid") excluded.noDate += 1; continue; }
    const day = dayKey(ms);
    if (day < from || day > to) continue;
    if (status === "test" || status === "unpaid") { excluded[status] += 1; continue; }
    const month = day.slice(0, 7);
    const checkout = String(o.parentOrderId || o.id || "");
    const f = orderTaxFigures(o);
    if (!months.has(month)) months.set(month, { paid: zero(), cancelled: zero(), checkouts: new Set(), cancelledCheckouts: new Set(), parts: 0, cancelledParts: 0 });
    const m = months.get(month);

    if (status === "cancelled") {
      addInto(m.cancelled, f); m.cancelledCheckouts.add(checkout); m.cancelledParts += 1;
      addInto(cancelledTotal, f); cancelledCheckouts.add(checkout); cancelledParts += 1;
      cancelledList.push({ id: o.id || "", orderCode: o.orderCode || "", day, status: o.paymentStatus === "refunded" ? "refunded" : statusOf(o), totalTax: dollars(f.totalTax), grandTotal: dollars(f.grandTotal) });
      continue;
    }
    addInto(m.paid, f); m.checkouts.add(checkout); m.parts += 1;
    addInto(total, f); totalCheckouts.add(checkout); parts += 1;
    const prov = taxProvinceOf(o) || "??";
    if (!provinces.has(prov)) provinces.set(prov, { figures: zero(), checkouts: new Set(), parts: 0 });
    const p = provinces.get(prov);
    addInto(p.figures, f); p.checkouts.add(checkout); p.parts += 1;
  }

  const money = (fig) => Object.fromEntries(TAX_COLUMNS.map((c) => [c.key, dollars(fig[c.key])]));
  const provOrder = (code) => { const i = PROVINCE_CODES.indexOf(code); return i < 0 ? 99 : i; };
  return {
    from,
    to,
    columns: TAX_COLUMNS,
    months: [...months.keys()].sort().map((k) => {
      const m = months.get(k);
      return {
        month: k,
        orders: m.checkouts.size,
        parts: m.parts,
        ...money(m.paid),
        cancelled: { orders: m.cancelledCheckouts.size, parts: m.cancelledParts, ...money(m.cancelled) },
      };
    }),
    provinces: [...provinces.keys()].sort((a, b) => provOrder(a) - provOrder(b)).map((code) => {
      const p = provinces.get(code);
      return { province: code, name: DEFAULT_PROVINCE_TAX[code]?.name || "Unknown (older order, no province)", orders: p.checkouts.size, parts: p.parts, ...money(p.figures) };
    }),
    totals: { orders: totalCheckouts.size, parts, ...money(total) },
    cancelled: { orders: cancelledCheckouts.size, parts: cancelledParts, ...money(cancelledTotal), list: cancelledList },
    excluded,
  };
}

const csvCell = (v) => {
  const s = String(v ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, "\"\"")}"` : s;
};
const fixed = (n) => (Number(n) || 0).toFixed(2);

/** The report as CSV for the accountant: months, provinces, then cancelled / refunded orders. */
export function taxReportCsv(report) {
  const head = TAX_COLUMNS.map((c) => c.label);
  const vals = (r) => TAX_COLUMNS.map((c) => fixed(r[c.key]));
  const rows = [];
  rows.push([`Apex Workwear sales tax report, paid orders ${report.from} to ${report.to} (Toronto time), CAD`]);
  rows.push(["Tests (Stripe test mode, test checkouts) and unpaid checkouts are not included. Cancelled / refunded orders are listed separately and are not in the totals."]);
  rows.push([]);
  rows.push(["By month"]);
  rows.push(["Month", "Orders", "Order parts", ...head, "Cancelled/refunded orders", "Cancelled/refunded tax", "Cancelled/refunded total"]);
  for (const m of report.months) rows.push([m.month, m.orders, m.parts, ...vals(m), m.cancelled.orders, fixed(m.cancelled.totalTax), fixed(m.cancelled.grandTotal)]);
  rows.push(["Total", report.totals.orders, report.totals.parts, ...vals(report.totals), report.cancelled.orders, fixed(report.cancelled.totalTax), fixed(report.cancelled.grandTotal)]);
  rows.push([]);
  rows.push(["By province (paid orders)"]);
  rows.push(["Province", "Name", "Orders", "Order parts", ...head]);
  for (const p of report.provinces) rows.push([p.province, p.name, p.orders, p.parts, ...vals(p)]);
  rows.push([]);
  rows.push(["Cancelled / refunded orders (not in the totals above)"]);
  rows.push(["Order", "Order code", "Paid on", "Status", "Tax", "Total"]);
  for (const c of report.cancelled.list) rows.push([c.id, c.orderCode, c.day, c.status, fixed(c.totalTax), fixed(c.grandTotal)]);
  return rows.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

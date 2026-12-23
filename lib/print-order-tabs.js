// The Print Orders tabs (admin): Pending → Submitted to SinaLite → Shipped → Completed.
// Pure, used in the browser (app/[lang]/(site)/admin/orders/page.js) and in tests.
//   completed  completed, delivered, cancelled or refunded;
//   shipped    shipped or ready for pickup, or still open with a tracking number;
//   sinalite   sent to SinaLite (has a SinaLite order number): proofs are reviewed here;
//   pending    everything else: paid and not sent yet, in-house work, waiting for artwork.
export const PRINT_TABS = [
  { id: "pending", label: "Pending" },
  { id: "sinalite", label: "Submitted to SinaLite" },
  { id: "shipped", label: "Shipped" },
  { id: "completed", label: "Completed" },
];

const CLOSED = new Set(["completed", "delivered", "cancelled", "canceled", "refunded"]);
const SHIPPED = new Set(["shipped", "ready_to_pickup", "ready_for_pickup"]);

/** The tab a paid print order is listed under. */
export function printTabOf(o) {
  const s = String(o?.status || "").toLowerCase();
  if (CLOSED.has(s) || String(o?.paymentStatus || "").toLowerCase() === "refunded") return "completed";
  if (SHIPPED.has(s) || o?.trackingNumber || o?.shippingTrackingNumber || o?.sinaliteTrackingNumber) return "shipped";
  if (o?.sinaliteOrderId) return "sinalite";
  return "pending";
}

/** A ?tab= value as one of the four tabs (old links: all / unsubmitted → pending, proofs → sinalite). */
export function printTabParam(tab) {
  const t = String(tab || "");
  if (PRINT_TABS.some((x) => x.id === t)) return t;
  if (t === "proofs") return "sinalite";
  return "pending";
}

/** Toronto calendar day (yyyy-mm-dd) of a time in ms. */
const torontoDay = (ms) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms));

/** Whether a time (ms) falls in the last `days` Toronto days, today included (as on the dashboard). */
export function inLastDays(ms, days, now = Date.now()) {
  if (!Number.isFinite(ms) || !(days > 0)) return false;
  const first = torontoDay(now - (days - 1) * 86_400_000);
  const d = torontoDay(ms);
  return d >= first && d <= torontoDay(now);
}

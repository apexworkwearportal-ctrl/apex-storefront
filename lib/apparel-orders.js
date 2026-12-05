// Apparel Orders: the pure rules behind the admin Apparel Orders screens (no database here,
// so everything can be tested with plain node — see tests/apparel-orders.test.mjs).
//
//   orderCode         AWM-<last 7 of the checkout id>; the same code is the S&S PO number
//   poFor             repeat S&S orders on one code get -2, -3 ...
//   APPAREL_STATUSES  one status registry for apparel orders (labels, colours, email wording)
//   garmentLines      garments, colours, sizes, print method, artwork, mockups (no prices)
//   apparelWorkSheet  the print-sheet payload, built field by field: NO pricing or payment data
//   buildApparelStatusEmail  the customer status email (preview == send)
import { isApparelItem } from "./order-splitter.js";

// ---------------------------------------------------------------------------------------------
// Order code / PO number

const SPLIT_SUFFIX = /-(SINALITE|CUSTOM|APPAREL|PRINT)$/i;

/** The checkout an order came from: split parts share it ("abc-APPAREL" -> "abc"). */
export function checkoutIdOf(order) {
  return String(order?.parentOrderId || order?.id || "").replace(SPLIT_SUFFIX, "");
}

/** AWM-<last 7>, then longer tails if a shorter one is taken (see assignOrderCode). */
export function orderCodeCandidates(checkoutId) {
  const base = String(checkoutId || "").replace(/[^A-Za-z0-9]/g, "");
  const out = [];
  for (let n = Math.min(7, base.length); n <= base.length; n++) if (n > 0) out.push(`AWM-${base.slice(-n)}`);
  return [...new Set(out)];
}

/** The order's code: stored at checkout, or worked out the same way for older orders. */
export function orderCodeOf(order) {
  return order?.orderCode || orderCodeCandidates(checkoutIdOf(order))[0] || null;
}

/** S&S PO for the n-th blank order on a code: first is the code itself, then -2, -3 ... */
export function poFor(code, previousCount = 0) {
  const n = Math.max(0, Math.floor(Number(previousCount) || 0));
  return n === 0 ? code : `${code}-${n + 1}`;
}

// ---------------------------------------------------------------------------------------------
// Statuses (one registry; the pill and the email both read it)

export const APPAREL_STATUSES = [
  { id: "pending_apparel_fulfillment", label: "Received", tone: "info",
    email: "We've received your order and it's in our production queue." },
  { id: "in_production", label: "In production", tone: "warning",
    email: "Your garments are being decorated now." },
  { id: "ready_to_pickup", label: "Ready for pickup", tone: "success",
    email: "Your order is ready to pick up at 1515 Britannia Rd E, Unit 14-15, Mississauga, ON L4W 4K1 (Mon–Fri 9–6, Sat 10–4)." },
  { id: "shipped", label: "Shipped", tone: "success",
    email: "Your order is on its way." },
  { id: "completed", label: "Completed", tone: "neutral",
    email: "Your order is complete. Thank you for choosing Apex Workwear!" },
  { id: "cancelled", label: "Cancelled", tone: "danger",
    email: "Your order has been cancelled. If you have questions, reply to this email or call (647) 570-1249." },
];

// Values older orders or other screens may hold, read as the nearest apparel status.
const STATUS_ALIASES = {
  pending: "pending_apparel_fulfillment",
  received: "pending_apparel_fulfillment",
  pending_submission: "pending_apparel_fulfillment",
  submitted: "in_production",
  processing: "in_production",
  ready_for_pickup: "ready_to_pickup",
};

export const TONE_STYLES = {
  neutral: { background: "#F1F5F9", color: "#334155", border: "#CBD5E1" },
  info: { background: "#DBEAFE", color: "#1E40AF", border: "#93C5FD" },
  success: { background: "#DCFCE7", color: "#166534", border: "#86EFAC" },
  warning: { background: "#FEF3C7", color: "#92400E", border: "#FCD34D" },
  danger: { background: "#FEE2E2", color: "#991B1B", border: "#FCA5A5" },
};

const humanise = (v) => String(v || "").replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

/** Registry entry for a stored status; unknown values show as a readable neutral pill. */
export function apparelStatus(value) {
  const id = STATUS_ALIASES[value] || value;
  return APPAREL_STATUSES.find((s) => s.id === id) || { id: value || "", label: value ? humanise(value) : "Unknown", tone: "neutral", email: null };
}

export function isApparelStatus(value) {
  return APPAREL_STATUSES.some((s) => s.id === value);
}

/** Completed or cancelled: shown under the Completed tab. */
export function isClosedStatus(value) {
  const id = apparelStatus(value).id;
  return id === "completed" || id === "cancelled";
}

// ---------------------------------------------------------------------------------------------
// Garments, sizes, artwork

const SIZE_ORDER = ["YXS", "YS", "YM", "YL", "YXL", "XXS", "XS", "S", "M", "L", "XL", "2XL", "XXL", "3XL", "XXXL", "4XL", "5XL", "6XL", "OSFA"];

/** Sizes being made, in a fixed order; anything not a positive whole number is dropped. */
export function sizeLines(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return [];
  const lines = [];
  for (const [key, value] of Object.entries(raw)) {
    const size = String(key).trim().slice(0, 20);
    const qty = Math.floor(Number(value));
    if (!size || !Number.isFinite(qty) || qty <= 0) continue;
    lines.push({ size, qty });
  }
  const rank = (s) => { const i = SIZE_ORDER.indexOf(s.toUpperCase()); return i === -1 ? SIZE_ORDER.length : i; };
  return lines.map((l, i) => ({ ...l, i })).sort((a, b) => rank(a.size) - rank(b.size) || a.i - b.i).map(({ size, qty }) => ({ size, qty }));
}

export const describeSizes = (lines) => lines.map((l) => `${l.size} ${l.qty}`).join(" · ");

const PRINT_METHODS = { dtf: "DTF transfer", dtg: "DTG", embroidery: "Embroidery", screen: "Screen print", screenprint: "Screen print", vinyl: "Vinyl / HTV" };
export const printMethodLabel = (m) => (m ? PRINT_METHODS[String(m).toLowerCase()] || humanise(m) : null);

const SAFE_NAME = /[^\w.\- ()]/g;

/**
 * Link that always downloads instead of opening. Customer files live on Cloudinary (never on
 * this site's origin); for those, Cloudinary's fl_attachment flag makes it a download.
 * Only https links are allowed.
 */
export function forcedDownloadUrl(url) {
  let u;
  try { u = new URL(String(url || "")); } catch { return null; }
  if (u.protocol !== "https:") return null;
  if (u.hostname === "res.cloudinary.com") {
    const m = u.pathname.match(/^(\/[^/]+\/(?:image|raw|video)\/upload\/)(.*)$/);
    if (m && !m[2].startsWith("fl_attachment")) u.pathname = `${m[1]}fl_attachment/${m[2]}`;
  }
  return u.toString();
}

const httpsUrl = (v) => (typeof v === "string" && /^https:\/\//i.test(v) ? v : null);

function mockupsOf(item) {
  const out = [];
  const snaps = item.mockupSnapshots && typeof item.mockupSnapshots === "object" ? item.mockupSnapshots : {};
  for (const [side, url] of Object.entries(snaps)) if (httpsUrl(url)) out.push({ side: String(side).slice(0, 20), url });
  if (!out.length) {
    const seen = new Set();
    for (const url of item.images || []) if (httpsUrl(url) && !seen.has(url)) { seen.add(url); out.push({ side: out.length ? `view ${out.length + 1}` : "front", url }); }
  }
  return out;
}

/** Each apparel line of an order, explicit fields only (no prices). */
export function garmentLines(order) {
  return (order?.items || []).map((item, index) => ({ item, index })).filter(({ item }) => isApparelItem(item)).map(({ item, index }) => {
    const sizes = sizeLines(item.sizeBreakdown);
    const sized = sizes.reduce((n, l) => n + l.qty, 0);
    return {
      index,
      name: String(item.name || "Garment").slice(0, 200),
      productId: String(item.productId || "").slice(0, 60),
      supplier: item.supplier === "ss" ? "S&S Activewear" : null,
      color: (item.colorName || (item.color && typeof item.color === "object" ? item.color.name : item.color) || null),
      colorHex: item.colorHex || (item.color && typeof item.color === "object" ? item.color.hex : null) || null,
      fit: item.fit ? String(item.fit).slice(0, 80) : null,
      sizes,
      quantity: sized || (parseInt(item.quantity) || 0),
      printMethod: printMethodLabel(item.printMethod || (item.isEmbroidery ? "embroidery" : null)),
      printLocation: item.printLocationLabel || item.printLocation?.label || null,
      artwork: (item.artworkFiles || []).filter((f) => httpsUrl(f?.url)).map((f, i) => ({
        name: String(f.name || `Artwork ${i + 1}`).replace(SAFE_NAME, "_").slice(0, 120),
        side: f.side ? String(f.side).slice(0, 20) : null,
        widthIn: Number(f.widthIn) || null,
        heightIn: Number(f.heightIn) || null,
        url: f.url,
        downloadUrl: forcedDownloadUrl(f.url),
      })),
      mockups: mockupsOf(item),
      customerNotes: item.customerNotes ? String(item.customerNotes).slice(0, 2000) : null,
    };
  });
}

/** Garments rolled up by size across the order (for the sheet's last line). */
export function sizeRollUp(lines) {
  const merged = {};
  for (const g of lines) for (const { size, qty } of g.sizes) merged[size] = (merged[size] || 0) + qty;
  const perSize = sizeLines(merged);
  return { perSize, count: lines.reduce((n, g) => n + g.quantity, 0) };
}

// ---------------------------------------------------------------------------------------------
// Print sheet payload: built field by field. Never spread an order into it.

const toIso = (v) => {
  if (!v) return null;
  if (typeof v.toDate === "function") return v.toDate().toISOString();
  if (typeof v._seconds === "number") return new Date(v._seconds * 1000).toISOString();
  if (typeof v.seconds === "number") return new Date(v.seconds * 1000).toISOString();
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
};
export const orderCreatedIso = (order) => toIso(order?.createdAt) || toIso(order?.confirmedAt);

export function customerOf(order) {
  const a = order?.shippingAddress || {};
  return {
    name: [a.ShipFName, a.ShipLName].filter(Boolean).join(" ") || a.ShipName || a.fullName || null,
    email: a.ShipEmail || a.email || order?.userEmail || null,
    phone: a.ShipPhone || a.phone || null,
  };
}

export function deliveryOf(order) {
  const a = order?.shippingAddress || {};
  const pickup = Boolean(order?.isPickup || order?.fulfillmentMethod === "pickup");
  return {
    pickup,
    method: order?.shippingMethod || a.ShipMethod || (pickup ? "Store pickup" : null),
    address: pickup
      ? { line1: order?.pickupAddress || "1515 Britannia Rd E, Unit 14-15, Mississauga, ON L4W 4K1" }
      : { line1: a.ShipAddr || null, line2: a.ShipAddr2 || null, city: a.ShipCity || null, state: a.ShipState || null, zip: a.ShipZip || null, country: a.ShipCountry || null },
  };
}

/** Everything the work sheet shows. Staff-only, and deliberately free of any pricing/payment. */
export function apparelWorkSheet(order) {
  const garments = garmentLines(order);
  const roll = sizeRollUp(garments);
  const status = apparelStatus(order?.status);
  return {
    code: orderCodeOf(order),
    orderId: String(order?.id || ""),
    checkoutId: checkoutIdOf(order),
    createdAt: orderCreatedIso(order),
    status: { id: status.id, label: status.label },
    customer: customerOf(order),
    delivery: deliveryOf(order),
    garments,
    rollUp: { perSize: roll.perSize, garmentCount: roll.count },
    staffNotes: order?.staffNotes ? String(order.staffNotes).slice(0, 4000) : null,
    splitParts: Array.isArray(order?.splitParts) ? order.splitParts.map((p) => ({ id: String(p.id || ""), label: String(p.label || "") })) : [],
  };
}

// Keys that must never appear in a print sheet (or anything else that leaves staff screens).
const PRICING_KEY = /(price|total|subtotal|discount|tax|payment|paid|stripe|card|amount|cost|promo|fee|surcharge|charge|refund|invoice|billing)/i;
const PAYMENT_VALUE = /^(cs|pi|ch|cus|pm|seti|in)_(live|test)_/;

/** True if the payload carries any pricing or payment field or Stripe identifier. */
export function containsPricingFields(payload) {
  if (payload === null || payload === undefined) return false;
  if (typeof payload === "string") return PAYMENT_VALUE.test(payload);
  if (typeof payload !== "object") return false;
  if (Array.isArray(payload)) return payload.some(containsPricingFields);
  return Object.keys(payload).some((k) => PRICING_KEY.test(k) || containsPricingFields(payload[k]));
}

// ---------------------------------------------------------------------------------------------
// Customer status email (pure: the preview is exactly what is sent)

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export function buildApparelStatusEmail(order, statusId, { trackingNumber = "", trackingUrl = "", carrier = "" } = {}) {
  const status = apparelStatus(statusId);
  const customer = customerOf(order);
  const code = orderCodeOf(order);
  const name = customer.name || "there";
  const track = String(trackingNumber || order?.trackingNumber || "").slice(0, 80);
  const link = httpsUrl(trackingUrl || order?.trackingUrl || "");
  const carrierName = String(carrier || order?.carrier || "").slice(0, 60);
  const lines = garmentLines(order).map((g) => `${g.quantity} × ${g.name}${g.color ? ` (${g.color})` : ""}`);
  const message = status.email || `Your order status is now: ${status.label}.`;

  const subject = `Order ${code}: ${status.label} - Apex Workwear`;
  const trackingHtml = status.id === "shipped" && (track || link)
    ? `<div style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:8px;padding:14px;margin:16px 0;font-size:14px;color:#1e3a8a">
        ${carrierName ? `<div><strong>Carrier:</strong> ${esc(carrierName)}</div>` : ""}
        ${track ? `<div><strong>Tracking number:</strong> ${esc(track)}</div>` : ""}
        ${link ? `<div style="margin-top:10px"><a href="${esc(link)}" style="background:#2563eb;color:#fff;padding:8px 16px;border-radius:6px;text-decoration:none;font-weight:700">Track your package</a></div>` : ""}
      </div>`
    : "";
  const html = `<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;border:1px solid #e5e7eb;border-radius:8px;overflow:hidden;background:#fff">
  <div style="background:#0f172a;color:#fff;padding:22px;text-align:center">
    <h1 style="margin:0;font-size:21px;font-weight:800">APEX WORKWEAR &amp; PRINT</h1>
    <p style="margin:4px 0 0;color:#94a3b8;font-size:13px">Order ${esc(code)}</p>
  </div>
  <div style="padding:24px;color:#334155;font-size:15px;line-height:1.6">
    <p>Hi ${esc(name)},</p>
    <p>Your apparel order <strong>${esc(code)}</strong> is now <strong style="color:#2563eb">${esc(status.label)}</strong>.</p>
    <p>${esc(message)}</p>
    ${trackingHtml}
    ${lines.length ? `<ul style="padding-left:18px;color:#475569;font-size:14px">${lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>` : ""}
    <p style="margin-top:16px">Questions? Reply to this email or call (647) 570-1249.</p>
  </div>
  <div style="background:#f8fafc;border-top:1px solid #e2e8f0;padding:16px;text-align:center;color:#64748b;font-size:12px">Apex Workwear &amp; Print · 1515 Britannia Rd E, Unit 14-15, Mississauga, ON L4W 4K1</div>
</div>`;
  const text = [
    `Hi ${name},`, "",
    `Your apparel order ${code} is now: ${status.label}.`, message,
    ...(status.id === "shipped" && track ? ["", `Tracking number: ${track}`] : []),
    ...(status.id === "shipped" && link ? [`Track: ${link}`] : []),
    ...(lines.length ? ["", ...lines] : []),
    "", "Questions? Reply to this email or call (647) 570-1249.",
  ].join("\n");
  return { to: customer.email, subject, html, text };
}

// ---------------------------------------------------------------------------------------------
// Mixed carts: the tag shown on each part ("With Apparel" on the print order, "With Print" on
// the apparel order).

/** "With Apparel" | "With Print" | null, from the order's split parts. */
export function splitCompanionTag(order) {
  if (!order?.isSplitOrder || !Array.isArray(order.splitParts)) return null;
  const others = order.splitParts.filter((p) => p.id !== order.id).map((p) => p.splitType);
  const own = order.splitType || (order.orderType === "apparel" ? "APPAREL" : "SINALITE");
  if (own === "APPAREL") return others.some((t) => t === "SINALITE" || t === "CUSTOM") ? "With Print" : null;
  return others.includes("APPAREL") ? "With Apparel" : null;
}

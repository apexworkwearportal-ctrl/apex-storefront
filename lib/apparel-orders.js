// Apparel Orders: the pure rules behind the admin Apparel Orders screens (no database here,
// so everything can be tested with plain node — see tests/apparel-orders.test.mjs).
//
//   orderCode         AWM-<last 7 of the checkout id>; the same code is the S&S PO number
//   poFor             repeat S&S orders on one code get -2, -3 ...
//   APPAREL_STATUSES  one status registry for apparel orders (labels, colours, email wording)
//   garmentLines      garments, colours, sizes, print method, artwork, mockups (no prices)
//   apparelWorkSheet  the print-sheet payload, built field by field: NO pricing or payment data
//   apparelOrderLabel the 4 × 6 package label payload: even less (no contact details, no street)
//   buildApparelStatusEmail  the customer status email (preview == send)
import { isApparelItem } from "./order-splitter.js";
import { emailShell, pickupCalloutHtml, SHOP, trackingCalloutHtml } from "./email-layout.js";
import { emailT, isFrenchLocale, orderLocale } from "./email-i18n.js";
import { customerCarrierName, customerTrackingUrl } from "./customer-display.js";
import { decorationKindOf, orderDueDates } from "./turnaround.js";
import { STORE_ADDRESS } from "./store-address.js";
import { isUploadLink, uploadDownloadLink } from "./upload-links.js";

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

/** A typed order code as stored: "awm-abc123" or "abc123" -> "AWM-abc123"; null if not valid. */
export function normalizeOrderCode(input) {
  const raw = String(input || "").trim().replace(/\s+/g, "");
  const tail = raw.replace(/^AWM-?/i, "");
  if (!/^[A-Za-z0-9][A-Za-z0-9-]{2,23}$/.test(tail)) return null;
  return `AWM-${tail}`;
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
    email: "Your order is ready to pick up at 1515 Britannia Rd E, Unit 15, Mississauga, ON L4W 4K1 (Mon–Fri 9–6, Sat 10–4)." },
  { id: "shipped", label: "Shipped", tone: "success",
    email: "Your order is on its way." },
  // Set by eShipper's tracking when the parcel arrives (lib/eshipper-tracking.js); counts as completed.
  { id: "delivered", label: "Delivered", tone: "neutral",
    email: "Your order has been delivered. Thank you for choosing Apex Workwear!" },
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

const humanise = (v) => String(v || "").replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

/** Registry entry for a stored status; unknown values show as a readable neutral pill. */
export function apparelStatus(value) {
  const id = STATUS_ALIASES[value] || value;
  return APPAREL_STATUSES.find((s) => s.id === id) || { id: value || "", label: value ? humanise(value) : "Unknown", tone: "neutral", email: null };
}

export function isApparelStatus(value) {
  return APPAREL_STATUSES.some((s) => s.id === value);
}

/** Completed, delivered or cancelled: shown under the Completed tab. */
export function isClosedStatus(value) {
  const id = apparelStatus(value).id;
  return id === "completed" || id === "delivered" || id === "cancelled";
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


const PRINT_METHODS = { dtf: "DTF transfer", dtg: "DTG", embroidery: "Embroidery", screen: "Screen print", screenprint: "Screen print", vinyl: "Vinyl / HTV" };
export const printMethodLabel = (m) => (m ? PRINT_METHODS[String(m).toLowerCase()] || humanise(m) : null);

const SAFE_NAME = /[^\w.\- ()]/g;

/**
 * Link that always downloads instead of opening. Our own artwork links (/api/upload/file, absolute
 * or relative) get download=1; older Cloudinary files get Cloudinary's fl_attachment flag.
 * Otherwise only https links are allowed.
 */
export function forcedDownloadUrl(url) {
  const ours = uploadDownloadLink(url);
  if (ours && (ours.startsWith("/api/upload/file?") || /^https:\/\//i.test(ours))) return ours;
  let u;
  try { u = new URL(String(url || "")); } catch { return null; }
  if (u.protocol !== "https:") return null;
  if (u.hostname === "res.cloudinary.com") {
    const m = u.pathname.match(/^(\/[^/]+\/(?:image|raw|video)\/upload\/)(.*)$/);
    if (m && !m[2].startsWith("fl_attachment")) u.pathname = `${m[1]}fl_attachment/${m[2]}`;
  }
  return u.toString();
}

// An https link, or one of our own artwork links (which may be relative: "/api/upload/file?…").
const httpsUrl = (v) => (typeof v === "string" && (/^https:\/\//i.test(v) || (v.startsWith("/api/upload/file?") && isUploadLink(v))) ? v : null);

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

function decorationNoteOf(item) {
  const d = Array.isArray(item?.decorationDetails) ? item.decorationDetails : [];
  const parts = d.map((x) => {
    const side = String(x?.side || "").slice(0, 20);
    if (x?.colors) return `${side}: ${x.colors} ink colour${x.colors > 1 ? "s" : ""}`;
    if (x?.stitches) return `${side}: ~${Number(x.stitches).toLocaleString("en-CA")} stitches`;
    return null;
  }).filter(Boolean);
  if (!parts.length && item?.inkColors) parts.push(`${item.inkColors} ink colour${item.inkColors > 1 ? "s" : ""}`);
  return parts.length ? parts.join(" · ") : null;
}

/**
 * The method text for the work sheet. Same decision as the due date and the label
 * (decorationKindOf): the in-house "screenprint" default is shown as DTF, not "Screen print".
 * Other stored methods (DTG, vinyl ...) keep their own name.
 */
function sheetMethodOf(item) {
  const kind = decorationKindOf(item);
  if (kind === "embroidery") return printMethodLabel("embroidery");
  if (kind === "screen") return printMethodLabel("screen");
  const stored = String(item?.decorationMethod || item?.printMethod || "").toLowerCase();
  return printMethodLabel(!stored || stored === "screenprint" || stored === "screen" ? "dtf" : stored);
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
      printMethod: sheetMethodOf(item),
      printLocation: item.printLocationLabel || item.printLocation?.label || null,
      // Screen print colours / embroidery stitch estimates per location (no prices).
      decorationNote: decorationNoteOf(item),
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
// When the order was really placed (paid), for Ordered/Due days. createdAt is when checkout
// started, which can be minutes or hours before payment (Stripe sessions stay open up to 24h).
export const orderPlacedIso = (order) => toIso(order?.paidAt) || toIso(order?.confirmedAt) || toIso(order?.createdAt);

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
      ? { line1: order?.pickupAddress || "1515 Britannia Rd E, Unit 15, Mississauga, ON L4W 4K1" }
      : { line1: a.ShipAddr || null, line2: a.ShipAddr2 || null, city: a.ShipCity || null, state: a.ShipState || null, zip: a.ShipZip || null, country: a.ShipCountry || null },
  };
}

/** Everything the work sheet shows. Staff-only, and deliberately free of any pricing/payment. */
export function apparelWorkSheet(order) {
  const garments = garmentLines(order);
  const roll = sizeRollUp(garments);
  const status = apparelStatus(order?.status);
  const due = orderDueDates(orderPlacedIso(order), apparelItemsOf(order));
  return {
    code: orderCodeOf(order),
    orderId: String(order?.id || ""),
    checkoutId: checkoutIdOf(order),
    createdAt: orderCreatedIso(order),
    // Toronto calendar days ("YYYY-MM-DD") from lib/turnaround.js; due = end of the longest range.
    orderedDate: due.orderedYmd,
    dueDate: due.dueYmd,
    turnaround: due.label,
    status: { id: status.id, label: status.label },
    customer: customerOf(order),
    delivery: deliveryOf(order),
    garments,
    rollUp: { perSize: roll.perSize, garmentCount: roll.count },
    staffNotes: order?.staffNotes ? String(order.staffNotes).slice(0, 4000) : null,
    splitParts: Array.isArray(order?.splitParts) ? order.splitParts.map((p) => ({ id: String(p.id || ""), label: String(p.label || "") })) : [],
  };
}

function apparelItemsOf(order) {
  return (order?.items || []).filter((item) => isApparelItem(item));
}

// ---------------------------------------------------------------------------------------------
// Package label payload (4 × 6 thermal label stuck on shipped boxes). Anyone handling the parcel
// can read it, so it carries only: the store's return address, the customer's name, the
// destination city + province, the order code, ordered/due days and what is in the box.
// No prices, contact details, street address, artwork files, notes, PO numbers or supplier names.

const SUPPLIER_WORDS = /\b(S\s*&\s*S(\s+Activewear)?|SS\s+Activewear|SinaLite)\b/gi;
const cleanText = (v, max) => String(v || "").replace(SUPPLIER_WORDS, "").replace(/\s{2,}/g, " ").replace(/^[\s·|-]+|[\s·|-]+$/g, "").trim().slice(0, max) || null;

/** "DTF print" | "Screen print · 2 colours" | "Embroidery" for one line. */
function labelDecorationOf(item) {
  const kind = decorationKindOf(item);
  if (kind === "embroidery") return "Embroidery";
  if (kind === "screen") {
    const perSide = (Array.isArray(item?.decorationDetails) ? item.decorationDetails : []).map((d) => Number(d?.colors) || 0);
    const n = Math.min(Math.max(Number(item?.inkColors) || 0, ...perSide, 0), 12);
    return n > 0 ? `Screen print · ${n} colour${n > 1 ? "s" : ""}` : "Screen print";
  }
  return "DTF print";
}

/**
 * "Front" | "Back" | "Front + Back" ...: the sides that actually carry artwork, else the cart's
 * print location. The cart location isn't reliable (the customizer always sends one, defaulting
 * to Front), same reason lib/checkout-pricing.js prices from the artwork sides.
 */
function labelLocationsOf(item) {
  const sides = [];
  const add = (s) => { const t = humanise(String(s || "").slice(0, 20)).trim(); if (t && !sides.includes(t)) sides.push(t); };
  (Array.isArray(item?.decorationDetails) ? item.decorationDetails : []).forEach((d) => add(d?.side));
  (Array.isArray(item?.artworkFiles) ? item.artworkFiles : []).forEach((f) => add(f?.side));
  const chosen = cleanText(item?.printLocationLabel || item?.printLocation?.label, 40);
  if (sides.length) {
    // Keep the cart's wording ("Full front") when it names exactly the decorated sides.
    const named = chosen ? ["Front", "Back"].filter((w) => chosen.toLowerCase().includes(w.toLowerCase())) : [];
    if (named.length && named.length === sides.length && named.every((w) => sides.includes(w))) return chosen;
    const rank = (s) => (s === "Front" ? 0 : s === "Back" ? 1 : 2); // Front + Back, then the rest
    return sides.map((s, i) => ({ s, i })).sort((a, b) => rank(a.s) - rank(b.s) || a.i - b.i).map((x) => x.s).join(" + ").slice(0, 60);
  }
  return chosen;
}

// Anything in a name or city that looks like an email address or a phone number (autofill
// mistakes) is dropped: the label is readable by anyone handling the parcel.
const scrubContact = (v) => String(v || "").replace(/\S+@\S+/g, " ").replace(/\+?\(?\d[\d\s().-]{5,}\d/g, (m) => (m.replace(/\D/g, "").length >= 7 ? " " : m));

/** Everything the package label shows, built field by field (never spread the order in). */
export function apparelOrderLabel(order) {
  const a = order?.shippingAddress || {};
  const pickup = Boolean(order?.isPickup || order?.fulfillmentMethod === "pickup");
  const items = apparelItemsOf(order);
  const due = orderDueDates(orderPlacedIso(order), items);
  const lines = items.map((item) => {
    const sizes = sizeLines(item.sizeBreakdown);
    const sized = sizes.reduce((n, l) => n + l.qty, 0);
    const color = item.colorName || (item.color && typeof item.color === "object" ? item.color.name : item.color) || null;
    return {
      name: cleanText(item.name, 60) || "Garment",
      color: cleanText(color, 40),
      sizes,
      quantity: sized || Math.max(0, parseInt(item.quantity, 10) || 0),
      decoration: labelDecorationOf(item),
      locations: labelLocationsOf(item),
    };
  });
  return {
    code: orderCodeOf(order),
    from: {
      name: STORE_ADDRESS.name,
      line: `${STORE_ADDRESS.address1}, ${STORE_ADDRESS.address2}, ${STORE_ADDRESS.city} ${STORE_ADDRESS.province} ${STORE_ADDRESS.postalCode}`,
    },
    pickup,
    customerName: cleanText(scrubContact([a.ShipFName, a.ShipLName].filter(Boolean).join(" ") || a.ShipName || a.fullName), 60),
    // Shipping: destination city + province only (no street, postal code, phone or email).
    destination: pickup ? null : { city: cleanText(scrubContact(a.ShipCity), 40), province: cleanText(scrubContact(a.ShipState), 20) },
    orderedDate: due.orderedYmd,
    dueDate: due.dueYmd,
    turnaround: due.label,
    lines,
    pieces: lines.reduce((n, l) => n + l.quantity, 0),
  };
}

// Keys that must never appear in a print sheet (or anything else that leaves staff screens).
const PRICING_KEY = /(price|total|subtotal|discount|tax|payment|paid|stripe|card|amount|cost|promo|fee|surcharge|charge|refund|invoice|billing|profit|margin|revenue)/i;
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

/** A work-sheet print method label ("DTF transfer") in French, for a French customer email. */
function frPrintMethod(label, t) {
  const id = Object.keys(PRINT_METHODS).find((k) => PRINT_METHODS[k] === label);
  const key = id === "screenprint" ? "screen" : id;
  return key && t.has(`email.apparel.printMethods.${key}`) ? t(`email.apparel.printMethods.${key}`) : label;
}

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// The email is in the order's language (order.locale "fr-CA" = Quebec French site, see
// lib/email-i18n.js). The admin labels in APPAREL_STATUSES stay English; French customers get the
// wording in email.apparel.statuses (same ids).
export function buildApparelStatusEmail(order, statusId, { trackingNumber = "", trackingUrl = "", carrier = "" } = {}) {
  const lang = orderLocale(order);
  const fr = isFrenchLocale(lang);
  const t = emailT(lang);
  const adminStatus = apparelStatus(statusId);
  const frStatus = fr && t.has(`email.apparel.statuses.${adminStatus.id}.label`)
    ? { label: t(`email.apparel.statuses.${adminStatus.id}.label`), email: t(`email.apparel.statuses.${adminStatus.id}.message`) }
    : null;
  const status = frStatus ? { ...adminStatus, ...frStatus } : adminStatus;
  const customer = customerOf(order);
  const code = orderCodeOf(order);
  const name = customer.name || t("email.common.valuedCustomer");
  const track = String(trackingNumber || order?.trackingNumber || order?.shippingTrackingNumber || "").slice(0, 80);
  // A provider's own tracking page becomes the carrier's public page (or no button).
  const link = httpsUrl(customerTrackingUrl(trackingUrl || order?.trackingUrl || "", carrier || order?.carrier || "", track));
  // Customers never see a supplier / service-provider name (the local courier shows as "Local courier").
  const carrierName = customerCarrierName(String(carrier || order?.carrier || "").slice(0, 60), t("email.tracking.localCourier"));
  const garments = fr ? garmentLines(order).map((g) => ({ ...g, printMethod: frPrintMethod(g.printMethod, t) })) : garmentLines(order);
  const message = status.email || t("email.apparel.statusNow", { status: status.label });
  const pickup = status.id === "ready_to_pickup";
  const shipped = status.id === "shipped";

  const subject = pickup
    ? t("email.apparel.subjectPickup", { code })
    : shipped
      ? t("email.apparel.subjectShipped", { code, tracking: track ? t("email.apparel.subjectTracking") : "" })
      : t("email.apparel.subjectUpdate", { code, status: status.label });

  const sizesOf = (g) => (g.sizes || []).map((l) => `${l.size} × ${l.qty}`).join(", ");
  const itemsHtml = garments.length ? `
        <table style="width: 100%; border-collapse: collapse; margin: 20px 0; font-size: 14px;">
          <thead>
            <tr style="background-color: #f8fafc;">
              <th style="padding: 10px 12px; text-align: left; border-bottom: 2px solid #e5e7eb; color: #475569;">${t("email.apparel.garment")}</th>
              <th style="padding: 10px 12px; text-align: right; border-bottom: 2px solid #e5e7eb; color: #475569;">${t("email.apparel.qty")}</th>
            </tr>
          </thead>
          <tbody>
            ${garments.map((g) => `
            <tr>
              <td style="padding: 12px; border-bottom: 1px solid #e5e7eb; font-weight: 600; color: #0f172a;">
                ${esc(g.name)}
                <div style="font-size: 12px; color: #6b7280; font-weight: normal; margin-top: 4px;">${esc([g.color, g.printMethod, sizesOf(g)].filter(Boolean).join(" · "))}</div>
              </td>
              <td style="padding: 12px; border-bottom: 1px solid #e5e7eb; text-align: right; font-weight: 700;">${g.quantity}</td>
            </tr>`).join("")}
          </tbody>
        </table>` : "";

  const html = emailShell({
    subtitle: t("email.apparel.subtitle", { code }),
    lang,
    body: `
        <p>${t("email.common.dear", { name: `<strong>${esc(name)}</strong>` })}</p>
        <p>${t("email.apparel.updatedTo", { code: `<strong>${esc(code)}</strong>`, status: `<strong style="color: #2563eb; text-transform: uppercase;">${esc(status.label)}</strong>` })}</p>
        ${pickup ? pickupCalloutHtml(code, lang) : `<p>${esc(message)}</p>`}
        ${shipped ? trackingCalloutHtml({ carrier: carrierName, number: track, url: link, lang }) : ""}
        ${itemsHtml}
        <p style="margin-top: 16px;">${t("email.apparel.questions", { phone: SHOP.phone })}</p>
        <p style="margin-top: 8px;">${t("email.common.html.thanksChoosing")}</p>`,
  });
  const text = [
    t("email.common.dear", { name }), "",
    t("email.apparel.text.isNow", { code, status: status.label }), message,
    ...(pickup ? ["", t("email.apparel.text.pickup", { place: `${SHOP.name}, ${SHOP.address}, ${SHOP.city} | ${SHOP.phone}` }), t("email.apparel.text.hours", { hours: t("email.common.hours") })] : []),
    ...(shipped && carrierName && (track || link) ? ["", t("email.apparel.text.carrier", { carrier: carrierName })] : []),
    ...(shipped && track ? [t("email.apparel.text.trackingNumber", { number: track })] : []),
    ...(shipped && link ? [t("email.apparel.text.track", { url: link })] : []),
    ...(garments.length ? ["", ...garments.map((g) => `${g.quantity} × ${g.name}${g.color ? ` (${g.color})` : ""}`)] : []),
    "", t("email.apparel.questions", { phone: SHOP.phone }),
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

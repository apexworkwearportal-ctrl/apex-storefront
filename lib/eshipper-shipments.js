// eShipper shipping labels and pickups, booked from the admin order page ("Generate Label").
// The pure rules (no database; the network only through a fetch function handed in), so they can
// be tested with plain node (tests/eshipper-shipments.test.mjs):
//
//   isEshipperOrder / serviceIdOf   which orders ship by eShipper, and the service the customer chose
//   boxRowsFromPackages             the boxes worked out at checkout, as editable rows (inches, lb)
//   cleanBoxes / cleanPickup        checks on what the owner typed (the server never trusts the page)
//   defaultPickup                   next business day (Toronto), ready 12:00, closing 17:00, "Shipping"
//   buildShipRequest                the PUT /api/v2/ship body (Imperial units, pickup inside it)
//   quoteRequestFromShip            the same parcels as a POST /api/v2/quote body (price check only)
//   parseShipReply                  eShipper's answer → the shipment record kept on the order
//   shipRequestHash / createMismatch  "create" must match the request and mode the owner confirmed
//   newTestShipment                 test mode: the same record, marked as a test, nothing booked
//   newUnknownShipment              "create" got no clear answer: blocks a new label until checked
//   activeShipment / cannotCreate   one live label per order (a cancelled one allows a new one)
//   labelFromAnswer                 eShipper's label answer → PDF / PNG / ZPL bytes
//   createShipmentCall / cancelShipmentCall / labelCall   the HTTP calls (fetch handed in)
//
// What the calls do at eShipper: PUT /api/v2/ship creates a REAL shipment that eShipper charges for
// and books the pickup in the same request; DELETE /api/v2/ship/cancel cancels one. Only
// lib/eshipper.js calls these, and only when "Live eShipper labels" is on (Admin → Settings).
import { createHash } from "node:crypto";
import { atLeast, normalizePhone } from "./shipping-zones.js";
import { isBusinessDay, nextBusinessDay, torontoParts } from "./turnaround.js";

export const ESHIPPER_BASE_URL = "https://ww2.eshipper.com";

// ── Which orders ─────────────────────────────────────────────────────────────────────────────
/** True when the customer chose an eShipper live rate at checkout. */
export function isEshipperOrder(order) {
  if (!order || order.isPickup || order.fulfillmentMethod === "pickup") return false;
  return order.shippingClassType === "eshipper" || /^eshipper-/.test(String(order.shippingClassId || ""));
}

/**
 * A mixed cart is split into parts (lib/order-splitter.js) and only the first part keeps the
 * shipping class; the others say shippingPaidOn: <that part's id>. For such a part this gives the
 * id of the part that carries the paid shipping, so both parts share ONE label (kept on that part).
 * null for anything else.
 */
export function shippingPartIdOf(order) {
  if (!order?.isSplitOrder || isEshipperOrder(order)) return null;
  if (order.isPickup || order.fulfillmentMethod === "pickup") return null;
  const id = String(order.shippingPaidOn || "");
  return id && id !== String(order.id) && id.length <= 200 && !id.includes("/") ? id : null;
}

/** The eShipper service id the customer chose ("eshipper-<id>" at checkout), or null. */
export function serviceIdOf(order) {
  const m = /^eshipper-(\d{1,18})$/.exec(String(order?.shippingClassId || ""));
  return m ? m[1] : null;
}

// ── Boxes ────────────────────────────────────────────────────────────────────────────────────
export const BOX_LIMITS = { maxBoxes: 32, minIn: 1, maxIn: 108, minLb: 0.1, maxLb: 150, maxRows: 32 };

const round1 = (n) => Math.round(n * 10) / 10;
const LB_PER_KG = 2.20462;

/**
 * Checkout's boxes (lib/shipping-weights.js cartPackages: cm and kg) as rows the owner can edit:
 * [{ count, lengthIn, widthIn, heightIn, weightLb }], identical boxes grouped.
 */
export function boxRowsFromPackages(packages) {
  const rows = [];
  for (const p of Array.isArray(packages) ? packages : []) {
    const row = {
      lengthIn: round1(Number(p.lengthCm) / 2.54),
      widthIn: round1(Number(p.widthCm) / 2.54),
      heightIn: round1(Number(p.heightCm) / 2.54),
      // Rounded up (to 0.1 lb, past the conversion noise) so a box is never declared lighter.
      weightLb: Math.ceil(Math.round(Number(p.weightKg) * LB_PER_KG * 1000) / 100) / 10,
    };
    const same = rows.find((r) => r.lengthIn === row.lengthIn && r.widthIn === row.widthIn && r.heightIn === row.heightIn && r.weightLb === row.weightLb);
    if (same) same.count += 1;
    else rows.push({ count: 1, ...row });
  }
  return rows;
}

const num = (x) => (typeof x === "number" ? x : typeof x === "string" && x.trim() !== "" ? Number(x) : NaN);

/**
 * The owner's box rows, checked. Returns { boxes: [{ lengthIn, widthIn, heightIn, weightLb }] }
 * (one entry per box) or { error } in plain words. 1 to 32 boxes, sides 1–108 in, 0.1–150 lb each.
 */
export function cleanBoxes(rows) {
  if (!Array.isArray(rows) || rows.length === 0) return { error: "Add at least one box." };
  if (rows.length > BOX_LIMITS.maxRows) return { error: "Too many box rows." };
  const boxes = [];
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i] && typeof rows[i] === "object" ? rows[i] : {};
    const n = `Box row ${i + 1}`;
    const count = num(r.count ?? 1);
    if (!Number.isInteger(count) || count < 1 || count > BOX_LIMITS.maxBoxes) return { error: `${n}: the number of boxes must be a whole number from 1 to ${BOX_LIMITS.maxBoxes}.` };
    const dims = {};
    for (const [key, label] of [["lengthIn", "length"], ["widthIn", "width"], ["heightIn", "height"]]) {
      const v = num(r[key]);
      if (!Number.isFinite(v) || v < BOX_LIMITS.minIn || v > BOX_LIMITS.maxIn) return { error: `${n}: the ${label} must be from ${BOX_LIMITS.minIn} to ${BOX_LIMITS.maxIn} inches.` };
      dims[key] = round1(v);
    }
    const w = num(r.weightLb);
    if (!Number.isFinite(w) || w < BOX_LIMITS.minLb || w > BOX_LIMITS.maxLb) return { error: `${n}: the weight must be from ${BOX_LIMITS.minLb} to ${BOX_LIMITS.maxLb} lb per box.` };
    for (let k = 0; k < count; k++) boxes.push({ ...dims, weightLb: round1(w) });
    if (boxes.length > BOX_LIMITS.maxBoxes) return { error: `eShipper takes at most ${BOX_LIMITS.maxBoxes} boxes in one shipment.` };
  }
  return { boxes };
}

// ── Pickup ───────────────────────────────────────────────────────────────────────────────────
export const PICKUP_LOCATIONS = [
  "Receiving", "Garage", "Lobby", "Reception", "FrontDesk", "Vault", "Switchboard", "BackDoor", "Desk", "BetweenDoors", "Kiosk",
  "Office", "OutsideDoor", "Mailbox", "SideDoor", "ServiceCounter", "Security", "Shipping", "FrontDoor", "Basement", "MailRoom",
  "Lab", "Warehouse", "Pharmacy", "ProShop", "PartsDepartment", "Counter", "LoadingDock", "GateHouse",
];
export const PICKUP_CONTACT_NAME = "Apex Workwear";
export const MAX_PICKUP_DAYS_AHEAD = 14;
export const MAX_INSTRUCTIONS = 200;
// A pickup booked for today must close at least this long after now (the carrier needs time to come).
export const MIN_TODAY_LEAD_MINUTES = 90;

const addDaysYmd = (ymd, n) => {
  const d = new Date(`${ymd}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** Today in Toronto, "YYYY-MM-DD". */
export const torontoToday = (now = new Date()) => torontoParts(now).ymd;

/** Pickup form defaults: the next business day (Toronto), ready 12:00, closing 17:00, at "Shipping". */
export function defaultPickup(now = new Date()) {
  return { date: nextBusinessDay(torontoToday(now)), readyTime: "12:00", closeTime: "17:00", location: "Shipping", instructions: "" };
}

const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;

/**
 * The owner's pickup details, checked. Returns { pickup: { date, readyTime, closeTime, location,
 * instructions } } or { error }. The date: today to 14 days ahead (Toronto) and a business day;
 * times "HH:MM" with ready before closing.
 */
export function cleanPickup(input, now = new Date()) {
  const p = input && typeof input === "object" ? input : {};
  const date = String(p.date || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(new Date(`${date}T12:00:00Z`).getTime()) || new Date(`${date}T12:00:00Z`).toISOString().slice(0, 10) !== date) {
    return { error: "Choose a pickup date." };
  }
  const today = torontoToday(now);
  if (date < today) return { error: "The pickup date is in the past." };
  if (date > addDaysYmd(today, MAX_PICKUP_DAYS_AHEAD)) return { error: `The pickup date can be at most ${MAX_PICKUP_DAYS_AHEAD} days ahead.` };
  if (!isBusinessDay(date)) return { error: "The pickup date must be a business day (not a weekend or an Ontario holiday)." };
  const readyTime = String(p.readyTime || "").trim();
  const closeTime = String(p.closeTime || "").trim();
  if (!TIME.test(readyTime)) return { error: "Enter the ready time as HH:MM (24-hour)." };
  if (!TIME.test(closeTime)) return { error: "Enter the closing time as HH:MM (24-hour)." };
  if (readyTime >= closeTime) return { error: "The ready time must be before the closing time." };
  if (date === today) {
    // A pickup today: the carrier needs time to come, and can't come in a window that has passed.
    const { hour, minute } = torontoParts(now);
    const nowMin = hour * 60 + minute;
    const toMin = (t) => parseInt(t.slice(0, 2), 10) * 60 + parseInt(t.slice(3, 5), 10);
    if (toMin(closeTime) < nowMin + MIN_TODAY_LEAD_MINUTES) {
      return { error: `Too late for a pickup today: the closing time must be at least ${MIN_TODAY_LEAD_MINUTES} minutes from now (Toronto time). Choose a later closing time or another day.` };
    }
    if (toMin(readyTime) < nowMin - 5) return { error: "The ready time has already passed today: set it to now or later." };
  }
  const location = String(p.location || "Shipping");
  if (!PICKUP_LOCATIONS.includes(location)) return { error: "Choose a pickup location from the list." };
  const instructions = String(p.instructions || "").replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim();
  if (instructions.length > MAX_INSTRUCTIONS) return { error: `Pickup instructions can be at most ${MAX_INSTRUCTIONS} characters.` };
  return { pickup: { date, readyTime, closeTime, location, instructions } };
}

/** "12:30" → { hour: 12, minute: 30, second: 0, nano: 0 } (eShipper's LocalTime). */
export function localTime(hhmm) {
  const [h, m] = String(hhmm).split(":").map((x) => parseInt(x, 10));
  return { hour: h, minute: m, second: 0, nano: 0 };
}

// ── The request ──────────────────────────────────────────────────────────────────────────────
// eShipper's spec lists insuranceType as required but only describes "eShipper" or "Carrier". No
// declared value (insuranceAmount) is sent, so nothing extra is insured.
export const INSURANCE_TYPE = "Carrier";

/** The order's ship-to address as plain fields (from the checkout's shippingAddress). */
export function shipToOf(order) {
  const a = order?.shippingAddress || {};
  const name = `${a.ShipFName || ""} ${a.ShipLName || ""}`.replace(/\s+/g, " ").trim();
  return {
    name,
    company: String(a.ShipCompany || "").trim(),
    address1: String(a.ShipAddr || a.address || "").trim(),
    address2: String(a.ShipAddr2 || "").trim(),
    city: String(a.ShipCity || a.city || "").trim(),
    province: String(a.ShipState || "").trim().toUpperCase(),
    country: String(a.ShipCountry || "CA").trim().toUpperCase(),
    zip: String(a.ShipZip || "").trim().toUpperCase(),
    phone: String(a.ShipPhone || a.phone || "").trim(),
    email: String(a.ShipEmail || a.email || order?.userEmail || "").trim(),
  };
}

/** What's missing from a ship-to address for a label, in plain words ("" when it's complete). */
export function shipToProblem(to) {
  if (!to.address1) return "The order has no street address.";
  if (!to.city) return "The order has no city.";
  if (!/^[A-Z]{2}$/.test(to.province)) return "The order has no province / state.";
  if (!/^[A-Z]{2}$/.test(to.country)) return "The order has no country.";
  if (!to.zip) return "The order has no postal code.";
  return "";
}

/**
 * The PUT /api/v2/ship body.
 *   from: { name, address1, address2, city, province, country, postalCode, phone, email } (STORE_ADDRESS)
 *   to: shipToOf(order); boxes: cleanBoxes(...).boxes; pickup: cleanPickup(...).pickup
 *   serviceId: the service the customer paid for; reference: the order code (printed on the label)
 *   storeEmail: used when the customer has no email.
 * Units are Imperial (inches, lb); eShipper wants whole pounds, so each weight is rounded up.
 */
export function buildShipRequest({ from, to, boxes, pickup, serviceId, reference, storeEmail }) {
  const fromPhone = normalizePhone(from.phone);
  const toName = atLeast(to.name, 3, atLeast(to.company, 3, "Customer"));
  const sid = Number(serviceId);
  return {
    scheduledShipDate: `${pickup.date} ${pickup.readyTime}`,
    from: {
      attention: atLeast(from.name, 3, "Shipping"),
      company: atLeast(from.name, 3, "Shipping", 200),
      address1: atLeast(from.address1, 3, "Unknown", 200),
      ...(from.address2 ? { address2: String(from.address2).slice(0, 200) } : {}),
      city: from.city,
      province: `${from.country}-${from.province}`,
      country: from.country,
      zip: from.postalCode,
      email: from.email,
      phone: fromPhone,
      residential: false,
    },
    to: {
      attention: toName,
      company: atLeast(to.company, 3, toName, 200),
      address1: atLeast(to.address1, 3, "Unknown", 200),
      ...(to.address2 ? { address2: String(to.address2).slice(0, 200) } : {}),
      city: String(to.city || "").slice(0, 100),
      province: `${to.country}-${to.province}`,
      country: to.country,
      zip: to.zip,
      email: to.email || storeEmail || from.email,
      // The carrier needs a phone; without a usable one the store's number goes on the label.
      phone: normalizePhone(to.phone) || fromPhone,
      residential: !to.company,
    },
    packagingUnit: "Imperial",
    packages: {
      type: "PACKAGE",
      packages: boxes.map((b, i) => ({
        length: b.lengthIn,
        width: b.widthIn,
        height: b.heightIn,
        weight: Math.max(1, Math.ceil(b.weightLb - 1e-9)),
        description: `Box ${i + 1} of ${boxes.length}`,
        ...(reference ? { reference: String(reference).slice(0, 30) } : {}),
      })),
    },
    serviceId: sid,
    ...(reference ? { reference1: String(reference).slice(0, 30) } : {}),
    insuranceType: INSURANCE_TYPE,
    insidePickup: false,
    saturdayPickupRequired: false,
    pickup: {
      contactName: PICKUP_CONTACT_NAME,
      phoneNumber: fromPhone,
      pickupDate: pickup.date,
      pickupTime: localTime(pickup.readyTime),
      closingTime: localTime(pickup.closeTime),
      location: pickup.location,
      ...(pickup.instructions ? { instructions: pickup.instructions } : {}),
    },
  };
}

/**
 * The same parcels as a POST /api/v2/quote body (a price check only: no pickup, no service). The
 * insurance choice goes in too, so the price matches what the label will be charged at; the boxes
 * are the label's exact boxes (whole pounds, same sizes).
 */
export function quoteRequestFromShip(request) {
  const { scheduledShipDate, from, to, packagingUnit, packages, insuranceType } = request;
  return { scheduledShipDate, from, to, packagingUnit, packages, ...(insuranceType ? { insuranceType } : {}) };
}

/**
 * A fingerprint of the exact ship request (sha-256 of its JSON). Preview hands it to the page and
 * "create" must send it back: a create whose request differs from what was priced and confirmed
 * (edited boxes, a stale page, or no preview at all) is refused.
 */
export function shipRequestHash(request) {
  return createHash("sha256").update(JSON.stringify(request)).digest("hex");
}

/**
 * Whether a "create" matches what the owner confirmed: { expectLive, requestHash } from the page
 * against the switch as it is now and the request built now. null when it matches, else the reason.
 */
export function createMismatch({ expectLive, requestHash, liveLabels, hash }) {
  if (typeof expectLive !== "boolean" || !requestHash) return "Click Generate Label to check the price first.";
  if (expectLive !== Boolean(liveLabels)) {
    return liveLabels
      ? "Live eShipper labels was switched ON after you checked: this would now be a REAL, billed label. Click Generate Label again to review it."
      : "Live eShipper labels was switched OFF after you checked. Click Generate Label again to review it.";
  }
  if (requestHash !== hash) return "The boxes or pickup changed since the price check. Click Generate Label again to review them.";
  return null;
}

/** The quote for one service id out of eShipper's quotes, as { totalCharge, currency, serviceName, carrierName, transitDays } or null. */
export function quoteForService(quotes, serviceId) {
  const q = (Array.isArray(quotes) ? quotes : []).find((x) => String(x?.serviceId) === String(serviceId));
  if (!q) return null;
  const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : null);
  return {
    totalCharge: n(q.totalCharge),
    totalChargedAmount: n(q.totalChargedAmount),
    currency: q.currency ? String(q.currency).slice(0, 5) : "CAD",
    serviceName: String(q.serviceName || "").slice(0, 100),
    carrierName: String(q.carrierName || "").slice(0, 60),
    transitDays: q.transitDays ?? null,
  };
}

// ── eShipper's answers ───────────────────────────────────────────────────────────────────────
const str = (v, max = 200) => (v === null || v === undefined ? "" : String(v).slice(0, max));
const amount = (v) => (Number.isFinite(Number(v)) ? Math.round(Number(v) * 100) / 100 : null);

/**
 * eShipper's ShippingReply → the shipment record kept on the order (labels are not kept: they're
 * fetched when the owner clicks View label). `labels`: the label files in the answer, [{ type, data }].
 */
export function parseShipReply(data, { by = "admin", now = new Date(), request = null } = {}) {
  const d = data && typeof data === "object" ? data : {};
  const packages = (Array.isArray(d.packages) ? d.packages : []).map((p) => str(p?.trackingNumber, 60)).filter(Boolean);
  const labels = (Array.isArray(d.labelData?.label) ? d.labelData.label : []).filter((l) => l && typeof l.data === "string" && l.data);
  const shipment = {
    status: "created",
    testMode: false,
    eshipperOrderId: str(d.order?.orderId, 40),
    eshipperTrackingId: str(d.order?.trackingId, 60),
    trackingNumber: str(d.trackingNumber, 60) || packages[0] || "",
    trackingUrl: /^https:\/\//i.test(str(d.trackingUrl, 500)) ? str(d.trackingUrl, 500) : /^https:\/\//i.test(str(d.brandedTrackingUrl, 500)) ? str(d.brandedTrackingUrl, 500) : "",
    carrierName: str(d.carrier?.carrierName, 60),
    serviceName: str(d.carrier?.serviceName, 100) || str(d.quote?.serviceName, 100),
    packages,
    pickupConfirmation: str(d.pickup?.confirmationNumber, 60),
    charged: {
      totalCharge: amount(d.quote?.totalCharge),
      totalChargedAmount: amount(d.quote?.totalChargedAmount),
      currency: str(d.quote?.currency, 5) || "CAD",
    },
    labelTypes: labels.map((l) => str(l.type, 10).toUpperCase()),
    message: str(d.message, 300),
    createdAt: now.toISOString(),
    createdBy: str(by, 120),
    ...(request ? { boxes: request.packages.packages.map((p) => ({ lengthIn: p.length, widthIn: p.width, heightIn: p.height, weightLb: p.weight })), pickupRequested: pickupSummary(request.pickup) } : {}),
  };
  return { shipment, labels };
}

const pickupSummary = (p) => (p ? { date: p.pickupDate, readyTime: hhmm(p.pickupTime), closeTime: hhmm(p.closingTime), location: p.location || "", instructions: p.instructions || "" } : null);
const hhmm = (t) => (t ? `${String(t.hour).padStart(2, "0")}:${String(t.minute).padStart(2, "0")}` : "");

/** Test mode: the record a real label would leave, clearly marked, with no label and fake tracking. */
export function newTestShipment({ request, serviceName = "", quote = null, by = "admin", now = new Date() }) {
  const stamp = now.toISOString().replace(/\D/g, "").slice(0, 14);
  const count = request.packages.packages.length;
  return {
    status: "created",
    testMode: true,
    eshipperOrderId: `TEST-${stamp}`,
    eshipperTrackingId: "",
    trackingNumber: `TEST-${stamp}`,
    trackingUrl: "",
    carrierName: quote?.carrierName || "",
    serviceName: serviceName || quote?.serviceName || "",
    packages: Array.from({ length: count }, (_, i) => `TEST-${stamp}-${i + 1}`),
    pickupConfirmation: `TEST-PICKUP-${stamp}`,
    charged: { totalCharge: quote?.totalCharge ?? null, totalChargedAmount: quote?.totalChargedAmount ?? null, currency: quote?.currency || "CAD" },
    labelTypes: [],
    message: "Test mode: no shipment was created at eShipper and nothing was charged.",
    createdAt: now.toISOString(),
    createdBy: str(by, 120),
    boxes: request.packages.packages.map((p) => ({ lengthIn: p.length, widthIn: p.width, heightIn: p.height, weightLb: p.weight })),
    pickupRequested: pickupSummary(request.pickup),
  };
}

/** The order's current (not cancelled) shipment, or null. `list` is newest last. */
export function activeShipment(list) {
  const all = Array.isArray(list) ? list : [];
  for (let i = all.length - 1; i >= 0; i--) if (all[i] && all[i].status !== "cancelled") return all[i];
  return null;
}

/** null when a new label may be made, else the reason (one label per order until it's cancelled). */
export function cannotCreate(list) {
  const a = activeShipment(list);
  if (!a) return null;
  if (a.status === "unknown") {
    return "The last Generate Label got no clear answer from eShipper, so a shipment may exist. Check your eShipper account, then clear that attempt on this order before making a new label.";
  }
  return a.testMode
    ? "This order already has a test shipment. Cancel it first to make another."
    : `This order already has a shipping label (eShipper order ${a.eshipperOrderId || "—"}). Cancel it first to make a new one.`;
}

/** The list with the active shipment marked cancelled (kept for the history). */
export function markCancelled(list, { by = "admin", now = new Date(), message = "" } = {}) {
  const all = Array.isArray(list) ? [...list] : [];
  for (let i = all.length - 1; i >= 0; i--) {
    if (all[i] && all[i].status !== "cancelled") {
      all[i] = { ...all[i], status: "cancelled", cancelledAt: now.toISOString(), cancelledBy: str(by, 120), ...(message ? { cancelMessage: str(message, 300) } : {}) };
      break;
    }
  }
  return all;
}

/**
 * eShipper's error answer in plain words: its message plus each field error
 * ("to.zip: must not be blank"), or the HTTP status when it says nothing.
 */
export function eshipperErrorMessage(status, data) {
  const d = data && typeof data === "object" ? data : {};
  const parts = [];
  if (d.message) parts.push(str(d.message, 300));
  if (Array.isArray(d.fieldErrors)) {
    for (const f of d.fieldErrors.slice(0, 8)) {
      const where = [f?.objectName, f?.field].filter(Boolean).join(".");
      parts.push(`${where ? `${where}: ` : ""}${str(f?.message, 200)}`);
    }
  }
  if (d.thirdPartyMessage) parts.push(`Carrier: ${str(d.thirdPartyMessage, 300)}`);
  if (Array.isArray(d.errors)) for (const e of d.errors.slice(0, 5)) parts.push(typeof e === "string" ? str(e) : str(e?.message || JSON.stringify(e)));
  const text = parts.filter(Boolean).join("; ");
  return `eShipper said no (HTTP ${status})${text ? `: ${text}` : "."}`;
}

// ── Label files ──────────────────────────────────────────────────────────────────────────────
const PDF_MAGIC = "%PDF";
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47]);

/** What a file is, by its first bytes: "PDF", "PNG", "ZPL" or "" (unknown). */
export function sniffLabel(bytes) {
  if (!bytes || bytes.length < 4) return "";
  if (bytes.subarray(0, 4).toString("latin1") === PDF_MAGIC) return "PDF";
  if (bytes.subarray(0, 4).equals(PNG_MAGIC)) return "PNG";
  if (/^\s*\^XA/.test(bytes.subarray(0, 20).toString("latin1"))) return "ZPL";
  return "";
}

export const LABEL_TYPES = {
  PDF: { contentType: "application/pdf", ext: "pdf", inline: true },
  PNG: { contentType: "image/png", ext: "png", inline: true },
  ZPL: { contentType: "text/plain; charset=utf-8", ext: "zpl", inline: false },
  "": { contentType: "application/octet-stream", ext: "bin", inline: false },
};

const looksBase64 = (s) => s.length >= 8 && /^[A-Za-z0-9+/=\r\n]+$/.test(s);

/**
 * eShipper's label answer → { type: "PDF" | "PNG" | "ZPL" | "", bytes } or null when there is no label.
 * The spec only says "a string": it may come as the raw file, as base64 text, as a JSON string of
 * base64, or as { labelData: { label: [{ type, data }] } }. `part` picks one of several labels.
 */
export function labelFromAnswer(raw, part = 0) {
  const buf = Buffer.isBuffer(raw) ? raw : Buffer.from(String(raw ?? ""), "utf8");
  if (!buf.length) return null;
  const direct = sniffLabel(buf);
  if (direct) return { type: direct, bytes: buf };
  let text = buf.toString("utf8").trim();
  let declared = "";
  if (text.startsWith("{") || text.startsWith("[") || text.startsWith("\"")) {
    let parsed;
    try { parsed = JSON.parse(text); } catch { parsed = undefined; }
    if (typeof parsed === "string") text = parsed.trim();
    else if (parsed && typeof parsed === "object") {
      const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed.labelData?.label) ? parsed.labelData.label : Array.isArray(parsed.label) ? parsed.label : parsed.data ? [parsed] : [];
      const pick = list[Math.max(0, Math.min(list.length - 1, part))];
      if (!pick || typeof pick.data !== "string") return null;
      text = pick.data.trim();
      declared = str(pick.type, 10).toUpperCase();
    }
  }
  if (/^\s*\^XA/.test(text)) return { type: "ZPL", bytes: Buffer.from(text, "utf8") };
  if (!looksBase64(text)) return null;
  const bytes = Buffer.from(text.replace(/\s+/g, ""), "base64");
  if (!bytes.length) return null;
  const type = sniffLabel(bytes) || (["PDF", "PNG", "ZPL"].includes(declared) ? declared : "");
  return { type, bytes };
}

// ── HTTP calls (fetch handed in, so tests can stand in for eShipper) ─────────────────────────
export class EshipperCallError extends Error {
  constructor(message, status = 0) {
    super(message);
    this.status = status;
  }
}

async function call(fetchImpl, { method, path, token, body, timeoutMs, binary = false }) {
  let res;
  try {
    res = await fetchImpl(`${ESHIPPER_BASE_URL}${path}`, {
      method,
      headers: { ...(body !== undefined ? { "Content-Type": "application/json" } : {}), Accept: binary ? "*/*" : "application/json", Authorization: `Bearer ${token}` },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    });
  } catch (e) {
    const timedOut = e?.name === "TimeoutError" || e?.name === "AbortError";
    throw new EshipperCallError(timedOut ? "eShipper did not answer in time." : `eShipper could not be reached (${e?.message || "network error"}).`, timedOut ? -1 : 0);
  }
  if (binary) {
    const bytes = Buffer.from(await res.arrayBuffer());
    let data = null;
    if (res.status < 200 || res.status > 299) {
      try { data = JSON.parse(bytes.toString("utf8")); } catch { /* not JSON */ }
    }
    return { status: res.status, bytes, data };
  }
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { /* not JSON */ }
  return { status: res.status, data };
}

/**
 * PUT /api/v2/ship: creates the shipment (REAL and billed) and books the pickup in it.
 * 200/201 → parsed; 208 (eShipper already has this shipment) → parsed, with alreadyExisted: true.
 * Anything else throws EshipperCallError with eShipper's reasons (status 401: sign in again).
 * Some failures are not a clear "no": a time-out, a dropped connection, a 5xx from eShipper or its
 * gateway, or a success without a shipment number. eShipper may have made the shipment anyway, so
 * those throw with unknownOutcome: true and a message that says to check eShipper first.
 */
export async function createShipmentCall(fetchImpl, token, request, { timeoutMs = 60_000 } = {}) {
  const unknown = (what, status) => {
    const err = new EshipperCallError(`${what} The shipment may still have been created: check your eShipper account before trying again.`, status);
    err.unknownOutcome = true;
    return err;
  };
  let r;
  try {
    r = await call(fetchImpl, { method: "PUT", path: "/api/v2/ship?sort=PRICE", token, body: request, timeoutMs });
  } catch (e) {
    if (e.status === -1) throw unknown("eShipper did not answer in time.", -1);
    // A network error can come after the request was already sent: treated as "may exist".
    throw unknown(e.message || "eShipper could not be reached.", 0);
  }
  if (r.status === 200 || r.status === 201 || r.status === 208) {
    if (!r.data || typeof r.data !== "object" || !r.data.order?.orderId) throw unknown("eShipper answered, but without a shipment number.", r.status);
    return { data: r.data, alreadyExisted: r.status === 208 };
  }
  if (r.status >= 500) throw unknown(`${eshipperErrorMessage(r.status, r.data)}`, r.status);
  throw new EshipperCallError(eshipperErrorMessage(r.status, r.data), r.status);
}

/**
 * The record kept when "create" ended without a clear answer (see createShipmentCall): it blocks a
 * second label until the owner has checked eShipper and clears it (no eShipper call is made then).
 */
export function newUnknownShipment({ request, serviceName = "", reason = "", by = "admin", now = new Date() }) {
  return {
    status: "unknown",
    testMode: false,
    eshipperOrderId: "",
    eshipperTrackingId: "",
    trackingNumber: "",
    trackingUrl: "",
    carrierName: "",
    serviceName: str(serviceName, 100),
    packages: [],
    pickupConfirmation: "",
    charged: { totalCharge: null, totalChargedAmount: null, currency: "CAD" },
    labelTypes: [],
    message: str(reason, 300),
    createdAt: now.toISOString(),
    createdBy: str(by, 120),
    boxes: request.packages.packages.map((p) => ({ lengthIn: p.length, widthIn: p.width, heightIn: p.height, weightLb: p.weight })),
    pickupRequested: pickupSummary(request.pickup),
  };
}

/** DELETE /api/v2/ship/cancel for one eShipper order id. Returns eShipper's message. */
export async function cancelShipmentCall(fetchImpl, token, eshipperOrderId, { timeoutMs = 30_000 } = {}) {
  const r = await call(fetchImpl, { method: "DELETE", path: "/api/v2/ship/cancel", token, body: { order: { orderId: String(eshipperOrderId) } }, timeoutMs });
  if (r.status < 200 || r.status > 299) throw new EshipperCallError(eshipperErrorMessage(r.status, r.data), r.status);
  const first = Array.isArray(r.data?.order) ? r.data.order[0] : r.data?.order;
  return { message: str(first?.message || r.data?.message, 300) };
}

/** GET /api/v2/ship/{orderId}/label → labelFromAnswer(...), or throws (404: no label). */
export async function labelCall(fetchImpl, token, eshipperOrderId, part = 0, { timeoutMs = 30_000 } = {}) {
  if (!/^\d{1,20}$/.test(String(eshipperOrderId))) throw new EshipperCallError("That isn't an eShipper order number.", 400);
  const r = await call(fetchImpl, { method: "GET", path: `/api/v2/ship/${eshipperOrderId}/label`, token, timeoutMs, binary: true });
  if (r.status < 200 || r.status > 299) throw new EshipperCallError(r.status === 404 ? "eShipper has no label for this shipment." : eshipperErrorMessage(r.status, r.data), r.status);
  const label = labelFromAnswer(r.bytes, part);
  if (!label) throw new EshipperCallError("eShipper's answer had no label in it.", 502);
  return label;
}

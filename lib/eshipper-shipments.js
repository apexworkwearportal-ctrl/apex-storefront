// eShipper shipping labels and pickups, booked from the admin order page ("Generate Label").
// The pure rules (no database; the network only through a fetch function handed in), so they can
// be tested with plain node (tests/eshipper-shipments.test.mjs):
//
//   isEshipperOrder / serviceIdOf   orders whose customer paid an eShipper rate, and that service
//   labelEligibility                which orders get the card: every order the shop ships itself
//                                   outside the local cities (whatever shipping the customer chose)
//   labelHostOf                     a split mixed cart: which part holds the cart's ONE label
//   paidShippingOf                  what the customer paid for shipping (shown for reference)
//   serviceChoices / defaultServiceId  eShipper's services for the edited boxes, cheapest first
//   signLabelQuote / checkServiceChoice / priceMoved  the service picked must come from a fresh
//                                   price check of the same request; a live label re-checks the price
//   boxRowsFromPackages             the boxes worked out at checkout, as editable rows (inches, lb)
//   cleanBoxes / cleanPickup        checks on what the owner typed (the server never trusts the page)
//   defaultPickup                   next business day (Toronto), ready 12:00, closing 17:00, "Shipping"
//   cleanResidential                the card's "Delivery address: Residential / Business" switch (default residential)
//   buildShipRequest                the PUT /api/v2/ship body (Imperial units, pickup inside it)
//   quoteRequestFromShip            the same parcels as a POST /api/v2/quote body (price check only)
//   parseShipReply                  eShipper's answer → the shipment record kept on the order
//   shipRequestHash / createMismatch / liveSwitchMismatch  "create" must match the request and mode the owner confirmed
//   newTestShipment                 test mode: the same record, marked as a test, nothing booked
//   newUnknownShipment              "create" got no clear answer: blocks a new label until checked
//   activeShipment / cannotCreate   one live label per order (a cancelled one allows a new one)
//   labelFromAnswer                 eShipper's label answer → PDF / PNG / ZPL bytes
//   createShipmentCall / cancelShipmentCall / labelCall   the HTTP calls (fetch handed in)
//   quotedFromReply / billedFromReply / applyBillingCheck / adjustmentOf / billingCheckDue
//                                   what eShipper charged when the label was made, what it billed later
//                                   (adjustments: reweigh, residential, address correction ...), the
//                                   difference, and when to look again (shipmentDetailsCall: a GET only)
//
// What the calls do at eShipper: PUT /api/v2/ship creates a REAL shipment that eShipper charges for
// and books the pickup in the same request; DELETE /api/v2/ship/cancel cancels one. Only
// lib/eshipper.js calls these, and only when "Live eShipper labels" is on (Admin → Settings).
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { orderKind } from "./order-splitter.js";
import { atLeast, isLocalDelivery, normalizePhone, serviceDisplayName } from "./shipping-zones.js";
import { isBusinessDay, nextBusinessDay, torontoParts } from "./turnaround.js";

export const ESHIPPER_BASE_URL = "https://ww2.eshipper.com";

// ── Which orders ─────────────────────────────────────────────────────────────────────────────
/** True when the customer chose an eShipper live rate at checkout. */
export function isEshipperOrder(order) {
  if (!order || order.isPickup || order.fulfillmentMethod === "pickup") return false;
  return order.shippingClassType === "eshipper" || /^eshipper-/.test(String(order.shippingClassId || ""));
}

/**
 * The apparel part of a split SinaLite + apparel cart: how the customer's apparel shipping was
 * priced at checkout (order.shippingApparel.source, lib/shipping-rules.js): "eshipper" (a live
 * eShipper rate, or "fallback_flat", a flat amount outside the local area) gives "eshipper";
 * "local_flat" (local delivery area) gives "huuneh". null for anything else and for older orders.
 */
export function apparelPaidTypeOf(order) {
  if (!order?.isSplitOrder || orderKind(order) !== "apparel") return null;
  const source = order.shippingApparel?.source;
  if (source === "eshipper" || source === "fallback_flat") return "eshipper";
  if (source === "local_flat") return "huuneh";
  return null;
}

/** The apparel part of a split SinaLite + apparel cart priced by a live eShipper rate: its shippingApparel; else null. */
function apparelEshipperServiceOf(order) {
  if (!order?.isSplitOrder || orderKind(order) !== "apparel") return null;
  return order.shippingApparel?.source === "eshipper" ? order.shippingApparel : null;
}

export const isPickupOrder = (order) => Boolean(order?.isPickup || order?.fulfillmentMethod === "pickup");

/** A print-supplier (SinaLite) order the owner marked "produced in-house" (Print Orders page). */
export const isInHouseSupplierOrder = (order) => Boolean(order?.isInHouse || order?.isProducedInHouse || order?.productionType === "in_house");

/**
 * True when the shop packs and ships this order itself: apparel and in-house print always; a
 * print-supplier order only when it was marked produced in-house (otherwise the supplier ships it).
 * Pickups never ship.
 */
export function shipsFromStore(order) {
  if (!order || isPickupOrder(order)) return false;
  const kind = orderKind(order);
  return kind === "apparel" || kind === "custom_print" || isInHouseSupplierOrder(order);
}

/**
 * Whether the order gets the eShipper card, and why: { eligible, reason, note }.
 *   - pickups: no;
 *   - shipped by the print supplier: no, even when the customer paid an eShipper rate (the
 *     supplier ships it; a label made before still shows on the card, so it can be cancelled);
 *   - the customer paid an eShipper rate: yes (as before), even to a local city;
 *   - the apparel part of a SinaLite + apparel cart: as its apparel shipping was priced
 *     (apparelPaidTypeOf: eShipper yes, local flat no);
 *   - shipped by the shop to an address in the local cities (localCities from Admin → Settings):
 *     no, it goes with the shop's own courier;
 *   - anything else the shop ships itself: yes, whatever shipping the customer chose.
 */
export function labelEligibility(order, localCities, override = "") {
  if (!order) return { eligible: false, reason: "missing", note: "" };
  if (isPickupOrder(order)) return { eligible: false, reason: "pickup", note: "" };
  // The owner's "Change shipping type" wins over the automatic rule.
  if (override === "eshipper") return { eligible: true, reason: "override", note: "" };
  if (override === "huuneh" || override === "manual") return { eligible: false, reason: "override", note: "" };
  if (!shipsFromStore(order)) return { eligible: false, reason: "supplier", note: "Normally shipped by the print supplier, so no eShipper label is made here." };
  if (isEshipperOrder(order)) return { eligible: true, reason: "eshipper_paid", note: "" };
  const apparelPaid = apparelPaidTypeOf(order);
  if (apparelPaid === "eshipper") return { eligible: true, reason: "apparel_eshipper", note: "" };
  if (apparelPaid === "huuneh") return { eligible: false, reason: "apparel_local", note: "Local delivery — ships with your courier." };
  if (isLocalDelivery(shipToOf(order), localCities)) return { eligible: false, reason: "local", note: "Local delivery — ships with your courier." };
  return { eligible: true, reason: "outside_local", note: "" };
}

// ── Which shipping section an order shows ──────────────────────────────────────────────────────
/** The ways an order can be shipped, for "Change shipping type". */
export const SHIPPING_TYPES = ["eshipper", "huuneh", "manual"];
export const SHIPPING_TYPE_LABELS = { eshipper: "eShipper", huuneh: "Huuneh (local courier)", manual: "Manual tracking & link" };
/** Huuneh's API isn't connected yet: a Huuneh order is booked by hand and its tracking typed in. */
export const HUUNEH_API = false;

/**
 * Which shipping section the order shows: { type: "none"|"eshipper"|"huuneh"|"manual", reason, auto }.
 *   - pickups: none;
 *   - the owner's choice (Change shipping type): that one;
 *   - print the supplier (SinaLite) ships: manual (its tracking comes from the supplier);
 *   - the customer paid an eShipper rate: eShipper;
 *   - the apparel part of a SinaLite + apparel cart: as its apparel shipping was priced at checkout
 *     (apparelPaidTypeOf: local flat → Huuneh, eShipper / flat fallback → eShipper);
 *   - the shop ships it (apparel, in-house print, print marked In-House) to the local area: Huuneh;
 *   - anything else the shop ships: eShipper.
 */
export function shippingTypeFor(order, localCities, override = "") {
  if (!order) return { type: "none", reason: "missing", auto: true };
  if (isPickupOrder(order)) return { type: "none", reason: "pickup", auto: true };
  if (SHIPPING_TYPES.includes(override)) return { type: override, reason: "override", auto: false };
  if (!shipsFromStore(order)) return { type: "manual", reason: "supplier", auto: true };
  if (isEshipperOrder(order)) return { type: "eshipper", reason: "eshipper_paid", auto: true };
  const apparelPaid = apparelPaidTypeOf(order);
  if (apparelPaid) return { type: apparelPaid, reason: apparelPaid === "eshipper" ? "apparel_eshipper" : "apparel_local", auto: true };
  if (isLocalDelivery(shipToOf(order), localCities)) return { type: "huuneh", reason: "local", auto: true };
  return { type: "eshipper", reason: "outside_local", auto: true };
}

const firstNumber = (...values) => values
  .map((v) => (v === null || v === undefined || v === "" ? NaN : Number(v)))
  .find((v) => Number.isFinite(v));

/** How many parts the order's mixed cart was split into (1 for a normal order). */
const partCount = (order) => Math.max(1, Number(order?.splitParts?.length) || 0, (Array.isArray(order?.splitSiblingIds) ? order.splitSiblingIds.length : 0) + 1);

/**
 * What the customer paid for shipping, for reference on the card: { serviceId, name, amount }.
 * sharing: the split parts this label covers (labelHostOf; just the order when left out).
 *   - a normal order: what it was charged (originalShippingCharged when the shipping was edited);
 *   - a split mixed cart whose label covers every part: the whole cart's shipping;
 *   - a label covering only some parts (the print supplier ships the rest): only those parts'
 *     shares, since the supplier part's share pays for the supplier's own delivery.
 */
export function paidShippingOf(order, sharing = null) {
  const partPaid = (o) => firstNumber(o?.originalShippingCharged, o?.totals?.shipping);
  let pick;
  if (!order?.isSplitOrder) {
    pick = partPaid(order);
  } else {
    const parts = Array.isArray(sharing) && sharing.length ? sharing.filter(Boolean) : [order];
    const shares = parts.map(partPaid);
    const sum = shares.some((v) => Number.isFinite(v)) ? shares.reduce((a, v) => a + (Number.isFinite(v) ? v : 0), 0) : NaN;
    pick = parts.length >= partCount(order) ? firstNumber(order.parentTotals?.shipping, sum) : sum;
  }
  return {
    serviceId: serviceIdOf(order),
    // A SinaLite + apparel cart's apparel part went by its own eShipper service (shippingApparel).
    name: String((apparelEshipperServiceOf(order)?.serviceName) || order?.shippingMethod || order?.shippingAddress?.ShipMethod || "").slice(0, 100),
    amount: Number.isFinite(pick) ? Math.round(pick * 100) / 100 : null,
  };
}

/**
 * A mixed cart is split into parts (lib/order-splitter.js) and only the first part keeps the
 * shipping class; the others say shippingPaidOn: <that part's id>. For such a part this gives the
 * id of the part that carries the paid shipping (also read when looking for the cart's label, see
 * labelHostOf: it is one of the part's siblings). null for anything else.
 */
export function shippingPartIdOf(order) {
  if (!order?.isSplitOrder || isEshipperOrder(order)) return null;
  if (order.isPickup || order.fulfillmentMethod === "pickup") return null;
  const id = String(order.shippingPaidOn || "");
  return id && id !== String(order.id) && id.length <= 200 && !id.includes("/") ? id : null;
}

/**
 * A split mixed cart gets ONE label for everything the shop ships itself. Given the order page's
 * part and its sibling parts (loaded, shipments included), this says which part holds that label
 * and which parts it covers: { host, sharing } (sharing includes the host).
 *   1. A label that already exists wins, wherever it is: the page's own first, else any part's
 *      (it may have been made under older rules, or before a "produced in-house" flag changed).
 *      So a cart never gets a second label while one is active, and View / Cancel find it.
 *   2. Otherwise the first part the shop ships (in split order: print supplier, in-house print,
 *      apparel) holds it and covers every part the shop ships.
 * A part the print supplier ships, a normal order and a pickup keep their own: { host: page }.
 */
export function labelHostOf(page, siblings = []) {
  if (!page) return { host: null, sharing: [] };
  if (!page.isSplitOrder || !shipsFromStore(page)) return { host: page, sharing: [page] };
  const splitOrder = (Array.isArray(page.splitParts) ? page.splitParts : []).map((p) => String(p?.id || ""));
  const rank = (o) => {
    const i = splitOrder.indexOf(String(o.id));
    return i === -1 ? splitOrder.length : i;
  };
  const parts = [page];
  for (const s of Array.isArray(siblings) ? siblings : []) {
    if (s && s.id && !parts.some((p) => String(p.id) === String(s.id))) parts.push(s);
  }
  parts.sort((a, b) => rank(a) - rank(b));
  const withLabel = activeShipment(page.eshipperShipments) ? page : parts.find((p) => activeShipment(p.eshipperShipments));
  const shop = parts.filter((p) => shipsFromStore(p));
  const host = withLabel || shop[0] || page;
  return { host, sharing: shipsFromStore(host) ? shop : [host] };
}

/**
 * The eShipper service id the customer chose ("eshipper-<id>" at checkout), or null. A split
 * SinaLite + apparel cart: the apparel's eShipper service (shippingApparel.classId), only on the
 * APPAREL part (it was quoted for the apparel boxes alone; another part holding the label keeps its
 * own default).
 */
export function serviceIdOf(order) {
  const m = /^eshipper-(\d{1,18})$/.exec(String(order?.shippingClassId || ""));
  if (m) return m[1];
  const apparel = apparelEshipperServiceOf(order);
  if (apparel) {
    const a = /^eshipper-(\d{1,18})$/.exec(String(apparel.classId || ""));
    if (a) return a[1];
  }
  return null;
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

/** What the driver is told by default (owner decision, 2026-12-18): the store is Unit 15, inside Canada Copier. */
export const DEFAULT_PICKUP_INSTRUCTIONS = "Unit 15, Inside Canada Copier";

/** Pickup form defaults: the next business day (Toronto), ready 12:00, closing 17:00, at the front door. */
export function defaultPickup(now = new Date()) {
  return { date: nextBusinessDay(torontoToday(now)), readyTime: "10:00", closeTime: "16:00", location: "FrontDoor", instructions: DEFAULT_PICKUP_INSTRUCTIONS };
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

/**
 * A pickup time ("HH:MM" from cleanPickup) as eShipper reads it: the string "HH:MM".
 * eShipper's spec draws java.time.LocalTime as an object ({ hour, minute, second, nano }), but that
 * is only how its spec generator describes the type: the server reads a time string (its one
 * hand-documented time field, PickupRequest.palletDeliveryOpenTime, is "HH:mm", e.g. "09:00").
 * The object form made every live "create" fail with an HTTP 400 and no reason.
 */
export function localTime(hhmm) {
  const [h, m] = String(hhmm).split(":").map((x) => parseInt(x, 10));
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

// ── The request ──────────────────────────────────────────────────────────────────────────────
// eShipper's spec lists insuranceType as required but only describes "eShipper" or "Carrier", with
// the insured value per box in packages[].insuranceAmount. "No insurance" (the default) sends
// insuranceType "Carrier" with no insuranceAmount (the carrier's standard liability only, no
// premium): exactly what every label sent before the insurance choice existed.
export const INSURANCE_TYPE = "Carrier";
export const INSURANCE_CHOICES = ["none", "eShipper", "Carrier"];
export const MAX_INSURED_VALUE = 25000;

/**
 * The card's insurance choice, checked: { insurance: { type, value } } or { error }.
 *   type: "none" (default) | "eShipper" | "Carrier"; value: the total declared value in CAD (0 for none).
 */
export function cleanInsurance(input) {
  const raw = input && typeof input === "object" ? input : {};
  const type = INSURANCE_CHOICES.includes(raw.type) ? raw.type : "none";
  if (type === "none") return { insurance: { type: "none", value: 0 } };
  const value = Math.round(Number(raw.value) * 100) / 100;
  if (!Number.isFinite(value) || value <= 0) return { error: "Enter the value to insure (in CAD), or choose No insurance." };
  if (value > MAX_INSURED_VALUE) return { error: `The insured value can be at most $${MAX_INSURED_VALUE.toLocaleString("en-CA")}.` };
  return { insurance: { type, value } };
}

/** The declared value split over the boxes (cents added to the first ones), for packages[].insuranceAmount. */
export function insuredAmounts(value, count) {
  const cents = Math.round(Number(value) * 100);
  if (!(cents > 0) || !(count > 0)) return [];
  const base = Math.floor(cents / count);
  return Array.from({ length: count }, (_, i) => (base + (i < cents - base * count ? 1 : 0)) / 100);
}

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
 * The card's "Delivery address: Residential / Business" switch → true (residential) or false
 * (business). Residential unless the page clearly says business (owner decision, 2026-12-18: every
 * label starts as residential; the company name on the order no longer decides it).
 */
export function cleanResidential(value) {
  return !(value === false || value === "false" || value === "business");
}

/** "Residential" / "Business" for a shipment record or request (null / unknown → ""). */
export const deliveryTypeText = (residential) => (residential === true ? "Residential" : residential === false ? "Business" : "");

/**
 * The PUT /api/v2/ship body.
 *   from: { name, address1, address2, city, province, country, postalCode, phone, email } (STORE_ADDRESS)
 *   to: shipToOf(order); boxes: cleanBoxes(...).boxes; pickup: cleanPickup(...).pickup
 *   serviceId: the service picked on the card (checkServiceChoice); reference: the order code (printed on the label)
 *   storeEmail: used when the customer has no email.
 *   residential: the delivery address type from the card's switch (cleanResidential; residential
 *   when left out). The price check (quoteRequestFromShip) sends the same "to", so both match.
 * Units are Imperial (inches, lb); eShipper wants whole pounds, so each weight is rounded up.
 */
export function buildShipRequest({ from, to, boxes, pickup, serviceId, reference, storeEmail, residential = true, insurance = null }) {
  const fromPhone = normalizePhone(from.phone);
  const insured = insurance && insurance.type !== "none" && Number(insurance.value) > 0 ? insurance : null;
  const insuredEach = insured ? insuredAmounts(insured.value, boxes.length) : [];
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
      // From the card's Residential / Business switch (residential by default), never guessed
      // from the company name.
      residential: cleanResidential(residential),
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
        ...(insured ? { insuranceAmount: insuredEach[i] } : {}),
      })),
    },
    serviceId: sid,
    ...(reference ? { reference1: String(reference).slice(0, 30) } : {}),
    insuranceType: insured ? insured.type : INSURANCE_TYPE,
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
  if (!requestHash) return "Click Generate Label to check the price first.";
  const live = liveSwitchMismatch(expectLive, liveLabels);
  if (live) return live;
  if (requestHash !== hash) return "The boxes or pickup changed since the price check. Click Generate Label again to review them.";
  return null;
}

/**
 * The "Live eShipper labels" switch must be as it was when the owner checked (expectLive, sent by
 * the page). null when it is, else the reason in plain words.
 */
export function liveSwitchMismatch(expectLive, liveLabels) {
  if (typeof expectLive !== "boolean") return "Click Generate Label to check the price first.";
  if (expectLive === Boolean(liveLabels)) return null;
  return liveLabels
    ? "Live eShipper labels was switched ON after you checked: this would now be a REAL, billed label. Click Generate Label again to review it."
    : "Live eShipper labels was switched OFF after you checked. Click Generate Label again to review it.";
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

// ── Choosing the service ─────────────────────────────────────────────────────────────────────
const cents = (v) => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Math.round(Number(v) * 100) / 100);

/**
 * eShipper's quotes → the services the owner can pick, cheapest first:
 * [{ serviceId, carrierName, serviceName, name, transitDays, charge, chargedWithTax, currency }].
 * charge is eShipper's price to the shop (no markup). Quotes without a usable id or price are left out.
 */
export function serviceChoices(quotes) {
  const seen = new Set();
  const list = [];
  for (const q of Array.isArray(quotes) ? quotes : []) {
    const serviceId = String(q?.serviceId ?? "");
    const charge = cents(q?.totalCharge);
    if (!/^\d{1,18}$/.test(serviceId) || charge === null || charge < 0 || seen.has(serviceId)) continue;
    seen.add(serviceId);
    const days = parseInt(q?.transitDays, 10);
    list.push({
      serviceId,
      carrierName: String(q?.carrierName || "").slice(0, 60),
      serviceName: String(q?.serviceName || "").slice(0, 100),
      name: serviceDisplayName(q?.carrierName, q?.serviceName).slice(0, 120),
      transitDays: Number.isFinite(days) && days > 0 ? days : null,
      charge,
      chargedWithTax: cents(q?.totalChargedAmount),
      currency: q?.currency ? String(q.currency).slice(0, 5).toUpperCase() : "CAD",
    });
  }
  return list.sort((a, b) => a.charge - b.charge || (a.transitDays ?? 99) - (b.transitDays ?? 99));
}

/** The service to pre-select: the one the customer paid for when it's still offered, else the cheapest. */
export function defaultServiceId(choices, paidServiceId) {
  const list = Array.isArray(choices) ? choices : [];
  if (paidServiceId && list.some((c) => c.serviceId === String(paidServiceId))) return String(paidServiceId);
  return list[0]?.serviceId || "";
}

// A price check stays good for 15 minutes.
export const LABEL_QUOTE_TTL_MS = 15 * 60 * 1000;
// A live label is refused when eShipper's price moved more than this since the owner checked it.
export const PRICE_TOLERANCE = 0.01;

const hmac = (body, secret) => createHmac("sha256", secret).update(body).digest("base64url");

/**
 * A signed note of one priced service for one exact ship request (its shipRequestHash), handed to
 * the page with the price check and sent back with "create": { hash, serviceId, name, carrierName,
 * serviceName, charge, currency } (charge null when eShipper couldn't price it). null without a secret.
 */
export function signLabelQuote(payload, secret, now = Date.now()) {
  if (!secret) return null;
  const body = Buffer.from(JSON.stringify({ ...payload, exp: now + LABEL_QUOTE_TTL_MS }), "utf8").toString("base64url");
  return `${body}.${hmac(body, secret)}`;
}

/** The note's payload when its signature is right and it hasn't run out, else null. */
export function verifyLabelQuote(token, secret, now = Date.now()) {
  if (!secret || typeof token !== "string" || token.length > 4000) return null;
  const [body, sig, extra] = token.split(".");
  if (!body || !sig || extra !== undefined) return null;
  const want = Buffer.from(hmac(body, secret));
  const got = Buffer.from(sig);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  let p;
  try { p = JSON.parse(Buffer.from(body, "base64url").toString("utf8")); } catch { return null; }
  if (!p || typeof p !== "object" || !(Number(p.exp) > now)) return null;
  return p;
}

/**
 * "Create" must use a service from a fresh price check of the very same request (boxes, pickup,
 * address, residential / business and service). residential: the switch as sent with "create"; the
 * signed note must say the same (and the request hash covers it too). Left out: not compared here.
 * Returns { choice } (the signed payload) or { error } in plain words.
 */
export function checkServiceChoice({ token, serviceId, hash, secret, residential, now = Date.now() }) {
  if (!token) return { error: "Check live prices first, then pick a service." };
  const p = verifyLabelQuote(token, secret, now);
  if (!p) return { error: "The price check has run out (15 minutes) or isn't valid. Check live prices again." };
  if (String(p.serviceId) !== String(serviceId)) return { error: "That service doesn't match the price check. Check live prices again." };
  if (residential !== undefined && (typeof p.residential !== "boolean" || p.residential !== cleanResidential(residential))) {
    return { error: "Residential / Business changed since the price check. Check live prices again." };
  }
  if (p.hash !== hash) return { error: "The boxes or pickup changed since the price check. Check live prices again." };
  return { choice: p };
}

/** True when eShipper's price now differs from the confirmed one by more than 1% (or one of them is unknown). */
export function priceMoved(confirmed, fresh, tolerance = PRICE_TOLERANCE) {
  const a = cents(confirmed);
  const b = cents(fresh);
  if (a === null || b === null) return true;
  return Math.abs(b - a) > Math.max(0.01, a * tolerance) + 1e-9;
}

// ── eShipper's answers ───────────────────────────────────────────────────────────────────────
const str = (v, max = 200) => (v === null || v === undefined ? "" : String(v).slice(0, max));
const amount = (v) => (Number.isFinite(Number(v)) ? Math.round(Number(v) * 100) / 100 : null);

/**
 * eShipper's ShippingReply → the shipment record kept on the order (labels are not kept: they're
 * fetched when the owner clicks View label). `labels`: the label files in the answer, [{ type, data }].
 */
/**
 * eShipper's ShippingReply, unwrapped: the spec's shape is { order: { orderId }, ... }, but a reply
 * can come as a one-item array or inside { data: ... }. Returns the reply object or null.
 */
export function shipReplyOf(data) {
  let d = data;
  for (let i = 0; i < 3 && d; i++) {
    if (Array.isArray(d)) { d = d[0]; continue; }
    if (typeof d !== "object") return null;
    if (orderIdOfReply(d, false)) return d;
    if (d.data && typeof d.data === "object") { d = d.data; continue; }
    if (d.shipment && typeof d.shipment === "object") { d = d.shipment; continue; }
    return d;
  }
  return d && typeof d === "object" && !Array.isArray(d) ? d : null;
}

/** The eShipper order number in a reply ("" when there is none): order.orderId, else orderId / id at the top. */
export function orderIdOfReply(d, unwrap = true) {
  const r = unwrap ? shipReplyOf(d) : d;
  if (!r || typeof r !== "object") return "";
  // The first field that holds a number (eShipper's live reply has it in order.id; its spec says order.orderId).
  for (const v of [r.order?.orderId, r.order?.id, r.orderId, r.shippingOrderId, r.shipmentId]) {
    const id = String(v ?? "").trim();
    if (/^\d{1,20}$/.test(id)) return id;
  }
  return "";
}

/** A reply's shape in a few words (its top-level keys, never values), for an error message. */
export function replyShape(data) {
  if (data === null || data === undefined || data === "") return "an empty reply";
  if (Array.isArray(data)) return `a list of ${data.length}`;
  if (typeof data !== "object") return "a reply that isn't JSON";
  const keys = Object.keys(data).slice(0, 20);
  return keys.length ? `a reply with: ${keys.join(", ")}` : "an empty reply";
}

export function parseShipReply(data, { by = "admin", now = new Date(), request = null, orderId = "" } = {}) {
  const d = shipReplyOf(data) || {};
  const packages = (Array.isArray(d.packages) ? d.packages : []).map((p) => str(p?.trackingNumber, 60)).filter(Boolean);
  const labels = (Array.isArray(d.labelData?.label) ? d.labelData.label : []).filter((l) => l && typeof l.data === "string" && l.data);
  const shipment = {
    status: "created",
    testMode: false,
    eshipperOrderId: orderIdOfReply(d, false) || (/^\d{1,20}$/.test(String(orderId)) ? String(orderId) : ""),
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
    // The full price breakdown at creation: what any later adjustment is compared against.
    quoted: quotedFromReply(d),
    labelTypes: labels.map((l) => str(l.type, 10).toUpperCase()),
    message: str(d.message, 300),
    createdAt: now.toISOString(),
    createdBy: str(by, 120),
    ...(request ? { insurance: insuranceOfRequest(request), residential: request.to?.residential !== false, boxes: request.packages.packages.map((p) => ({ lengthIn: p.length, widthIn: p.width, heightIn: p.height, weightLb: p.weight })), pickupRequested: pickupSummary(request.pickup) } : {}),
  };
  return { shipment, labels };
}

// ── What eShipper billed later (adjustments) ─────────────────────────────────────────────────
// eShipper's public API (OpenAPI "REST APIs 2.0.0", https://ww2.eshipper.com/v2/api-docs) has no
// billing webhook and no invoice list. The one documented place is the shipment itself:
// GET /api/v2/ship/{orderId} returns the same ShippingReply as "create", with
//   quote:   { baseCharge, fuelSurcharge, surcharges[{ name, amount }], taxes[{ name, amount }], totalCharge, totalChargedAmount, currency }
//   billing: { invoices: [{ invoiceNumber, total, charges: [{ charge, amount (a string), adjustmentReasons (a string) }] }] }
// Not yet seen with a real shipment (none has been made through the site): when billing fills in,
// whether `total` includes tax, and whether a charge amount is a total or a change are unconfirmed.
// So everything here is kept as eShipper sent it, and the comparison says what it compared.

const TAX_NAME = /\b(tax|taxes|hst|gst|pst|qst|tvq|tps|tvh)\b/i;
const sumAmounts = (list) => Math.round(list.reduce((n, x) => n + (Number(x) || 0), 0) * 100) / 100;
const nameAmountList = (list, max = 20) => (Array.isArray(list) ? list : []).slice(0, max)
  .map((x) => ({ name: str(x?.name ?? x?.charge, 80), amount: amount(x?.amount) }))
  .filter((x) => x.name || x.amount !== null);

/** The price breakdown in a ShippingReply's quote (at creation, or as eShipper shows it now). */
export function quotedFromReply(data) {
  const q = data?.quote && typeof data.quote === "object" ? data.quote : {};
  return {
    baseCharge: amount(q.baseCharge),
    fuelSurcharge: amount(q.fuelSurcharge),
    surcharges: nameAmountList(q.surcharges),
    taxes: nameAmountList(q.taxes),
    totalCharge: amount(q.totalCharge),
    totalChargedAmount: amount(q.totalChargedAmount),
    currency: str(q.currency, 5) || "CAD",
  };
}

/**
 * The billing part of GET /api/v2/ship/{orderId} →
 *   { invoices: [{ invoiceNumber, total, charges: [{ name, amount, reason }], taxTotal, chargesBeforeTax, adjustmentOnly }],
 *     billedTotal, billedBeforeTax, taxIncluded, adjustments: [{ name, amount, reason, invoiceNumber }],
 *     nowQuoted: quotedFromReply (eShipper's quote as it reads now) }
 * Kept exactly as eShipper sent it (the comparison is adjustmentOf's job):
 * billedTotal: the invoices' totals added up (a charge list without a total adds its charges); null
 * when nothing is invoiced yet. taxIncluded: a charge line is named like a tax (HST, GST ...);
 * billedBeforeTax leaves those lines out. Per invoice: taxTotal (its tax lines), chargesBeforeTax
 * (its other lines added up, null without lines), adjustmentOnly (every line has a reason).
 * adjustments: the charge lines eShipper gave a reason for.
 */
export function billedFromReply(data) {
  const d = data && typeof data === "object" ? data : {};
  const raw = Array.isArray(d.billing?.invoices) ? d.billing.invoices.slice(0, 20) : [];
  const invoices = raw.map((inv) => {
    const charges = (Array.isArray(inv?.charges) ? inv.charges : []).slice(0, 40).map((c) => ({
      name: str(c?.charge ?? c?.name, 80),
      amount: amount(typeof c?.amount === "string" ? c.amount.replace(/[$,\s]/g, "") : c?.amount),
      reason: str(c?.adjustmentReasons ?? c?.adjustmentReason, 200).trim(),
    }));
    const total = amount(typeof inv?.total === "string" ? inv.total.replace(/[$,\s]/g, "") : inv?.total);
    const priced = charges.filter((c) => c.amount !== null);
    const taxes = priced.filter((c) => TAX_NAME.test(c.name));
    const others = priced.filter((c) => !TAX_NAME.test(c.name));
    return {
      invoiceNumber: str(inv?.invoiceNumber, 40),
      total,
      charges,
      taxTotal: sumAmounts(taxes.map((c) => c.amount)),
      chargesBeforeTax: others.length ? sumAmounts(others.map((c) => c.amount)) : null,
      adjustmentOnly: others.length > 0 && others.every((c) => c.reason),
    };
  }).filter((inv) => inv.total !== null || inv.charges.length);
  const invTotal = (inv) => (inv.total !== null ? inv.total : sumAmounts(inv.charges.map((c) => c.amount)));
  const billedTotal = invoices.length ? sumAmounts(invoices.map(invTotal)) : null;
  const taxSum = sumAmounts(invoices.map((inv) => inv.taxTotal));
  const taxIncluded = invoices.some((inv) => inv.charges.some((c) => TAX_NAME.test(c.name) && c.amount !== null));
  const billedBeforeTax = billedTotal === null ? null : Math.round((billedTotal - taxSum) * 100) / 100;
  const adjustments = invoices.flatMap((inv) => inv.charges.filter((c) => c.reason).map((c) => ({ ...c, invoiceNumber: inv.invoiceNumber })));
  return { invoices, billedTotal, billedBeforeTax, taxIncluded, adjustments, nowQuoted: d.quote ? quotedFromReply(d) : null };
}

const near = (a, b) => a !== null && b !== null && Math.abs(a - b) < 0.015;
const r2 = (n) => Math.round(n * 100) / 100;

/**
 * One invoice's amount before tax: { amount, basis, review }. Never guessed from which charge the
 * total is closer to:
 *   - tax lines on the invoice: the total without them;
 *   - lines that add up to the total: no tax on it, the total as it is;
 *   - lines that add up to less than the total (by at most 20%): tax not listed as a line, the lines;
 *   - no lines: the total when it equals the with-tax charge exactly (the tax at creation taken
 *     off), else the total as it is, marked for review (it can't be told whether it includes tax).
 */
function invoiceBeforeTax(inv, { preTax, withTax }) {
  const total = inv.total !== null ? inv.total : sumAmounts(inv.charges.map((c) => c.amount));
  if (inv.taxTotal > 0) return { amount: r2(total - inv.taxTotal), basis: "tax lines left out" };
  const lines = inv.chargesBeforeTax;
  if (lines !== null) {
    if (near(lines, total)) return { amount: total, basis: "no tax on the invoice" };
    if (lines < total && total - lines <= lines * 0.2) return { amount: lines, basis: "total includes tax not listed as a line" };
    return { amount: total, basis: "invoice lines don't add up to its total", review: "eShipper's invoice lines don't add up to its total." };
  }
  if (withTax !== null && preTax !== null && withTax !== preTax && near(total, withTax)) return { amount: preTax, basis: "total equals the with-tax charge" };
  if (near(total, preTax)) return { amount: total, basis: "total equals the charge before tax" };
  return { amount: total, basis: "invoice total only", review: "The invoice shows only a total, so it can't be told whether it includes tax.", ifTaxIncluded: withTax !== null && preTax !== null ? r2(total - (withTax - preTax)) : null };
}

/**
 * What a shipment was charged at creation against what eShipper billed, both BEFORE tax (null when
 * nothing is invoiced yet):
 *   { original, billed, difference, basis, needsReview, reviewReasons, differenceIfTaxIncluded,
 *     cancelled, currency, hasAdjustment }
 * - An invoice whose every line has an adjustment reason, next to a full invoice (or well under the
 *   charge at creation on its own), is a change: it is added on top of the charge at creation, not
 *   taken as the whole price.
 * - More than one full invoice (eShipper may have restated the price), a billed amount under half or
 *   over twice the charge at creation, or an invoice that can't be read for tax: needsReview. The
 *   amounts still show, but the profit keeps the charge at creation (latestShipmentCost).
 * - A cancelled label: nothing should be billed, so anything billed is the difference.
 */
export function adjustmentOf(shipment) {
  const b = shipment?.billing;
  const c = shipment?.charged || {};
  if (!b || b.billedTotal === null || b.billedTotal === undefined) return null;
  const currency = c.currency || "CAD";
  const preTax = amount(c.totalCharge);
  const withTax = amount(c.totalChargedAmount);
  const cancelled = shipment.status === "cancelled";
  const reasons = [];
  // Records saved before the per-invoice fields existed: the invoices are read again.
  const invoices = Array.isArray(b.invoices) && b.invoices.every((inv) => "chargesBeforeTax" in inv) ? b.invoices
    : billedFromReply({ billing: { invoices: (b.invoices || []).map((inv) => ({ ...inv, charges: (inv.charges || []).map((x) => ({ charge: x.name, amount: x.amount, adjustmentReasons: x.reason })) })) } }).invoices;
  const read = invoices.map((inv) => ({ inv, ...invoiceBeforeTax(inv, { preTax, withTax }) }));
  for (const x of read) if (x.review && !reasons.includes(x.review)) reasons.push(x.review);
  let billed = null;
  let basis = "";
  let ifTaxIncluded = null;
  if (cancelled) {
    billed = r2(read.reduce((n, x) => n + x.amount, 0));
    basis = "cancelled label: anything billed is extra";
  } else {
    const hasFull = read.some((x) => !x.inv.adjustmentOnly);
    const isChange = (x) => x.inv.adjustmentOnly && (hasFull || (preTax !== null && x.amount < preTax * 0.5));
    const full = read.filter((x) => !isChange(x));
    const changes = read.filter(isChange);
    const changeSum = r2(changes.reduce((n, x) => n + x.amount, 0));
    if (!full.length) {
      billed = preTax === null ? null : r2(preTax + changeSum);
      basis = "charge at creation + adjustment invoice";
    } else {
      billed = r2(full.reduce((n, x) => n + x.amount, 0) + changeSum);
      basis = [...new Set(full.map((x) => x.basis))].join("; ") + (changes.length ? " + adjustment invoice" : "");
      if (full.length > 1) reasons.push("eShipper has more than one full invoice for this label (it may have restated the price): check which one applies.");
      if (full.length === 1 && changes.length === 0 && full[0].ifTaxIncluded !== undefined) ifTaxIncluded = full[0].ifTaxIncluded;
    }
    if (billed !== null && preTax !== null && preTax > 0 && (billed < preTax * 0.5 || billed > preTax * 2)) {
      reasons.push("The billed amount is far from the charge at creation (under half or over twice).");
    }
  }
  const original = cancelled ? 0 : preTax;
  if (original === null) reasons.push("The charge at creation isn't known.");
  const difference = original === null || billed === null ? null : r2(billed - original);
  return {
    original,
    billed,
    difference,
    basis,
    needsReview: reasons.length > 0,
    reviewReasons: reasons,
    differenceIfTaxIncluded: ifTaxIncluded !== null && original !== null ? r2(ifTaxIncluded - original) : null,
    cancelled,
    currency,
    hasAdjustment: (difference !== null && Math.abs(difference) >= 0.01) || Boolean(b.adjustments?.length),
  };
}

/**
 * The shipment cost to count in the profit (before tax): the latest billed amount when eShipper has
 * invoiced it and the invoice reads clearly (adjustmentOf: not needsReview), else what was charged
 * when the label was made. A cancelled label counts only what eShipper billed for it anyway.
 * null when nothing is known (or nothing to count).
 */
export function latestShipmentCost(shipment) {
  const adj = adjustmentOf(shipment);
  if (adj && !adj.needsReview && adj.billed !== null) {
    if (adj.cancelled) return adj.billed > 0 ? { cost: adj.billed, billed: true } : null;
    return { cost: adj.billed, billed: true };
  }
  if (shipment?.status === "cancelled") return null;
  const charged = amount(shipment?.charged?.totalCharge);
  return charged === null ? null : { cost: charged, billed: false, ...(adj?.needsReview ? { needsReview: true } : {}) };
}

// When to look for adjustments: this many days after the label was made, then never again
// (invoices and carrier audits usually land within a few weeks). A cancelled label is looked at on
// two of those days (a carrier can still bill a label that was scanned, or charge a fee).
export const BILLING_CHECK_DAYS = [3, 7, 14, 30, 60];
export const CANCELLED_CHECK_DAYS = [7, 30];
// The "Check for adjustments" button: at most once every 5 minutes per shipment (failed tries count).
export const BILLING_CHECK_MIN_GAP_MS = 5 * 60 * 1000;
// The daily job gives up on a label after this many failed look-ups in a row (a successful look-up,
// e.g. from the button, starts it again).
export const MAX_BILLING_FAILURES = 5;
const DAY_MS = 24 * 60 * 60 * 1000;

const hasEshipperId = (s) => /^\d{1,20}$/.test(String(s?.eshipperOrderId || ""));
/** True for a real (not test), not-cancelled label with an eShipper order number: one that can be billed. */
export const billableShipment = (s) => Boolean(s && !s.testMode && s.status === "created" && hasEshipperId(s));
/** Real labels whose billing is watched: billable ones, and cancelled real ones (billed anyway?). */
export const billingWatched = (s) => Boolean(s && !s.testMode && (s.status === "created" || s.status === "cancelled") && hasEshipperId(s));

/** The last time this shipment was looked up, successful or not (ms, 0 when never). */
export const lastBillingAttempt = (s) => Math.max(Date.parse(s?.billing?.checkedAt || "") || 0, Date.parse(s?.billing?.lastAttemptAt || "") || 0);

/**
 * Whether the daily job should look this shipment up now: a scheduled day (BILLING_CHECK_DAYS after
 * it was made; CANCELLED_CHECK_DAYS for a cancelled label) has passed since it was last checked.
 * Stops after the last one, or after MAX_BILLING_FAILURES failed tries in a row.
 */
export function billingCheckDue(shipment, now = new Date()) {
  if (!billingWatched(shipment)) return false;
  if ((shipment.billing?.failures || 0) >= MAX_BILLING_FAILURES) return false;
  const made = Date.parse(shipment.createdAt || "");
  if (!Number.isFinite(made)) return false;
  const last = Date.parse(shipment.billing?.checkedAt || "") || 0;
  const t = now.getTime();
  let due = null;
  for (const d of shipment.status === "cancelled" ? CANCELLED_CHECK_DAYS : BILLING_CHECK_DAYS) if (made + d * DAY_MS <= t) due = made + d * DAY_MS;
  return due !== null && last < due;
}

/** null when the button may check now, else the reason (rate limit per shipment, failed tries too). */
export function manualCheckRefusal(shipment, now = new Date()) {
  if (!shipment) return "This order has no eShipper label to check.";
  if (shipment.testMode) return "This is a test label: nothing was billed, so there is nothing to check.";
  if (!billableShipment(shipment)) return "This label has no eShipper order number to look up.";
  const last = lastBillingAttempt(shipment);
  if (last && now.getTime() - last < BILLING_CHECK_MIN_GAP_MS) return "Checked a moment ago. Try again in a few minutes.";
  return null;
}

/** The shipment record after a look-up that failed (eShipper error or time-out): the try is counted. */
export function noteBillingFailure(shipment, message, { now = new Date() } = {}) {
  const prev = shipment?.billing || {};
  return { ...shipment, billing: { ...prev, lastAttemptAt: now.toISOString(), lastError: str(message, 200), failures: (prev.failures || 0) + 1 } };
}

const BILLED_FIELDS = ["invoices", "billedTotal", "billedBeforeTax", "taxIncluded", "adjustments"];

/**
 * The shipment record after a look-up. reply: eShipper's ShippingReply (GET /api/v2/ship/{id}), or
 * { notFound: true } when eShipper doesn't know the shipment. Keeps a short history of every change
 * of the billed amount (billingHistory, newest last, at most 20). When eShipper's answer has no
 * invoices but an earlier look-up had some, the earlier billed amounts are kept (invoicesMissingAt
 * says when they went missing) rather than falling back to "not invoiced".
 */
export function applyBillingCheck(shipment, reply, { now = new Date(), by = "cron" } = {}) {
  const at = now.toISOString();
  const prev = shipment.billing || {};
  const common = { checkedAt: at, lastAttemptAt: at, checkedBy: str(by, 120), checks: (prev.checks || 0) + 1, failures: 0 };
  if (reply?.notFound) {
    const { lastError: _e, ...rest } = prev;
    return { ...shipment, billing: { ...rest, ...common, notFound: true } };
  }
  const b = billedFromReply(reply);
  const keepEarlier = b.billedTotal === null && prev.billedTotal !== null && prev.billedTotal !== undefined;
  const billed = keepEarlier ? Object.fromEntries(BILLED_FIELDS.map((k) => [k, prev[k]])) : Object.fromEntries(BILLED_FIELDS.map((k) => [k, b[k]]));
  const billing = {
    ...common,
    ...billed,
    nowQuoted: b.nowQuoted,
    firstBilledAt: prev.firstBilledAt || (billed.billedTotal !== null ? at : null),
    ...(keepEarlier ? { invoicesMissingAt: prev.invoicesMissingAt || at } : {}),
  };
  const next = { ...shipment, billing };
  const adj = adjustmentOf(next);
  billing.difference = adj ? adj.difference : null;
  billing.hasAdjustment = Boolean(adj?.hasAdjustment);
  billing.needsReview = Boolean(adj?.needsReview);
  const history = Array.isArray(shipment.billingHistory) ? shipment.billingHistory : [];
  const last = history[history.length - 1];
  if (!keepEarlier && b.billedTotal !== null && (!last || last.billedTotal !== b.billedTotal)) {
    next.billingHistory = [...history, { at, billedTotal: b.billedTotal, billedBeforeTax: adj?.billed ?? b.billedBeforeTax, difference: billing.difference }].slice(-20);
  }
  return next;
}

/**
 * A shipment as the admin page sees it. showCosts (Admin → Settings → "Show cost & profit breakdown
 * on orders"): with it on, the record plus billingCompare (adjustmentOf, worked out fresh). Off:
 * every shop cost is left out (charged, the price breakdown, billed amounts and history); only
 * whether eShipper invoiced it, whether there was an adjustment and eShipper's reasons stay.
 */
export function shipmentForPage(s, { showCosts = true } = {}) {
  if (!s || typeof s !== "object") return s;
  if (showCosts) return { ...s, billingCompare: adjustmentOf(s) };
  const { charged: _c, quoted: _q, billing, billingHistory: _h, ...rest } = s;
  return {
    ...rest,
    costsHidden: true,
    ...(billing ? { billing: {
      checkedAt: billing.checkedAt || null,
      notFound: Boolean(billing.notFound),
      invoiced: billing.billedTotal !== null && billing.billedTotal !== undefined,
      hasAdjustment: Boolean(billing.hasAdjustment),
      needsReview: Boolean(billing.needsReview),
      reasons: (billing.adjustments || []).map((a) => [a.name, a.reason].filter(Boolean).join(": ")).filter(Boolean).slice(0, 10),
    } } : {}),
  };
}

const pickupSummary = (p) => (p ? { date: p.pickupDate, readyTime: hhmm(p.pickupTime), closeTime: hhmm(p.closingTime), location: p.location || "", instructions: p.instructions || "" } : null);
// A pickup time from a request: "HH:MM" (now) or { hour, minute } (requests made before 2026-12-22).
const hhmm = (t) => (!t ? "" : typeof t === "string" ? t.slice(0, 5) : `${String(t.hour).padStart(2, "0")}:${String(t.minute).padStart(2, "0")}`);
/** The insurance a request carries: { type, value } ("none" when no box has an insured amount). */
export function insuranceOfRequest(request) {
  const boxes = request?.packages?.packages || [];
  const total = boxes.reduce((n, p) => n + (Number(p?.insuranceAmount) || 0), 0);
  if (!(total > 0)) return { type: "none", value: 0 };
  return { type: request.insuranceType === "eShipper" ? "eShipper" : "Carrier", value: Math.round(total * 100) / 100 };
}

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
    insurance: insuranceOfRequest(request),
    residential: request.to?.residential !== false,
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
export function eshipperErrorMessage(status, data, raw = "") {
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
  // eShipper's ErrorResponse also has code / type, and a Spring default body has error / path.
  if (!parts.length) {
    if (d.code) parts.push(`code ${str(d.code, 80)}`);
    if (d.type) parts.push(str(d.type, 120));
    if (d.error && typeof d.error === "string") parts.push(str(d.error, 200));
    if (d.detail && typeof d.detail === "string") parts.push(str(d.detail, 300));
    if (d.title && typeof d.title === "string" && !parts.length) parts.push(str(d.title, 200));
  }
  // Nothing readable: the start of the raw reply, so the reason is never hidden.
  const rawText = String(raw || "").replace(/\s+/g, " ").trim();
  if (!parts.length && rawText && rawText !== "\"\"" && rawText !== "null") parts.push(`eShipper's reply: ${rawText.slice(0, 300)}`);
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
    return { status: res.status, bytes, data, raw: res.status < 200 || res.status > 299 ? bytes.toString("utf8").slice(0, 600) : "" };
  }
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { /* not JSON */ }
  return { status: res.status, data, raw: res.status < 200 || res.status > 299 ? String(text || "").slice(0, 600) : "" };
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
    if (!orderIdOfReply(r.data)) {
      const err = unknown(`eShipper answered (HTTP ${r.status}), but without a shipment number (${replyShape(r.data)}).`, r.status);
      err.reply = r.data;
      throw err;
    }
    return { data: r.data, alreadyExisted: r.status === 208 };
  }
  if (r.status >= 500) throw unknown(`${eshipperErrorMessage(r.status, r.data, r.raw)}`, r.status);
  throw new EshipperCallError(eshipperErrorMessage(r.status, r.data, r.raw), r.status);
}

/**
 * The record kept when "create" ended without a clear answer (see createShipmentCall): it blocks a
 * second label until the owner has checked eShipper and clears it (no eShipper call is made then).
 */
export function newUnknownShipment({ request, serviceName = "", reason = "", by = "admin", now = new Date(), reply = null }) {
  const d = shipReplyOf(reply) || {};
  const tracking = str(d.trackingNumber, 60) || (Array.isArray(d.packages) ? str(d.packages[0]?.trackingNumber, 60) : "");
  return {
    status: "unknown",
    testMode: false,
    eshipperOrderId: "",
    eshipperTrackingId: str(d.order?.trackingId, 60),
    trackingNumber: tracking,
    trackingUrl: /^https:\/\//i.test(str(d.trackingUrl, 500)) ? str(d.trackingUrl, 500) : "",
    carrierName: str(d.carrier?.carrierName, 60),
    serviceName: str(serviceName, 100),
    packages: [],
    pickupConfirmation: "",
    charged: { totalCharge: null, totalChargedAmount: null, currency: "CAD" },
    labelTypes: [],
    message: str(reason, 300),
    createdAt: now.toISOString(),
    createdBy: str(by, 120),
    insurance: insuranceOfRequest(request),
    residential: request.to?.residential !== false,
    boxes: request.packages.packages.map((p) => ({ lengthIn: p.length, widthIn: p.width, heightIn: p.height, weightLb: p.weight })),
    pickupRequested: pickupSummary(request.pickup),
  };
}

/** DELETE /api/v2/ship/cancel for one eShipper order id. Returns eShipper's message. */
export async function cancelShipmentCall(fetchImpl, token, eshipperOrderId, { timeoutMs = 30_000 } = {}) {
  const r = await call(fetchImpl, { method: "DELETE", path: "/api/v2/ship/cancel", token, body: { order: { orderId: String(eshipperOrderId) } }, timeoutMs });
  if (r.status < 200 || r.status > 299) throw new EshipperCallError(eshipperErrorMessage(r.status, r.data, r.raw), r.status);
  const first = Array.isArray(r.data?.order) ? r.data.order[0] : r.data?.order;
  return { message: str(first?.message || r.data?.message, 300) };
}

/** GET /api/v2/ship/{orderId}/label → labelFromAnswer(...), or throws (404: no label). */
export async function labelCall(fetchImpl, token, eshipperOrderId, part = 0, { timeoutMs = 30_000 } = {}) {
  if (!/^\d{1,20}$/.test(String(eshipperOrderId))) throw new EshipperCallError("That isn't an eShipper order number.", 400);
  const r = await call(fetchImpl, { method: "GET", path: `/api/v2/ship/${eshipperOrderId}/label`, token, timeoutMs, binary: true });
  if (r.status < 200 || r.status > 299) throw new EshipperCallError(r.status === 404 ? "eShipper has no label for this shipment." : eshipperErrorMessage(r.status, r.data, r.raw), r.status);
  const label = labelFromAnswer(r.bytes, part);
  if (!label) throw new EshipperCallError("eShipper's answer had no label in it.", 502);
  return label;
}

// eShipper answers HTTP 400 (not 404, as its spec says) for an order number it doesn't know.
const NOT_FOUND_CODES = new Set(["ERR_SHIPPING_ORDER_NOT_FOUND", "ERR_SHIPMENT_NOT_FOUND", "ERR_UNTRACKABLE_SHIPMENT"]);

/**
 * GET /api/v2/ship/{orderId}: the shipment as eShipper has it now (READ ONLY: nothing is created,
 * changed or charged). Returns eShipper's ShippingReply, or { notFound: true } when eShipper doesn't
 * know that order number (404, or 400 with a "not found" code). Anything else throws.
 */
export async function shipmentDetailsCall(fetchImpl, token, eshipperOrderId, { timeoutMs = 20_000 } = {}) {
  if (!/^\d{1,20}$/.test(String(eshipperOrderId))) throw new EshipperCallError("That isn't an eShipper order number.", 400);
  const r = await call(fetchImpl, { method: "GET", path: `/api/v2/ship/${eshipperOrderId}`, token, timeoutMs });
  if (r.status === 404 || (r.status === 400 && NOT_FOUND_CODES.has(String(r.data?.code || "")))) return { notFound: true };
  if (r.status < 200 || r.status > 299) throw new EshipperCallError(eshipperErrorMessage(r.status, r.data, r.raw), r.status);
  if (!r.data || typeof r.data !== "object") throw new EshipperCallError("eShipper's answer was empty.", 502);
  return r.data;
}

// ── Delivery tracking ─────────────────────────────────────────────────────────────────────────
// eShipper has no webhook we can subscribe to for tracking: GET /api/v2/track/{orderId} (read
// only) is asked by a daily job (app/api/cron/eshipper-tracking), when the order page is opened
// and on "Check delivery now". Its reply: { status: { labelGenerated, pickup, inTransit,
// exception, undelivered, delivered, returned, cancelled, ... } (booleans), trackingDetails:
// [{ dateTime, description, location, ... }], trackingUrl }.

/** GET /api/v2/track/{eshipperOrderId}: the tracking reply, or { notFound: true }. Read only. */
export async function trackCall(fetchImpl, token, eshipperOrderId, { timeoutMs = 15_000 } = {}) {
  if (!/^\d{1,20}$/.test(String(eshipperOrderId))) throw new EshipperCallError("That isn't an eShipper order number.", 400);
  const r = await call(fetchImpl, { method: "GET", path: `/api/v2/track/${eshipperOrderId}`, token, timeoutMs });
  if (r.status === 404 || (r.status === 400 && NOT_FOUND_CODES.has(String(r.data?.code || "")))) return { notFound: true };
  if (r.status < 200 || r.status > 299) throw new EshipperCallError(eshipperErrorMessage(r.status, r.data, r.raw), r.status);
  const d = Array.isArray(r.data) ? r.data[0] : r.data;
  if (!d || typeof d !== "object") throw new EshipperCallError("eShipper's tracking answer was empty.", 502);
  return d;
}

// The order of the stages, latest first: the first one eShipper marks true is the shipment's stage.
const TRACK_STAGES = [
  // Returned first: a parcel back at the shop may also be flagged delivered (to the sender).
  ["returned", "Returned to sender"],
  ["delivered", "Delivered"],
  ["cancelled", "Cancelled"],
  ["undelivered", "Not delivered"],
  ["exception", "Delivery problem"],
  ["inTransit", "In transit"],
  ["pickup", "Picked up"],
  ["predispatched", "Waiting for pickup"],
  ["labelGenerated", "Label made"],
];

// eShipper's event times have no zone; they are UTC (a label made at 7:53 pm Toronto shows 00:53 next day).
const isoOrNull = (v) => {
  const raw = String(v ?? "").trim();
  const zoneless = /^(\d{4}-\d\d-\d\d)[T ](\d\d:\d\d(:\d\d(\.\d+)?)?)$/.exec(raw);
  const t = Date.parse(zoneless ? `${zoneless[1]}T${zoneless[2]}Z` : raw);
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
};

/**
 * eShipper's tracking reply in our words: { stage, stageLabel, delivered, deliveredAt, lastEvent:
 * { at, text }, trackingUrl }. deliveredAt: the newest event's time when delivered (else null).
 * No addresses or signatures are kept (only what the admin page shows).
 */
export function parseTrackingReply(reply) {
  const d = reply && typeof reply === "object" ? reply : {};
  const st = d.status && typeof d.status === "object" ? d.status : {};
  const hit = TRACK_STAGES.find(([k]) => st[k] === true);
  const events = (Array.isArray(d.trackingDetails) ? d.trackingDetails : [])
    .map((e) => ({ at: isoOrNull(e?.dateTime), text: str(e?.description || e?.eShipperOrderStatus || e?.eshipperOrderStatus, 160) }))
    .filter((e) => e.at || e.text)
    .sort((a, b) => String(b.at || "").localeCompare(String(a.at || "")));
  const last = events[0] || null;
  // Some carriers only say "Delivered" in the newest event's text (it must start with it: "Expected
  // to be delivered" or "Delivery attempted" don't count).
  const deliveredByText = (!hit || !["returned", "cancelled", "delivered"].includes(hit[0])) && last && /^\s*delivered\b/i.test(last.text);
  const stage = deliveredByText ? "delivered" : hit ? hit[0] : "";
  const delivered = stage === "delivered";
  const url = str(d.trackingUrl, 500);
  return {
    stage,
    stageLabel: stage ? TRACK_STAGES.find(([k]) => k === stage)[1] : "",
    delivered,
    deliveredAt: delivered ? last?.at || null : null,
    lastEvent: last,
    trackingUrl: /^https:\/\//i.test(url) ? url : "",
  };
}

export const TRACKING_CHECK_HOURS = 2;
export const TRACKING_MAX_DAYS = 30;
export const MAX_TRACKING_FAILURES = 5;
const FINAL_STAGES = new Set(["delivered", "returned", "cancelled"]);

/** A real, current eShipper label whose delivery is still worth asking about. */
export function trackableShipment(s, now = new Date()) {
  if (!s || s.testMode || s.status !== "created" || !/^\d{1,20}$/.test(String(s.eshipperOrderId || ""))) return false;
  const t = s.tracking || {};
  if (FINAL_STAGES.has(t.stage) || t.notFoundCount >= 3 || (t.failures || 0) >= MAX_TRACKING_FAILURES) return false;
  const made = Date.parse(s.createdAt || "");
  return !(Number.isFinite(made) && now.getTime() - made > TRACKING_MAX_DAYS * 864e5);
}

/** Due for a tracking check: trackable and not asked in the last `hours` hours (a label just made counts from its creation). */
export function trackingCheckDue(s, now = new Date(), hours = TRACKING_CHECK_HOURS) {
  if (!trackableShipment(s, now)) return false;
  const last = Date.parse(s.tracking?.lastAttemptAt || s.createdAt || "");
  return !Number.isFinite(last) || now.getTime() - last >= hours * 3600e3;
}

/** The shipment with a tracking check's answer (reply from trackCall) saved on it. */
export function applyTrackingCheck(shipment, reply, { now = new Date(), by = "cron" } = {}) {
  const at = now.toISOString();
  const prev = shipment.tracking || {};
  const common = { checkedAt: at, lastAttemptAt: at, checkedBy: str(by, 120), checks: (prev.checks || 0) + 1, failures: 0 };
  if (reply?.notFound) {
    const { lastError: _e, ...rest } = prev;
    return { ...shipment, tracking: { ...rest, ...common, notFoundCount: (prev.notFoundCount || 0) + 1 } };
  }
  const t = parseTrackingReply(reply);
  const tracking = {
    ...common,
    stage: t.stage || prev.stage || "",
    stageLabel: t.stageLabel || prev.stageLabel || "",
    delivered: t.delivered,
    deliveredAt: t.delivered ? t.deliveredAt || prev.deliveredAt || at : null,
    lastEvent: t.lastEvent || prev.lastEvent || null,
    notFoundCount: 0,
  };
  const next = { ...shipment, tracking };
  if (t.trackingUrl && !shipment.trackingUrl) next.trackingUrl = t.trackingUrl;
  return next;
}

/** A failed tracking check (eShipper unreachable or an error), counted so it stops after 5. */
export function noteTrackingFailure(shipment, message, { now = new Date() } = {}) {
  const prev = shipment.tracking || {};
  return { ...shipment, tracking: { ...prev, lastAttemptAt: now.toISOString(), failures: (prev.failures || 0) + 1, lastError: str(message, 200) } };
}

/** Why "Check delivery now" can't run for this shipment right now ("" when it can). */
export function manualTrackingRefusal(s, now = new Date()) {
  if (!s || s.testMode) return "Test labels have no tracking.";
  if (s.status !== "created" || !/^\d{1,20}$/.test(String(s.eshipperOrderId || ""))) return "This shipment has no eShipper order number to track.";
  const last = Date.parse(s.tracking?.lastAttemptAt || "");
  if (Number.isFinite(last) && now.getTime() - last < 60_000) return "Checked a moment ago. Try again in a minute.";
  return "";
}

// ── Order status after a label ───────────────────────────────────────────────────────────────
// An order never moves back: Shipped doesn't replace Delivered, Completed or Cancelled, and
// Delivered doesn't replace Completed or Cancelled.
export const KEEP_STATUS = {
  shipped: new Set(["shipped", "delivered", "completed", "cancelled", "canceled", "refunded"]),
  delivered: new Set(["delivered", "completed", "cancelled", "canceled", "refunded"]),
};

/** The status an order would move to, or "" when it stays as it is. */
export function nextOrderStatus(current, status) {
  const keep = KEEP_STATUS[status];
  if (!keep) return "";
  return keep.has(String(current || "").toLowerCase()) ? "" : status;
}

// Storage for eShipper shipments made from the admin order page (server only; rules in
// lib/eshipper-shipments.js).
//
// Production: an admin-only collection, orderShipments/<orderId> { orderId, shipments, pending }
// (shipments: a list, newest last; a cancelled shipment stays in it, marked "cancelled").
// Kept OFF the order document because customers can read their own orders (firestore.rules), and a
// shipment record holds eShipper's price to the shop. Older records were kept on the order
// (orders/<id>.eshipperShipments): they are still read when the order has no orderShipments
// record, and removed from the order the next time its shipments are saved.
// A real label also fills the order's usual tracking fields (trackingNumber, shippingTrackingNumber,
// trackingUrl, carrier) so the "Shipped" email can use them. The order's status is changed only by
// setOrdersStatus (Shipped when a real label is made, Delivered when eShipper's tracking says so),
// and nothing here emails the customer.
// On this computer (next dev or the local preview) the live database is never changed: everything
// goes to .data/eshipper-shipments-local.json, { [orderId]: { shipments, tracking, labels, order } }, and
// is laid over the live order when it is read here. (A LIVE label made here is still a real
// eShipper shipment: only the record stays on this computer.)
// Label files are not kept in Firestore (a document holds 1 MB at most): the label is fetched
// from eShipper when the owner clicks View label. On this computer the label from eShipper's answer
// is also kept in the local file when it is small (under 500 KB), as a fallback.
import fs from "node:fs/promises";
import path from "node:path";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase-admin";
import { isLocalMachine } from "@/lib/local-preview";
import { KEEP_STATUS, labelHostOf, nextOrderStatus, shipsFromStore } from "@/lib/eshipper-shipments";

const COLLECTION = "orderShipments";
const LOCAL_FILE = path.join(process.cwd(), ".data", "eshipper-shipments-local.json");
const MAX_CACHED_LABEL_BYTES = 500 * 1024;
const PENDING_MS = 3 * 60 * 1000;
// "Generate Label" in progress, per order (this server): a second click waits for the first.
const busy = globalThis.__apexEshipperLabelBusy || (globalThis.__apexEshipperLabelBusy = new Map());

export const shipmentsStoreMode = () => (isLocalMachine() ? "local" : "firestore");

async function readOverlay() {
  if (shipmentsStoreMode() !== "local") return {};
  const data = JSON.parse(await fs.readFile(LOCAL_FILE, "utf8").catch(() => "null"));
  return data && typeof data === "object" && !Array.isArray(data) ? data : {};
}

// Every change to the local file reads it, changes it and writes it back: one at a time on this
// server, or a change finishing in between (another order's label) would be lost.
const overlayLock = globalThis.__apexEshipperOverlayLock || (globalThis.__apexEshipperOverlayLock = { tail: Promise.resolve() });
function underOverlayLock(fn) {
  const run = overlayLock.tail.then(fn, fn);
  overlayLock.tail = run.catch(() => {});
  return run;
}

async function writeOverlay(overlay) {
  await fs.mkdir(path.dirname(LOCAL_FILE), { recursive: true });
  await fs.writeFile(LOCAL_FILE, JSON.stringify(overlay, null, 1));
}

/** The live order (read only) with its shipment records (eshipperShipments), or null. */
export async function readOrderWithShipments(orderId) {
  if (!adminDb) throw new Error("Database unavailable.");
  const id = String(orderId);
  const local = shipmentsStoreMode() === "local";
  // One round trip for the order and its shipment record (on this computer, read only).
  const [snap, record] = await adminDb.getAll(adminDb.collection("orders").doc(id), adminDb.collection(COLLECTION).doc(id));
  if (!snap.exists) return null;
  const order = { id: snap.id, ...snap.data() };
  if (record?.exists && Array.isArray(record.data()?.shipments)) order.eshipperShipments = record.data().shipments;
  // The owner's "Change shipping type" choice (admin only: never on the order customers can read).
  const savedType = record?.exists ? record.data()?.shippingType : null;
  if (savedType?.type) order.shippingTypeOverride = savedType;
  if (local) {
    const entry = (await readOverlay())[order.id];
    if (entry) {
      if (entry.shippingType !== undefined) {
        if (entry.shippingType?.type) order.shippingTypeOverride = entry.shippingType;
        else delete order.shippingTypeOverride;
      }
      order.eshipperShipments = Array.isArray(entry.shipments) ? entry.shipments : [];
      if (entry.tracking) Object.assign(order, entry.tracking);
      if (entry.order) Object.assign(order, localOrderPatch(order, entry.order));
    }
  }
  if (!Array.isArray(order.eshipperShipments)) order.eshipperShipments = [];
  return order;
}

/** A status change kept on this computer, laid over the live order: { status, statusHistory, ... }. */
function localOrderPatch(order, patch) {
  const { statusHistoryAdded, ...rest } = patch || {};
  const out = { ...rest };
  if (Array.isArray(statusHistoryAdded) && statusHistoryAdded.length) out.statusHistory = [...(Array.isArray(order.statusHistory) ? order.statusHistory : []), ...statusHistoryAdded];
  return out;
}

/** What this computer has laid over the live order (status, tracking), for the admin pages that read orders in the browser. */
export async function localOrderOverlay(orderId) {
  if (shipmentsStoreMode() !== "local") return null;
  const entry = (await readOverlay())[String(orderId)];
  if (!entry || (!entry.tracking && !entry.order)) return null;
  const { statusHistoryAdded, ...order } = entry.order || {};
  return { ...(entry.tracking || {}), ...order, ...(Array.isArray(statusHistoryAdded) && statusHistoryAdded.length ? { statusHistoryAdded } : {}) };
}

/**
 * The owner's shipping type for an order ("eshipper" | "huuneh" | "manual"), or null for automatic.
 * Kept on orderShipments/<id> (admin only). On this computer: the local file only.
 */
export async function saveShippingType(orderIds, type, { by = "admin", now = new Date() } = {}) {
  const ids = [...new Set((Array.isArray(orderIds) ? orderIds : [orderIds]).map(String).filter((x) => x && x.length <= 200 && !x.includes("/")))];
  const value = type ? { type: String(type), by: String(by).slice(0, 120), at: now.toISOString() } : null;
  if (shipmentsStoreMode() === "local") return underOverlayLock(async () => {
    const overlay = await readOverlay();
    for (const id of ids) overlay[id] = { ...(overlay[id] || {}), shippingType: value };
    await writeOverlay(overlay);
    return "local";
  });
  if (!adminDb) throw new Error("Database unavailable.");
  const batch = adminDb.batch();
  for (const id of ids) batch.set(adminDb.collection(COLLECTION).doc(id), { orderId: id, shippingType: value || FieldValue.delete(), updatedAt: now }, { merge: true });
  await batch.commit();
  return "firestore";
}

/**
 * Tracking typed in by hand (manual / Huuneh): saved on the orders (customers see it) and, with a
 * number or link, the orders move to Shipped (never backwards). On this computer: the local file.
 * Returns { mode, changed: [{ orderId, from, to }] }.
 */
export async function saveManualTracking(orderIds, { carrier, trackingNumber, trackingUrl }, { by = "admin", now = new Date(), note = "" } = {}) {
  const ids = [...new Set((Array.isArray(orderIds) ? orderIds : [orderIds]).map(String).filter((x) => x && x.length <= 200 && !x.includes("/")))];
  const clean = (v) => (v ? String(v).trim().slice(0, 500) || null : null);
  const fields = { carrier: clean(carrier), trackingNumber: clean(trackingNumber), shippingTrackingNumber: clean(trackingNumber), trackingUrl: clean(trackingUrl) };
  const ships = Boolean(fields.trackingNumber || fields.trackingUrl);
  const why = note || "tracking added";
  // An order already Shipped (e.g. by an eShipper label) gets a history entry too: it is the
  // newest "shipped" entry then, so cancelling that old label later leaves the order Shipped.
  const entry = { status: "shipped", from: "shipped", at: now.toISOString(), by: String(by).slice(0, 120), notify: false, emailed: false, note: why };
  if (shipmentsStoreMode() === "local") {
    await underOverlayLock(async () => {
      const overlay = await readOverlay();
      for (const id of ids) overlay[id] = { ...(overlay[id] || {}), tracking: fields };
      await writeOverlay(overlay);
    });
    const changed = ships ? await setOrdersStatus(ids, "shipped", { by, now, note: why }) : [];
    if (ships) {
      const moved = new Set(changed.map((c) => c.orderId));
      await underOverlayLock(async () => {
        const overlay = await readOverlay();
        for (const id of ids) {
          if (moved.has(id)) continue;
          const live = await readOrderWithShipments(id).catch(() => null);
          if (String(live?.status || "").toLowerCase() !== "shipped") continue;
          const e = overlay[id] || {};
          e.order = { ...(e.order || {}), statusHistoryAdded: [...(e.order?.statusHistoryAdded || []), entry] };
          overlay[id] = e;
        }
        await writeOverlay(overlay);
      });
    }
    return { mode: "local", changed, fields };
  }
  if (!adminDb) throw new Error("Database unavailable.");
  const batch = adminDb.batch();
  for (const id of ids) batch.update(adminDb.collection("orders").doc(id), { ...fields, updatedAt: now });
  await batch.commit();
  const changed = ships ? await setOrdersStatus(ids, "shipped", { by, now, note: why }) : [];
  if (ships) {
    const moved = new Set(changed.map((c) => c.orderId));
    for (const id of ids) {
      if (moved.has(id)) continue;
      const ref = adminDb.collection("orders").doc(id);
      await adminDb.runTransaction(async (t) => {
        const snap = await t.get(ref);
        if (String(snap.data()?.status || "").toLowerCase() === "shipped") t.update(ref, { statusHistory: FieldValue.arrayUnion(entry) });
      });
    }
  }
  return { mode: "firestore", changed, fields };
}

// ── Order status (Shipped / Delivered) ────────────────────────────────────────────────────────

/**
 * Move orders to "shipped" or "delivered" (setting the status, updatedAt, deliveredAt for
 * delivered, and a statusHistory entry { status, at, by, notify: false, emailed: false, note }).
 * fields: more fields written on every order whatever its status (e.g. the tracking on the other
 * parts of a split cart). Nothing is emailed. Returns [{ orderId, from, to }] for the orders changed.
 * Production: each order in a transaction. On this computer: the local file only.
 */
export async function setOrdersStatus(orderIds, status, { by = "admin", now = new Date(), note = "", deliveredAt = null, fields = null, label = "" } = {}) {
  if (!KEEP_STATUS[status]) throw new Error("Unknown status.");
  const ids = [...new Set((Array.isArray(orderIds) ? orderIds : [orderIds]).map(String).filter((x) => x && x.length <= 200 && !x.includes("/")))];
  const at = now.toISOString();
  // from + label: what "Cancel shipment" needs to put an order made Shipped by that label back.
  const entryFor = (from) => ({ status, from: String(from || ""), at, by: String(by).slice(0, 120), notify: false, emailed: false, ...(note ? { note: String(note).slice(0, 200) } : {}), ...(label ? { label: String(label) } : {}) });
  const extra = (changed) => ({ ...(fields || {}), ...(changed && status === "delivered" ? { deliveredAt: deliveredAt || at } : {}) });
  const changed = [];
  if (shipmentsStoreMode() === "local") return underOverlayLock(async () => {
    const overlay = await readOverlay();
    for (const id of ids) {
      const live = await readOrderWithShipments(id).catch(() => null);
      if (!live) continue;
      const to = nextOrderStatus(live.status, status);
      const entry = overlay[id] || {};
      const patch = { ...(entry.order || {}), ...extra(!!to) };
      if (to) {
        patch.status = to;
        patch.statusHistoryAdded = [...(entry.order?.statusHistoryAdded || []), entryFor(live.status)];
        changed.push({ orderId: id, from: live.status || "", to });
      }
      entry.order = patch;
      overlay[id] = entry;
    }
    await writeOverlay(overlay);
    return changed;
  });
  if (!adminDb) throw new Error("Database unavailable.");
  for (const id of ids) {
    const ref = adminDb.collection("orders").doc(id);
    const r = await adminDb.runTransaction(async (t) => {
      const snap = await t.get(ref);
      if (!snap.exists) return null;
      const from = snap.data()?.status || "";
      const to = nextOrderStatus(from, status);
      const write = { ...extra(!!to) };
      if (to) Object.assign(write, { status: to, updatedAt: now, statusHistory: FieldValue.arrayUnion(entryFor(from)) });
      if (Object.keys(write).length) t.update(ref, write);
      return to ? { orderId: id, from, to } : null;
    });
    if (r) changed.push(r);
  }
  return changed;
}

/**
 * After a real label is cancelled: orders still "shipped" because THAT label made them so (their
 * newest status entry says so) go back to the status they had. Orders changed since are left alone.
 * Returns [{ orderId, from, to }].
 */
export async function undoShippedBy(orderIds, label, { by = "admin", now = new Date() } = {}) {
  const ids = [...new Set((Array.isArray(orderIds) ? orderIds : [orderIds]).map(String).filter((x) => x && x.length <= 200 && !x.includes("/")))];
  const at = now.toISOString();
  // The newest entry that changed the status: "emailed the customer it shipped" entries (status
  // shipped, notify / emailed, no from or label) only record the email and are skipped.
  const lastOf = (h) => {
    const list = Array.isArray(h) ? h : [];
    for (let i = list.length - 1; i >= 0; i--) {
      const e = list[i];
      if (e && e.status === "shipped" && (e.notify || e.emailed) && !e.label && !e.from) continue;
      return e || null;
    }
    return null;
  };
  const backTo = (order) => {
    const last = lastOf(order.statusHistory);
    if (String(order.status || "").toLowerCase() !== "shipped" || !last || last.status !== "shipped" || String(last.label || "") !== String(label) || !last.from) return "";
    return KEEP_STATUS.shipped.has(String(last.from).toLowerCase()) ? "" : String(last.from);
  };
  const entryFor = (from, to) => ({ status: to, from, at, by: String(by).slice(0, 120), notify: false, emailed: false, note: `eShipper label ${label} cancelled` });
  const changed = [];
  if (shipmentsStoreMode() === "local") return underOverlayLock(async () => {
    const overlay = await readOverlay();
    for (const id of ids) {
      const live = await readOrderWithShipments(id).catch(() => null);
      const to = live ? backTo(live) : "";
      if (!to) continue;
      const entry = overlay[id] || {};
      entry.order = { ...(entry.order || {}), status: to, statusHistoryAdded: [...(entry.order?.statusHistoryAdded || []), entryFor("shipped", to)] };
      overlay[id] = entry;
      changed.push({ orderId: id, from: "shipped", to });
    }
    await writeOverlay(overlay);
    return changed;
  });
  if (!adminDb) throw new Error("Database unavailable.");
  for (const id of ids) {
    const ref = adminDb.collection("orders").doc(id);
    const r = await adminDb.runTransaction(async (t) => {
      const snap = await t.get(ref);
      const to = snap.exists ? backTo(snap.data() || {}) : "";
      if (!to) return null;
      t.update(ref, { status: to, updatedAt: now, statusHistory: FieldValue.arrayUnion(entryFor("shipped", to)) });
      return { orderId: id, from: "shipped", to };
    });
    if (r) changed.push(r);
  }
  return changed;
}

const siblingIdsOf = (order) => [...(Array.isArray(order.splitSiblingIds) ? order.splitSiblingIds : []), order.shippingPaidOn]
  .filter((x, i, all) => typeof x === "string" && x && x.length <= 200 && !x.includes("/") && x !== String(order.id) && all.indexOf(x) === i)
  .slice(0, 5);

/**
 * The order a label belongs to, for the order page `orderId`: { page, order, sharing } (null / []
 * when not found). Normally the page's own order. For a part of a split mixed cart the shop ships,
 * the cart has ONE label for every part the shop ships, kept on one part (labelHostOf): an
 * existing label wherever it is, else the first such part. sharing: the parts that label covers
 * (their items give the boxes; their shipping is what the customer paid for it).
 */
export async function readLabelOrder(orderId) {
  const page = await readOrderWithShipments(orderId);
  if (!page) return { page: null, order: null, sharing: [] };
  if (!page.isSplitOrder || !shipsFromStore(page)) return { page, order: page, sharing: [page] };
  const siblings = await Promise.all(siblingIdsOf(page).map((x) => readOrderWithShipments(x).catch(() => null)));
  const { host, sharing } = labelHostOf(page, siblings);
  return { page, order: host, sharing };
}

/**
 * Save the order's shipment list. tracking: { carrier, trackingNumber, trackingUrl } for a real
 * label (null leaves the order's tracking as it is). labels: [{ type, data }] from eShipper's
 * answer, cached on this computer only when small. Returns "local" or "firestore".
 */
export async function saveShipments(orderId, shipments, { tracking = null, labels = null, eshipperOrderId = "" } = {}) {
  const id = String(orderId);
  const trackingFields = tracking
    ? { carrier: tracking.carrier || null, trackingNumber: tracking.trackingNumber || null, shippingTrackingNumber: tracking.trackingNumber || null, trackingUrl: tracking.trackingUrl || null }
    : null;
  if (shipmentsStoreMode() === "local") return underOverlayLock(async () => {
    const overlay = await readOverlay();
    const entry = overlay[id] || {};
    entry.shipments = shipments;
    if (trackingFields) entry.tracking = trackingFields;
    if (Array.isArray(labels) && labels.length && eshipperOrderId) {
      const size = labels.reduce((n, l) => n + String(l.data || "").length, 0);
      if (size <= MAX_CACHED_LABEL_BYTES) entry.labels = { ...(entry.labels || {}), [eshipperOrderId]: labels };
    }
    overlay[id] = entry;
    await writeOverlay(overlay);
    return "local";
  });
  if (!adminDb) throw new Error("Database unavailable.");
  const batch = adminDb.batch();
  batch.set(adminDb.collection(COLLECTION).doc(id), { orderId: id, shipments, pending: FieldValue.delete(), updatedAt: new Date() }, { merge: true });
  // The order keeps only the tracking (customers may read it); records kept there before are removed.
  batch.update(adminDb.collection("orders").doc(id), {
    eshipperShipments: FieldValue.delete(),
    eshipperShipmentPending: FieldValue.delete(),
    ...(trackingFields ? { ...trackingFields, updatedAt: new Date() } : {}),
  });
  await batch.commit();
  return "firestore";
}

/** A label kept on this computer from eShipper's answer ({ type, data } base64), or null. */
export async function cachedLabel(orderId, eshipperOrderId, part = 0) {
  const list = (await readOverlay())[String(orderId)]?.labels?.[String(eshipperOrderId)];
  return Array.isArray(list) && list.length ? list[Math.max(0, Math.min(list.length - 1, part))] : null;
}

/**
 * Start making a label for an order: false when one is already being made (on this server, or —
 * in production — by another server in the last 3 minutes, marked on its orderShipments record in
 * a transaction). Always followed by releaseLabelClaim (saveShipments also clears the mark).
 */
export async function claimLabel(orderId) {
  const id = String(orderId);
  if (busy.has(id) && Date.now() - busy.get(id) < PENDING_MS) return false;
  busy.set(id, Date.now());
  if (shipmentsStoreMode() === "local") return true;
  try {
    const ref = adminDb.collection(COLLECTION).doc(id);
    const ok = await adminDb.runTransaction(async (t) => {
      const snap = await t.get(ref);
      const at = Date.parse(snap.data()?.pending?.at || "");
      if (Number.isFinite(at) && Date.now() - at < PENDING_MS) return false;
      t.set(ref, { orderId: id, pending: { at: new Date().toISOString() } }, { merge: true });
      return true;
    });
    if (!ok) busy.delete(id);
    return ok;
  } catch (e) {
    busy.delete(id);
    throw e;
  }
}

/** Done (made, failed or refused): the next click may go ahead. */
export async function releaseLabelClaim(orderId) {
  const id = String(orderId);
  busy.delete(id);
  if (shipmentsStoreMode() === "local" || !adminDb) return;
  await adminDb.collection(COLLECTION).doc(id).set({ pending: FieldValue.delete() }, { merge: true }).catch(() => {});
}

// ── Billing adjustments (lib/eshipper-billing.js) ───────────────────────────────────────────
// Only a shipment's billing fields are written here (billing, billingHistory): the rest of the
// record is left as it is, and nothing on the order document changes.

/** Lays the billing fields of `updated` onto the shipment with the same eShipper order number. */
const withBilling = (list, eshipperOrderId, updated) => (Array.isArray(list) ? list : []).map((s) => (
  s && String(s.eshipperOrderId) === String(eshipperOrderId) && !s.testMode
    ? { ...s, billing: updated.billing, ...(updated.billingHistory ? { billingHistory: updated.billingHistory } : {}) }
    : s
));

/**
 * Save the billing look-up of one shipment (applyBillingCheck's result) on its order's record.
 * Production: orderShipments/<orderId>, in a transaction (a label cancelled meanwhile stays cancelled).
 * On this computer: the local file (the live record is copied there first, read only).
 */
export async function saveShipmentBilling(orderId, updated) {
  const id = String(orderId);
  const eid = String(updated?.eshipperOrderId || "");
  if (!eid) throw new Error("No eShipper order number.");
  if (shipmentsStoreMode() === "local") return underOverlayLock(async () => {
    const overlay = await readOverlay();
    const entry = overlay[id] || {};
    let list = entry.shipments;
    if (!Array.isArray(list)) list = (await readOrderWithShipments(id))?.eshipperShipments || [];
    entry.shipments = withBilling(list, eid, updated);
    overlay[id] = entry;
    await writeOverlay(overlay);
    return "local";
  });
  if (!adminDb) throw new Error("Database unavailable.");
  const ref = adminDb.collection(COLLECTION).doc(id);
  await adminDb.runTransaction(async (t) => {
    const snap = await t.get(ref);
    let list = snap.exists && Array.isArray(snap.data()?.shipments) ? snap.data().shipments : null;
    if (!list) {
      // An older record still on the order document: moved to orderShipments with the billing.
      const order = await t.get(adminDb.collection("orders").doc(id));
      list = Array.isArray(order.data()?.eshipperShipments) ? order.data().eshipperShipments : [];
    }
    t.set(ref, { orderId: id, shipments: withBilling(list, eid, updated), billingCheckedAt: new Date() }, { merge: true });
  });
  return "firestore";
}

// ── Delivery tracking (lib/eshipper-tracking.js) ────────────────────────────────────────────
/** Save one shipment's tracking check (applyTrackingCheck's result): only its tracking fields change. */
export async function saveShipmentTracking(orderId, updated) {
  const id = String(orderId);
  const eid = String(updated?.eshipperOrderId || "");
  if (!eid) throw new Error("No eShipper order number.");
  const withTracking = (list) => (Array.isArray(list) ? list : []).map((x) => (
    x && String(x.eshipperOrderId) === eid && !x.testMode
      ? { ...x, tracking: updated.tracking, ...(updated.trackingUrl && !x.trackingUrl ? { trackingUrl: updated.trackingUrl } : {}) }
      : x
  ));
  if (shipmentsStoreMode() === "local") return underOverlayLock(async () => {
    const overlay = await readOverlay();
    const entry = overlay[id] || {};
    let list = entry.shipments;
    if (!Array.isArray(list)) list = (await readOrderWithShipments(id))?.eshipperShipments || [];
    entry.shipments = withTracking(list);
    overlay[id] = entry;
    await writeOverlay(overlay);
    return "local";
  });
  if (!adminDb) throw new Error("Database unavailable.");
  const ref = adminDb.collection(COLLECTION).doc(id);
  await adminDb.runTransaction(async (t) => {
    const snap = await t.get(ref);
    let list = snap.exists && Array.isArray(snap.data()?.shipments) ? snap.data().shipments : null;
    if (!list) {
      const order = await t.get(adminDb.collection("orders").doc(id));
      list = Array.isArray(order.data()?.eshipperShipments) ? order.data().eshipperShipments : [];
    }
    t.set(ref, { orderId: id, shipments: withTracking(list), trackingCheckedAt: new Date() }, { merge: true });
  });
  return "firestore";
}

/**
 * Every order with eShipper shipment records: [{ orderId, shipments }] (at most `limit` orders).
 * Production: the whole orderShipments collection, read in pages in document order (so nothing is
 * dropped at random), plus older records still kept on the order document
 * (orders/<id>.eshipperShipments) for orders with no orderShipments record. On this computer: the
 * live records (read only) with the local file laid over them.
 */
export async function listShipmentRecords({ limit = 10_000, pageSize = 500 } = {}) {
  const byId = new Map();
  if (adminDb) {
    try {
      let last = null;
      while (byId.size < limit) {
        let q = adminDb.collection(COLLECTION).orderBy("__name__").limit(pageSize);
        if (last) q = q.startAfter(last);
        const snap = await q.get();
        snap.forEach((d) => { if (Array.isArray(d.data()?.shipments)) byId.set(d.id, d.data().shipments); });
        if (snap.size < pageSize) break;
        last = snap.docs[snap.docs.length - 1];
      }
    } catch (e) {
      if (shipmentsStoreMode() !== "local") throw e;
      console.warn("[eshipper-shipments] could not read the live records:", e.message);
    }
    try {
      // Older records kept on the order document (moved to orderShipments the next time they're saved).
      const legacy = await adminDb.collection("orders").where("eshipperShipments", "!=", null).select("eshipperShipments").limit(1000).get();
      legacy.forEach((d) => { const list = d.data()?.eshipperShipments; if (!byId.has(d.id) && Array.isArray(list) && list.length) byId.set(d.id, list); });
    } catch (e) {
      console.warn("[eshipper-shipments] could not read older records on orders:", e.message);
    }
  }
  if (shipmentsStoreMode() === "local") {
    for (const [id, entry] of Object.entries(await readOverlay())) if (Array.isArray(entry?.shipments)) byId.set(id, entry.shipments);
  }
  return [...byId].slice(0, limit).map(([orderId, shipments]) => ({ orderId, shipments }));
}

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
// trackingUrl, carrier) so the "Shipped" email can use them; the status is not changed and nothing
// is emailed.
// On this computer (next dev or the local preview) the live database is never changed: everything
// goes to .data/eshipper-shipments-local.json, { [orderId]: { shipments, tracking, labels } }, and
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
import { labelHostOf, shipsFromStore } from "@/lib/eshipper-shipments";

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
  if (local) {
    const entry = (await readOverlay())[order.id];
    if (entry) {
      order.eshipperShipments = Array.isArray(entry.shipments) ? entry.shipments : [];
      if (entry.tracking) Object.assign(order, entry.tracking);
    }
  }
  if (!Array.isArray(order.eshipperShipments)) order.eshipperShipments = [];
  return order;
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
  if (shipmentsStoreMode() === "local") {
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
  }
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
  if (shipmentsStoreMode() === "local") {
    const overlay = await readOverlay();
    const entry = overlay[id] || {};
    let list = entry.shipments;
    if (!Array.isArray(list)) list = (await readOrderWithShipments(id))?.eshipperShipments || [];
    entry.shipments = withBilling(list, eid, updated);
    overlay[id] = entry;
    await writeOverlay(overlay);
    return "local";
  }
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

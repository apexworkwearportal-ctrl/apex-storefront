// Storage for eShipper shipments made from the admin order page (server only; rules in
// lib/eshipper-shipments.js).
//
// Production: on the order itself, orders/<id>.eshipperShipments (a list, newest last: a cancelled
// shipment stays in it, marked "cancelled"). A real label also fills the order's usual tracking
// fields (trackingNumber, shippingTrackingNumber, trackingUrl, carrier) so the "Shipped" email can
// use them; the status is not changed and nothing is emailed.
// On this computer (next dev or the local preview) the live order is never changed: everything goes
// to .data/eshipper-shipments-local.json, { [orderId]: { shipments, tracking, labels } }, and is laid
// over the live order when it is read here. (A LIVE label made here is still a real eShipper
// shipment: only the record stays on this computer.)
// Label files are not kept in Firestore (an order document holds 1 MB at most): the label is fetched
// from eShipper when the owner clicks View label. On this computer the label from eShipper's answer
// is also kept in the local file when it is small (under 500 KB), as a fallback.
import fs from "node:fs/promises";
import path from "node:path";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase-admin";
import { isLocalMachine } from "@/lib/local-preview";
import { isEshipperOrder, shippingPartIdOf } from "@/lib/eshipper-shipments";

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

/** The live order (read only) with this computer's shipment records laid over it, or null. */
export async function readOrderWithShipments(orderId) {
  if (!adminDb) throw new Error("Database unavailable.");
  const snap = await adminDb.collection("orders").doc(String(orderId)).get();
  if (!snap.exists) return null;
  const order = { id: snap.id, ...snap.data() };
  const local = (await readOverlay())[order.id];
  if (local) {
    order.eshipperShipments = Array.isArray(local.shipments) ? local.shipments : [];
    if (local.tracking) Object.assign(order, local.tracking);
  }
  if (!Array.isArray(order.eshipperShipments)) order.eshipperShipments = [];
  return order;
}

/**
 * The order a label belongs to, for the order page `orderId`: { page, order } (both null when not
 * found). Normally the same order. For the second part of a split mixed cart (shippingPaidOn), it's
 * the part that carries the paid eShipper shipping, so the cart gets one label, kept there.
 */
export async function readLabelOrder(orderId) {
  const page = await readOrderWithShipments(orderId);
  if (!page) return { page: null, order: null };
  const carrierId = shippingPartIdOf(page);
  if (carrierId) {
    const carrier = await readOrderWithShipments(carrierId);
    if (carrier && isEshipperOrder(carrier)) return { page, order: carrier };
  }
  return { page, order: page };
}

/** The items of every part of a split order (this part first), for working out the boxes. */
export async function itemsOfAllParts(order) {
  const own = Array.isArray(order.items) ? order.items : [];
  if (!order.isSplitOrder) return own;
  const ids = (Array.isArray(order.splitSiblingIds) ? order.splitSiblingIds : []).filter((x) => typeof x === "string" && x && x.length <= 200 && !x.includes("/")).slice(0, 5);
  const others = await Promise.all(ids.map((x) => readOrderWithShipments(x).catch(() => null)));
  return [...own, ...others.flatMap((o) => (o && Array.isArray(o.items) ? o.items : []))];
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
  await adminDb.collection("orders").doc(id).update({ eshipperShipments: shipments, ...(trackingFields || {}), eshipperShipmentPending: FieldValue.delete(), updatedAt: new Date() });
  return "firestore";
}

/** A label kept on this computer from eShipper's answer ({ type, data } base64), or null. */
export async function cachedLabel(orderId, eshipperOrderId, part = 0) {
  const list = (await readOverlay())[String(orderId)]?.labels?.[String(eshipperOrderId)];
  return Array.isArray(list) && list.length ? list[Math.max(0, Math.min(list.length - 1, part))] : null;
}

/**
 * Start making a label for an order: false when one is already being made (on this server, or —
 * in production — by another server in the last 3 minutes, marked on the order in a transaction).
 * Always followed by releaseLabelClaim (saveShipments also clears the mark in production).
 */
export async function claimLabel(orderId) {
  const id = String(orderId);
  if (busy.has(id) && Date.now() - busy.get(id) < PENDING_MS) return false;
  busy.set(id, Date.now());
  if (shipmentsStoreMode() === "local") return true;
  try {
    const ref = adminDb.collection("orders").doc(id);
    const ok = await adminDb.runTransaction(async (t) => {
      const snap = await t.get(ref);
      const at = Date.parse(snap.data()?.eshipperShipmentPending?.at || "");
      if (Number.isFinite(at) && Date.now() - at < PENDING_MS) return false;
      t.update(ref, { eshipperShipmentPending: { at: new Date().toISOString() } });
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
  await adminDb.collection("orders").doc(id).update({ eshipperShipmentPending: FieldValue.delete() }).catch(() => {});
}

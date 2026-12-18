// Storage for the staff-only order profit worked out at checkout (server only; maths in
// lib/order-profit.js).
//
// Production: Firestore collection orderCosts/{checkoutId} (checkoutId = the order id, or the main
// order id of a split cart: split parts are "<id>-APPAREL" etc. with parentOrderId = <id>). It is
// kept OFF the order document on purpose: customers can read their own orders in the browser
// (firestore.rules), and this holds supplier costs and margins. firestore.rules gives orderCosts
// no browser access at all; only the server (Admin SDK) reads and writes it.
// On this computer (next dev or the local preview) it goes to .data/order-costs-local.json instead,
// so testing here never writes to the live database.
import fs from "node:fs/promises";
import path from "node:path";
import { adminDb } from "@/lib/firebase-admin";
import { isLocalMachine } from "@/lib/local-preview";

const COLLECTION = "orderCosts";
const LOCAL_FILE = path.join(process.cwd(), ".data", "order-costs-local.json");

export const orderCostsStoreMode = () => (isLocalMachine() ? "local" : "firestore");

async function readLocal() {
  const data = JSON.parse(await fs.readFile(LOCAL_FILE, "utf8").catch(() => "null"));
  return data && typeof data === "object" && !Array.isArray(data) ? data : {};
}

/** Save the checkout's profit record. Never throws: a failure only loses the record (logged). */
export async function saveOrderCosts(checkoutId, record) {
  const id = String(checkoutId || "");
  if (!id) return;
  const doc = JSON.parse(JSON.stringify({ ...record, checkoutId: id, savedAt: new Date().toISOString() }));
  try {
    if (orderCostsStoreMode() === "local") {
      const all = await readLocal();
      all[id] = doc;
      await fs.mkdir(path.dirname(LOCAL_FILE), { recursive: true });
      await fs.writeFile(LOCAL_FILE, JSON.stringify(all, null, 1));
      return;
    }
    if (!adminDb) return;
    await adminDb.collection(COLLECTION).doc(id).set(doc);
  } catch (e) {
    console.error(`[order-costs] could not save the profit record for ${id}:`, e.message);
  }
}

/** The checkout's profit record for an order (or one part of a split order), or null. */
export async function readOrderCosts(order) {
  const id = String(order?.parentOrderId || order?.id || "");
  if (!id) return null;
  if (orderCostsStoreMode() === "local") {
    const local = (await readLocal())[id];
    if (local) return local;
    // Nothing saved here: the live record, read only.
  }
  if (!adminDb) return null;
  const snap = await adminDb.collection(COLLECTION).doc(id).get();
  return snap.exists ? snap.data() : null;
}

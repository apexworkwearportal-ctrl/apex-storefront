// Storage for the "Blanks Ordered" mark on apparel orders (server only; rules in lib/ss-orders.js).
//
// Production: the mark is saved on the order itself (orders/<id>.blanksOrdered).
// On this computer (next dev or the local preview) the live order is never changed: marks go to
// .data/blanks-ordered-local.json instead, { [orderId]: mark | null }, and are laid over the live
// orders when they are read here, so the button can be tested without touching live data.
import fs from "node:fs/promises";
import path from "node:path";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase-admin";
import { isLocalMachine } from "@/lib/local-preview";
import { withBlanksOverlay } from "@/lib/ss-orders";

const LOCAL_FILE = path.join(process.cwd(), ".data", "blanks-ordered-local.json");

export const blanksStoreMode = () => (isLocalMachine() ? "local" : "firestore");

/** The local marks ({} in production, or when nothing was marked here yet). */
export async function readBlanksOverlay() {
  if (blanksStoreMode() !== "local") return {};
  const data = JSON.parse(await fs.readFile(LOCAL_FILE, "utf8").catch(() => "null"));
  return data && typeof data === "object" && !Array.isArray(data) ? data : {};
}

/** Orders with the local marks applied (unchanged in production). */
export async function applyBlanksOverlay(orders) {
  const overlay = await readBlanksOverlay();
  if (!Object.keys(overlay).length) return orders;
  return (orders || []).map((o) => withBlanksOverlay(o, overlay));
}

/** Save a mark (from newBlanksMark) or remove it (null). Returns "local" or "firestore". */
export async function saveBlanksMark(orderId, mark) {
  const id = String(orderId);
  if (blanksStoreMode() === "local") {
    const overlay = await readBlanksOverlay();
    overlay[id] = mark || null;
    await fs.mkdir(path.dirname(LOCAL_FILE), { recursive: true });
    await fs.writeFile(LOCAL_FILE, JSON.stringify(overlay, null, 1));
    return "local";
  }
  if (!adminDb) throw new Error("Database unavailable.");
  await adminDb.collection("orders").doc(id).update({ blanksOrdered: mark || FieldValue.delete(), updatedAt: new Date() });
  return "firestore";
}

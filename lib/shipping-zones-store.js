// Storage for Admin → Settings → Local delivery & live rates (server only).
//
// Production: Firestore document settings/shipping_zones.
// On this computer (development or the local preview) it goes to .data/shipping-zones-local.json
// instead, so testing here never writes to the live database. SHIPPING_ZONES_STORE=local forces the
// local file anywhere; there is no way to force Firestore on this computer. (A bare `next start`
// here counts as production, as for the other stores: use `npm run preview`, which sets
// APEX_LOCAL_PREVIEW=1.) Nothing saved yet: the defaults in lib/shipping-zones.js.
import fs from "node:fs/promises";
import path from "node:path";
import { adminDb } from "@/lib/firebase-admin";
import { isLocalMachine } from "@/lib/local-preview";
import { withZoneDefaults } from "@/lib/shipping-zones";

const DOC = ["settings", "shipping_zones"];
const LOCAL_FILE = path.join(process.cwd(), ".data", "shipping-zones-local.json");

export function shippingZonesStoreMode() {
  if (isLocalMachine()) return "local"; // next dev or the local preview: never live
  return (process.env.SHIPPING_ZONES_STORE || "").toLowerCase() === "local" ? "local" : "firestore";
}

async function readStored() {
  if (shippingZonesStoreMode() === "local") {
    return JSON.parse(await fs.readFile(LOCAL_FILE, "utf8").catch(() => "null"));
  }
  if (!adminDb) throw new Error("Couldn't read the shipping settings (database not available).");
  const snap = await adminDb.collection(DOC[0]).doc(DOC[1]).get();
  return snap.exists ? snap.data() : null;
}

/**
 * The settings with defaults filled in, plus updatedAt. With `strict`, a failed read throws (the
 * admin page then shows an error rather than a form of defaults someone might save over the real
 * ones); otherwise the defaults are used, so checkout keeps working.
 */
export async function getShippingZones({ strict = false } = {}) {
  let stored = null;
  try {
    stored = await readStored();
  } catch (e) {
    if (strict) throw e;
    console.warn("[shipping-zones] could not read the settings, using defaults:", e.message);
  }
  return { ...withZoneDefaults(stored), updatedAt: stored?.updatedAt || null };
}

/** Save settings already checked by cleanShippingZones. */
export async function saveShippingZones(settings) {
  const next = { ...settings, updatedAt: new Date().toISOString() };
  if (shippingZonesStoreMode() === "local") {
    await fs.mkdir(path.dirname(LOCAL_FILE), { recursive: true });
    await fs.writeFile(LOCAL_FILE, JSON.stringify(next, null, 1));
  } else {
    if (!adminDb) throw new Error("Couldn't save the shipping settings (database not available).");
    await adminDb.collection(DOC[0]).doc(DOC[1]).set(next);
  }
  return next;
}

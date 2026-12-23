// The active Free Shipping promo for the site banner (server only). Rules: lib/free-shipping-rules.js.
//
// After every promo write or delete in the admin promos API, syncFreeShippingPromo() saves a small
// public-safe summary of the one active free-shipping code:
//   settings/freeShippingPromo { active, code, appliesTo, minOrder, startDate, expiryDate, updatedAt }
// The header reads it through /api/header/announcement (readFreeShippingBanner), never from the browser.
// On this computer (next dev or the local preview) nothing new is written to the live database: the
// summary goes to .data/free-shipping-promo-local.json, and the banner reads it from there.
// (The promo codes themselves are read from the live database in both cases.)
import fs from "node:fs/promises";
import path from "node:path";
import { adminDb } from "@/lib/firebase-admin";
import { isLocalMachine } from "@/lib/local-preview";
import { FREE_SHIPPING, bannerPromoFrom, freeShippingSummary, promoLiveNow } from "@/lib/free-shipping-rules";

const SETTINGS_DOC = "freeShippingPromo";
const LOCAL_FILE = path.join(process.cwd(), ".data", "free-shipping-promo-local.json");

export const freeShippingStoreMode = () => (isLocalMachine() ? "local" : "firestore");

/** Saved free-shipping promos that are switched on (read only). */
export async function activeFreeShippingPromos(db = adminDb) {
  if (!db) return [];
  const snap = await db.collection("promoCodes").where("discountType", "==", FREE_SHIPPING).get();
  return snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((p) => p.isActive !== false);
}

/**
 * Saves the banner summary of the active free-shipping promo (or { active: false }). Never throws:
 * a failure is logged, and the promo change that called it still stands.
 * Returns the summary saved, or null on failure.
 */
export async function syncFreeShippingPromo() {
  try {
    const now = new Date();
    const active = await activeFreeShippingPromos();
    // Only one can be active (the admin API refuses a second); if older data has more, the one
    // usable today wins, then the newest.
    active.sort((a, b) => Number(promoLiveNow(b, now)) - Number(promoLiveNow(a, now)) || String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")));
    const summary = freeShippingSummary(active[0] || null, now);
    if (freeShippingStoreMode() === "local") {
      await fs.mkdir(path.dirname(LOCAL_FILE), { recursive: true });
      await fs.writeFile(LOCAL_FILE, JSON.stringify(summary, null, 1));
    } else {
      await adminDb.collection("settings").doc(SETTINGS_DOC).set(summary);
    }
    return summary;
  } catch (e) {
    console.error("[free-shipping] could not save the banner promo:", e.message);
    return null;
  }
}

/** The summary as saved (local file on this computer, else settings/freeShippingPromo), or null. */
async function readSummary() {
  if (freeShippingStoreMode() === "local") {
    const data = JSON.parse(await fs.readFile(LOCAL_FILE, "utf8").catch(() => "null"));
    return data && typeof data === "object" && !Array.isArray(data) ? data : null;
  }
  if (!adminDb) return null;
  const snap = await adminDb.collection("settings").doc(SETTINGS_DOC).get();
  return snap.exists ? snap.data() : null;
}

/** { code, appliesTo, minOrder } for the banner while the promo is live today, else null. */
export async function readFreeShippingBanner(now = new Date()) {
  return bannerPromoFrom(await readSummary(), now);
}

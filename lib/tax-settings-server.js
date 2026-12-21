// The effective tax settings on the server (server only): the code default in lib/tax.js, with the
// optional settings/tax document applied when it exists, plus the tax registration numbers kept in
// the same document (lib/tax-admin.js). Remembered for a minute in this server's memory
// (lib/memory-cache.js); saving from Admin → Settings forgets it at once on this server.
//
// Production: Firestore document settings/tax (read here; written only by
// app/api/admin/tax-settings, an admin-only route). On this computer (next dev or the local preview)
// the document is the file .data/tax-settings-local.json instead, so testing here never reads or
// writes the live settings, as for the shipping settings (lib/shipping-zones-store.js).
//
// A failed read is not remembered and falls back to the code default: the full legal table, so
// tax is never under-charged because a read failed.
import fs from "node:fs/promises";
import path from "node:path";
import { adminDb } from "@/lib/firebase-admin";
import { remember, forget } from "@/lib/memory-cache";
import { isLocalMachine } from "@/lib/local-preview";
import { DEFAULT_TAX_SETTINGS, resolveTaxSettings } from "@/lib/tax";
import { readRegistration } from "@/lib/tax-admin";

const CACHE_MS = 60 * 1000;
const CACHE_KEY = "tax-settings";
const LOCAL_FILE = path.join(process.cwd(), ".data", "tax-settings-local.json");

/** "local" on this computer (never live), else "firestore". */
export function taxSettingsStoreMode() {
  return isLocalMachine() ? "local" : "firestore";
}

/** The stored document (plain JSON) or null when there is none. Throws when it can't be read. */
export async function readTaxSettingsDoc() {
  if (taxSettingsStoreMode() === "local") {
    return JSON.parse(await fs.readFile(LOCAL_FILE, "utf8").catch(() => "null"));
  }
  if (!adminDb) throw new Error("The database is not available.");
  const snap = await adminDb.collection("settings").doc("tax").get();
  return snap.exists ? (snap.data() || null) : null;
}

async function cachedDoc() {
  return remember(CACHE_KEY, CACHE_MS, readTaxSettingsDoc);
}

export async function getTaxSettings() {
  if (taxSettingsStoreMode() === "firestore" && !adminDb) return DEFAULT_TAX_SETTINGS;
  try {
    const doc = await cachedDoc();
    return doc ? resolveTaxSettings(doc) : DEFAULT_TAX_SETTINGS;
  } catch (e) {
    console.warn("[tax] could not read the tax settings, using the built-in rates:", e.message);
    return DEFAULT_TAX_SETTINGS;
  }
}

/** The registration numbers ({ gstHst, qst, bcPst, skPst, mbRst }, "" when not set). Never throws. */
export async function getTaxRegistration() {
  try {
    const doc = taxSettingsStoreMode() === "firestore" && !adminDb ? null : await cachedDoc();
    return readRegistration(doc?.registration);
  } catch (e) {
    console.warn("[tax] could not read the tax registration numbers:", e.message);
    return readRegistration(null);
  }
}

/** Save a document already checked by validateTaxSettingsInput (lib/tax-admin.js). */
export async function saveTaxSettingsDoc(doc) {
  if (taxSettingsStoreMode() === "local") {
    await fs.mkdir(path.dirname(LOCAL_FILE), { recursive: true });
    await fs.writeFile(LOCAL_FILE, JSON.stringify(doc, null, 1));
  } else {
    if (!adminDb) throw new Error("The database is not available.");
    await adminDb.collection("settings").doc("tax").set(doc);
  }
  forget(CACHE_KEY);
  return doc;
}

// Storage for Google Merchant listings and settings (server only).
//
// Listings live apart from the products themselves (collection merchant_listings, doc id
// "{source}__{productId}"), so saving the Google Merchant tab never touches a product.
// In development they go to .data/merchant-local.json (git-ignored), like the S&S store, so
// testing on localhost can't change the live site. MERCHANT_STORE=local|firestore forces a mode.
import fs from "node:fs/promises";
import path from "node:path";
import { adminDb } from "@/lib/firebase-admin";
import { decryptSecret, encryptSecret } from "@/lib/secret-box";
import { cleanListing, cleanMerchantSettings, DEFAULT_MERCHANT_SETTINGS, EMPTY_LISTING, MERCHANT_SOURCES } from "@/lib/merchant-fields";

const COLLECTION = "merchant_listings";
const SETTINGS_DOC = ["settings", "google_merchant"];
// Google Cloud service-account key + Merchant Center account ID (key stored encrypted).
const CONNECTION_DOC = ["settings", "google_merchant_connection"];
const LOCAL_FILE = path.join(process.cwd(), ".data", "merchant-local.json");

export function merchantStoreMode() {
  if (process.env.APEX_LOCAL_PREVIEW === "1") return "local"; // local production preview: never live
  const forced = (process.env.MERCHANT_STORE || "").toLowerCase();
  if (forced === "local" || forced === "firestore") return forced;
  return process.env.NODE_ENV === "production" ? "firestore" : "local";
}

async function readLocal() {
  try {
    return { listings: {}, settings: null, connection: null, ...JSON.parse(await fs.readFile(LOCAL_FILE, "utf8")) };
  } catch {
    return { listings: {}, settings: null, connection: null };
  }
}

async function writeLocal(data) {
  await fs.mkdir(path.dirname(LOCAL_FILE), { recursive: true });
  await fs.writeFile(LOCAL_FILE, JSON.stringify(data, null, 2));
}

function requireDb() {
  if (!adminDb) throw new Error("Firestore Admin is not initialized.");
  return adminDb;
}

export function listingKey(source, productId) {
  const id = String(productId || "");
  if (!MERCHANT_SOURCES.includes(source) || !id || id.length > 200 || /[/\s]/.test(id)) return null;
  return `${source}__${id}`;
}

// `tempFields`: values written straight to Firestore as a stop-gap for older deployed code (e.g. the
// apparel titles of 2026-12-06). This code works them out itself, so they're treated as not set; the
// next admin save drops them (cleanListing keeps no tempFields).
const withDefaults = (stored) => {
  const l = { ...EMPTY_LISTING, ...(stored || {}) };
  for (const k of Array.isArray(l.tempFields) ? l.tempFields : []) {
    if (k in EMPTY_LISTING) l[k] = EMPTY_LISTING[k];
    else if (k === "customLabels") delete l.customLabels;
  }
  delete l.tempFields;
  return l;
};

export async function getListing(source, productId) {
  const key = listingKey(source, productId);
  if (!key) return null;
  if (merchantStoreMode() === "local") return withDefaults((await readLocal()).listings[key]);
  const snap = await requireDb().collection(COLLECTION).doc(key).get();
  return withDefaults(snap.exists ? snap.data() : null);
}

/** Every saved listing as a Map "{source}__{id}" → listing. */
export async function listListings() {
  if (merchantStoreMode() === "local") {
    return new Map(Object.entries((await readLocal()).listings).map(([k, v]) => [k, withDefaults(v)]));
  }
  const snap = await requireDb().collection(COLLECTION).get();
  return new Map(snap.docs.map((d) => [d.id, withDefaults(d.data())]));
}

export async function saveListing(source, productId, input) {
  const key = listingKey(source, productId);
  if (!key) throw Object.assign(new Error("Invalid product."), { status: 400 });
  const listing = { ...cleanListing(input), source, productId: String(productId), updatedAt: new Date().toISOString() };
  if (merchantStoreMode() === "local") {
    const data = await readLocal();
    data.listings[key] = listing;
    await writeLocal(data);
  } else {
    await requireDb().collection(COLLECTION).doc(key).set(listing);
  }
  return withDefaults(listing);
}

export async function getMerchantSettings() {
  let stored = null;
  if (merchantStoreMode() === "local") stored = (await readLocal()).settings;
  else {
    const snap = await requireDb().collection(SETTINGS_DOC[0]).doc(SETTINGS_DOC[1]).get();
    stored = snap.exists ? snap.data() : null;
  }
  return cleanMerchantSettings({ ...DEFAULT_MERCHANT_SETTINGS, ...(stored || {}) });
}

export async function saveMerchantSettings(input) {
  const settings = { ...cleanMerchantSettings(input), updatedAt: new Date().toISOString() };
  if (merchantStoreMode() === "local") {
    const data = await readLocal();
    data.settings = settings;
    await writeLocal(data);
  } else {
    await requireDb().collection(SETTINGS_DOC[0]).doc(SETTINGS_DOC[1]).set(settings);
  }
  return settings;
}

// ---------------------------------------------------------------------------
// Google connection (Admin → Settings). The service-account key is encrypted at rest and never
// sent to the browser.
// ---------------------------------------------------------------------------
async function readConnection() {
  if (merchantStoreMode() === "local") return (await readLocal()).connection || null;
  const snap = await requireDb().collection(CONNECTION_DOC[0]).doc(CONNECTION_DOC[1]).get();
  return snap.exists ? snap.data() : null;
}

/** { merchantId, serviceAccount: {client_email, private_key, project_id} | null, status } */
export async function getGoogleConnection() {
  let stored = null;
  try {
    stored = await readConnection();
  } catch (e) {
    console.warn("[merchant] could not read the Google connection:", e.message);
  }
  if (!stored) return { merchantId: "", serviceAccount: null, status: "none" };
  let serviceAccount = null;
  try {
    serviceAccount = JSON.parse(decryptSecret(stored.serviceAccount) || "null");
  } catch { /* unreadable */ }
  return {
    merchantId: stored.merchantId || "",
    serviceAccount,
    clientEmail: stored.clientEmail || "",
    projectId: stored.projectId || "",
    updatedAt: stored.updatedAt || null,
    status: serviceAccount?.private_key ? "connected" : "unreadable",
  };
}

export async function saveGoogleConnection({ merchantId, serviceAccount }) {
  const next = {
    merchantId: String(merchantId),
    // Only the fields needed to sign in are kept.
    serviceAccount: encryptSecret(JSON.stringify({
      type: "service_account",
      client_email: serviceAccount.client_email,
      private_key: serviceAccount.private_key,
      private_key_id: serviceAccount.private_key_id || "",
      project_id: serviceAccount.project_id || "",
      token_uri: "https://oauth2.googleapis.com/token",
    })),
    clientEmail: serviceAccount.client_email,
    projectId: serviceAccount.project_id || "",
    updatedAt: new Date().toISOString(),
  };
  if (merchantStoreMode() === "local") {
    const data = await readLocal();
    data.connection = next;
    await writeLocal(data);
  } else {
    await requireDb().collection(CONNECTION_DOC[0]).doc(CONNECTION_DOC[1]).set(next);
  }
}

export async function clearGoogleConnection() {
  if (merchantStoreMode() === "local") {
    const data = await readLocal();
    data.connection = null;
    await writeLocal(data);
    return;
  }
  await requireDb().collection(CONNECTION_DOC[0]).doc(CONNECTION_DOC[1]).delete();
}

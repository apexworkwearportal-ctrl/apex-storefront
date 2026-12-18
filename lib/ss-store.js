// Storage for imported S&S products and S&S settings (server only).
//
// Production: Firestore collection `ss_products` and document `settings/ssactivewear`,
// read and written with the Admin SDK only (customers get products through
// /api/apparel/ss, which never exposes costs).
//
// Local development (`next dev`) uses a JSON file at .data/ss-local-store.json instead,
// so testing quick-add on localhost never writes to the live database.
// Set SS_STORE=firestore to use Firestore in development, or SS_STORE=local in production.
import fs from "node:fs/promises";
import path from "node:path";
import { adminDb } from "@/lib/firebase-admin";
import { decryptSecret, encryptSecret } from "@/lib/secret-box";
import { forgetCollection, listCollection } from "@/lib/live-lists";

const COLLECTION = "ss_products";
const SETTINGS_DOC = ["settings", "ssactivewear"];
// API keys live in their own admin-only document, encrypted (lib/secret-box.js).
const CREDENTIALS_DOC = ["settings", "ssactivewear_credentials"];
const LOCAL_FILE = path.join(process.cwd(), ".data", "ss-local-store.json");

// Canada shipping methods from the S&S Canada order docs (POST orders, shippingMethod).
export const SS_SHIPPING_METHODS = {
  "1": "Ground (S&S picks the carrier)",
  "40": "UPS Ground",
  "91": "UPS Express Saver",
  "81": "Purolator Ground",
  "83": "Purolator Express",
  "82": "Purolator Express 10:30am",
  "54": "Misc. Economy",
  "6": "Will Call / Pick up",
};

// Ship-to for blank garments: the Apex warehouse (editable in the S&S Catalog settings).
export const DEFAULT_SS_SETTINGS = {
  liveOrders: false, // false: orders are sent with testOrder=true (S&S creates and cancels them)
  shippingMethod: "1", // 1 = Ground (S&S picks the carrier)
  shipTo: {
    customer: "Apex Workwear",
    attn: "Receiving",
    address: "1515 Britannia Rd E, Unit 15",
    city: "Mississauga",
    state: "ON",
    zip: "L4W 4K1",
    residential: false,
  },
  // The billing address on the S&S account (for staff reference: S&S bills the card on file;
  // their order API has no billing field).
  billTo: { company: "", attn: "", address: "", city: "", state: "", zip: "", country: "CA" },
  emailConfirmation: "",
  defaultMinimumQty: 1, // 1 = no minimum; a product can set its own
  // Print price per square inch (cost × markup) and the small-order markups. See lib/ss-catalog.js.
  printPricing: {
    costPerSqIn: 0.017,
    frontMarkup: 2,
    backMarkup: 2,
    smallOrderMaxQty: 5,
    smallOrderFrontMarkup: 3,
    smallOrderBackMarkup: 4,
  },
  // Volume discounts for every S&S product (a product can use its own tiers instead).
  // Applied to the full per-garment price (garment + decoration) by quantity in the order.
  tiers: [
    { minQty: 24, discountPercent: 3 },
    { minQty: 48, discountPercent: 6 },
    { minQty: 72, discountPercent: 8 },
    { minQty: 144, discountPercent: 12 },
    { minQty: 288, discountPercent: 15 },
  ],
  // Print-area templates per garment type that the admin has adjusted
  // (built-in defaults: lib/apparel-print-templates.js).
  printTemplates: {},
};

export function ssStoreMode() {
  if (process.env.APEX_LOCAL_PREVIEW === "1") return "local"; // local production preview: never live
  const forced = (process.env.SS_STORE || "").toLowerCase();
  if (forced === "local" || forced === "firestore") return forced;
  return process.env.NODE_ENV === "production" ? "firestore" : "local";
}

async function readLocal() {
  try {
    return { products: {}, settings: null, credentials: null, ...JSON.parse(await fs.readFile(LOCAL_FILE, "utf8")) };
  } catch {
    return { products: {}, settings: null, credentials: null };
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

export async function listSsProducts() {
  if (ssStoreMode() === "local") return Object.values((await readLocal()).products);
  const snap = await requireDb().collection(COLLECTION).get();
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

/**
 * The same list for the shop pages (home, category pages, menus, search): read at most once a
 * minute per server (lib/live-lists.js), because the whole collection takes about a second.
 * Admin screens keep using listSsProducts (always a fresh read).
 */
export async function listShopSsProducts() {
  if (ssStoreMode() === "local") return listCollection(COLLECTION, listSsProducts);
  requireDb();
  return listCollection(COLLECTION);
}

export async function getSsProduct(id) {
  const key = String(id || "");
  if (!/^ss-\d+$/.test(key)) return null;
  if (ssStoreMode() === "local") return (await readLocal()).products[key] || null;
  const snap = await requireDb().collection(COLLECTION).doc(key).get();
  return snap.exists ? { id: snap.id, ...snap.data() } : null;
}

/** The shop pages read the S&S list from memory (listShopSsProducts): read it fresh after a change. */
async function refreshApparelLists() {
  forgetCollection(COLLECTION);
}

export async function saveSsProduct(product) {
  if (!/^ss-\d+$/.test(String(product?.id || ""))) throw new Error("Invalid S&S product id.");
  if (ssStoreMode() === "local") {
    const data = await readLocal();
    data.products[product.id] = product;
    await writeLocal(data);
    await refreshApparelLists();
    return product;
  }
  await requireDb().collection(COLLECTION).doc(product.id).set(product);
  await refreshApparelLists();
  return product;
}

export async function updateSsProduct(id, patch) {
  const current = await getSsProduct(id);
  if (!current) return null;
  const next = { ...current, ...patch, updatedAt: new Date().toISOString() };
  return saveSsProduct(next);
}

export async function deleteSsProduct(id) {
  const key = String(id || "");
  if (!/^ss-\d+$/.test(key)) return false;
  if (ssStoreMode() === "local") {
    const data = await readLocal();
    delete data.products[key];
    await writeLocal(data);
    await refreshApparelLists();
    return true;
  }
  await requireDb().collection(COLLECTION).doc(key).delete();
  await refreshApparelLists();
  return true;
}

export async function getSsSettings() {
  let stored = null;
  if (ssStoreMode() === "local") stored = (await readLocal()).settings;
  else {
    const snap = await requireDb().collection(SETTINGS_DOC[0]).doc(SETTINGS_DOC[1]).get();
    stored = snap.exists ? snap.data() : null;
  }
  return {
    ...DEFAULT_SS_SETTINGS,
    ...(stored || {}),
    shipTo: { ...DEFAULT_SS_SETTINGS.shipTo, ...(stored?.shipTo || {}) },
    billTo: { ...DEFAULT_SS_SETTINGS.billTo, ...(stored?.billTo || {}) },
    tiers: Array.isArray(stored?.tiers) ? stored.tiers : DEFAULT_SS_SETTINGS.tiers,
    printPricing: { ...DEFAULT_SS_SETTINGS.printPricing, ...(stored?.printPricing || {}) },
    printTemplates: stored?.printTemplates && typeof stored.printTemplates === "object" ? stored.printTemplates : {},
  };
}

export async function saveSsSettings(settings) {
  if (ssStoreMode() === "local") {
    const data = await readLocal();
    data.settings = settings;
    await writeLocal(data);
    await refreshApparelLists();
    return settings;
  }
  await requireDb().collection(SETTINGS_DOC[0]).doc(SETTINGS_DOC[1]).set(settings);
  await refreshApparelLists();
  return settings;
}

// ---------------------------------------------------------------------------
// API credentials (Admin → Settings). Stored encrypted; never sent to the browser.
// ---------------------------------------------------------------------------
async function readStoredCredentials() {
  if (ssStoreMode() === "local") return (await readLocal()).credentials || null;
  const snap = await requireDb().collection(CREDENTIALS_DOC[0]).doc(CREDENTIALS_DOC[1]).get();
  return snap.exists ? snap.data() : null;
}

/**
 * { account, apiKey, source } — saved keys first (decrypted), then the
 * SS_ACCOUNT_NUMBER / SS_API_KEY environment variables as a fallback.
 */
export async function getSsCredentials() {
  let stored = null;
  try {
    stored = await readStoredCredentials();
  } catch (e) {
    console.warn("[S&S] could not read saved credentials:", e.message);
  }
  const account = decryptSecret(stored?.accountNumber);
  const apiKey = decryptSecret(stored?.apiKey);
  if (account && apiKey) return { account, apiKey, source: "settings", updatedAt: stored?.updatedAt || null };
  const envAccount = (process.env.SS_ACCOUNT_NUMBER || "").trim();
  const envKey = (process.env.SS_API_KEY || "").trim();
  if (envAccount && envKey) return { account: envAccount, apiKey: envKey, source: "env", updatedAt: null };
  return { account: "", apiKey: "", source: stored?.apiKey ? "unreadable" : "none", updatedAt: stored?.updatedAt || null };
}

/** Save keys (encrypted). Pass "" for apiKey to keep the saved key. */
export async function saveSsCredentials({ accountNumber, apiKey }) {
  const current = await readStoredCredentials().catch(() => null);
  const next = {
    accountNumber: encryptSecret(String(accountNumber || "").trim()),
    apiKey: apiKey ? encryptSecret(String(apiKey).trim()) : current?.apiKey || "",
    updatedAt: new Date().toISOString(),
  };
  if (ssStoreMode() === "local") {
    const data = await readLocal();
    data.credentials = next;
    await writeLocal(data);
  } else {
    await requireDb().collection(CREDENTIALS_DOC[0]).doc(CREDENTIALS_DOC[1]).set(next);
  }
  return next;
}

export async function clearSsCredentials() {
  if (ssStoreMode() === "local") {
    const data = await readLocal();
    data.credentials = null;
    await writeLocal(data);
    return;
  }
  await requireDb().collection(CREDENTIALS_DOC[0]).doc(CREDENTIALS_DOC[1]).delete();
}

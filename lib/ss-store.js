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

const COLLECTION = "ss_products";
const SETTINGS_DOC = ["settings", "ssactivewear"];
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
    address: "1515 Britannia Rd E, Unit 14-15",
    city: "Mississauga",
    state: "ON",
    zip: "L4W 4K1",
    residential: false,
  },
  emailConfirmation: "",
  defaultMinimumQty: 12,
};

export function ssStoreMode() {
  const forced = (process.env.SS_STORE || "").toLowerCase();
  if (forced === "local" || forced === "firestore") return forced;
  return process.env.NODE_ENV === "production" ? "firestore" : "local";
}

async function readLocal() {
  try {
    return JSON.parse(await fs.readFile(LOCAL_FILE, "utf8"));
  } catch {
    return { products: {}, settings: null };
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

export async function getSsProduct(id) {
  const key = String(id || "");
  if (!/^ss-\d+$/.test(key)) return null;
  if (ssStoreMode() === "local") return (await readLocal()).products[key] || null;
  const snap = await requireDb().collection(COLLECTION).doc(key).get();
  return snap.exists ? { id: snap.id, ...snap.data() } : null;
}

export async function saveSsProduct(product) {
  if (!/^ss-\d+$/.test(String(product?.id || ""))) throw new Error("Invalid S&S product id.");
  if (ssStoreMode() === "local") {
    const data = await readLocal();
    data.products[product.id] = product;
    await writeLocal(data);
    return product;
  }
  await requireDb().collection(COLLECTION).doc(product.id).set(product);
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
    return true;
  }
  await requireDb().collection(COLLECTION).doc(key).delete();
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
  };
}

export async function saveSsSettings(settings) {
  if (ssStoreMode() === "local") {
    const data = await readLocal();
    data.settings = settings;
    await writeLocal(data);
    return settings;
  }
  await requireDb().collection(SETTINGS_DOC[0]).doc(SETTINGS_DOC[1]).set(settings);
  return settings;
}

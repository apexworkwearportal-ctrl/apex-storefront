// Logins and API keys for outside services, saved from Admin → Settings → Integrations (server only):
//   - eShipper username and password (live courier rates, lib/eshipper.js);
//   - Google Places API key (address suggestions on the cart, lib/google-places.js);
//   - Backblaze B2 key id, application key, bucket, endpoint and region (customer artwork uploads,
//     lib/upload-store.js; all five saved here, else the B2_* environment variables);
//   - the "Live eShipper labels" switch (not a secret, kept as a plain true/false next to them):
//     off (the default) = "Generate Label" on the admin order page runs in test mode and never
//     books a real shipment; on = it creates real, billed eShipper shipments.
//
// Stored encrypted (lib/secret-box.js), never sent back to the browser: the admin page only sees
// "saved, ending in ••••abcd".
// Production: Firestore document settings/integration_credentials (admins only, by the Firestore rules).
// On this computer (development or the local preview) it goes to .data/integration-secrets-local.json
// instead, so testing here never writes to the live database. INTEGRATIONS_STORE=local forces the local
// file anywhere; there is no way to force Firestore on this computer.
// Nothing saved: the server's environment (ESHIPPER_USERNAME / ESHIPPER_PASSWORD, GOOGLE_PLACES_API_KEY).
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { adminDb } from "@/lib/firebase-admin";
import { isLocalMachine } from "@/lib/local-preview";
import { decryptSecret, encryptSecret } from "@/lib/secret-box";
import { INTEGRATION_FIELDS, PUBLIC_INTEGRATION_FIELDS, lastFourMask } from "@/lib/integration-secrets";
import { B2_ENV_NAMES, B2_FIELDS, resolveB2Config } from "@/lib/b2-config";

export { INTEGRATION_FIELDS, cleanIntegrationValue, lastFourMask } from "@/lib/integration-secrets";

const DOC = ["settings", "integration_credentials"];
const LOCAL_FILE = path.join(process.cwd(), ".data", "integration-secrets-local.json");

const ENV_NAMES = {
  eshipperUsername: "ESHIPPER_USERNAME",
  eshipperPassword: "ESHIPPER_PASSWORD",
  googlePlacesKey: "GOOGLE_PLACES_API_KEY",
  ...B2_ENV_NAMES,
};

// Checkout and the address box read the secrets often: they are kept in memory for a short while.
// A save on this server clears it at once; other server instances pick the change up within a minute.
const CACHE_MS = 60 * 1000;
const mem = globalThis.__apexIntegrationSecrets || (globalThis.__apexIntegrationSecrets = { value: null, until: 0 });

export function integrationsStoreMode() {
  if (isLocalMachine()) return "local"; // next dev or the local preview: never live
  return (process.env.INTEGRATIONS_STORE || "").toLowerCase() === "local" ? "local" : "firestore";
}

async function readStored() {
  if (integrationsStoreMode() === "local") {
    return JSON.parse(await fs.readFile(LOCAL_FILE, "utf8").catch(() => "null"));
  }
  if (!adminDb) throw new Error("Couldn't read the integration settings (database not available).");
  const snap = await adminDb.collection(DOC[0]).doc(DOC[1]).get();
  return snap.exists ? snap.data() : null;
}

/**
 * Write only the fields named in `patch`; every other field stays as it is. In Firestore this is a
 * merge, so saving a secret and flipping the live-labels switch at the same moment can't undo each
 * other (each writes only its own fields). On this computer: read, change, write the local file.
 */
async function writeStored(patch) {
  if (integrationsStoreMode() === "local") {
    const current = JSON.parse(await fs.readFile(LOCAL_FILE, "utf8").catch(() => "null")) || {};
    await fs.mkdir(path.dirname(LOCAL_FILE), { recursive: true });
    await fs.writeFile(LOCAL_FILE, JSON.stringify({ ...current, ...patch }, null, 1));
    return;
  }
  if (!adminDb) throw new Error("Couldn't save the integration settings (database not available).");
  await adminDb.collection(DOC[0]).doc(DOC[1]).set(patch, { merge: true });
}

/**
 * Every secret, decrypted, with where it came from:
 *   { eshipperUsername: { value, source }, ... , updatedAt }
 * source: "settings" (saved in the admin), "env" (server environment), "unreadable" (saved, but the
 * server's encryption key changed: enter it again) or "none".
 * With `strict`, a failed read throws (the admin page shows an error); otherwise the environment is used.
 */
export async function getIntegrationSecrets({ strict = false, fresh = false } = {}) {
  if (!strict && !fresh && mem.value && mem.until > Date.now()) return mem.value;
  let stored = null;
  try {
    stored = await readStored();
  } catch (e) {
    if (strict) throw e;
    console.warn("[integrations] could not read the saved secrets, using the environment:", e.message);
  }
  const out = { updatedAt: stored?.updatedAt || null, eshipperLiveLabels: stored?.eshipperLiveLabels === true };
  for (const field of INTEGRATION_FIELDS) {
    const saved = typeof stored?.[field] === "string" ? stored[field] : "";
    const plain = saved ? decryptSecret(saved) : "";
    const env = String(process.env[ENV_NAMES[field]] || "");
    if (plain) out[field] = { value: plain, source: "settings" };
    else if (env.trim()) out[field] = { value: field === "eshipperPassword" ? env : env.trim(), source: "env" };
    else out[field] = { value: "", source: saved ? "unreadable" : "none" };
  }
  mem.value = out;
  mem.until = Date.now() + CACHE_MS;
  return out;
}

/**
 * The eShipper login to use: the one saved in the admin when both parts are saved there, otherwise
 * the environment's. { username, password, fingerprint } (fingerprint changes when the login does,
 * so a sign-in token for the old login is dropped), or null when there is none.
 */
export async function getEshipperLogin() {
  const s = await getIntegrationSecrets();
  let username = "";
  let password = "";
  if (s.eshipperUsername.source === "settings" && s.eshipperPassword.source === "settings") {
    username = s.eshipperUsername.value;
    password = s.eshipperPassword.value;
  } else {
    username = String(process.env.ESHIPPER_USERNAME || "").trim();
    password = String(process.env.ESHIPPER_PASSWORD || "");
  }
  if (!username || !password) return null;
  const fingerprint = crypto.createHash("sha256").update(`${username}\n${password}`).digest("base64url").slice(0, 16);
  return { username, password, fingerprint };
}

/** The Google Places API key, or "" when there is none. */
export async function getGooglePlacesKey() {
  return (await getIntegrationSecrets()).googlePlacesKey.value || "";
}

/**
 * What the admin page may see: per secret { configured, source, ending, ignored }, never the values.
 * The password never shows any of its characters (ending "••••"). eshipperLogin says which login
 * eShipper uses (and the test button tests): "settings" (both saved here), "env", or "none". A
 * username or password saved here on its own is not used (ignored: true) until the other is saved too.
 */
export async function integrationStatus({ strict = true } = {}) {
  const s = await getIntegrationSecrets({ strict, fresh: true });
  const out = { updatedAt: s.updatedAt, store: integrationsStoreMode() };
  const savedPair = s.eshipperUsername.source === "settings" && s.eshipperPassword.source === "settings";
  const envPair = Boolean(String(process.env.ESHIPPER_USERNAME || "").trim() && process.env.ESHIPPER_PASSWORD);
  out.eshipperLogin = savedPair ? "settings" : envPair ? "env" : "none";
  out.eshipperLiveLabels = s.eshipperLiveLabels === true;
  // B2: all five saved here, else all five from the environment ("invalid" when a value is wrong).
  const b2 = resolveB2Config(s, process.env);
  const b2SavedAll = B2_FIELDS.every((f) => s[f].source === "settings");
  out.b2 = b2.source; // "settings" | "env" | "none" | "invalid"
  for (const field of INTEGRATION_FIELDS) {
    const value = s[field].value;
    const isB2 = B2_FIELDS.includes(field);
    out[field] = {
      configured: Boolean(value),
      source: s[field].source,
      // The secret values never leave the server: at most their last 4 characters.
      ending: field === "eshipperPassword" ? (value ? "••••" : "") : PUBLIC_INTEGRATION_FIELDS.includes(field) ? "" : lastFourMask(value),
      ...(PUBLIC_INTEGRATION_FIELDS.includes(field) && value ? { display: value } : {}),
      ignored: isB2 ? s[field].source === "settings" && !b2SavedAll : field !== "googlePlacesKey" && s[field].source === "settings" && !savedPair,
    };
  }
  return out;
}

/**
 * Save checked values. `changes`: { field: "new value" } to set, { field: null } to clear; fields
 * not named are kept as they are.
 */
export async function saveIntegrationSecrets(changes) {
  // Only the named fields are written (a merge); the others, and the live-labels switch, stay as
  // they are even if they're being saved at the same moment.
  const next = {};
  for (const field of INTEGRATION_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(changes, field)) {
      next[field] = changes[field] ? encryptSecret(changes[field]) : "";
    }
  }
  next.updatedAt = new Date().toISOString();
  await writeStored(next);
  mem.value = null;
  mem.until = 0;
  return next.updatedAt;
}

/**
 * "Live eShipper labels": true only when it was switched on in Admin → Settings → Integrations.
 * Always read fresh (never the minute-long cache), and false when it can't be read, so a read
 * problem can never turn real labels on.
 */
export async function getEshipperLiveLabels() {
  try {
    const stored = await readStored();
    return stored?.eshipperLiveLabels === true;
  } catch (e) {
    console.warn("[integrations] could not read the live-labels switch (treated as off):", e.message);
    return false;
  }
}

/** Turn "Live eShipper labels" on or off (the secrets are kept as they are). */
export async function setEshipperLiveLabels(on, by = "admin") {
  // Only the switch's own fields are written (a merge): the secrets are never rewritten here.
  const next = { eshipperLiveLabels: on === true, eshipperLiveLabelsChangedAt: new Date().toISOString(), eshipperLiveLabelsChangedBy: String(by || "admin").slice(0, 120) };
  await writeStored(next);
  mem.value = null;
  mem.until = 0;
}

// Storage for Admin → Google Search (server only): which Search Console property to read, and the
// last Google index check of every product page.
//
// Production: Firestore documents settings/search_console and settings/search_console_index.
// On this computer (development or the local preview) both go to .data/search-console-local.json
// instead, so testing here never writes to the live database.
import fs from "node:fs/promises";
import path from "node:path";
import { adminDb } from "@/lib/firebase-admin";

const SETTINGS_DOC = ["settings", "search_console"];
const INDEX_DOC = ["settings", "search_console_index"];
const LOCAL_FILE = path.join(process.cwd(), ".data", "search-console-local.json");

export function searchConsoleStoreMode() {
  if (process.env.APEX_LOCAL_PREVIEW === "1") return "local"; // local production preview: never live
  const forced = (process.env.SEARCH_CONSOLE_STORE || "").toLowerCase();
  if (forced === "local" || forced === "firestore") return forced;
  return process.env.NODE_ENV === "production" ? "firestore" : "local";
}

async function readLocal() {
  const raw = JSON.parse(await fs.readFile(LOCAL_FILE, "utf8").catch(() => "null")) || {};
  // Older local files held the settings at the top level.
  const settings = raw.settings || (raw.searchConsoleSite !== undefined ? { searchConsoleSite: raw.searchConsoleSite, updatedAt: raw.updatedAt } : null);
  return { settings, index: raw.index || null };
}

let localWrite = Promise.resolve();
function updateLocal(change) {
  localWrite = localWrite.catch(() => {}).then(async () => {
    const data = await readLocal();
    change(data);
    await fs.mkdir(path.dirname(LOCAL_FILE), { recursive: true });
    await fs.writeFile(LOCAL_FILE, JSON.stringify(data, null, 1));
  });
  return localWrite;
}

function db() {
  if (!adminDb) throw new Error("Couldn't read the Google Search settings (database not available).");
  return adminDb;
}

/** Search Console property: "https://www.apexworkwear.ca/" or "sc-domain:apexworkwear.ca". "" clears it; null = not valid. */
export function cleanSiteProperty(value) {
  const v = String(value || "").trim();
  if (!v) return "";
  if (/^sc-domain:[a-z0-9.-]+$/i.test(v)) return v.toLowerCase();
  try {
    const u = new URL(v);
    if (u.protocol === "https:" || u.protocol === "http:") return `${u.origin}${u.pathname.endsWith("/") ? u.pathname : `${u.pathname}/`}`;
  } catch { /* not a URL */ }
  return null;
}

/**
 * { searchConsoleSite, updatedAt }. Only a missing setting counts as "not chosen yet"; a failed read
 * throws, so the page shows an error instead of an empty form someone might save over the real one.
 */
export async function getSearchConsoleSettings() {
  let stored = null;
  if (searchConsoleStoreMode() === "local") {
    stored = (await readLocal()).settings;
  } else {
    const snap = await db().collection(SETTINGS_DOC[0]).doc(SETTINGS_DOC[1]).get();
    stored = snap.exists ? snap.data() : null;
  }
  return { searchConsoleSite: stored?.searchConsoleSite || "", updatedAt: stored?.updatedAt || null };
}

export async function saveSearchConsoleSettings({ searchConsoleSite }) {
  const next = { searchConsoleSite, updatedAt: new Date().toISOString() };
  if (searchConsoleStoreMode() === "local") await updateLocal((d) => { d.settings = next; });
  else await db().collection(SETTINGS_DOC[0]).doc(SETTINGS_DOC[1]).set(next);
  return next;
}

// ---------------------------------------------------------------------------------------------
// Index checks: { property, pages: [{ path, status, verdict, coverage, lastCrawl, checkedAt, ... }] }
// ---------------------------------------------------------------------------------------------

/** The saved checks for `property` (checks made for another property don't count). */
export async function getIndexChecks(property) {
  let stored = null;
  if (searchConsoleStoreMode() === "local") stored = (await readLocal()).index;
  else {
    const snap = await db().collection(INDEX_DOC[0]).doc(INDEX_DOC[1]).get();
    stored = snap.exists ? snap.data() : null;
  }
  if (!stored || stored.property !== property) return { property, pages: [], updatedAt: null };
  return { property, pages: Array.isArray(stored.pages) ? stored.pages : [], updatedAt: stored.updatedAt || null };
}

// One check at a time, across server instances: a short lease saved with the index record.
const leaseMem = globalThis.__apexIndexLease || (globalThis.__apexIndexLease = { until: 0 });

/** Take the lease for `ms`; false if another check holds it. */
export async function claimIndexLease(ms) {
  const now = Date.now();
  if (searchConsoleStoreMode() === "local") {
    if (leaseMem.until > now) return false;
    leaseMem.until = now + ms;
    return true;
  }
  const ref = db().collection(INDEX_DOC[0]).doc(INDEX_DOC[1]);
  return db().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if ((snap.exists ? Number(snap.data().runningUntil) || 0 : 0) > now) return false;
    tx.set(ref, { runningUntil: now + ms }, { merge: true });
    return true;
  });
}

export async function releaseIndexLease() {
  if (searchConsoleStoreMode() === "local") { leaseMem.until = 0; return; }
  await db().collection(INDEX_DOC[0]).doc(INDEX_DOC[1]).set({ runningUntil: 0 }, { merge: true });
}

export async function indexLeaseActive() {
  if (searchConsoleStoreMode() === "local") return leaseMem.until > Date.now();
  const snap = await db().collection(INDEX_DOC[0]).doc(INDEX_DOC[1]).get();
  return (snap.exists ? Number(snap.data().runningUntil) || 0 : 0) > Date.now();
}

const MAX_RECORD_BYTES = 900_000; // Firestore documents stop at 1 MiB

/**
 * Add new check results ([{ path, ...result }]) for `property`. Pages no longer on the site
 * (not in `keepPaths`) are dropped, so the record stays the size of the catalogue.
 */
export async function saveIndexChecks(property, results, keepPaths) {
  const keep = keepPaths ? new Set(keepPaths) : null;
  const apply = (stored) => {
    const same = stored && stored.property === property;
    const byPath = new Map((same && Array.isArray(stored.pages) ? stored.pages : []).map((p) => [p.path, p]));
    for (const r of results) if (r?.path) byPath.set(r.path, r);
    const pages = [...byPath.values()].filter((p) => !keep || keep.has(p.path));
    const next = { property, pages, updatedAt: new Date().toISOString() };
    if (JSON.stringify(next).length > MAX_RECORD_BYTES) throw new Error(`The Google index record is too large to save (${pages.length} pages). It needs splitting into several documents.`);
    return next;
  };
  if (searchConsoleStoreMode() === "local") {
    await updateLocal((d) => { d.index = apply(d.index); });
    return;
  }
  const ref = db().collection(INDEX_DOC[0]).doc(INDEX_DOC[1]);
  await db().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    tx.set(ref, apply(snap.exists ? snap.data() : null), { merge: true });
  });
}

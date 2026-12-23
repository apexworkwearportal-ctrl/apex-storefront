// Admin push alerts (Web Push) for the installed Apex Admin app (server only).
//
// What it does: keeps each admin device's push subscription, and sends the bell's alerts
// (lib/admin-work-queue.js buildNotifications) to those devices. The alerts themselves are read-only
// facts already saved (paid orders, artwork, S&S answers, labels, abandoned checkouts, sync runs);
// nothing here reads or changes an order, a price or a payment.
//
// No npm package: the 'web-push' package is not installed, so the two standards it implements are
// written here on node:crypto, with unit tests (tests/admin-push.test.mjs):
//   RFC 8292 VAPID: an ES256 JWT ("vapid t=<jwt>, k=<public key>") so the push service knows us;
//   RFC 8291 + RFC 8188: the alert text is encrypted for the device (aes128gcm), so the push
//   service (Google, Apple, Mozilla, Microsoft) can't read it.
// Keys: env APEX_VAPID_PUBLIC_KEY / APEX_VAPID_PRIVATE_KEY (base64url, see
// docs/admin-redesign/PUSH-SETUP.md). The private key never leaves the server.
//
// Lock screens are visible to anyone nearby: a push carries the order code and the customer's first
// name only. Never an amount, a cost, an email address or a supplier order number.
//
// Storage (subscriptions, and the ids of alerts already sent):
//   this computer (next dev / local preview): .data/push-subscriptions-local.json and
//     .data/push-sent-local.json; nothing is sent to a real device unless APEX_PUSH_LOCAL_SEND=1;
//   production: Firestore adminPushSubscriptions/<sha256(endpoint)> and adminPushSent/<sha256(id)>,
//     written with the Admin SDK only (firestore.rules gives clients nothing there).
// Relative imports only, so node --test can load this file.
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { isLocalMachine } from "./local-preview.js";

// ---------------------------------------------------------------------------------------------
// base64url

export const b64u = (buf) => Buffer.from(buf).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export const fromB64u = (s) => Buffer.from(String(s || "").replace(/-/g, "+").replace(/_/g, "/"), "base64");

// ---------------------------------------------------------------------------------------------
// Settings

/** The VAPID keys from the environment, or null when push is not set up on this server. */
export function vapidConfig(env = process.env) {
  const publicKey = String(env.APEX_VAPID_PUBLIC_KEY || "").trim();
  const privateKey = String(env.APEX_VAPID_PRIVATE_KEY || "").trim();
  if (!publicKey || !privateKey) return null;
  if (fromB64u(publicKey).length !== 65 || fromB64u(privateKey).length !== 32) return null;
  const subject = String(env.APEX_VAPID_SUBJECT || "").trim() || "mailto:support@apexworkwear.ca";
  return { publicKey, privateKey, subject };
}

/** Local mode sends nothing to a real device unless APEX_PUSH_LOCAL_SEND=1. */
export const pushSendAllowed = (env = process.env) => !isLocalMachine() || env.APEX_PUSH_LOCAL_SEND === "1";

/** A fresh VAPID key pair (for docs/admin-redesign/PUSH-SETUP.md). */
export function generateVapidKeys() {
  const ecdh = crypto.createECDH("prime256v1");
  ecdh.generateKeys();
  return { publicKey: b64u(ecdh.getPublicKey()), privateKey: b64u(ecdh.getPrivateKey()) };
}

// ---------------------------------------------------------------------------------------------
// RFC 8292: VAPID JWT (ES256)

function privateKeyObject(publicKey, privateKey) {
  const pub = fromB64u(publicKey);
  return crypto.createPrivateKey({
    key: { kty: "EC", crv: "P-256", d: b64u(fromB64u(privateKey)), x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33, 65)) },
    format: "jwk",
  });
}

/** The signed JWT for one push service origin (audience), valid for 12 h at most. */
export function vapidJwt({ audience, subject, publicKey, privateKey, now = Date.now(), ttlSeconds = 12 * 3600 }) {
  const header = b64u(JSON.stringify({ typ: "JWT", alg: "ES256" }));
  const claims = b64u(JSON.stringify({ aud: audience, exp: Math.floor(now / 1000) + Math.min(ttlSeconds, 24 * 3600), sub: subject }));
  const data = `${header}.${claims}`;
  const sig = crypto.sign("sha256", Buffer.from(data), { key: privateKeyObject(publicKey, privateKey), dsaEncoding: "ieee-p1363" });
  return `${data}.${b64u(sig)}`;
}

// ---------------------------------------------------------------------------------------------
// RFC 8291 / RFC 8188: aes128gcm payload encryption

const hkdf = (ikm, salt, info, len) => Buffer.from(crypto.hkdfSync("sha256", ikm, salt, info, len));

/**
 * Encrypts `plaintext` for one device. keys: the subscription's { p256dh, auth } (base64url).
 * opts.salt / opts.senderKeys (an ECDH) are for tests only. Returns the request body (Buffer).
 */
export function encryptPayload(plaintext, keys, opts = {}) {
  const uaPublic = fromB64u(keys?.p256dh);
  const authSecret = fromB64u(keys?.auth);
  if (uaPublic.length !== 65 || uaPublic[0] !== 4) throw new Error("Bad subscription key.");
  if (authSecret.length < 16) throw new Error("Bad subscription auth secret.");
  const ecdh = opts.senderKeys || crypto.createECDH("prime256v1");
  if (!opts.senderKeys) ecdh.generateKeys();
  const asPublic = ecdh.getPublicKey();
  const shared = ecdh.computeSecret(uaPublic);
  const keyInfo = Buffer.concat([Buffer.from("WebPush: info\0"), uaPublic, asPublic]);
  const ikm = hkdf(shared, authSecret, keyInfo, 32);
  const salt = opts.salt || crypto.randomBytes(16);
  const cek = hkdf(ikm, salt, Buffer.from("Content-Encoding: aes128gcm\0"), 16);
  const nonce = hkdf(ikm, salt, Buffer.from("Content-Encoding: nonce\0"), 12);
  const data = Buffer.concat([Buffer.from(plaintext), Buffer.from([2])]); // 0x02: the last (only) record
  const rs = 4096;
  if (data.length + 16 > rs) throw new Error("Push message too long.");
  const cipher = crypto.createCipheriv("aes-128-gcm", cek, nonce);
  const body = Buffer.concat([cipher.update(data), cipher.final(), cipher.getAuthTag()]);
  const header = Buffer.alloc(21);
  salt.copy(header, 0);
  header.writeUInt32BE(rs, 16);
  header[20] = asPublic.length;
  return Buffer.concat([header, asPublic, body]);
}

// ---------------------------------------------------------------------------------------------
// Which devices may get which alert

/** The alert switches (Settings › App and full screen › Alerts). Ids match the alert id prefixes. */
export const ALERT_TYPES = [
  { id: "paid", label: "New paid orders", hint: "Print and apparel" },
  { id: "artwork", label: "Artwork needs a look", hint: "Print orders" },
  { id: "ss", label: "S&S order accepted or failed", hint: "Apparel orders" },
  { id: "shipping", label: "Label made or shipping problem", hint: "eShipper" },
  { id: "abandoned", label: "Abandoned checkouts", hint: "Once a day" },
  { id: "sync", label: "Sync problems", hint: "SinaLite and S&S" },
];
const TYPE_IDS = ALERT_TYPES.map((t) => t.id);
const PREFIX_TYPE = { paid: "paid", art: "artwork", ss: "ss", ship: "shipping", abandoned: "abandoned", sync: "sync" };

/** The switch an alert belongs to, from its id ("paid:<order>", "art:…", "ss:…", "ship:…", …). */
export const alertTypeOf = (alert) => PREFIX_TYPE[String(alert?.id || "").split(":")[0]] || null;

/** Only the known switch ids (none given = every switch on). */
export const cleanTypes = (value) => (Array.isArray(value) ? [...new Set(value.filter((t) => TYPE_IDS.includes(t)))] : [...TYPE_IDS]);

/**
 * The admin area an alert belongs to. Every alert today is about orders, shipping or the catalogue,
 * which only full admins see (the bell route is requireAdmin), so all of them are "admin". Limited
 * staff areas (lib/admin-areas.js, e.g. "merchant") get none of them.
 */
export const alertAreaOf = () => "admin";

/** May this subscription (its saved areas and switches) get this alert? */
export function mayReceive(sub, alert) {
  const type = alertTypeOf(alert);
  if (!type) return false;
  const areas = Array.isArray(sub?.areas) ? sub.areas : [];
  const area = alertAreaOf(alert);
  if (!areas.includes("admin") && !areas.includes(area)) return false;
  return cleanTypes(sub?.types).includes(type);
}

/** The areas an account may see now: ["admin"] for a full admin, else its staff areas. */
export function areasFor({ isAdmin, staff = [] }) {
  return isAdmin ? ["admin"] : (Array.isArray(staff) ? staff.filter((a) => typeof a === "string" && a !== "admin") : []);
}

// ---------------------------------------------------------------------------------------------
// The text that shows on the lock screen

const clip = (s, n) => (String(s || "").length > n ? `${String(s).slice(0, n - 1)}…` : String(s || ""));
// Defensive: drop anything that looks like an amount or an email address.
const scrub = (s) => String(s || "").replace(/[^\s@]+@[^\s@]+/g, "").replace(/[-+]?\$\s?\d[\d,]*(\.\d+)?/g, "").replace(/\s{2,}/g, " ").trim();

/** Only same-site admin pages may be opened from an alert. */
export function safeAdminUrl(href) {
  const s = String(href || "");
  return /^\/admin(\/|\?|$)/.test(s) && !s.startsWith("//") ? s : "/admin";
}

// The lock-screen title: a neutral word per switch + the order code. The bell's own title is never
// passed through (it can name a supplier, e.g. "S&S order accepted: …"); the bell keeps full text.
const PUSH_TITLES = {
  paid: "New order",
  artwork: "Artwork check",
  ss: "Apparel order update",
  shipping: "Shipping update",
  abandoned: "Abandoned checkouts",
  sync: "Catalogue sync problem",
};
const WITH_CODE = new Set(["paid", "artwork", "ss", "shipping"]);

/** The order code at the end of an order alert's title ("… AWM-1234567" / "…: AWM-1234567"), or "". */
export function orderCodeFromTitle(title) {
  const last = String(title || "").trim().split(/\s+/).pop() || "";
  return /^[A-Za-z0-9][A-Za-z0-9_-]{0,39}$/.test(last) ? last : "";
}

/** { title, body, url, tag } for one alert: order code (in the title) and first name only. */
export function pushPayloadOf(alert) {
  const type = alertTypeOf(alert);
  const firstName = type === "paid" || type === "artwork" ? String(alert?.body || "").split(" · ")[0].split(/\s+/)[0] : "";
  const code = WITH_CODE.has(type) ? orderCodeFromTitle(alert?.title) : "";
  const title = [PUSH_TITLES[type] || "Apex Admin", code].filter(Boolean).join(" ");
  return {
    title: clip(scrub(title) || "Apex Admin", 80),
    body: clip(scrub(firstName) || "Tap to open.", 60),
    url: safeAdminUrl(alert?.href),
    tag: String(alert?.id || "apex-admin").slice(0, 120),
  };
}

// ---------------------------------------------------------------------------------------------
// Subscriptions: checks and storage

// Push services the browsers use. The server POSTs to the endpoint, so anything else is refused.
const PUSH_HOSTS = ["fcm.googleapis.com", "android.googleapis.com", "push.apple.com", "push.services.mozilla.com", "notify.windows.com"];

/** The subscription as sent by the browser (PushSubscription.toJSON()), checked, or null. */
export function cleanSubscription(raw) {
  try {
    const endpoint = String(raw?.endpoint || "");
    if (endpoint.length > 1024) return null;
    const u = new URL(endpoint);
    if (u.protocol !== "https:" || u.username || u.password || u.port) return null;
    const host = u.hostname.toLowerCase();
    if (!PUSH_HOSTS.some((h) => host === h || host.endsWith(`.${h}`))) return null;
    const p256dh = String(raw?.keys?.p256dh || "");
    const auth = String(raw?.keys?.auth || "");
    if (!/^[A-Za-z0-9_-]+=*$/.test(p256dh) || !/^[A-Za-z0-9_-]+=*$/.test(auth)) return null;
    if (fromB64u(p256dh).length !== 65 || fromB64u(auth).length !== 16) return null;
    return { endpoint, keys: { p256dh: p256dh.replace(/=+$/, ""), auth: auth.replace(/=+$/, "") } };
  } catch {
    return null;
  }
}

/** A request's JSON body, at most `max` characters (empty = {}); null when too big or not JSON. */
export async function readCappedJson(req, max = 8_000) {
  const text = await req.text().catch(() => "");
  if (text.length > max) return null;
  try { return JSON.parse(text || "{}"); } catch { return null; }
}

const sha = (s) => crypto.createHash("sha256").update(String(s)).digest("hex");
export const subscriptionId = (endpoint) => sha(endpoint).slice(0, 40);

const SUBS_COLLECTION = "adminPushSubscriptions";
const SENT_COLLECTION = "adminPushSent";
const SUBS_FILE = () => path.join(process.cwd(), ".data", "push-subscriptions-local.json");
const SENT_FILE = () => path.join(process.cwd(), ".data", "push-sent-local.json");
export const pushStoreMode = () => (isLocalMachine() ? "local" : "firestore");

async function readJson(file, fallback) {
  const data = JSON.parse(await fs.readFile(file, "utf8").catch(() => "null"));
  return data && typeof data === "object" ? data : fallback;
}
async function writeJson(file, data) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, JSON.stringify(data, null, 1));
}
// One change to a local file at a time on this server.
const lock = globalThis.__apexPushLock || (globalThis.__apexPushLock = { tail: Promise.resolve() });
function locked(fn) {
  const run = lock.tail.then(fn, fn);
  lock.tail = run.catch(() => {});
  return run;
}

/** Devices one admin account may have alerts on. */
export const MAX_DEVICES_PER_ADMIN = 20;

/** An error the subscribe route answers with its status and code (409 "owned" / "too-many"). */
export class PushSaveError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
const ownedError = () => new PushSaveError(409, "owned", "This device's alerts belong to another admin account.");
const tooManyError = () => new PushSaveError(409, "too-many", "Too many devices; turn alerts off on an old one.");

/**
 * May this admin save (or refresh) this device? Pure (tests). existingUid: who the record with this
 * endpoint belongs to now (null: no record); ownCount: how many devices this admin has saved.
 * A record of another admin is never taken over: the browser makes a fresh push address instead.
 */
export function checkSave({ uid, existingUid = null, ownCount = 0, max = MAX_DEVICES_PER_ADMIN }) {
  if (existingUid && existingUid !== String(uid)) return ownedError();
  if (!existingUid && ownCount >= max) return tooManyError();
  return null;
}

/** Saves (or refreshes) one device for one admin. Returns the stored record without its keys. */
export async function saveSubscription(db, { uid, areas, types, subscription, ua = "" }) {
  const id = subscriptionId(subscription.endpoint);
  const now = new Date().toISOString();
  const rec = { id, uid: String(uid), areas: [...areas], types: cleanTypes(types), endpoint: subscription.endpoint, keys: subscription.keys, ua: clip(ua, 160), updatedAt: now };
  if (pushStoreMode() === "local") {
    await locked(async () => {
      const all = await readJson(SUBS_FILE(), {});
      const ownCount = Object.values(all).filter((s) => s?.uid === rec.uid).length;
      const err = checkSave({ uid: rec.uid, existingUid: all[id]?.uid || null, ownCount });
      if (err) throw err;
      all[id] = { createdAt: all[id]?.createdAt || now, ...rec };
      await writeJson(SUBS_FILE(), all);
    });
  } else {
    if (!db) throw new Error("Database unavailable.");
    const col = db.collection(SUBS_COLLECTION);
    const ref = col.doc(id);
    const ownCount = await col.where("uid", "==", rec.uid).count().get().then((s) => s.data().count);
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const err = checkSave({ uid: rec.uid, existingUid: snap.exists ? String(snap.get("uid") || "") || null : null, ownCount });
      if (err) throw err;
      tx.set(ref, { ...rec, createdAt: (snap.exists && snap.get("createdAt")) || now });
    });
  }
  return { id, types: rec.types };
}

/** Removes one device (only the admin who saved it may). */
export async function removeSubscription(db, { uid, endpoint }) {
  const id = subscriptionId(endpoint);
  if (pushStoreMode() === "local") {
    return locked(async () => {
      const all = await readJson(SUBS_FILE(), {});
      if (all[id]?.uid !== String(uid)) return false;
      delete all[id];
      await writeJson(SUBS_FILE(), all);
      return true;
    });
  }
  if (!db) throw new Error("Database unavailable.");
  const ref = db.collection(SUBS_COLLECTION).doc(id);
  const snap = await ref.get();
  if (!snap.exists || snap.get("uid") !== String(uid)) return false;
  await ref.delete();
  return true;
}

/** Removes a device the push service says is gone (404/410). */
async function dropSubscription(db, id) {
  if (pushStoreMode() === "local") {
    return locked(async () => {
      const all = await readJson(SUBS_FILE(), {});
      delete all[id];
      await writeJson(SUBS_FILE(), all);
    });
  }
  await db.collection(SUBS_COLLECTION).doc(id).delete();
}

/** Every saved device, or one admin's devices with { uid }. */
export async function listSubscriptions(db, { uid = null } = {}) {
  let list;
  if (pushStoreMode() === "local") list = Object.values(await readJson(SUBS_FILE(), {}));
  else {
    if (!db) throw new Error("Database unavailable.");
    const q = uid ? db.collection(SUBS_COLLECTION).where("uid", "==", String(uid)) : db.collection(SUBS_COLLECTION);
    list = (await q.limit(500).get()).docs.map((d) => d.data());
  }
  return list.filter((s) => s && s.endpoint && s.keys && (!uid || s.uid === String(uid)));
}

/** Of these alert ids, the ones already pushed. */
export async function sentIds(db, ids) {
  if (!ids.length) return new Set();
  if (pushStoreMode() === "local") {
    const all = await readJson(SENT_FILE(), {});
    return new Set(ids.filter((id) => all[id]));
  }
  const refs = ids.map((id) => db.collection(SENT_COLLECTION).doc(sha(id).slice(0, 40)));
  const snaps = await db.getAll(...refs);
  return new Set(ids.filter((_, i) => snaps[i].exists));
}

/** Remembers that these alert ids were pushed (kept 30 days). */
export async function markSent(db, ids) {
  if (!ids.length) return;
  const now = new Date();
  if (pushStoreMode() === "local") {
    return locked(async () => {
      const all = await readJson(SENT_FILE(), {});
      ids.forEach((id) => { all[id] = now.toISOString(); });
      const cutoff = now.getTime() - 30 * 24 * 3600 * 1000;
      for (const [k, v] of Object.entries(all)) if (Date.parse(v) < cutoff) delete all[k];
      await writeJson(SENT_FILE(), all);
    });
  }
  const batch = db.batch();
  const expireAt = new Date(now.getTime() + 30 * 24 * 3600 * 1000);
  ids.forEach((id) => batch.set(db.collection(SENT_COLLECTION).doc(sha(id).slice(0, 40)), { id: clip(id, 200), at: now, expireAt }));
  await batch.commit();
}

// ---------------------------------------------------------------------------------------------
// Sending

/**
 * Sends one push. Returns { ok, status, gone } (gone: the device unsubscribed, 404/410).
 * fetchImpl is for tests.
 */
export async function sendPush(sub, payload, { vapid, ttl = 6 * 3600, urgency = "high", fetchImpl = fetch } = {}) {
  const endpoint = cleanSubscription(sub)?.endpoint;
  if (!endpoint) return { ok: false, status: 0, gone: true };
  const body = encryptPayload(JSON.stringify(payload), sub.keys);
  const jwt = vapidJwt({ audience: new URL(endpoint).origin, subject: vapid.subject, publicKey: vapid.publicKey, privateKey: vapid.privateKey });
  try {
    const res = await fetchImpl(endpoint, {
      method: "POST",
      headers: {
        TTL: String(ttl),
        Urgency: urgency,
        "Content-Encoding": "aes128gcm",
        "Content-Type": "application/octet-stream",
        Authorization: `vapid t=${jwt}, k=${vapid.publicKey}`,
      },
      body,
      signal: AbortSignal.timeout(10_000),
    });
    return { ok: res.ok, status: res.status, gone: res.status === 404 || res.status === 410 };
  } catch {
    return { ok: false, status: 0, gone: false };
  }
}

/**
 * Sends to saved devices: deliveries = [{ sub, payloads }]. A device the push service says is gone
 * is removed. Returns { sent, failed, removed }.
 */
export async function deliver(db, deliveries, { vapid, fetchImpl } = {}) {
  let sent = 0, failed = 0, removed = 0;
  for (const { sub, payloads } of deliveries) {
    for (const payload of payloads) {
      const r = await sendPush(sub, payload, { vapid, fetchImpl });
      if (r.ok) { sent += 1; continue; }
      failed += 1;
      if (r.gone && sub.id) { await dropSubscription(db, sub.id).catch(() => {}); removed += 1; break; }
    }
  }
  return { sent, failed, removed };
}

/**
 * The alerts each device should get in this run: alerts not yet pushed, newer than `sinceMs` and
 * newer than the device's subscription, that its admin may see now and its switches allow. Over
 * `max` for one device becomes one summary alert. Pure (tests).
 * accessByUid: { [uid]: areas[] } re-read from the account's current claims before sending.
 */
export function planDeliveries({ alerts, subs, already = new Set(), accessByUid = {}, sinceMs = 0, max = 5 }) {
  const fresh = (alerts || []).filter((a) => a?.id && !already.has(a.id) && Date.parse(a.at || "") >= sinceMs);
  const plan = [];
  for (const sub of subs || []) {
    const areas = accessByUid[sub.uid];
    if (!Array.isArray(areas) || !areas.length) continue;
    const created = Date.parse(sub.createdAt || "") || 0;
    const mine = fresh.filter((a) => Date.parse(a.at || "") >= created && mayReceive({ ...sub, areas }, a));
    if (!mine.length) continue;
    const payloads = mine.length > max
      ? [{ title: `${mine.length} new alerts`, body: "Open Apex Admin to see them.", url: "/admin", tag: "apex-admin-summary" }]
      : mine.map(pushPayloadOf);
    plan.push({ sub, payloads });
  }
  return { plan, ids: fresh.map((a) => a.id) };
}

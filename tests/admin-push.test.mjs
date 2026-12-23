// node --test tests/admin-push.test.mjs   (pure logic: no database, no network)
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import {
  b64u, fromB64u, encryptPayload, vapidJwt, generateVapidKeys, vapidConfig,
  alertTypeOf, mayReceive, cleanTypes, areasFor, pushPayloadOf, safeAdminUrl,
  cleanSubscription, planDeliveries, sendPush, checkSave, orderCodeFromTitle, MAX_DEVICES_PER_ADMIN,
} from "../lib/admin-push.js";

// The browser's side of RFC 8291, written out separately so the test checks the server code.
function makeDevice() {
  const ecdh = crypto.createECDH("prime256v1");
  ecdh.generateKeys();
  const auth = crypto.randomBytes(16);
  return { ecdh, keys: { p256dh: b64u(ecdh.getPublicKey()), auth: b64u(auth) } };
}
function decrypt(body, device) {
  const salt = body.subarray(0, 16);
  const rs = body.readUInt32BE(16);
  const idlen = body[20];
  const asPublic = body.subarray(21, 21 + idlen);
  const ct = body.subarray(21 + idlen);
  const uaPublic = device.ecdh.getPublicKey();
  const shared = device.ecdh.computeSecret(asPublic);
  const auth = fromB64u(device.keys.auth);
  // HKDF by hand (extract + expand with HMAC), not crypto.hkdfSync, to cross-check.
  const hmac = (k, d) => crypto.createHmac("sha256", k).update(d).digest();
  const prkKey = hmac(auth, shared);
  const ikm = hmac(prkKey, Buffer.concat([Buffer.from("WebPush: info\0"), uaPublic, asPublic, Buffer.from([1])]));
  const prk = hmac(salt, ikm);
  const cek = hmac(prk, Buffer.concat([Buffer.from("Content-Encoding: aes128gcm\0"), Buffer.from([1])])).subarray(0, 16);
  const nonce = hmac(prk, Buffer.concat([Buffer.from("Content-Encoding: nonce\0"), Buffer.from([1])])).subarray(0, 12);
  const d = crypto.createDecipheriv("aes-128-gcm", cek, nonce);
  d.setAuthTag(ct.subarray(ct.length - 16));
  const plain = Buffer.concat([d.update(ct.subarray(0, ct.length - 16)), d.final()]);
  let end = plain.length - 1;
  while (end >= 0 && plain[end] === 0) end -= 1; // padding
  assert.equal(plain[end], 2, "last record delimiter");
  return { text: plain.subarray(0, end).toString("utf8"), rs, idlen };
}

test("aes128gcm payload: round trip through the device's keys", () => {
  const device = makeDevice();
  const msg = JSON.stringify({ title: "New paid order AWM-1234567", body: "Jordan", url: "/admin/orders/apparel/x" });
  const body = encryptPayload(msg, device.keys);
  const out = decrypt(body, device);
  assert.equal(out.text, msg);
  assert.equal(out.rs, 4096);
  assert.equal(out.idlen, 65);
  // A fresh salt and sender key each time.
  assert.notDeepEqual(encryptPayload(msg, device.keys).subarray(0, 86), body.subarray(0, 86));
});

test("aes128gcm payload: another device can't read it", () => {
  const a = makeDevice();
  const b = makeDevice();
  const body = encryptPayload("secret", a.keys);
  assert.throws(() => decrypt(body, b));
});

test("bad subscription keys are refused", () => {
  assert.throws(() => encryptPayload("x", { p256dh: b64u(Buffer.alloc(10)), auth: b64u(Buffer.alloc(16)) }));
  assert.throws(() => encryptPayload("x", { p256dh: makeDevice().keys.p256dh, auth: "" }));
});

test("VAPID JWT: ES256, the push service origin as audience, verifiable with the public key", () => {
  const keys = generateVapidKeys();
  assert.equal(fromB64u(keys.publicKey).length, 65);
  assert.equal(fromB64u(keys.privateKey).length, 32);
  const now = Date.parse("2026-12-23T12:00:00Z");
  const jwt = vapidJwt({ audience: "https://fcm.googleapis.com", subject: "mailto:support@apexworkwear.ca", ...keys, now });
  const [h, c, s] = jwt.split(".");
  assert.deepEqual(JSON.parse(fromB64u(h)), { typ: "JWT", alg: "ES256" });
  const claims = JSON.parse(fromB64u(c));
  assert.equal(claims.aud, "https://fcm.googleapis.com");
  assert.equal(claims.sub, "mailto:support@apexworkwear.ca");
  assert.equal(claims.exp, now / 1000 + 12 * 3600);
  assert.equal(fromB64u(s).length, 64); // raw r||s, not DER
  const pub = fromB64u(keys.publicKey);
  const key = crypto.createPublicKey({ key: { kty: "EC", crv: "P-256", x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33)) }, format: "jwk" });
  assert.ok(crypto.verify("sha256", Buffer.from(`${h}.${c}`), { key, dsaEncoding: "ieee-p1363" }, fromB64u(s)));
});

test("VAPID config needs both keys of the right size", () => {
  const keys = generateVapidKeys();
  assert.equal(vapidConfig({}), null);
  assert.equal(vapidConfig({ APEX_VAPID_PUBLIC_KEY: keys.publicKey }), null);
  assert.equal(vapidConfig({ APEX_VAPID_PUBLIC_KEY: "abc", APEX_VAPID_PRIVATE_KEY: keys.privateKey }), null);
  const cfg = vapidConfig({ APEX_VAPID_PUBLIC_KEY: keys.publicKey, APEX_VAPID_PRIVATE_KEY: keys.privateKey });
  assert.equal(cfg.publicKey, keys.publicKey);
  assert.match(cfg.subject, /^mailto:/);
});

test("alert types come from the alert ids", () => {
  assert.equal(alertTypeOf({ id: "paid:abc" }), "paid");
  assert.equal(alertTypeOf({ id: "art:abc" }), "artwork");
  assert.equal(alertTypeOf({ id: "ss:abc:1" }), "ss");
  assert.equal(alertTypeOf({ id: "ship:abc:1" }), "shipping");
  assert.equal(alertTypeOf({ id: "abandoned:2026-12-23" }), "abandoned");
  assert.equal(alertTypeOf({ id: "sync:1" }), "sync");
  assert.equal(alertTypeOf({ id: "other:1" }), null);
  assert.deepEqual(cleanTypes(["paid", "nope", "paid"]), ["paid"]);
  assert.equal(cleanTypes(undefined).length, 6);
});

test("area filtering: only full admins get order, shipping and sync alerts", () => {
  const alert = { id: "paid:1" };
  assert.equal(mayReceive({ areas: ["admin"] }, alert), true);
  assert.equal(mayReceive({ areas: ["merchant"] }, alert), false); // limited staff
  assert.equal(mayReceive({ areas: [] }, alert), false);
  assert.equal(mayReceive({ areas: ["admin"], types: ["artwork"] }, alert), false); // switch off
  assert.deepEqual(areasFor({ isAdmin: true, staff: ["merchant"] }), ["admin"]);
  assert.deepEqual(areasFor({ isAdmin: false, staff: ["merchant", "admin"] }), ["merchant"]);
});

test("lock-screen text: order code + first name only, never amounts or emails", () => {
  const p = pushPayloadOf({ id: "paid:1", title: "New paid order AWM-XHqQFb8", body: "Jordan · Apparel · test order", href: "/admin/orders/apparel/1" });
  assert.deepEqual(p, { title: "New order AWM-XHqQFb8", body: "Jordan", url: "/admin/orders/apparel/1", tag: "paid:1" });
  const ss = pushPayloadOf({ id: "ss:1:2", title: "S&S order accepted: AWM-1", body: "S&S #123456", href: "/admin/orders/apparel/1" });
  assert.equal(ss.title, "Apparel order update AWM-1");
  assert.equal(ss.body, "Tap to open.");
  const odd = pushPayloadOf({ id: "paid:2", title: "Paid $71.70 jordan@example.com", body: "x", href: "https://evil.example/admin" });
  assert.doesNotMatch(odd.title, /\$|@/);
  assert.equal(odd.url, "/admin");
  assert.equal(safeAdminUrl("//evil.example/admin"), "/admin");
  assert.equal(safeAdminUrl("/admin/orders?type=print&order=1"), "/admin/orders?type=print&order=1");
  assert.equal(safeAdminUrl("/account"), "/admin");
});

test("only real browser push services are accepted as endpoints", () => {
  const { keys } = makeDevice();
  assert.ok(cleanSubscription({ endpoint: "https://fcm.googleapis.com/fcm/send/abc", keys }));
  assert.ok(cleanSubscription({ endpoint: "https://web.push.apple.com/QW1", keys }));
  assert.ok(cleanSubscription({ endpoint: "https://updates.push.services.mozilla.com/wpush/v2/x", keys }));
  assert.equal(cleanSubscription({ endpoint: "https://evil.example/fcm.googleapis.com", keys }), null);
  assert.equal(cleanSubscription({ endpoint: "http://fcm.googleapis.com/x", keys }), null);
  assert.equal(cleanSubscription({ endpoint: "https://fcm.googleapis.com:8443/x", keys }), null);
  assert.equal(cleanSubscription({ endpoint: "https://169.254.169.254/x", keys }), null);
  assert.equal(cleanSubscription({ endpoint: "https://fcm.googleapis.com/x", keys: { p256dh: keys.p256dh, auth: "short" } }), null);
});

test("planDeliveries: new alerts only, per admin's current access and switches, summary when many", () => {
  const now = Date.parse("2026-12-23T18:00:00Z");
  const iso = (h) => new Date(now - h * 3600e3).toISOString();
  const alerts = [
    { id: "paid:1", title: "New paid order A", body: "Jo · Print", href: "/admin/orders?type=print&order=1", at: iso(1) },
    { id: "art:1", title: "Artwork needs a look: A", body: "Jo · flagged", href: "/admin/orders?type=print&order=1", at: iso(2) },
    { id: "sync:9", title: "Catalogue sync failed", body: "", href: "/admin/sync", at: iso(3) },
    { id: "paid:old", title: "Old", body: "", href: "/admin", at: iso(40) },
  ];
  const subs = [
    { id: "a", uid: "owner", createdAt: iso(100) },
    { id: "b", uid: "owner", createdAt: iso(1.5), types: ["paid", "artwork"] }, // subscribed 1.5 h ago
    { id: "c", uid: "staff", createdAt: iso(100) },
    { id: "d", uid: "gone", createdAt: iso(100) },
  ];
  const { plan, ids } = planDeliveries({
    alerts, subs, already: new Set(["art:1"]), sinceMs: now - 26 * 3600e3,
    accessByUid: { owner: ["admin"], staff: ["merchant"], gone: [] },
  });
  assert.deepEqual(ids, ["paid:1", "sync:9"]);
  const byId = Object.fromEntries(plan.map((p) => [p.sub.id, p.payloads.map((x) => x.tag)]));
  assert.deepEqual(byId, { a: ["paid:1", "sync:9"], b: ["paid:1"] });
  const many = planDeliveries({ alerts: Array.from({ length: 8 }, (_, i) => ({ id: `paid:${i}`, title: "t", at: iso(1) })), subs: [subs[0]], accessByUid: { owner: ["admin"] }, max: 5 });
  assert.equal(many.plan[0].payloads.length, 1);
  assert.equal(many.plan[0].payloads[0].title, "8 new alerts");
});

test("sendPush posts an encrypted body with VAPID auth; 410 means the device is gone", async () => {
  const device = makeDevice();
  const vapid = { ...generateVapidKeys(), subject: "mailto:support@apexworkwear.ca" };
  const calls = [];
  const fetchImpl = async (url, init) => { calls.push({ url, init }); return { ok: false, status: 410 }; };
  const sub = { endpoint: "https://fcm.googleapis.com/fcm/send/abc", keys: device.keys };
  const r = await sendPush(sub, { title: "Hi" }, { vapid, fetchImpl });
  assert.deepEqual(r, { ok: false, status: 410, gone: true });
  const { init } = calls[0];
  assert.equal(init.method, "POST");
  assert.equal(init.headers["Content-Encoding"], "aes128gcm");
  assert.match(init.headers.Authorization, new RegExp(`^vapid t=[\\w-]+\\.[\\w-]+\\.[\\w-]+, k=${vapid.publicKey}$`));
  assert.equal(JSON.parse(fromB64u(init.headers.Authorization.split("t=")[1].split(".")[1])).aud, "https://fcm.googleapis.com");
  assert.equal(JSON.parse(decrypt(init.body, device).text).title, "Hi");
  // An endpoint that isn't a push service is never called.
  const r2 = await sendPush({ endpoint: "https://evil.example/x", keys: device.keys }, { title: "x" }, { vapid, fetchImpl });
  assert.equal(r2.gone, true);
  assert.equal(calls.length, 1);
});

test("lock-screen text never names a supplier (bell titles are not passed through)", () => {
  const alerts = [
    { id: "paid:1", title: "New paid order AWM-1234567", body: "Jordan · Apparel · test order" },
    { id: "art:1", title: "Artwork needs a look: 10452", body: "Sam · Supplier proof waiting for approval" },
    { id: "ss:1:2", title: "S&S order accepted: AWM-1234567", body: "S&S #123456" },
    { id: "ss:1:3", title: "S&S test order placed: AWM-1234567", body: "S&S #123456 · test, cancelled by S&S" },
    { id: "ship:1:2", title: "Shipping label needs a check: AWM-1234567", body: "eShipper didn't confirm the label." },
    { id: "ship:1:3", title: "Test label made: 10452", body: "UPS Ground" },
    { id: "abandoned:2026-12-23", title: "3 abandoned checkouts", body: "Started today" },
    { id: "sync:1", title: "Catalogue sync failed", body: "Open Sync operations for details." },
    { id: "sync:2", title: "SinaLite sync via Stripe Huuneh eShipper", body: "x" },
  ];
  for (const a of alerts) {
    const p = pushPayloadOf(a);
    assert.doesNotMatch(JSON.stringify(p), /S&S|SinaLite|eShipper|Stripe|Huuneh/i, a.id);
  }
  assert.equal(pushPayloadOf(alerts[4]).title, "Shipping update AWM-1234567");
  assert.equal(pushPayloadOf(alerts[6]).title, "Abandoned checkouts");
  assert.equal(pushPayloadOf(alerts[7]).title, "Catalogue sync problem");
  assert.equal(orderCodeFromTitle("Label made: <script>"), "");
});

test("a device saved by another admin is never taken over; device cap per admin", () => {
  assert.equal(checkSave({ uid: "a", existingUid: null, ownCount: 0 }), null);
  assert.equal(checkSave({ uid: "a", existingUid: "a", ownCount: MAX_DEVICES_PER_ADMIN }), null); // refresh own device
  assert.equal(checkSave({ uid: "a", existingUid: "b", ownCount: 0 })?.code, "owned");
  const tooMany = checkSave({ uid: "a", existingUid: null, ownCount: MAX_DEVICES_PER_ADMIN });
  assert.equal(tooMany?.status, 409);
  assert.equal(tooMany?.code, "too-many");
});

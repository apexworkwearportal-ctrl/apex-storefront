// node --test tests/integrations-b2.test.mjs
// Admin → Integrations → Backblaze B2: secrets never returned, masked display, admin-only routes,
// and admin-only uploads to orders/. Runs the real route handlers in a temporary folder with a fake
// Firebase Auth (no network, nothing written outside the temp folder).
import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { registerHooks } from "node:module";

const root = new URL("../", import.meta.url);
const fakeFirebase = `data:text/javascript,${encodeURIComponent(`
  const tokens = { "admin-token": { uid: "a1", admin: true }, "user-token": { uid: "u1" } };
  export const adminAuth = { verifyIdToken: async (t) => { if (tokens[t]) return tokens[t]; throw new Error("bad token"); } };
  export const adminDb = null;
  export default {};
`)}`;
const fakeEshipper = `data:text/javascript,${encodeURIComponent("export const resetEshipperToken = () => {}; export const testEshipperLogin = async () => ({ ok: false, reason: 'not_configured' });")}`;
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "@/lib/firebase-admin" || specifier.endsWith("/lib/firebase-admin.js")) return { url: fakeFirebase, shortCircuit: true };
    if (specifier === "@/lib/eshipper") return { url: fakeEshipper, shortCircuit: true };
    if (specifier.startsWith("@/")) {
      const p = specifier.slice(2);
      return next(new URL(/\.[cm]?js$/.test(p) ? p : `${p}.js`, root).href, context);
    }
    return next(specifier, context);
  },
});

// Everything the store writes goes to a temp folder (it uses process.cwd()/.data on this computer).
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "apex-b2-test-"));
const startDir = process.cwd();
process.chdir(tmp);
after(() => { process.chdir(startDir); fs.rmSync(tmp, { recursive: true, force: true }); });
process.env.SETTINGS_ENCRYPTION_KEY = "test-encryption-key-for-integrations-0123456789";
for (const k of ["B2_KEY_ID", "B2_APPLICATION_KEY", "B2_BUCKET", "B2_ENDPOINT", "B2_REGION"]) delete process.env[k];

const integrations = await import("../app/api/admin/integrations/route.js");
const b2Test = await import("../app/api/admin/integrations/b2-test/route.js");
const uploadStart = await import("../app/api/upload/start/route.js");

const KEY_ID = "004a1b2c3d4e5f60000000001";
const APP_KEY = "K004SuperSecretApplicationKeyZ9wq";
const call = (handler, { method = "GET", token, body, url = "https://x/api/admin/integrations" } = {}) => handler(new Request(url, {
  method,
  headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), "Content-Type": "application/json" },
  body: body === undefined ? undefined : JSON.stringify(body),
}));
const quiet = async (fn) => {
  const { warn, error, log } = console;
  console.warn = () => {}; console.error = () => {}; console.log = () => {};
  try { return await fn(); } finally { console.warn = warn; console.error = error; console.log = log; }
};

test("integrations routes are full-admin only", async () => {
  assert.equal((await call(integrations.GET)).status, 401);
  assert.equal((await call(integrations.GET, { token: "nope" })).status, 401);
  assert.equal((await call(integrations.GET, { token: "user-token" })).status, 403);
  assert.equal((await call(integrations.POST, { method: "POST", token: "user-token", body: { b2KeyId: KEY_ID } })).status, 403);
  assert.equal((await call(integrations.DELETE, { method: "DELETE", url: "https://x/api/admin/integrations?field=b2ApplicationKey" })).status, 401);
  assert.equal((await call(b2Test.POST, { method: "POST" })).status, 401);
  assert.equal((await call(b2Test.POST, { method: "POST", token: "user-token" })).status, 403);
});

test("B2 settings: saved encrypted, never returned, masked to the last 4", async () => {
  // Invalid values are refused (and not echoed).
  let r = await call(integrations.POST, { method: "POST", token: "admin-token", body: { b2Endpoint: "https://169.254.169.254/latest" } });
  assert.equal(r.status, 400);
  assert.doesNotMatch(JSON.stringify(await r.json()), /169\.254/);

  r = await quiet(() => call(integrations.POST, { method: "POST", token: "admin-token", body: { b2KeyId: KEY_ID, b2ApplicationKey: APP_KEY, b2Bucket: "apex-customer-art", b2Endpoint: "https://s3.us-west-004.backblazeb2.com", b2Region: "us-west-004" } }));
  const saved = await r.json();
  assert.equal(r.status, 200, JSON.stringify(saved));
  const text = JSON.stringify(saved);
  assert.doesNotMatch(text, new RegExp(APP_KEY));
  assert.doesNotMatch(text, new RegExp(KEY_ID));
  assert.equal(saved.b2ApplicationKey.ending, "••••wq".replace("wq", APP_KEY.slice(-4)));
  assert.equal(saved.b2ApplicationKey.source, "settings");
  assert.equal(saved.b2KeyId.ending, `••••${KEY_ID.slice(-4)}`);
  assert.equal(saved.b2Bucket.display, "apex-customer-art");
  assert.equal(saved.b2Region.display, "us-west-004");
  assert.equal(saved.b2, "settings");

  // GET shows the same masked status; the file on disk holds only ciphertext.
  const status = await (await call(integrations.GET, { token: "admin-token" })).json();
  assert.doesNotMatch(JSON.stringify(status), new RegExp(APP_KEY));
  const onDisk = fs.readFileSync(path.join(tmp, ".data", "integration-secrets-local.json"), "utf8");
  assert.doesNotMatch(onDisk, new RegExp(APP_KEY));
  assert.doesNotMatch(onDisk, new RegExp(KEY_ID));
  assert.match(JSON.parse(onDisk).b2ApplicationKey, /^enc:v1:/);

  // Clearing one setting: B2 is then "none" (all five or nothing), never a mix with the environment.
  r = await call(integrations.DELETE, { method: "DELETE", token: "admin-token", url: "https://x/api/admin/integrations?field=b2Bucket" });
  const cleared = await r.json();
  assert.equal(cleared.b2, "none");
  assert.equal(cleared.b2KeyId.ignored, true);
});

test("B2 test button: read-only, plain messages, no secrets", async () => {
  const r = await call(b2Test.POST, { method: "POST", token: "admin-token" });
  const d = await r.json();
  assert.equal(d.ok, false);
  assert.match(d.message, /aren't all saved/);
  assert.doesNotMatch(JSON.stringify(d), new RegExp(APP_KEY));
});

test("upload start: purpose admin needs an admin; customers always get pending/", async () => {
  const body = { name: "a.png", size: 1000, type: "image/png", purpose: "admin" };
  const url = "https://x/api/upload/start";
  assert.equal((await quiet(() => call(uploadStart.POST, { method: "POST", body, url }))).status, 401);
  assert.equal((await quiet(() => call(uploadStart.POST, { method: "POST", body, url, token: "user-token" }))).status, 403);
  let r = await quiet(() => call(uploadStart.POST, { method: "POST", body, url, token: "admin-token" }));
  const admin = await r.json();
  assert.equal(r.status, 200, JSON.stringify(admin));
  assert.match(admin.key, /^orders\//);
  assert.match(admin.url, /^\/api\/upload\/local-part\?t=/); // no B2 settings on this computer: the local store
  r = await quiet(() => call(uploadStart.POST, { method: "POST", body: { ...body, purpose: "artwork" }, url }));
  assert.match((await r.json()).key, /^pending\//);
});

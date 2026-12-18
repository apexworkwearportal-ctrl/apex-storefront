// node --test tests/upload-artwork.test.mjs   (artwork uploads: rules, tokens, rate limits, the browser helper; no network)
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  FILE_TOO_BIG_MESSAGE, MAX_ARTWORK_BYTES, MB, PART_SIZE, SINGLE_PUT_MAX_BYTES, SVG_MAX_BYTES, SVG_TOO_BIG_MESSAGE,
  UPLOAD_FAILED_MESSAGE, WRONG_TYPE_MESSAGE, artworkContentType, artworkFileRef, checkArtwork, isArtworkKey, isFileRef,
  objectKey, planParts, safeFileName, sniffArtworkType,
} from "../lib/upload-rules.js";
import { fileSig, fileSigOk, fileUrl, refFromLink, signToken, uploadSecret, verifyToken } from "../lib/upload-token.js";
import { clientIp, createRateLimiter } from "../lib/rate-limit.js";
import { UPLOAD_CANCELLED_MESSAGE, UNSAFE_SVG_MESSAGE, readJsonResponse, uploadArtwork } from "../lib/upload-artwork.js";

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPG = [0xff, 0xd8, 0xff, 0xe0];
const PDF = [...Buffer.from("%PDF-1.7\n")];
const ID = "abcDEF1234567890abcDEF12";

/** A File-like object of any size without allocating it: only the first bytes are real. */
function fakeFile({ name = "logo.png", type = "image/png", size = 300 * 1024, head = PNG } = {}) {
  return {
    name, type, size,
    slice: (a, b) => {
      const part = { size: Math.min(size, b ?? size) - a, arrayBuffer: async () => new Uint8Array(head.slice(a, b)).buffer };
      return part;
    },
    arrayBuffer: async () => new Uint8Array(head).buffer,
  };
}
const jsonRes = (status, body) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const textRes = (status, text) => new Response(text, { status, headers: { "Content-Type": "text/plain" } });
const quiet = async (fn) => {
  const { warn, error } = console;
  console.warn = () => {}; console.error = () => {};
  try { return await fn(); } finally { console.warn = warn; console.error = error; }
};

// ---------------------------------------------------------------------------------------------
// rules

test("limits and messages: no minimum, 500 MB maximum, SVG 20 MB", () => {
  assert.equal(MAX_ARTWORK_BYTES, 500 * 1024 * 1024);
  assert.equal(FILE_TOO_BIG_MESSAGE, "This file is too big (over 500 MB). Please email it to support@apexworkwear.ca and mention your order.");
  assert.equal(checkArtwork({ size: MAX_ARTWORK_BYTES + 1, type: "application/pdf", name: "a.pdf" }).message, FILE_TOO_BIG_MESSAGE);
  assert.equal(checkArtwork({ size: MAX_ARTWORK_BYTES, type: "application/pdf", name: "a.pdf" }).ok, true);
  assert.equal(checkArtwork({ size: 1, type: "image/png", name: "tiny.png" }).ok, true); // no minimum
  assert.equal(checkArtwork({ size: 50 * 1024, type: "image/png", name: "logo.png" }).ok, true);
  assert.equal(SVG_MAX_BYTES, 20 * MB);
  assert.equal(checkArtwork({ size: 21 * MB, type: "image/svg+xml", name: "a.svg" }).message, SVG_TOO_BIG_MESSAGE);
  assert.equal(checkArtwork({ size: 0, type: "image/png", name: "a.png" }).code, "empty");
});

test("types: pdf, png, jpg / jpeg, svg only", () => {
  assert.equal(artworkContentType("image/png", "a.png"), "image/png");
  assert.equal(artworkContentType("image/jpg", "a.JPG"), "image/jpeg");
  assert.equal(artworkContentType("image/jpeg", "a.jpeg"), "image/jpeg");
  assert.equal(artworkContentType("application/pdf", "art.pdf"), "application/pdf");
  assert.equal(artworkContentType("image/svg+xml", "logo.svg"), "image/svg+xml");
  assert.equal(artworkContentType("", "a.svg"), "image/svg+xml");
  assert.equal(artworkContentType("image/webp", "a.webp"), null);
  assert.equal(artworkContentType("image/gif", "a.png"), null);
  assert.equal(artworkContentType("image/png", "a.pdf"), null); // mismatched extension
  assert.equal(artworkContentType("text/html", "a.html"), null);
  assert.equal(artworkContentType("", "a.ai"), null);
  assert.equal(checkArtwork({ size: 5, type: "text/html", name: "a.html" }).message, WRONG_TYPE_MESSAGE);
});

test("magic bytes (PDF, PNG, JPEG, SVG)", () => {
  assert.equal(sniffArtworkType(PNG), "image/png");
  assert.equal(sniffArtworkType(JPG), "image/jpeg");
  assert.equal(sniffArtworkType([0, 0, ...PDF]), "application/pdf");
  assert.equal(sniffArtworkType([0xef, 0xbb, 0xbf, 0x0a, ...PDF]), "application/pdf");
  // "%PDF-" must come first: a gzip header with "%PDF-1.7" in its comment field is not a PDF.
  assert.equal(sniffArtworkType([0x1f, 0x8b, 0x08, 0x10, 0, 0, 0, 0, 0, 0x03, ...Buffer.from("%PDF-1.7\0")]), null);
  assert.equal(sniffArtworkType([...Buffer.from("<html>"), ...PDF]), null);
  assert.equal(sniffArtworkType([...Buffer.from("RIFF\0\0\0\0WEBPVP8 ")]), null);
  assert.equal(sniffArtworkType([...Buffer.from("<html><svg></svg>")]), null);
  assert.equal(sniffArtworkType([...Buffer.from("\uFEFF \n<?xml version=\"1.0\"?><svg xmlns=\"http://www.w3.org/2000/svg\"/>")]), "image/svg+xml");
  assert.equal(sniffArtworkType([...Buffer.from("<!-- made by x --><svg width=\"1\"/>")]), "image/svg+xml");
  assert.equal(sniffArtworkType([...Buffer.from("<?xml version=\"1.0\"?><html/>")]), null); // no <svg in the first 4 KB
});

test("object keys: pending/ and orders/ + <yyyy-mm>/<24-char id>/<safe name>", () => {
  assert.equal(safeFileName("My Logo (final)!!.PNG"), "My-Logo-final.png");
  assert.equal(safeFileName("../../etc/passwd", "application/pdf"), "passwd.pdf");
  assert.equal(safeFileName("logo.png", "image/jpeg"), "logo.jpg"); // the extension follows the checked type
  assert.equal(safeFileName("évènement.svg", "image/svg+xml"), "evenement.svg");
  const ref = artworkFileRef("art.pdf", "application/pdf", { now: new Date("2026-12-17T12:00:00Z"), id: ID });
  assert.equal(ref, `2026-12/${ID}/art.pdf`);
  assert.match(artworkFileRef("a b.png", "image/png"), /^\d{4}-\d{2}\/[A-Za-z0-9]{24}\/a-b\.png$/);
  assert.equal(objectKey("pending", ref), `pending/2026-12/${ID}/art.pdf`);
  assert.equal(objectKey("orders", ref), `orders/2026-12/${ID}/art.pdf`);
  assert.throws(() => objectKey("artwork", ref));
  assert.equal(isArtworkKey(`pending/${ref}`), true);
  assert.equal(isArtworkKey(`orders/${ref}`), true);
  assert.equal(isArtworkKey(`artwork/${ref}`), false);
  assert.equal(isArtworkKey(`pending/2026-12/${ID}/../x.pdf`), false);
  assert.equal(isFileRef(`2026-12/${ID}/a.exe`), false);
  assert.equal(isFileRef(`2026-12/short/a.pdf`), false);
});

test("multipart maths: single PUT up to 25 MB, 16 MB parts above", () => {
  assert.equal(SINGLE_PUT_MAX_BYTES, 25 * MB);
  assert.equal(PART_SIZE, 16 * MB);
  const small = planParts(0.1 * MB);
  assert.equal(small.multipart, false);
  assert.deepEqual(small.parts, [{ partNumber: 1, start: 0, end: Math.floor(0.1 * MB), size: Math.floor(0.1 * MB) }]);
  const at25 = planParts(25 * MB);
  assert.equal(at25.multipart, false);
  assert.equal(at25.parts.length, 1);
  const at26 = planParts(26 * MB);
  assert.equal(at26.multipart, true);
  assert.deepEqual(at26.parts.map((p) => p.size), [16 * MB, 10 * MB]);
  const max = planParts(500 * MB);
  assert.equal(max.parts.length, 32);
  assert.equal(max.parts.at(-1).size, 4 * MB);
  assert.ok(max.parts.slice(0, -1).every((p) => p.size === 16 * MB && p.size >= 5 * MB));
  assert.equal(max.parts.reduce((n, p) => n + p.size, 0), 500 * MB);
  // contiguous
  max.parts.forEach((p, i) => assert.equal(p.start, i * 16 * MB));
});

// ---------------------------------------------------------------------------------------------
// tokens

test("upload tokens: signed, expiring, tamper-proof, one kind can't pass as another", () => {
  const secret = "apex-upload:test-secret";
  const t = signToken("upload", { k: `pending/2026-12/${ID}/a.pdf`, s: 10, t: "application/pdf", u: null }, secret, { now: 1000, ttlMs: 5000 });
  assert.equal(verifyToken("upload", t, secret, 2000).k, `pending/2026-12/${ID}/a.pdf`);
  assert.equal(verifyToken("upload", t, secret, 7000), null); // expired
  assert.equal(verifyToken("upload", t, "other", 2000), null);
  assert.equal(verifyToken("part", t, secret, 2000), null); // kind separation
  const [body, sig] = t.split(".");
  const forged = Buffer.from(JSON.stringify({ k: `orders/2026-12/${ID}/a.pdf`, s: 10, t: "application/pdf", exp: 99999 })).toString("base64url");
  assert.equal(verifyToken("upload", `${forged}.${sig}`, secret, 2000), null);
  assert.equal(verifyToken("upload", `${body}.${sig}x`, secret, 2000), null);
  assert.equal(verifyToken("upload", `${body}.${sig}.x`, secret, 2000), null);
  assert.equal(verifyToken("upload", "", secret, 2000), null);
  assert.equal(verifyToken("upload", t, "", 2000), null);
  assert.throws(() => signToken("upload", {}, "", { ttlMs: 1 }));
});

test("file links: HMAC over the ref, no prefix, refFromLink only accepts ours", () => {
  const secret = "apex-upload:s";
  const ref = `2026-12/${ID}/logo.png`;
  const url = fileUrl(ref, secret, "https://www.apexworkwear.ca");
  assert.match(url, /^https:\/\/www\.apexworkwear\.ca\/api\/upload\/file\?f=2026-12%2F[A-Za-z0-9]{24}%2Flogo\.png&sig=[\w-]{32}$/);
  assert.equal(fileSigOk(ref, fileSig(ref, secret), secret), true);
  assert.equal(fileSigOk(`2026-12/${ID}/other.png`, fileSig(ref, secret), secret), false);
  assert.equal(refFromLink(url, secret), ref);
  assert.equal(refFromLink(fileUrl(ref, secret), secret), ref); // relative
  assert.equal(refFromLink(url.replace(/sig=.{4}/, "sig=AAAA"), secret), null);
  assert.equal(refFromLink(url, ""), ref); // no secret: format only
  assert.equal(refFromLink("https://res.cloudinary.com/demo/image/upload/v1/apex-artwork/x.png", secret), null);
  assert.equal(refFromLink("https://firebasestorage.googleapis.com/v0/b/x/o/a?alt=media", secret), null);
  assert.equal(refFromLink("https://evil.example/api/upload/files?f=x", secret), null);
  const LONG = "x".repeat(32);
  assert.equal(uploadSecret({ env: {} }), "");
  assert.equal(uploadSecret({ env: { UPLOAD_SIGNING_SECRET: LONG } }), `apex-upload:${LONG}`);
  // live: no short secret, no borrowing another secret (rotating it would break every link)
  assert.equal(uploadSecret({ env: { UPLOAD_SIGNING_SECRET: "short" } }), "");
  assert.equal(uploadSecret({ env: { CRON_SECRET: "c".repeat(40) } }), "");
  // this computer: the old fallbacks still work
  assert.equal(uploadSecret({ env: { CRON_SECRET: "c" }, allowProcessKey: true }), "apex-upload:c");
  assert.equal(uploadSecret({ env: { UPLOAD_SIGNING_SECRET: "x" }, allowProcessKey: true }), "apex-upload:x");
  assert.match(uploadSecret({ env: {}, allowProcessKey: true }), /^apex-upload:[0-9a-f]{64}$/);
});

test("rate limiter: per key, per window, with a cost", () => {
  let t = 0;
  const rl = createRateLimiter({ limit: 30, windowMs: 600_000, now: () => t });
  for (let i = 0; i < 30; i++) assert.equal(rl.hit("1.2.3.4").ok, true);
  const no = rl.hit("1.2.3.4");
  assert.equal(no.ok, false);
  assert.equal(no.retryAfterSec, 600);
  assert.equal(rl.hit("5.6.7.8").ok, true);
  t = 600_001;
  assert.equal(rl.hit("1.2.3.4").ok, true);
  const bytes = createRateLimiter({ limit: 1000, windowMs: 1000, now: () => 0 });
  assert.equal(bytes.hit("ip", 600).ok, true);
  assert.equal(bytes.hit("ip", 600).ok, false);
  assert.equal(clientIp(new Request("http://x/", { headers: { "x-forwarded-for": "9.9.9.9, 10.0.0.1" } })), "9.9.9.9");
  assert.equal(clientIp(new Request("http://x/", { headers: { "x-real-ip": "8.8.8.8", "x-forwarded-for": "9.9.9.9" } })), "8.8.8.8");
  assert.equal(clientIp(new Request("http://x/")), "unknown");
});

// ---------------------------------------------------------------------------------------------
// the browser helper

/** A fake XMLHttpRequest: each PUT reports progress in two steps, then answers from `plan(url, n)`. */
function fakeXhr(plan) {
  const log = [];
  const conc = { active: 0, max: 0 };
  class X {
    constructor() { this.upload = {}; this.headers = {}; this.status = 0; }
    open(method, url) { this.method = method; this.url = url; }
    setRequestHeader(k, v) { this.headers[k] = v; }
    getResponseHeader(k) { return k.toLowerCase() === "etag" ? this.etag || null : null; }
    abort() { this.aborted = true; queueMicrotask(() => this.onabort?.()); }
    send(body) {
      const n = log.filter((l) => l.url === this.url).length + 1;
      log.push({ url: this.url, size: body.size, headers: this.headers, n });
      const r = plan(this.url, n, body);
      if (r === "hang") return;
      conc.active += 1;
      conc.max = Math.max(conc.max, conc.active);
      setTimeout(() => {
        if (this.aborted) return;
        this.upload.onprogress?.({ lengthComputable: true, loaded: Math.floor(body.size / 2), total: body.size });
        setTimeout(() => {
          if (this.aborted) return;
          conc.active -= 1;
          if (r.network) return this.onerror?.();
          this.upload.onprogress?.({ lengthComputable: true, loaded: body.size, total: body.size });
          this.status = r.status;
          this.etag = r.etag;
          this.onload?.();
        }, 1);
      }, 1);
    }
  }
  return { X, log, conc };
}

/** A fake fetch for /api/upload/{start,complete,abort}. */
function fakeApi({ start, complete, onAbort } = {}) {
  const calls = [];
  const fetch = async (url, init) => {
    const body = init?.body ? JSON.parse(init.body) : null;
    calls.push({ url, body });
    if (url === "/api/upload/start") return start(body);
    if (url === "/api/upload/complete") return complete(body);
    if (url === "/api/upload/abort") { onAbort?.(body); return jsonRes(200, { ok: true }); }
    throw new Error(`unexpected ${url}`);
  };
  return { fetch, calls };
}
const done = (size, contentType = "application/pdf") => jsonRes(200, { ok: true, key: `pending/2026-12/${ID}/a.pdf`, ref: `2026-12/${ID}/a.pdf`, size, contentType, verifiedAt: "2026-12-17T00:00:00.000Z", url: `https://www.apexworkwear.ca/api/upload/file?f=x&sig=y`, path: "/api/upload/file?f=x&sig=y" });

test("refuses too-big / wrong files before any network call", async () => {
  const fetch = () => assert.fail("no request expected");
  await assert.rejects(uploadArtwork(fakeFile({ size: 501 * MB, type: "application/pdf", name: "a.pdf", head: PDF }), { deps: { fetch } }), { message: FILE_TOO_BIG_MESSAGE, code: "too_big" });
  await assert.rejects(uploadArtwork(fakeFile({ name: "a.gif", type: "image/gif" }), { deps: { fetch } }), { message: WRONG_TYPE_MESSAGE });
  await assert.rejects(uploadArtwork(fakeFile({ head: [...Buffer.from("<html><body>")] }), { deps: { fetch } }), { message: WRONG_TYPE_MESSAGE }); // says PNG, isn't
  await assert.rejects(uploadArtwork(null, { deps: { fetch } }), /choose a file/);
  const evil = [...Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>')];
  await assert.rejects(uploadArtwork(fakeFile({ name: "x.svg", type: "image/svg+xml", size: evil.length, head: evil }), { deps: { fetch } }), { message: UNSAFE_SVG_MESSAGE, code: "unsafe_svg" });
});

test("single PUT: Content-Type locked, progress 0 → 100, then verifying and done", async () => {
  const size = 2 * MB;
  const api = fakeApi({
    start: (b) => {
      assert.deepEqual(b, { name: "Art.pdf", size, type: "application/pdf", purpose: "artwork" });
      return jsonRes(200, { key: "k", multipart: false, partSize: size, url: "https://s3.us-west-004.backblazeb2.com/b/pending/x?sig", token: "T" });
    },
    complete: (b) => { assert.deepEqual(b, { token: "T" }); return done(size); },
  });
  const { X, log } = fakeXhr(() => ({ status: 200, etag: '"e1"' }));
  const events = [];
  const out = await uploadArtwork(fakeFile({ name: "Art.pdf", type: "application/pdf", size, head: PDF }), {
    onProgress: (p, info) => events.push([p, info.phase]),
    deps: { fetch: api.fetch, XMLHttpRequest: X, sleep: async () => {} },
  });
  assert.equal(log.length, 1);
  assert.equal(log[0].headers["Content-Type"], "application/pdf");
  assert.equal(out.url, "https://www.apexworkwear.ca/api/upload/file?f=x&sig=y");
  assert.equal(out.storage, "b2");
  assert.equal(out.name, "Art.pdf");
  assert.deepEqual(events[0], [0, "uploading"]);
  assert.ok(events.some(([p, ph]) => ph === "uploading" && p === 50));
  assert.deepEqual(events.slice(-2), [[100, "verifying"], [100, "done"]]);
  assert.ok(events.every(([p], i) => i === 0 || p >= events[i - 1][0])); // never goes back
});

test("multipart: 3 at a time, each part retried with backoff, progress combined, ETags sent", async () => {
  const size = 70 * MB; // 5 parts of 16 MB (last 6 MB)
  const urls = Array.from({ length: 5 }, (_, i) => `https://s3.example/part${i + 1}`);
  let completed;
  const api = fakeApi({
    start: () => jsonRes(200, { key: "k", multipart: true, uploadId: "U", partSize: 16 * MB, urls, token: "T" }),
    complete: (b) => { completed = b; return done(size); },
  });
  const { X, log, conc } = fakeXhr((url, n) => {
    if (url.endsWith("part2") && n <= 2) return { status: 503 }; // fails twice, then works
    if (url.endsWith("part4") && n === 1) return { network: true };
    return { status: 200, etag: `"etag-${url.slice(-1)}"` };
  });
  const sleeps = [];
  const pcts = [];
  const out = await uploadArtwork(fakeFile({ name: "big.pdf", type: "application/pdf", size, head: PDF }), {
    onProgress: (p) => pcts.push(p),
    deps: { fetch: api.fetch, XMLHttpRequest: X, sleep: async (ms) => { sleeps.push(ms); } },
  });
  assert.equal(out.size, size);
  assert.ok(conc.max <= 3 && conc.max >= 2, `at most 3 parts at once (saw ${conc.max})`);
  assert.deepEqual(completed.parts, [1, 2, 3, 4, 5].map((n) => ({ partNumber: n, etag: `"etag-${n}"` })));
  assert.equal(log.filter((l) => l.url.endsWith("part2")).length, 3);
  assert.deepEqual(log.filter((l) => l.url.endsWith("part5"))[0].size, 6 * MB);
  assert.ok(log.every((l) => !l.headers["Content-Type"])); // parts carry no type
  assert.deepEqual(sleeps.sort((a, b) => a - b), [500, 500, 1000]);
  assert.ok(pcts.every((p) => p >= 0 && p <= 100));
  assert.equal(pcts.at(-1), 100);
});

test("a part that keeps failing: gives up after 3 retries, aborts on the server", async () => {
  let aborted = null;
  const api = fakeApi({
    start: () => jsonRes(200, { key: "k", multipart: true, uploadId: "U", partSize: 16 * MB, urls: ["u1", "u2"], token: "T" }),
    complete: () => assert.fail("no complete"),
    onAbort: (b) => { aborted = b; },
  });
  const { X, log } = fakeXhr((url) => (url === "u2" ? { status: 500 } : { status: 200, etag: '"e"' }));
  await quiet(() => assert.rejects(uploadArtwork(fakeFile({ name: "a.pdf", type: "application/pdf", size: 30 * MB, head: PDF }), { deps: { fetch: api.fetch, XMLHttpRequest: X, sleep: async () => {} } }), { message: UPLOAD_FAILED_MESSAGE }));
  assert.equal(log.filter((l) => l.url === "u2").length, 4); // 1 + 3 retries
  assert.deepEqual(aborted, { token: "T" });
  // 403 (expired link) is not retried
  const { X: X2, log: log2 } = fakeXhr(() => ({ status: 403 }));
  await quiet(() => assert.rejects(uploadArtwork(fakeFile({ name: "a.pdf", type: "application/pdf", size: MB, head: PDF }), { deps: { fetch: fakeApi({ start: () => jsonRes(200, { multipart: false, url: "u", token: "T" }), complete: () => assert.fail() }).fetch, XMLHttpRequest: X2, sleep: async () => {} } })));
  assert.equal(log2.length, 1);
});

test("multipart without an ETag (bucket CORS not exposing it) fails clearly", async () => {
  const api = fakeApi({ start: () => jsonRes(200, { multipart: true, uploadId: "U", partSize: 16 * MB, urls: ["u1", "u2"], token: "T" }), complete: () => assert.fail() });
  const { X } = fakeXhr(() => ({ status: 200 }));
  await quiet(() => assert.rejects(uploadArtwork(fakeFile({ name: "a.pdf", type: "application/pdf", size: 30 * MB, head: PDF }), { deps: { fetch: api.fetch, XMLHttpRequest: X, sleep: async () => {} } }), { message: UPLOAD_FAILED_MESSAGE }));
});

test("cancel: aborts the PUT and tells the server", async () => {
  let aborted = null;
  const api = fakeApi({ start: () => jsonRes(200, { multipart: false, url: "u", token: "T" }), complete: () => assert.fail(), onAbort: (b) => { aborted = b; } });
  const { X } = fakeXhr(() => "hang");
  const ctrl = new AbortController();
  const p = uploadArtwork(fakeFile({ name: "a.pdf", type: "application/pdf", size: MB, head: PDF }), { signal: ctrl.signal, deps: { fetch: api.fetch, XMLHttpRequest: X, sleep: async () => {} } });
  setTimeout(() => ctrl.abort(), 5);
  await assert.rejects(p, { message: UPLOAD_CANCELLED_MESSAGE, code: "cancelled" });
  assert.deepEqual(aborted, { token: "T" });
});

test("non-JSON answers never surface as a JSON parse error", async () => {
  assert.deepEqual(await readJsonResponse(textRes(413, "Request Entity Too Large")), { ok: false, status: 413, data: null });
  const { X } = fakeXhr(() => ({ status: 200 }));
  const file = () => fakeFile({ name: "a.pdf", type: "application/pdf", size: MB, head: PDF });
  // start answers text
  await quiet(() => assert.rejects(uploadArtwork(file(), { deps: { fetch: async () => textRes(502, "Bad gateway"), XMLHttpRequest: X, sleep: async () => {} } }), { message: UPLOAD_FAILED_MESSAGE }));
  // start answers HTML with 200
  await quiet(() => assert.rejects(uploadArtwork(file(), { deps: { fetch: async () => new Response("<html>", { status: 200 }), XMLHttpRequest: X, sleep: async () => {} } }), { message: UPLOAD_FAILED_MESSAGE }));
  // complete answers text 500 three times
  let n = 0;
  const fetch = async (url) => (url === "/api/upload/start" ? jsonRes(200, { multipart: false, url: "u", token: "T" }) : url === "/api/upload/abort" ? jsonRes(200, {}) : (n++, textRes(500, "oops")));
  await quiet(() => assert.rejects(uploadArtwork(file(), { deps: { fetch, XMLHttpRequest: X, sleep: async () => {} } }), { message: UPLOAD_FAILED_MESSAGE }));
  assert.equal(n, 3);
  // A clear JSON message from our server is passed on (e.g. the 500 MB note, the SVG refusal).
  const fetch2 = async () => jsonRes(413, { error: FILE_TOO_BIG_MESSAGE, code: "too_big" });
  await assert.rejects(uploadArtwork(file(), { deps: { fetch: fetch2, XMLHttpRequest: X } }), { message: FILE_TOO_BIG_MESSAGE, code: "too_big" });
  // network error on start
  await quiet(() => assert.rejects(uploadArtwork(file(), { deps: { fetch: async () => { throw new TypeError("Failed to fetch"); }, XMLHttpRequest: X } }), { message: UPLOAD_FAILED_MESSAGE }));
});

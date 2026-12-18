// node --test tests/upload-flow.test.mjs   (the B2 upload routes' logic, promotion, checkout check; mocked S3, no network)
import { test } from "node:test";
import assert from "node:assert/strict";
import zlib from "node:zlib";
import { createB2Store } from "../lib/b2.js";
import { cleanB2Value, normalizeB2Endpoint, resolveB2Config, safeB2Error } from "../lib/b2-config.js";
import { FILE_CSP, handleAbort, handleComplete, handleFile, handleStart, INCOMPLETE_MESSAGE } from "../lib/upload-flow.js";
import { checkCartUploads, collectUploadRefs, promoteOrderUploads, promoteRefs } from "../lib/upload-promote.js";
import { fileUrl, signToken } from "../lib/upload-token.js";
import { ENCRYPTED_PDF_MESSAGE, FILE_EXPIRED_MESSAGE, FILE_TOO_BIG_MESSAGE, MB, UNSAFE_PDF_MESSAGE, UNSAFE_SVG_MESSAGE, WRONG_TYPE_MESSAGE } from "../lib/upload-rules.js";
import { createRateLimiter } from "../lib/rate-limit.js";

const SECRET = "apex-upload:test";
const ID = "abcDEF1234567890abcDEF12";
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
const PDF = Buffer.from("%PDF-1.7\n1 0 obj << /Type /Catalog >> endobj\n%%EOF\n");
const quiet = async (fn) => {
  const { warn, error, log } = console;
  console.warn = () => {}; console.error = () => {}; console.log = () => {};
  try { return await fn(); } finally { console.warn = warn; console.error = error; console.log = log; }
};

/** An in-memory S3 / B2 that understands the commands lib/b2.js sends. */
function fakeS3({ failOn = {} } = {}) {
  const objects = new Map(); // key → { body: Buffer, type, encoding?, ver }
  let version = 0;
  const stamp = (o) => Object.assign(o, { ver: ++version });
  const etagOf = (o) => `"e${o.ver}"`;
  const precondition = () => err("PreconditionFailed", 412);
  const uploads = new Map(); // uploadId → { key, type, parts: Map }
  const calls = [];
  const err = (name, status) => Object.assign(new Error(`${name} secret-ish message`), { name, $metadata: { httpStatusCode: status } });
  const client = {
    async send(cmd) {
      const name = cmd.constructor.name;
      const i = cmd.input;
      calls.push({ name, key: i.Key, input: i });
      if (failOn[name]) throw err(failOn[name], 500);
      switch (name) {
        case "HeadObjectCommand": {
          const o = objects.get(i.Key);
          if (!o) throw err("NotFound", 404);
          return { ContentLength: o.body.length, ContentType: o.type, ContentEncoding: o.encoding, ETag: etagOf(o), VersionId: `v${o.ver}` };
        }
        case "GetObjectCommand": {
          const o = objects.get(i.Key);
          if (!o) throw err("NoSuchKey", 404);
          if ((i.VersionId && i.VersionId !== `v${o.ver}`) || (i.IfMatch && i.IfMatch !== etagOf(o))) throw precondition();
          let body = o.body;
          const m = /^bytes=(\d+)-(\d+)$/.exec(i.Range || "");
          if (m) body = body.subarray(Number(m[1]), Number(m[2]) + 1);
          return { Body: { transformToByteArray: async () => new Uint8Array(body), transformToWebStream: () => new Blob([body]).stream() } };
        }
        case "DeleteObjectCommand": {
          const o = objects.get(i.Key);
          if (o && (!i.VersionId || i.VersionId === `v${o.ver}`)) objects.delete(i.Key);
          return {};
        }
        case "CreateMultipartUploadCommand": { const id = `up${uploads.size + 1}`; uploads.set(id, { key: i.Key, type: i.ContentType, parts: new Map() }); return { UploadId: id }; }
        case "CompleteMultipartUploadCommand": {
          const u = uploads.get(i.UploadId);
          if (!u) throw err("NoSuchUpload", 404);
          const bufs = i.MultipartUpload.Parts.map((p) => {
            const part = u.parts.get(p.PartNumber);
            if (!part || part.etag !== p.ETag) throw err("InvalidPart", 400);
            return part.body;
          });
          objects.set(u.key, stamp({ body: Buffer.concat(bufs), type: u.type }));
          uploads.delete(i.UploadId);
          return {};
        }
        case "AbortMultipartUploadCommand": uploads.delete(i.UploadId); return {};
        case "CopyObjectCommand": {
          const [, ...rest] = i.CopySource.split("/");
          const src = objects.get(rest.map(decodeURIComponent).join("/"));
          if (!src) throw err("NoSuchKey", 404);
          if (i.CopySourceIfMatch && i.CopySourceIfMatch !== etagOf(src)) throw precondition();
          const copied = i.MetadataDirective === "REPLACE"
            ? stamp({ body: Buffer.from(src.body), type: i.ContentType })
            : stamp({ body: Buffer.from(src.body), type: src.type, encoding: src.encoding });
          objects.set(i.Key, copied);
          return { CopyObjectResult: { ETag: etagOf(copied) }, VersionId: `v${copied.ver}` };
        }
        default: throw new Error(`unexpected ${name}`);
      }
    },
  };
  // "Presigning" just describes the command, so tests can PUT through it.
  const presign = async (_client, cmd, opts) => `presigned://${cmd.constructor.name}/${cmd.input.Key}?part=${cmd.input.PartNumber || ""}&len=${cmd.input.ContentLength ?? ""}&type=${encodeURIComponent(cmd.input.ContentType || "")}&cd=${encodeURIComponent(cmd.input.ResponseContentDisposition || "")}&rt=${encodeURIComponent(cmd.input.ResponseContentType || "")}&ce=${encodeURIComponent(cmd.input.ResponseContentEncoding || "")}&rcc=${encodeURIComponent(cmd.input.ResponseCacheControl || "")}&exp=${opts.expiresIn}&signed=${[...(opts.signableHeaders || [])].join(",")}`;
  const store = createB2Store({ client, bucket: "apex-art", presign });
  /** The browser's PUT to a presigned URL. */
  const put = (url, body, uploadId, { encoding } = {}) => {
    const u = new URL(url.replace("presigned://", "http://x/"));
    const key = decodeURIComponent(u.pathname.split("/").slice(2).join("/"));
    const len = Number(u.searchParams.get("len"));
    if (len !== body.length) throw new Error("Content-Length is locked by the signature");
    const part = u.searchParams.get("part");
    if (part) {
      const etag = `"etag-${part}"`;
      uploads.get(uploadId).parts.set(Number(part), { body, etag });
      return etag;
    }
    // An unsigned extra header (e.g. Content-Encoding) can ride along with a presigned PUT.
    objects.set(key, stamp({ body, type: decodeURIComponent(u.searchParams.get("type")), encoding }));
    return null;
  };
  return { client, store, objects, uploads, calls, put };
}

const req = (path, body, headers = {}) => new Request(`https://www.apexworkwear.ca${path}`, { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body), headers });
const get = (path) => new Request(`https://www.apexworkwear.ca${path}`);
const setupFor = (s, extra = {}) => ({ store: s.store, secret: SECRET, ...extra });

async function uploadSmall(s, { name = "logo.png", type = "image/png", body = PNG, purpose = "artwork" } = {}) {
  const r = await handleStart(req("/api/upload/start", { name, size: body.length, type, purpose }), setupFor(s));
  const start = await r.json();
  assert.equal(r.status, 200, JSON.stringify(start));
  s.put(start.url, body);
  return start;
}

// ---------------------------------------------------------------------------------------------

test("b2 settings: strict endpoint (no SSRF), all-or-nothing source, safe errors", () => {
  assert.equal(normalizeB2Endpoint("https://s3.us-west-004.backblazeb2.com", "us-west-004"), "https://s3.us-west-004.backblazeb2.com");
  assert.equal(normalizeB2Endpoint("https://s3.us-west-004.backblazeb2.com/", "us-west-004"), "https://s3.us-west-004.backblazeb2.com");
  for (const bad of ["http://s3.us-west-004.backblazeb2.com", "https://s3.us-west-004.backblazeb2.com.evil.com", "https://evil.com/s3.us-west-004.backblazeb2.com", "https://169.254.169.254", "https://s3.us-west-004.backblazeb2.com@evil.com", "https://s3.eu-central-003.backblazeb2.com"]) {
    assert.equal(normalizeB2Endpoint(bad, "us-west-004"), "", bad);
  }
  assert.ok(cleanB2Value("b2Endpoint", "https://evil.example").error);
  assert.ok(cleanB2Value("b2Region", "us-west-004; rm").error);
  assert.ok(cleanB2Value("b2Bucket", "b2-reserved").error);
  assert.equal(cleanB2Value("b2KeyId", " 004a1b2c3d4e5f60000000001 ").value, "004a1b2c3d4e5f60000000001");
  const env = { B2_KEY_ID: "004a1b2c3d4e5f60000000001", B2_APPLICATION_KEY: "K004abcdefghijklmnopqrstuvwxyz12", B2_BUCKET: "apex-art", B2_ENDPOINT: "https://s3.us-west-004.backblazeb2.com", B2_REGION: "us-west-004" };
  assert.equal(resolveB2Config(null, env).source, "env");
  assert.equal(resolveB2Config(null, { ...env, B2_ENDPOINT: "https://evil.example" }).source, "invalid");
  assert.equal(resolveB2Config(null, { ...env, B2_REGION: "eu-central-003" }).config, null); // endpoint / region disagree
  assert.equal(resolveB2Config(null, {}).source, "none");
  const saved = (v) => ({ value: v, source: "settings" });
  const settings = { b2KeyId: saved("111122223333444455556666"), b2ApplicationKey: saved("K00saved-application-key-value"), b2Bucket: saved("saved-bucket"), b2Endpoint: saved("https://s3.eu-central-003.backblazeb2.com"), b2Region: saved("eu-central-003") };
  assert.deepEqual(resolveB2Config(settings, env).config.bucket, "saved-bucket");
  assert.equal(resolveB2Config({ ...settings, b2Bucket: { value: "", source: "none" } }, env).source, "env"); // never a mix
  const e = Object.assign(new Error("Credential=004a1b2c3d…/K004secret"), { name: "SignatureDoesNotMatch", $metadata: { httpStatusCode: 403 } });
  assert.equal(safeB2Error(e), "SignatureDoesNotMatch (403)");
});

test("start: small file → one presigned PUT locking Content-Type and Content-Length, customer key in pending/", async () => {
  const s = fakeS3();
  const r = await handleStart(req("/api/upload/start", { name: "My Logo.png", size: 2 * MB, type: "image/png", purpose: "logo" }), setupFor(s, { now: () => Date.parse("2026-12-17T10:00:00Z") }));
  const d = await r.json();
  assert.equal(r.status, 200);
  assert.equal(d.multipart, false);
  assert.match(d.key, /^pending\/2026-12\/[A-Za-z0-9]{24}\/My-Logo\.png$/);
  assert.match(d.url, /len=2097152/);
  assert.match(d.url, /type=image%2Fpng/);
  assert.match(d.url, /exp=300/);
  assert.match(d.url, /signed=content-type,content-length/);
  assert.equal(typeof d.token, "string");
  assert.equal(r.headers.get("cache-control"), "no-store");
});

test("start: big file → multipart, 16 MB part URLs, each with its own length", async () => {
  const s = fakeS3();
  const r = await handleStart(req("/api/upload/start", { name: "big.pdf", size: 40 * MB, type: "application/pdf" }), setupFor(s));
  const d = await r.json();
  assert.equal(d.multipart, true);
  assert.equal(d.partSize, 16 * MB);
  assert.equal(d.urls.length, 3);
  assert.deepEqual(d.urls.map((u) => Number(new URL(u.replace("presigned://", "http://x/")).searchParams.get("len"))), [16 * MB, 16 * MB, 8 * MB]);
  assert.match(d.urls[0], /signed=content-length&?/);
  assert.ok(s.calls.some((c) => c.name === "CreateMultipartUploadCommand" && c.input.ContentType === "application/pdf"));
});

test("start: refusals (too big, wrong type, bad JSON) and admin-only orders/", async () => {
  const s = fakeS3();
  let r = await handleStart(req("/api/upload/start", { name: "a.pdf", size: 501 * MB, type: "application/pdf" }), setupFor(s));
  assert.equal(r.status, 413);
  assert.equal((await r.json()).error, FILE_TOO_BIG_MESSAGE);
  r = await handleStart(req("/api/upload/start", { name: "a.html", size: 10, type: "text/html" }), setupFor(s));
  assert.equal(r.status, 400);
  assert.equal((await r.json()).error, WRONG_TYPE_MESSAGE);
  r = await handleStart(req("/api/upload/start", "not json"), setupFor(s));
  assert.equal(r.status, 400);
  r = await handleStart(req("/api/upload/start", { name: "a.svg", size: 21 * MB, type: "image/svg+xml" }), setupFor(s));
  assert.equal(r.status, 413);

  // purpose "admin" without an admin: refused, nothing created
  const denied = () => Response.json({ error: "Sign in as an admin to continue." }, { status: 401 });
  r = await handleStart(req("/api/upload/start", { name: "a.png", size: 10, type: "image/png", purpose: "admin" }), setupFor(s, { authorizeAdmin: denied }));
  assert.equal(r.status, 401);
  r = await handleStart(req("/api/upload/start", { name: "a.png", size: 10, type: "image/png", purpose: "admin" }), setupFor(s));
  assert.equal(r.status, 403);
  // an admin: straight to orders/
  r = await handleStart(req("/api/upload/start", { name: "a.png", size: 10, type: "image/png", purpose: "admin" }), setupFor(s, { authorizeAdmin: async () => null }));
  assert.match((await r.json()).key, /^orders\//);
  // a customer can never pick the key or the prefix
  r = await handleStart(req("/api/upload/start", { name: "../../orders/x.png", size: 10, type: "image/png", purpose: "orders", key: "orders/2026-12/x/a.png" }), setupFor(s));
  const d = await r.json();
  assert.match(d.key, /^pending\/\d{4}-\d{2}\/[A-Za-z0-9]{24}\/x\.png$/);
  assert.equal(s.objects.size, 0);
  // byte budget per IP
  const byteLimiter = createRateLimiter({ limit: 100 * MB, windowMs: 1000 });
  r = await handleStart(req("/api/upload/start", { name: "a.pdf", size: 90 * MB, type: "application/pdf" }), setupFor(s, { byteLimiter, ip: "1.1.1.1" }));
  assert.equal(r.status, 200);
  r = await handleStart(req("/api/upload/start", { name: "a.pdf", size: 20 * MB, type: "application/pdf" }), setupFor(s, { byteLimiter, ip: "1.1.1.1" }));
  assert.equal(r.status, 429);
});

test("complete: OK → verified, permanent link; tampered / expired tokens refused", async () => {
  const s = fakeS3();
  const start = await uploadSmall(s);
  const r = await handleComplete(req("/api/upload/complete", { token: start.token }), setupFor(s));
  const d = await r.json();
  assert.equal(r.status, 200, JSON.stringify(d));
  assert.equal(d.ok, true);
  assert.equal(d.size, PNG.length);
  assert.equal(d.contentType, "image/png");
  assert.match(d.url, /^https:\/\/www\.apexworkwear\.ca\/api\/upload\/file\?f=\d{4}-\d{2}%2F[A-Za-z0-9]{24}%2Flogo\.png&sig=/);
  assert.ok(s.calls.some((c) => c.name === "HeadObjectCommand") && s.calls.some((c) => c.name === "GetObjectCommand" && c.input.Range === `bytes=0-${PNG.length - 1}`));

  const [body, sig] = start.token.split(".");
  const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(body, "base64url")), k: start.key.replace("pending/", "orders/") })).toString("base64url");
  for (const token of [`${forged}.${sig}`, `${body}.${sig[0] === "x" ? "y" : "x"}${sig.slice(1)}`, "", 42]) {
    const bad = await handleComplete(req("/api/upload/complete", { token }), setupFor(s));
    assert.equal(bad.status, 400);
  }
  const expired = await handleComplete(req("/api/upload/complete", { token: start.token }), setupFor(s, { now: () => Date.now() + 4 * 3600 * 1000 }));
  assert.equal(expired.status, 400);
  // a token from another mode (local) is refused on B2
  const local = signToken("upload", { k: start.key, s: PNG.length, t: "image/png", u: null, n: 1, m: "local" }, SECRET, { ttlMs: 60000 });
  assert.equal((await handleComplete(req("/api/upload/complete", { token: local }), setupFor(s))).status, 400);
});

test("complete: size mismatch → deleted; wrong magic bytes → deleted; nothing uploaded → clear error", async () => {
  const s = fakeS3();
  // declared 12 bytes, but B2 has 5
  const start = await (await handleStart(req("/api/upload/start", { name: "a.png", size: PNG.length, type: "image/png" }), setupFor(s))).json();
  s.objects.set(start.key, { body: PNG.subarray(0, 5), type: "image/png" });
  let r = await handleComplete(req("/api/upload/complete", { token: start.token }), setupFor(s));
  assert.equal(r.status, 400);
  assert.equal((await r.json()).error, INCOMPLETE_MESSAGE);
  assert.equal(s.objects.has(start.key), false);

  // says PNG, is HTML (also a mismatched extension: logo.png holding a PDF)
  for (const body of [Buffer.from("<html><script>alert(1)</script>"), PDF]) {
    const st = await (await handleStart(req("/api/upload/start", { name: "logo.png", size: body.length, type: "image/png" }), setupFor(s))).json();
    s.put(st.url, body);
    r = await handleComplete(req("/api/upload/complete", { token: st.token }), setupFor(s));
    assert.equal(r.status, 400);
    const d = await r.json();
    assert.equal(d.error, WRONG_TYPE_MESSAGE);
    assert.doesNotMatch(JSON.stringify(d), /script|PDF-/); // never echoes the content
    assert.equal(s.objects.has(st.key), false);
  }

  const none = await (await handleStart(req("/api/upload/start", { name: "a.png", size: 10, type: "image/png" }), setupFor(s))).json();
  r = await handleComplete(req("/api/upload/complete", { token: none.token }), setupFor(s));
  assert.equal(r.status, 400);
  assert.equal((await r.json()).error, INCOMPLETE_MESSAGE);
});

test("complete: unsafe SVG and PDF with JavaScript are deleted; encrypted PDF refused; clean ones pass", async () => {
  const s = fakeS3();
  const cases = [
    { name: "x.svg", type: "image/svg+xml", body: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'), error: UNSAFE_SVG_MESSAGE },
    { name: "x.svg", type: "image/svg+xml", body: Buffer.from('<?xml version="1.0"?><!DOCTYPE svg [<!ENTITY x SYSTEM "file:///etc/passwd">]><svg xmlns="http://www.w3.org/2000/svg"><text>&x;</text></svg>'), error: UNSAFE_SVG_MESSAGE },
    { name: "x.pdf", type: "application/pdf", body: Buffer.from("%PDF-1.4\n1 0 obj << /OpenAction << /S /JavaScript /JS (app.alert(1)) >> >> endobj"), error: UNSAFE_PDF_MESSAGE },
    { name: "x.pdf", type: "application/pdf", body: Buffer.concat([Buffer.from("%PDF-1.5\n5 0 obj\n<< /Type /ObjStm /N 1 /First 4 /Filter /FlateDecode >>\nstream\n"), zlib.deflateSync(Buffer.from("1 0 << /S /Launch /F (cmd) >>")), Buffer.from("\nendstream\n")]), error: UNSAFE_PDF_MESSAGE },
    { name: "x.pdf", type: "application/pdf", body: Buffer.from("%PDF-1.4\ntrailer << /Encrypt 3 0 R >>"), error: ENCRYPTED_PDF_MESSAGE },
  ];
  for (const c of cases) {
    const st = await uploadSmall(s, c);
    const r = await quiet(() => handleComplete(req("/api/upload/complete", { token: st.token }), setupFor(s)));
    assert.equal(r.status, 400, c.error);
    assert.equal((await r.json()).error, c.error);
    assert.equal(s.objects.has(st.key), false, "deleted");
  }
  for (const c of [
    { name: "logo.svg", type: "image/svg+xml", body: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2 2"><rect width="2" height="2" fill="#F97316"/></svg>') },
    { name: "art.pdf", type: "application/pdf", body: PDF },
  ]) {
    const st = await uploadSmall(s, c);
    const r = await handleComplete(req("/api/upload/complete", { token: st.token }), setupFor(s));
    assert.equal(r.status, 200);
    assert.equal(s.objects.has(st.key), true);
  }
});

test("complete: multipart parts must match the token; a retried complete still verifies", async () => {
  const s = fakeS3();
  const size = 40 * MB;
  const body = Buffer.alloc(size, 0x20);
  PDF.copy(body, 0);
  const st = await (await handleStart(req("/api/upload/start", { name: "big.pdf", size, type: "application/pdf" }), setupFor(s))).json();
  const etags = st.urls.map((u, i) => s.put(u, body.subarray(i * 16 * MB, Math.min(size, (i + 1) * 16 * MB)), st.uploadId));
  const parts = etags.map((etag, i) => ({ partNumber: i + 1, etag }));
  let r = await handleComplete(req("/api/upload/complete", { token: st.token, parts: parts.slice(0, 2) }), setupFor(s));
  assert.equal(r.status, 400); // missing part
  r = await handleComplete(req("/api/upload/complete", { token: st.token, parts: [parts[1], parts[0], parts[2]] }), setupFor(s));
  assert.equal(r.status, 400); // out of order
  r = await handleComplete(req("/api/upload/complete", { token: st.token, parts }), setupFor(s));
  assert.equal(r.status, 200);
  assert.equal(s.objects.get(st.key).body.length, size);
  r = await quiet(() => handleComplete(req("/api/upload/complete", { token: st.token, parts }), setupFor(s))); // NoSuchUpload, object there
  assert.equal(r.status, 200);

  // wrong ETag: B2 refuses the completion → aborted
  const st2 = await (await handleStart(req("/api/upload/start", { name: "big.pdf", size, type: "application/pdf" }), setupFor(s))).json();
  st2.urls.forEach((u, i) => s.put(u, body.subarray(i * 16 * MB, Math.min(size, (i + 1) * 16 * MB)), st2.uploadId));
  r = await quiet(() => handleComplete(req("/api/upload/complete", { token: st2.token, parts: parts.map((p) => ({ ...p, etag: '"wrong"' })) }), setupFor(s)));
  assert.equal(r.status, 400);
  assert.equal(s.uploads.has(st2.uploadId), false);
});

test("abort: cancels the multipart upload; never deletes a checked pending/ file", async () => {
  const s = fakeS3();
  const st = await (await handleStart(req("/api/upload/start", { name: "big.pdf", size: 30 * MB, type: "application/pdf" }), setupFor(s))).json();
  assert.equal(s.uploads.size, 1);
  const r = await handleAbort(req("/api/upload/abort", { token: st.token }), setupFor(s));
  assert.equal(r.status, 200);
  assert.equal(s.uploads.size, 0);
  assert.ok(!s.calls.some((c) => c.name === "DeleteObjectCommand" && c.key === st.key));
  assert.equal((await handleAbort(req("/api/upload/abort", { token: "x.y" }), setupFor(s))).status, 400);
  // After a successful complete the file may be on an order: abort with the same token keeps it.
  const small = await uploadSmall(s);
  assert.equal((await handleComplete(req("/api/upload/complete", { token: small.token }), setupFor(s))).status, 200);
  assert.equal((await handleAbort(req("/api/upload/abort", { token: small.token }), setupFor(s))).status, 200);
  assert.equal(s.objects.has(small.key), true);
});

test("file link: orders/ first, then pending/; safe headers; SVG served through us with a sandbox CSP", async () => {
  const s = fakeS3();
  const ref = `2026-12/${ID}/logo.png`;
  s.objects.set(`pending/${ref}`, { body: PNG, type: "image/png" });
  let r = await handleFile(get(fileUrl(ref, SECRET)), setupFor(s));
  assert.equal(r.status, 302);
  let loc = r.headers.get("location");
  assert.match(loc, new RegExp(`GetObjectCommand/pending/${ref.replace(/\//g, "\\/")}`));
  assert.match(decodeURIComponent(loc), /cd=inline; filename="logo\.png"; filename\*=UTF-8''logo\.png/);
  assert.match(decodeURIComponent(loc), /rt=image\/png/);
  assert.match(loc, /exp=600/);
  assert.equal(r.headers.get("x-content-type-options"), "nosniff");
  assert.equal(r.headers.get("referrer-policy"), "no-referrer");
  // promoted: now served from orders/, same link
  s.objects.set(`orders/${ref}`, { body: PNG, type: "image/png" });
  s.objects.delete(`pending/${ref}`);
  r = await handleFile(get(`${fileUrl(ref, SECRET)}&download=1`), setupFor(s));
  loc = decodeURIComponent(r.headers.get("location"));
  assert.match(loc, /GetObjectCommand\/orders\//);
  assert.match(loc, /cd=attachment; filename="logo\.png"/);
  // bad / missing signature, unknown ref, gone
  assert.equal((await handleFile(get(`/api/upload/file?f=${encodeURIComponent(ref)}&sig=${"A".repeat(32)}`), setupFor(s))).status, 404);
  assert.equal((await handleFile(get(`/api/upload/file?f=${encodeURIComponent(ref)}`), setupFor(s))).status, 404);
  assert.equal((await handleFile(get(fileUrl(`2026-12/${ID}/gone.png`, SECRET)), setupFor(s))).status, 404);
  assert.equal((await handleFile(get(`/api/upload/file?f=..%2F..%2Fetc&sig=x`), setupFor(s))).status, 404);

  // A polyglot (PNG header, then HTML/script) is only ever an image/png with nosniff.
  const poly = Buffer.concat([PNG, Buffer.from("<html><script>alert(document.domain)</script></html>")]);
  const polyRef = `2026-12/${ID}/poly.png`;
  s.objects.set(`pending/${polyRef}`, { body: poly, type: "text/html" }); // whatever B2 thinks
  r = await handleFile(get(fileUrl(polyRef, SECRET)), setupFor(s));
  assert.match(decodeURIComponent(r.headers.get("location")), /rt=image\/png/);

  // SVG: streamed with our headers, attachment unless ?inline=1
  const svgRef = `2026-12/${ID}/logo.svg`;
  const svgBody = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>');
  s.objects.set(`orders/${svgRef}`, { body: svgBody, type: "text/html" });
  r = await handleFile(get(fileUrl(svgRef, SECRET)), setupFor(s));
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("content-type"), "image/svg+xml");
  assert.equal(r.headers.get("content-security-policy"), FILE_CSP);
  assert.equal(FILE_CSP, "default-src 'none'; img-src data:; style-src 'unsafe-inline'; sandbox");
  assert.equal(r.headers.get("x-content-type-options"), "nosniff");
  assert.equal(r.headers.get("cross-origin-resource-policy"), "same-origin");
  assert.match(r.headers.get("content-disposition"), /^attachment; filename="logo\.svg"/);
  assert.equal(Buffer.from(await r.arrayBuffer()).toString(), svgBody.toString());
  r = await handleFile(get(`${fileUrl(svgRef, SECRET)}&inline=1`), setupFor(s));
  assert.match(r.headers.get("content-disposition"), /^inline;/);
  r = await handleFile(get(`${fileUrl(svgRef, SECRET)}&inline=1&download=1`), setupFor(s));
  assert.match(r.headers.get("content-disposition"), /^attachment;/);
});

// ---------------------------------------------------------------------------------------------
// promotion (paid orders keep their files) and the checkout check

const link = (ref) => fileUrl(ref, SECRET, "https://www.apexworkwear.ca");
const refs = Array.from({ length: 6 }, (_, i) => `2026-12/${String(i).repeat(24)}/f${i}.png`);

test("promotion finds every one of our links on a paid order (all item shapes), ignores others", () => {
  const order = {
    id: "ORD1",
    items: [
      { name: "Business Cards", artworkFiles: [{ name: "a.png", url: link(refs[0]), side: "front" }], artworkUrl: link(refs[0]) },
      { name: "Hoodie", isApparel: true, logosBySide: { front: [{ imageUrl: link(refs[1]) }] }, mockupSnapshots: { front: link(refs[2]) }, images: ["https://res.cloudinary.com/demo/image/upload/v1/x.png"] },
      { name: "Flyers", artworkFiles: [{ url: link(refs[3]), uploadedBy: "admin" }], reviewFILE: "https://firebasestorage.googleapis.com/v0/b/x/o/y?alt=media" },
      { name: "Sticker", decorationDetails: [{ artwork: { url: fileUrl(refs[4], SECRET) } }] }, // relative link
    ],
    notes: `see ${link(refs[5])}`, // not a whole link: ignored
    forged: fileUrl(refs[5], "another-secret", "https://www.apexworkwear.ca"),
    createdAt: { toDate: () => new Date() },
  };
  assert.deepEqual(collectUploadRefs(order, SECRET), refs.slice(0, 5));
  assert.deepEqual(collectUploadRefs({ items: [{ artworkUrl: "https://res.cloudinary.com/x/image/upload/a.png" }] }, SECRET), []);
});

test("promotion copies pending → orders, deletes pending, is idempotent, and never throws", async () => {
  const s = fakeS3();
  s.objects.set(`pending/${refs[0]}`, { body: PNG, type: "image/png" });
  s.objects.set(`orders/${refs[1]}`, { body: PNG, type: "image/png" }); // admin upload / already promoted
  const order = { id: "O", items: [{ artworkFiles: [{ url: link(refs[0]) }, { url: link(refs[1]) }, { url: link(refs[2]) }] }] };
  let r = await promoteOrderUploads(order, setupFor(s));
  assert.deepEqual(r.promoted, [refs[0]]);
  assert.deepEqual(r.already, [refs[1]]);
  assert.deepEqual(r.missing, [refs[2]]);
  assert.equal(r.ok, true);
  assert.equal(s.objects.has(`pending/${refs[0]}`), false);
  assert.deepEqual(s.objects.get(`orders/${refs[0]}`).body, PNG);
  r = await promoteOrderUploads(order, setupFor(s)); // again: nothing to do
  assert.deepEqual(r.promoted, []);
  assert.deepEqual(r.already, [refs[0], refs[1]]);

  // B2 failing: reported, never thrown
  const broken = fakeS3({ failOn: { CopyObjectCommand: "InternalError" } });
  broken.objects.set(`pending/${refs[0]}`, { body: PNG, type: "image/png" });
  r = await promoteOrderUploads(order, setupFor(broken));
  assert.equal(r.ok, false);
  assert.deepEqual(r.failed[0], { ref: refs[0], error: "InternalError (500)" });
  assert.equal(broken.objects.has(`pending/${refs[0]}`), true); // the only copy is kept
  const exploding = { store: { head: () => { throw new Error("boom"); } }, secret: SECRET };
  r = await promoteOrderUploads(order, exploding);
  assert.equal(r.ok, false);
  r = await promoteOrderUploads(order, null); // uploads not set up
  assert.equal(r.ok, false);
  r = await promoteOrderUploads(null, setupFor(s));
  assert.equal(r.ok, true);
  assert.deepEqual((await promoteRefs(s.store, [])).promoted, []);
});

test("checkout: refuses a cart whose uploaded file expired, with a clear message", async () => {
  const s = fakeS3();
  s.objects.set(`pending/${refs[0]}`, { body: PNG, type: "image/png" });
  s.objects.set(`orders/${refs[1]}`, { body: PNG, type: "image/png" });
  const items = [
    { name: "Business Cards", artworkFiles: [{ url: link(refs[0]) }] },
    { name: "Old order item", artworkFiles: [{ url: "https://res.cloudinary.com/demo/image/upload/v1/apex-artwork/x.png" }] },
    { name: "Hoodie", mockupSnapshots: { front: link(refs[1]) } },
  ];
  assert.deepEqual(await checkCartUploads(items, setupFor(s)), { ok: true });
  const expired = await checkCartUploads([...items, { name: "Flyers", artworkFiles: [{ url: link(refs[2]) }] }], setupFor(s));
  assert.equal(expired.ok, false);
  assert.equal(expired.product, "Flyers");
  assert.equal(expired.index, 3); // the cart line to point at
  assert.equal(FILE_EXPIRED_MESSAGE(expired.product), "Your uploaded file for Flyers has expired. Please upload it again.");
  // old links only / B2 down / not set up: never blocks
  assert.deepEqual(await checkCartUploads([items[1]], null), { ok: true });
  const down = await quiet(() => checkCartUploads(items, { store: { head: async () => { throw new Error("down"); } }, secret: SECRET }));
  assert.equal(down.ok, true);
});

test("single PUT lands in incoming/; a second PUT with the same link can't swap the checked file", async () => {
  const s = fakeS3();
  const clean = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><rect width="1" height="1"/></svg>');
  const st = await (await handleStart(req("/api/upload/start", { name: "logo.svg", size: clean.length, type: "image/svg+xml" }), setupFor(s))).json();
  assert.match(st.url, /PutObjectCommand\/incoming\//);
  s.put(st.url, clean);
  let r = await handleComplete(req("/api/upload/complete", { token: st.token }), setupFor(s));
  assert.equal(r.status, 200);
  assert.deepEqual(s.objects.get(st.key).body, clean);
  assert.equal([...s.objects.keys()].some((k) => k.startsWith("incoming/")), false);
  // the attacker re-uses the still-valid link with a same-size malicious file, and completes again
  const evil = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"   />'.padEnd(clean.length, " "));
  assert.equal(evil.length, clean.length);
  s.put(st.url, evil);
  r = await handleComplete(req("/api/upload/complete", { token: st.token }), setupFor(s));
  assert.equal(r.status, 200);
  assert.deepEqual(s.objects.get(st.key).body, clean); // unchanged
  assert.equal([...s.objects.keys()].some((k) => k.startsWith("incoming/")), false);
  // a token can't be pointed at incoming/ or at another ref
  const forged = signToken("upload", { k: st.key, st: `incoming/2026-12/${ID}/other.svg`, s: clean.length, t: "image/svg+xml", u: null, n: 1, m: "b2" }, SECRET, { ttlMs: 60000 });
  assert.equal((await handleComplete(req("/api/upload/complete", { token: forged }), setupFor(s))).status, 400);
});

test("abort never deletes anything in orders/", async () => {
  const s = fakeS3();
  const st = await (await handleStart(req("/api/upload/start", { name: "a.png", size: PNG.length, type: "image/png", purpose: "admin" }), setupFor(s, { authorizeAdmin: async () => null }))).json();
  s.put(st.url, PNG);
  assert.equal((await handleComplete(req("/api/upload/complete", { token: st.token }), setupFor(s))).status, 200);
  assert.ok(s.objects.has(st.key) && st.key.startsWith("orders/"));
  await handleAbort(req("/api/upload/abort", { token: st.token }), setupFor(s));
  assert.ok(s.objects.has(st.key));
});

// ---------------------------------------------------------------------------------------------
// security review fixes

test("complete: the copy is pinned (If-Match) and stores only our type; unsigned Content-Encoding can't ride along", async () => {
  const s = fakeS3();
  const r0 = await handleStart(req("/api/upload/start", { name: "art.pdf", size: PDF.length, type: "application/pdf" }), setupFor(s));
  const st = await r0.json();
  s.put(st.url, PDF, null, { encoding: "gzip" }); // a non-browser client adds an unsigned header
  const r = await handleComplete(req("/api/upload/complete", { token: st.token }), setupFor(s));
  assert.equal(r.status, 200);
  const copy = s.calls.find((c) => c.name === "CopyObjectCommand");
  assert.equal(copy.input.MetadataDirective, "REPLACE");
  assert.equal(copy.input.ContentType, "application/pdf");
  assert.match(copy.input.CopySourceIfMatch, /^"e\d+"$/);
  assert.equal(s.objects.get(st.key).encoding, undefined);
  // An object that somehow carries an encoding (e.g. set at creation) is refused and deleted.
  const st2 = await uploadSmall(s);
  await handleComplete(req("/api/upload/complete", { token: st2.token }), setupFor(s));
  s.objects.get(st2.key).encoding = "gzip";
  const { verifyStoredObject } = await import("../lib/upload-flow.js");
  const v = await quiet(() => verifyStoredObject(s.store, { key: st2.key, size: PNG.length, contentType: "image/png" }));
  assert.equal(v.ok, false);
  assert.equal(v.code, "wrong_type");
  assert.equal(s.objects.has(st2.key), false);
});

test("complete: every read is pinned to one version; a file swapped mid-check is refused and removed", async () => {
  const s = fakeS3();
  const st = await uploadSmall(s, { name: "art.pdf", type: "application/pdf", body: PDF });
  // A racing /complete copies another file over the key while this one is checking it.
  const readStart = s.store.readStart;
  s.store.readStart = async (key, n, pin) => {
    const out = await readStart(key, n, pin);
    const evil = Buffer.from("%PDF-1.4\n1 0 obj << /OpenAction << /S /JavaScript /JS (x) >> >> endobj");
    s.objects.set(key, { body: evil, type: "application/pdf", ver: 999 });
    return out;
  };
  const r = await quiet(() => handleComplete(req("/api/upload/complete", { token: st.token }), setupFor(s)));
  assert.notEqual(r.status, 200);
  assert.equal(s.objects.has(st.key), false, "the swapped file is not left behind");
  const gets = s.calls.filter((c) => c.name === "GetObjectCommand");
  assert.ok(gets.length >= 1 && gets.every((c) => c.input.VersionId || c.input.IfMatch), "reads are pinned");
});

test("complete: an error while checking deletes the file (fail closed); refusals delete the checked version", async () => {
  const s = fakeS3();
  const st = await uploadSmall(s, { name: "art.pdf", type: "application/pdf", body: PDF });
  s.store.readStream = async () => { throw Object.assign(new Error("timeout"), { name: "TimeoutError" }); };
  const r = await quiet(() => handleComplete(req("/api/upload/complete", { token: st.token }), setupFor(s)));
  assert.equal(r.status, 502);
  assert.equal(s.objects.has(st.key), false);

  const s2 = fakeS3();
  const bad = await uploadSmall(s2, { name: "x.pdf", type: "application/pdf", body: Buffer.from("%PDF-1.4\n<< /S /Launch /F (cmd) >>") });
  await quiet(() => handleComplete(req("/api/upload/complete", { token: bad.token }), setupFor(s2)));
  const del = s2.calls.find((c) => c.name === "DeleteObjectCommand" && c.key === bad.key);
  assert.match(del.input.VersionId, /^v\d+$/);
  assert.equal(s2.objects.has(bad.key), false);
});

test("file link: a PDF is always a download (never opened inline); B2 is told no encoding, no caching", async () => {
  const s = fakeS3();
  const ref = `2026-12/${ID}/art.pdf`;
  s.objects.set(`orders/${ref}`, { body: PDF, type: "application/pdf" });
  for (const extra of ["", "&inline=1"]) {
    const r = await handleFile(get(`${fileUrl(ref, SECRET)}${extra}`), setupFor(s));
    const loc = decodeURIComponent(r.headers.get("location"));
    assert.match(loc, /cd=attachment; filename="art\.pdf"/);
    assert.match(loc, /ce=identity/);
    assert.match(loc, /rcc=private, no-store/);
  }
});

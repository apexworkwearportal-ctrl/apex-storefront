// Server only: the artwork upload flow behind app/api/upload/{start,complete,abort,file}.
// Each handler takes (request, setup) where setup = { store, secret, now?, authorizeAdmin?, byteLimiter?, ip? }
// (lib/upload-store.js builds the real one; tests pass a mocked store). Every reply is JSON except
// /file (a 302 or the file itself).
//
//   start     { name, size, type, purpose } → { key, multipart, partSize, url | urls[], uploadId?, token, expiresAt }
//             Customer uploads go to pending/…, admin uploads (purpose "admin", admin sign-in
//             required) straight to orders/…. The key is always made here, never by the browser.
//   complete  { token, parts?: [{ partNumber, etag }] } → asks the store (B2) whether the object is
//             really the declared file: HeadObject (size), the first bytes (magic bytes = declared
//             type), and the whole file for SVGs (strict allow-list, lib/svg-safety.js) and PDFs
//             (no JavaScript / launch / embedded files, lib/pdf-safety.js). Anything wrong → the
//             object is deleted (or the multipart upload aborted) and a plain message is returned.
//             Every read is pinned to the version that was looked at first, and the key is checked
//             again at the end: if it changed meanwhile (a second /complete racing this one), it is
//             refused. Any error while checking deletes the object too (fail closed).
//             → { ok: true, key, size, contentType, verifiedAt, url }
//   abort     { token } → aborts the multipart upload and deletes the incoming/ copy. A finished
//             (checked) file in pending/ is never deleted here: it may already be on an order;
//             the 30-day lifecycle rule clears it if it never is.
//   file      ?f=<ref>&sig=…[&download=1 | &inline=1] → orders/<ref>, else pending/<ref>.
import {
  ENCRYPTED_PDF_MESSAGE, FILE_TOO_BIG_MESSAGE, INCOMING_PREFIX, MAX_PARTS, ORDERS_PREFIX, PART_SIZE, PENDING_PREFIX, SINGLE_PUT_MAX_BYTES,
  SNIFF_BYTES, SVG_TYPE, TOO_MANY_UPLOADS_MESSAGE, UNSAFE_PDF_MESSAGE, UNSAFE_SVG_MESSAGE, UPLOAD_FAILED_MESSAGE, WRONG_TYPE_MESSAGE,
  artworkFileRef, checkArtwork, contentTypeForName, isArtworkKey, isFileRef, normalizePurpose, objectKey, planParts, prefixOfKey, refOfKey,
  sniffArtworkType,
} from "./upload-rules.js";
import { fileSigOk, fileUrl, signToken, verifyToken } from "./upload-token.js";
import { svgProblem } from "./svg-safety.js";
import { scanPdf } from "./pdf-safety.js";
import { safeB2Error } from "./b2-config.js";

export const SINGLE_URL_TTL_SEC = 5 * 60;    // presigned PUT for files up to 25 MB (checked when the PUT starts)
export const PART_URL_TTL_SEC = 60 * 60;     // presigned UploadPart URLs (a 500 MB upload on a slow line)
export const UPLOAD_TOKEN_TTL_MS = 3 * 60 * 60 * 1000;
export const DOWNLOAD_URL_TTL_SEC = 10 * 60;
/** The PDF scan's time budget (the /complete route may run 300 s). */
export const PDF_SCAN_MS = 120 * 1000;

export const EXPIRED_MESSAGE = "This upload has expired. Please upload the file again.";
export const INCOMPLETE_MESSAGE = "The file did not arrive whole. Please try again, or email it to support@apexworkwear.ca.";
export const ADMIN_ONLY_MESSAGE = "Sign in as an admin to upload order files.";

/** What a served user file may do: nothing (no scripts, no requests, no plugins; its own origin). */
export const FILE_CSP = "default-src 'none'; img-src data:; style-src 'unsafe-inline'; sandbox";

const noStore = { "Cache-Control": "no-store" };
const json = (body, status = 200, headers = {}) => Response.json(body, { status, headers: { ...noStore, ...headers } });

async function readBody(request, max = 64 * 1024) {
  try {
    const text = await request.text();
    if (!text || text.length > max) return null;
    const body = JSON.parse(text);
    return body && typeof body === "object" && !Array.isArray(body) ? body : null;
  } catch {
    return null;
  }
}

const originOf = (request) => {
  try { return new URL(request.url).origin; } catch { return ""; }
};

// ---------------------------------------------------------------------------------------------
// start

export async function handleStart(request, { store, secret, now = Date.now, authorizeAdmin, byteLimiter, ip = "unknown" }) {
  const body = await readBody(request, 4000);
  if (!body) return json({ error: "Missing file details.", code: "missing_details" }, 400);
  const name = typeof body.name === "string" ? body.name.slice(0, 200) : "";
  const purpose = normalizePurpose(body.purpose);
  const size = Number(body.size);
  // The browser sends the type it read from the file's first bytes; the stored extension follows it
  // (so the extension always matches the type), and /complete checks the bytes again.
  const check = checkArtwork({ size, type: body.type, name: "" });
  if (!check.ok) return json({ error: check.message, code: check.code }, check.code === "too_big" ? 413 : 400);
  if (!Number.isInteger(size)) return json({ error: "Missing file details.", code: "missing_details" }, 400);

  // Only a signed-in admin may write to orders/ (kept forever); customers always get pending/.
  let prefix = PENDING_PREFIX;
  if (purpose === "admin") {
    const denied = typeof authorizeAdmin === "function" ? await authorizeAdmin(request) : json({ error: ADMIN_ONLY_MESSAGE, code: "admin_only" }, 403);
    if (denied) return denied;
    prefix = ORDERS_PREFIX;
  }
  // Bytes per IP per window (storage abuse), on top of the per-IP count of starts.
  if (byteLimiter && purpose !== "admin" && !byteLimiter.hit(ip, size).ok) return json({ error: TOO_MANY_UPLOADS_MESSAGE, code: "rate_limited" }, 429);

  const contentType = check.contentType;
  const ref = artworkFileRef(name || "artwork", contentType, { now: new Date(now()) });
  const key = objectKey(prefix, ref);
  const plan = planParts(size, { singleMax: store.singleMax || SINGLE_PUT_MAX_BYTES, partSize: store.partSize || PART_SIZE });
  if (plan.parts.length > MAX_PARTS) return json({ error: FILE_TOO_BIG_MESSAGE, code: "too_big" }, 413);
  const note = { k: key, s: size, t: contentType, n: plan.parts.length, m: store.mode, pu: purpose };

  try {
    if (!plan.multipart) {
      // The PUT goes to incoming/: /complete copies it to the real key and checks that copy, so a
      // second PUT with the same (still valid) link can't swap the file after it was checked.
      const staging = objectKey(INCOMING_PREFIX, ref);
      const url = await store.presignPut(staging, { contentType, size, expiresIn: SINGLE_URL_TTL_SEC });
      const token = signToken("upload", { ...note, u: null, st: staging }, secret, { now: now(), ttlMs: UPLOAD_TOKEN_TTL_MS });
      return json({ key, multipart: false, partSize: size, url, token, contentType, expiresAt: new Date(now() + SINGLE_URL_TTL_SEC * 1000).toISOString() });
    }
    const uploadId = await store.createMultipart(key, { contentType });
    const urls = [];
    for (const p of plan.parts) urls.push(await store.presignPart(key, uploadId, p.partNumber, { size: p.size, expiresIn: PART_URL_TTL_SEC }));
    const token = signToken("upload", { ...note, u: uploadId }, secret, { now: now(), ttlMs: UPLOAD_TOKEN_TTL_MS });
    return json({ key, multipart: true, uploadId, partSize: plan.partSize, urls, token, contentType, expiresAt: new Date(now() + PART_URL_TTL_SEC * 1000).toISOString() });
  } catch (e) {
    console.error("Artwork upload start failed:", safeB2Error(e));
    return json({ error: UPLOAD_FAILED_MESSAGE, code: "failed" }, 502);
  }
}

// ---------------------------------------------------------------------------------------------
// complete

/** The parts list from the browser, checked against the token: [{ partNumber, etag }] or null. */
export function checkParts(parts, count) {
  if (!Array.isArray(parts) || parts.length !== count) return null;
  const out = [];
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    const etag = typeof p?.etag === "string" ? p.etag.trim() : "";
    if (Number(p?.partNumber) !== i + 1 || !/^"?[A-Za-z0-9_+/=:.-]{1,200}"?$/.test(etag)) return null;
    out.push({ partNumber: i + 1, etag });
  }
  return out;
}

async function quietly(fn) {
  try { await fn(); } catch (e) { console.warn("Artwork upload cleanup:", safeB2Error(e)); }
}

/** Deletes the exact version that was checked (for good), else the key (B2 then hides it). */
async function removeChecked(store, key, pin) {
  if (pin?.versionId) {
    try {
      await store.remove(key, { versionId: pin.versionId });
      return;
    } catch (e) {
      console.warn("Artwork upload: deleting the checked version failed, hiding the file instead:", safeB2Error(e));
    }
  }
  await quietly(() => store.remove(key));
}

/**
 * The check that the object in the store is the file the customer declared. Pure over the store:
 * { ok: true } or { ok: false, status, message, code, removed }. Never echoes file content.
 * Throws on store errors (the caller then deletes the object).
 */
export async function verifyStoredObject(store, { key, size, contentType }) {
  const head = await store.head(key);
  if (!head) return { ok: false, status: 400, message: INCOMPLETE_MESSAGE, code: "incomplete", removed: false };
  // Every read below is of this exact version.
  const pin = { versionId: head.versionId || "", etag: head.etag || "" };
  const refuse = async (message, code) => {
    await removeChecked(store, key, pin);
    return { ok: false, status: 400, message, code, removed: true };
  };
  if (head.size !== size) return refuse(INCOMPLETE_MESSAGE, "incomplete");
  // A stored Content-Encoding (e.g. gzip) would make browsers unpack something we never checked.
  const encoding = String(head.contentEncoding || "").trim().toLowerCase();
  if (encoding && encoding !== "identity") return refuse(WRONG_TYPE_MESSAGE, "wrong_type");

  const checked = await checkStoredBytes(store, key, { size, contentType, pin, refuse });
  if (checked) return checked;

  // Still the same object? (A racing /complete could have copied another file over it.)
  const after = await store.head(key);
  if (!after || (pin.etag && after.etag !== pin.etag) || (pin.versionId && after.versionId !== pin.versionId)) {
    console.warn("Artwork upload: the file changed while it was being checked");
    await quietly(() => store.remove(key));
    return { ok: false, status: 400, message: INCOMPLETE_MESSAGE, code: "incomplete", removed: true };
  }
  return { ok: true };
}

/** The type / content checks. Resolves a refusal, or null when the bytes are fine. */
async function checkStoredBytes(store, key, { size, contentType, pin, refuse }) {
  if (contentType === SVG_TYPE) {
    // Read the whole SVG (capped at 20 MB by checkArtwork) and check every element and attribute.
    const all = await store.readStart(key, size, pin);
    if (all.length !== size || sniffArtworkType(all.subarray(0, SNIFF_BYTES)) !== SVG_TYPE) return refuse(WRONG_TYPE_MESSAGE, "wrong_type");
    const problem = svgProblem(all);
    if (problem) {
      console.warn("Artwork upload: SVG refused:", problem);
      return refuse(UNSAFE_SVG_MESSAGE, "unsafe_svg");
    }
    return null;
  }

  const first = await store.readStart(key, Math.min(size, SNIFF_BYTES), pin);
  if (sniffArtworkType(first) !== contentType) return refuse(WRONG_TYPE_MESSAGE, "wrong_type");
  if (contentType === "application/pdf") {
    const stream = await store.readStream(key, pin);
    if (!stream) return refuse(INCOMPLETE_MESSAGE, "incomplete");
    // Bounded: a scan that runs past its 2-minute budget is a refusal, well inside maxDuration.
    const { problem, why } = await scanPdf(stream, { timeMs: PDF_SCAN_MS });
    if (problem) {
      console.warn("Artwork upload: PDF refused:", problem, why);
      return refuse(problem === "encrypted" ? ENCRYPTED_PDF_MESSAGE : UNSAFE_PDF_MESSAGE, problem === "encrypted" ? "encrypted_pdf" : "unsafe_pdf");
    }
  }
  return null;
}

export async function handleComplete(request, { store, secret, now = Date.now }) {
  const body = await readBody(request, 1024 * 1024);
  const t = body && verifyToken("upload", body.token, secret, now());
  if (!t || t.m !== store.mode || !isArtworkKey(t.k) || prefixOfKey(t.k) === INCOMING_PREFIX || !Number.isInteger(t.s) || !(t.s > 0)) return json({ error: EXPIRED_MESSAGE, code: "expired" }, 400);
  if (t.st && (prefixOfKey(t.st) !== INCOMING_PREFIX || refOfKey(t.st) !== refOfKey(t.k))) return json({ error: EXPIRED_MESSAGE, code: "expired" }, 400);
  const key = t.k;
  let checking = false; // from here on, a failure must not leave an unchecked file behind

  try {
    if (t.st) {
      // Single PUT: move it from incoming/ to its real key (only the server can write there), then
      // check that copy. The real key is written once only: a retried complete (or a second PUT
      // with the same link) finds it there, and the incoming copy is just dropped.
      const staged = await store.head(t.st);
      if (staged && (await store.head(key))) {
        await quietly(() => store.remove(t.st));
      } else if (staged) {
        if (staged.size !== t.s) {
          await quietly(() => store.remove(t.st));
          return json({ error: INCOMPLETE_MESSAGE, code: "incomplete" }, 400);
        }
        // Copy exactly the bytes that were looked at (If-Match), with only our type stored.
        checking = true;
        await store.copy(t.st, key, { ifMatch: staged.etag || undefined, contentType: t.t });
        await quietly(() => store.remove(t.st));
      }
    }
    if (t.u) {
      const parts = checkParts(body.parts, t.n);
      if (!parts) return json({ error: INCOMPLETE_MESSAGE, code: "incomplete" }, 400);
      try {
        await store.completeMultipart(key, t.u, parts);
      } catch (e) {
        // Already completed (a retried request)? Then the object is there: verify it as usual.
        if (!(await store.head(key).catch(() => null))) {
          console.warn("Artwork upload: completing the multipart upload failed", safeB2Error(e));
          await quietly(() => store.abortMultipart(key, t.u));
          return json({ error: INCOMPLETE_MESSAGE, code: "incomplete" }, 400);
        }
      }
    }
    checking = true;
    const v = await verifyStoredObject(store, { key, size: t.s, contentType: t.t });
    checking = false;
    if (!v.ok) return json({ error: v.message, code: v.code }, v.status);
  } catch (e) {
    console.error("Artwork upload complete failed:", safeB2Error(e));
    // Fail closed: a file whose check didn't finish is never left where a link can reach it.
    if (checking) await quietly(() => store.remove(key));
    return json({ error: UPLOAD_FAILED_MESSAGE, code: "failed" }, 502);
  }

  const ref = refOfKey(key);
  return json({
    ok: true, key, ref, size: t.s, contentType: t.t, verifiedAt: new Date(now()).toISOString(),
    url: fileUrl(ref, secret, originOf(request)),
    path: fileUrl(ref, secret),
  });
}

// ---------------------------------------------------------------------------------------------
// abort

export async function handleAbort(request, { store, secret, now = Date.now }) {
  const body = await readBody(request, 8000);
  const t = body && verifyToken("upload", body.token, secret, now());
  if (!t || t.m !== store.mode || !isArtworkKey(t.k)) return json({ error: EXPIRED_MESSAGE, code: "expired" }, 400);
  if (t.u) await quietly(() => store.abortMultipart(t.k, t.u));
  if (t.st && prefixOfKey(t.st) === INCOMING_PREFIX) await quietly(() => store.remove(t.st));
  // pending/<ref> and orders/<ref> are never deleted here: once /complete has checked a file it may
  // be on an order (whose promotion hasn't run yet), and anyone holding this token could otherwise
  // remove it. An unused pending/ file is cleared by the 30-day lifecycle rule.
  return json({ ok: true });
}

// ---------------------------------------------------------------------------------------------
// file

/**
 * Content-Disposition for a stored file. PNG / JPEG open in the browser (inline) unless
 * ?download=1; SVG is an attachment unless ?inline=1 (an <img> preview); PDF is ALWAYS an
 * attachment (a PDF viewer runs actions and links; the bytes are checked, but a download is never
 * opened in a browser tab on the storage host). The name is the server-made safe name (letters,
 * digits, . _ -), also given RFC 5987 style.
 */
export function contentDisposition(ref, { download = false, inline = false } = {}) {
  const name = ref.split("/").pop().replace(/[^\w.-]/g, "_");
  const type = contentTypeForName(name);
  const asInline = !download && type !== "application/pdf" && (type === SVG_TYPE ? inline : true);
  return `${asInline ? "inline" : "attachment"}; filename="${name}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}

/** Headers for a user file served by this site (local store, or any SVG). */
export function fileHeaders(contentType, disposition, size) {
  return {
    "Content-Type": contentType,
    "Content-Disposition": disposition,
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": FILE_CSP,
    "Cross-Origin-Resource-Policy": "same-origin",
    "Referrer-Policy": "no-referrer",
    "Cache-Control": "private, max-age=300",
    ...(Number.isFinite(size) && size >= 0 ? { "Content-Length": String(size) } : {}),
  };
}

/** The key a link's ref is stored under now: orders/<ref> (paid / admin), else pending/<ref>, else null. */
export async function resolveRefKey(store, ref) {
  for (const prefix of [ORDERS_PREFIX, PENDING_PREFIX]) {
    const key = objectKey(prefix, ref);
    const head = await store.head(key);
    if (head) return { key, size: head.size };
  }
  return null;
}

export async function handleFile(request, { store, secret }) {
  const q = new URL(request.url).searchParams;
  const ref = q.get("f") || "";
  const sig = q.get("sig") || "";
  const notFound = () => json({ error: "File not found.", code: "not_found" }, 404, { "X-Content-Type-Options": "nosniff" });
  if (!isFileRef(ref) || !fileSigOk(ref, sig, secret)) return notFound();
  // Our type, from the server-made extension (checked against the bytes at upload), never B2's.
  const contentType = contentTypeForName(ref);
  if (!contentType) return notFound();
  const disposition = contentDisposition(ref, { download: q.get("download") === "1", inline: q.get("inline") === "1" });
  try {
    const found = await resolveRefKey(store, ref);
    if (!found) return notFound();
    // SVGs (and everything on the local store) are streamed through this route with a locked-down
    // CSP (sandbox: no script, an opaque origin), so they can never act as part of this site.
    if (store.mode === "local" || contentType === SVG_TYPE) {
      const stream = await store.readStream(found.key);
      if (!stream) return notFound();
      return new Response(stream, { headers: fileHeaders(contentType, disposition, found.size) });
    }
    // PNG / JPEG / PDF: a fresh 10-minute B2 link, with B2 told to send our type and disposition.
    const url = await store.downloadUrl(found.key, { disposition, contentType, expiresIn: DOWNLOAD_URL_TTL_SEC });
    return new Response(null, {
      status: 302,
      headers: {
        Location: url,
        "Cache-Control": "private, max-age=300", // shorter than the 10-minute link
        "Referrer-Policy": "no-referrer",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": FILE_CSP,
      },
    });
  } catch (e) {
    console.error("Artwork file link failed:", safeB2Error(e));
    return json({ error: "The file could not be opened. Please try again.", code: "file_open_failed" }, 502);
  }
}

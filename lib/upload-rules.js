// Customer artwork upload rules, shared by the browser helper (lib/upload-artwork.js) and the
// server routes (app/api/upload/*). Pure: no imports, so node --test loads it too.
//
// Every customer upload goes straight from the browser to a private Backblaze B2 bucket
// (see lib/b2.js, lib/upload-flow.js and B2-SETUP.md):
//   POST /api/upload/start     → checks the file, returns presigned upload URL(s) + a signed token
//   PUT  <presigned URL(s)>    → the browser sends the bytes to B2 (one PUT, or 16 MB parts)
//   POST /api/upload/complete  → the server asks B2 whether the file is there, has the declared
//                                size and really is a PDF / PNG / JPG / WEBP; else deletes it
//   GET  /api/upload/file      → permanent signed link: 302 to a fresh 10-minute B2 download URL
//                                (SVGs are streamed through our server with a locked-down CSP)
//
// Keys: customer uploads go to pending/<yyyy-mm>/<id>/<name>; a B2 lifecycle rule deletes them
// after 30 days unless an order is paid, which copies them to orders/<yyyy-mm>/<id>/<name> (kept
// forever, see lib/upload-promote.js). Admin uploads go straight to orders/. The permanent link
// carries only "<yyyy-mm>/<id>/<name>" (the file ref), so it never changes when a file is promoted.
// Old Cloudinary / Firebase links on existing orders are left exactly as they are.
// Nothing big is ever POSTed through our server: Vercel refuses request bodies over 4.5 MB with a
// plain-text "Request Entity Too Large" before our code runs.

export const MB = 1024 * 1024;
export const MAX_ARTWORK_BYTES = 500 * MB;
/** SVGs are read whole on the server and checked element by element (lib/svg-safety.js), so they are capped lower. */
export const SVG_MAX_BYTES = 20 * MB;

/** Up to this size a file is sent with one presigned PUT; above it, as a multipart upload. */
export const SINGLE_PUT_MAX_BYTES = 25 * MB;
/** Multipart part size on B2 (B2's minimum part is 5 MB; only the last part may be smaller). */
export const PART_SIZE = 16 * MB;
export const B2_MIN_PART_BYTES = 5 * MB;
/** S3 / B2 allow at most 10,000 parts. */
export const MAX_PARTS = 10000;

export const SUPPORT_EMAIL = "support@apexworkwear.ca";
export const FILE_TOO_BIG_MESSAGE = `This file is too big (over 500 MB). Please email it to ${SUPPORT_EMAIL} and mention your order.`;
export const SVG_TOO_BIG_MESSAGE = `This SVG is too big (over 20 MB). Please send it as a PDF, or email it to ${SUPPORT_EMAIL}.`;
export const UNSAFE_SVG_MESSAGE = `We can't accept this SVG: it contains scripts, links or other content we don't allow. Please export it again as a plain SVG (or a PDF), or email it to ${SUPPORT_EMAIL}.`;
export const UNSAFE_PDF_MESSAGE = `We can't accept this PDF: it contains scripts, attachments or actions we don't allow. Please export it again as a plain print PDF, or email it to ${SUPPORT_EMAIL}.`;
export const ENCRYPTED_PDF_MESSAGE = `This PDF is password-protected or encrypted, so we can't check it. Please save it without security, or email it to ${SUPPORT_EMAIL}.`;
export const FILE_EXPIRED_MESSAGE = (product) => `Your uploaded file for ${product || "an item in your cart"} has expired. Please upload it again.`;
export const UPLOAD_FAILED_MESSAGE = `The upload failed. Please try again, or email the file to ${SUPPORT_EMAIL}.`;
export const UPLOADS_NOT_SET_UP_MESSAGE = `Uploads are not set up yet. Please email your file to ${SUPPORT_EMAIL}.`;
export const TOO_MANY_UPLOADS_MESSAGE = `Too many uploads from this connection. Please wait a few minutes, or email the file to ${SUPPORT_EMAIL}.`;
export const WRONG_TYPE_MESSAGE = "Please upload a PDF, PNG, JPG or SVG file.";
export const EMPTY_FILE_MESSAGE = "This file is empty. Please choose the file again.";
export const NO_FILE_MESSAGE = "Please choose a file to upload.";
/** The /api/upload/file rate-limit reply (a link opened in the browser, so not translated there). */
export const TOO_MANY_REQUESTS_MESSAGE = "Too many requests. Please wait a few minutes.";
// The French (and English) text for each of these is in lib/i18n/messages/upload.*.js under
// upload.errors.*; uploadErrorText() in lib/upload-artwork.js picks it by code (English stays as is).

export const ARTWORK_FORMATS = ["pdf", "png", "jpg", "jpeg", "svg"];
/** The file picker's accept attribute. */
export const ARTWORK_ACCEPT = ".pdf,.png,.jpg,.jpeg,.svg,application/pdf,image/png,image/jpeg,image/svg+xml";
export const UPLOAD_PURPOSES = ["artwork", "logo", "mockup", "admin"];
const TYPE_BY_EXT = { pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", svg: "image/svg+xml" };
const EXT_BY_TYPE = { "application/pdf": "pdf", "image/png": "png", "image/jpeg": "jpg", "image/svg+xml": "svg" };
const DECLARED_TYPES = { "application/pdf": "application/pdf", "image/png": "image/png", "image/jpeg": "image/jpeg", "image/jpg": "image/jpeg", "image/pjpeg": "image/jpeg", "image/svg+xml": "image/svg+xml" };
export const SVG_TYPE = "image/svg+xml";

/** "logo.PNG" → "png" ("" when there is none). */
export function fileExtension(name) {
  const m = String(name || "").toLowerCase().match(/\.([a-z0-9]{1,8})$/);
  return m ? m[1] : "";
}

/** The content type for a stored file name ("a.pdf" → "application/pdf"), or null. */
export function contentTypeForName(name) {
  return TYPE_BY_EXT[fileExtension(name)] || null;
}

/**
 * The content type to store an artwork file under, from its declared type and its name, or null
 * when it isn't a PDF / PNG / JPG / SVG. A declared type that isn't one of ours is refused even
 * with a good extension; an empty declared type (some browsers) goes by the extension.
 */
export function artworkContentType(type, name) {
  const declared = String(type || "").toLowerCase().split(";")[0].trim();
  const byExt = TYPE_BY_EXT[fileExtension(name)] || null;
  if (declared && declared !== "application/octet-stream") {
    const t = DECLARED_TYPES[declared] || null;
    if (!t) return null;
    // A name with one of our extensions has to agree with the type (logo.pdf sent as image/png is odd).
    if (byExt && byExt !== t) return null;
    return t;
  }
  return byExt;
}

/** How many leading bytes sniffArtworkType wants (an SVG's "<svg" must be in the first 4 KB). */
export const SNIFF_BYTES = 4096;

const latin1 = (b, n) => {
  let s = "";
  for (let i = 0; i < Math.min(b.length, n); i++) s += String.fromCharCode(b[i]);
  return s;
};

/** What a file's first bytes (up to 4 KB) say it is (PDF / PNG / JPEG / SVG), or null. */
export function sniffArtworkType(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
  const at = (i, list) => list.every((x, k) => b[i + k] === x);
  if (at(0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (at(0, [0xff, 0xd8, 0xff])) return "image/jpeg";
  // "%PDF-" first (after an optional UTF-8 byte-order mark and whitespace). Not "anywhere in the
  // first 1 KB": a gzip or HTML preamble with "%PDF-" in it must not pass as a PDF.
  let p = at(0, [0xef, 0xbb, 0xbf]) ? 3 : 0;
  while (p < 64 && p < b.length && [0x00, 0x09, 0x0a, 0x0c, 0x0d, 0x20].includes(b[p])) p++;
  if (at(p, [0x25, 0x50, 0x44, 0x46, 0x2d])) return "application/pdf";
  // SVG: text that starts (after a BOM / whitespace) with <?xml, <svg or <!--, with <svg in the first 4 KB.
  const head = latin1(b, SNIFF_BYTES).replace(/^(\xEF\xBB\xBF|\uFEFF)/, "").replace(/^\s+/, "");
  if (/^(<\?xml|<svg[\s>/]|<!--)/i.test(head) && /<svg[\s>/]/i.test(head)) return SVG_TYPE;
  return null;
}

/**
 * Checks a file before any upload: { ok: true, contentType } or { ok: false, message, code }.
 * size in bytes, type the declared type, name the file name.
 */
export function checkArtwork({ size, type, name }) {
  const n = Number(size);
  if (!Number.isFinite(n) || n <= 0) return { ok: false, message: EMPTY_FILE_MESSAGE, code: "empty" };
  if (n > MAX_ARTWORK_BYTES) return { ok: false, message: FILE_TOO_BIG_MESSAGE, tooBig: true, code: "too_big" };
  const contentType = artworkContentType(type, name);
  if (!contentType) return { ok: false, message: WRONG_TYPE_MESSAGE, code: "wrong_type" };
  if (contentType === SVG_TYPE && n > SVG_MAX_BYTES) return { ok: false, message: SVG_TOO_BIG_MESSAGE, tooBig: true, code: "too_big" };
  return { ok: true, contentType };
}

/** "artwork" when the purpose isn't one we know. */
export function normalizePurpose(purpose) {
  return UPLOAD_PURPOSES.includes(purpose) ? purpose : "artwork";
}

/** A file name safe for a storage key: letters, digits, dot, dash, underscore; at most 100 characters. */
export function safeFileName(name, contentType = "") {
  // The stored extension follows the (checked) content type when there is one.
  const ext = EXT_BY_TYPE[contentType] || fileExtension(name) || "bin";
  const base = String(name || "artwork").split(/[\\/]/).pop().replace(/\.[^.]*$/, "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\w.-]+/g, "-").replace(/-+/g, "-").replace(/^[-.]+|[-.]+$/g, "").slice(0, 80) || "artwork";
  return `${base}.${ext}`;
}

export const PENDING_PREFIX = "pending";
export const ORDERS_PREFIX = "orders";
/**
 * Single-PUT uploads land here first: the presigned PUT stays valid for 15 minutes, so the server
 * copies the file to its real key (which no upload link can write) and checks THAT copy. A B2
 * lifecycle rule clears leftovers after a day.
 */
export const INCOMING_PREFIX = "incoming";
const PREFIXES = [PENDING_PREFIX, ORDERS_PREFIX, INCOMING_PREFIX];

/** <yyyy-mm>/<random 24-char id>/<safe name>: one upload's file ref (the key without its prefix). */
export function artworkFileRef(name, contentType, { now = new Date(), id } = {}) {
  const month = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  return `${month}/${id || randomId()}/${safeFileName(name, contentType)}`;
}

const REF_RE = /^\d{4}-\d{2}\/[A-Za-z0-9]{24}\/[A-Za-z0-9_][\w.-]{0,99}\.(pdf|png|jpg|svg)$/;

/** True for refs made by artworkFileRef (and nothing else: no "..", no other folders). */
export function isFileRef(ref) {
  return typeof ref === "string" && ref.length <= 140 && REF_RE.test(ref) && !ref.includes("..");
}

/** "pending/<ref>", "orders/<ref>" or "incoming/<ref>". */
export function objectKey(prefix, ref) {
  if (!PREFIXES.includes(prefix)) throw new Error("bad prefix");
  return `${prefix}/${ref}`;
}

/** True for pending/<ref>, orders/<ref> and incoming/<ref> keys. */
export function isArtworkKey(key) {
  if (typeof key !== "string") return false;
  const slash = key.indexOf("/");
  return PREFIXES.includes(key.slice(0, slash)) && isFileRef(key.slice(slash + 1));
}

/** The prefix of a key ("pending" | "orders" | "incoming"). */
export const prefixOfKey = (key) => String(key).slice(0, String(key).indexOf("/"));

/** The ref part of a key ("pending/2026-12/x/a.pdf" → "2026-12/x/a.pdf"). */
export const refOfKey = (key) => String(key).slice(String(key).indexOf("/") + 1);

/** 24 random URL-safe characters (crypto when there is one). */
export function randomId(length = 24) {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  const bytes = new Uint8Array(length);
  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(bytes);
  else for (let i = 0; i < length; i++) bytes[i] = Math.floor(Math.random() * 256);
  return Array.from(bytes, (x) => chars[x % chars.length]).join("");
}

/**
 * How a file of `size` bytes is sent:
 *   { multipart: false, partSize: size, parts: [{ partNumber: 1, start: 0, end: size, size }] }  (≤ singleMax)
 *   { multipart: true,  partSize, parts: [...] }   parts of partSize, the last one smaller.
 * start / end are byte offsets for file.slice(start, end).
 */
export function planParts(size, { singleMax = SINGLE_PUT_MAX_BYTES, partSize = PART_SIZE } = {}) {
  const n = Math.floor(Number(size));
  if (!(n > 0)) return { multipart: false, partSize: 0, parts: [] };
  if (n <= singleMax) return { multipart: false, partSize: n, parts: [{ partNumber: 1, start: 0, end: n, size: n }] };
  const count = Math.ceil(n / partSize);
  const parts = [];
  for (let i = 0; i < count; i++) {
    const start = i * partSize;
    const end = Math.min(n, start + partSize);
    parts.push({ partNumber: i + 1, start, end, size: end - start });
  }
  return { multipart: true, partSize, parts };
}

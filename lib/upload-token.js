// Server only: HMAC-signed notes for the artwork upload flow (same scheme as the shipping quote
// tokens in lib/shipping-zones.js: base64url(JSON) + "." + HMAC-SHA256).
//   upload token  { k: key, s: size, t: content type, u: multipart uploadId | null, n: part count,
//                   m: "b2" | "local", exp }  → /complete and /abort can't be pointed at another key.
//   part token    { k, u, p: part number, s: part size, exp }  (local fake store only)
//   file link     sig = HMAC("file:" + ref): the permanent /api/upload/file?f=<ref>&sig=… link, where
//                 ref = "<yyyy-mm>/<id>/<name>" (no pending/ or orders/ prefix, so promotion never
//                 changes a link).
// Each kind is signed with its own prefix, so one can never be replayed as another.
import crypto from "crypto";

const b64 = (s) => Buffer.from(s, "utf8").toString("base64url");
const hmac = (body, secret) => crypto.createHmac("sha256", secret).update(body).digest("base64url");

// A random key for this server process when no secret is set (local machine only: links then stop
// working when the dev server restarts).
const processKey = globalThis.__apexUploadKey || (globalThis.__apexUploadKey = crypto.randomBytes(32).toString("hex"));

/** UPLOAD_SIGNING_SECRET must be at least this long outside this computer. */
export const UPLOAD_SECRET_MIN_LENGTH = 32;

/**
 * The signing secret. File links are permanent, so it must never change once orders carry links.
 *   Live (allowProcessKey false): UPLOAD_SIGNING_SECRET only, and at least 32 characters, so a
 *     short value can't be guessed offline from one link and rotating CRON_SECRET / the shipping
 *     quote secret never breaks artwork links. Returns "" otherwise (uploads then answer 503).
 *   This computer (allowProcessKey true): that, else the shipping quote secret, else CRON_SECRET,
 *     else a random key for this server process.
 */
export function uploadSecret({ env = process.env, allowProcessKey = false } = {}) {
  const own = String(env.UPLOAD_SIGNING_SECRET || "");
  if (own.length >= UPLOAD_SECRET_MIN_LENGTH) return `apex-upload:${own}`;
  if (!allowProcessKey) return "";
  const s = own || env.SHIPPING_QUOTE_SECRET || env.CRON_SECRET || "";
  return `apex-upload:${s || processKey}`;
}

function equal(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

/** "<payload>.<sig>" for kind ("upload" | "part"), valid for ttlMs. */
export function signToken(kind, payload, secret, { now = Date.now(), ttlMs }) {
  if (!secret) throw new Error("no upload signing secret");
  const body = b64(JSON.stringify({ ...payload, exp: now + ttlMs }));
  return `${body}.${hmac(`${kind}:${body}`, secret)}`;
}

/** The payload when the signature is right and it hasn't expired, else null. */
export function verifyToken(kind, token, secret, now = Date.now()) {
  if (!secret || typeof token !== "string" || token.length > 4000) return null;
  const [body, sig, extra] = token.split(".");
  if (!body || !sig || extra !== undefined) return null;
  if (!equal(hmac(`${kind}:${body}`, secret), sig)) return null;
  let payload;
  try {
    payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (!payload || typeof payload !== "object" || !(Number(payload.exp) > now)) return null;
  return payload;
}

/** The signature of a permanent file link. */
export function fileSig(ref, secret) {
  return hmac(`file:${ref}`, secret).slice(0, 32);
}

export function fileSigOk(ref, sig, secret) {
  if (!secret || typeof ref !== "string" || typeof sig !== "string" || sig.length !== 32) return false;
  return equal(fileSig(ref, secret), sig);
}

/** "/api/upload/file?f=<ref>&sig=…" (origin optional: "https://www.apexworkwear.ca"). */
export function fileUrl(ref, secret, origin = "") {
  return `${origin}/api/upload/file?f=${encodeURIComponent(ref)}&sig=${fileSig(ref, secret)}`;
}

/**
 * The file ref of one of our links ("https://…/api/upload/file?f=…&sig=…", absolute or relative),
 * or null for anything else (Cloudinary, Firebase, product photos…). With a secret, the signature
 * must be right too.
 */
export function refFromLink(link, secret = "") {
  if (typeof link !== "string" || link.length > 600 || !link.includes("/api/upload/file?")) return null;
  let u;
  try { u = new URL(link, "https://x.invalid"); } catch { return null; }
  if (u.pathname !== "/api/upload/file") return null;
  const ref = u.searchParams.get("f") || "";
  if (!/^\d{4}-\d{2}\/[A-Za-z0-9]{24}\/[\w.-]{1,100}$/.test(ref) || ref.includes("..")) return null;
  if (secret && !fileSigOk(ref, u.searchParams.get("sig") || "", secret)) return null;
  return ref;
}

/** Hosts whose https links may be kept on an order as they are (older artwork, product photos). */
export const ORDER_LINK_HOSTS = new Set([
  "www.apexworkwear.ca", "apexworkwear.ca",
  "res.cloudinary.com", "firebasestorage.googleapis.com", "storage.googleapis.com",
  "cdn.ssactivewear.com", "www.ssactivewear.com",
]);

/**
 * An artwork / logo / mockup link from a browser, made safe to store on an order (staff open these
 * links from the admin pages and emails):
 *   one of our file links (any origin, even a foreign one) → the relative "/api/upload/file?f=…&sig=…"
 *     (with a secret, only when its signature is right; the link is rebuilt, nothing else is kept)
 *   an https link on ORDER_LINK_HOSTS → as it is (at most 2,000 characters)
 *   anything else (other hosts, http:, javascript:, data:, …) → null
 */
export function cleanOrderLink(link, secret = "") {
  if (typeof link !== "string" || !link || link.length > 2000) return null;
  const ref = refFromLink(link, secret);
  if (ref) {
    if (secret) return fileUrl(ref, secret);
    let sig = "";
    try { sig = new URL(link, "https://x.invalid").searchParams.get("sig") || ""; } catch { return null; }
    return /^[A-Za-z0-9_-]{32}$/.test(sig) ? `/api/upload/file?f=${encodeURIComponent(ref)}&sig=${sig}` : null;
  }
  if (link.includes("/api/upload/file")) return null; // looks like ours but isn't valid
  let u;
  try { u = new URL(link); } catch { return null; }
  return u.protocol === "https:" && !u.username && !u.password && ORDER_LINK_HOSTS.has(u.hostname.toLowerCase()) ? link : null;
}

// Small helpers for our own artwork links ("/api/upload/file?f=<ref>&sig=…", absolute or relative,
// made by /api/upload/complete, see lib/upload-flow.js) and for the logos the apparel designer
// keeps. Pure: no imports, so the browser, the server and node --test all load it.
//
// A designer logo carries two links:
//   imageUrl: what the page shows and draws on the canvas. Right after an upload it is a local
//             blob: copy of the customer's file (instant, and it never "taints" a canvas).
//   fileUrl:  the permanent B2 link that goes on the cart and the order.
// Blob links only live in this browser tab, so they are never saved on a cart line.

export const UPLOAD_FILE_PATH = "/api/upload/file";

const BASE = "https://x.invalid";

function parse(url) {
  if (typeof url !== "string" || !url || url.length > 2000) return null;
  try { return new URL(url, BASE); } catch { return null; }
}

/** True for one of our artwork links (absolute or relative), whatever its extra parameters. */
export function isUploadLink(url) {
  const u = parse(url);
  return Boolean(u && u.pathname === UPLOAD_FILE_PATH && u.searchParams.get("f"));
}

/** True for a link that only exists in this browser tab (blob: or data:). */
export function isLocalPreview(url) {
  return typeof url === "string" && /^(blob|data):/i.test(url);
}

/** The link with one query parameter set (or removed with value null); relative links stay relative. */
export function withLinkParam(url, key, value) {
  const u = parse(url);
  if (!u) return url;
  if (value == null) u.searchParams.delete(key);
  else u.searchParams.set(key, value);
  return u.origin === BASE ? `${u.pathname}${u.search}${u.hash}` : u.toString();
}

/**
 * One of our links as a path on THIS site ("/api/upload/file?…"): whatever host it was written
 * with (another domain, an old preview deploy), it can only ever open our own file route.
 */
export function relativeUploadLink(url) {
  if (!isUploadLink(url)) return url;
  const u = parse(url);
  return `${u.pathname}${u.search}`;
}

/** For an <img> preview: our links get inline=1 (SVGs are otherwise sent as attachments). Other links as they are. */
export function inlinePreviewLink(url) {
  return isUploadLink(url) ? withLinkParam(relativeUploadLink(url), "inline", "1") : url;
}

/** Our link that always downloads (download=1); null for anything else. */
export function uploadDownloadLink(url) {
  return isUploadLink(url) ? withLinkParam(withLinkParam(relativeUploadLink(url), "inline", null), "download", "1") : null;
}

/** Our link without the inline / download switches (the form saved on carts and orders). */
export function plainUploadLink(url) {
  return isUploadLink(url) ? withLinkParam(withLinkParam(relativeUploadLink(url), "inline", null), "download", null) : url;
}

/** The stored file name of one of our links ("2026-12/<id>/logo.png" → "logo.png"), else "". */
export function uploadLinkFileName(url) {
  if (!isUploadLink(url)) return "";
  return String(parse(url).searchParams.get("f") || "").split("/").pop();
}

/** True when a link points at a picture an <img> can show (PNG / JPG / WEBP / GIF / SVG). PDFs are not. */
export function isImageLink(url) {
  const name = isUploadLink(url) ? uploadLinkFileName(url) : String(parse(url)?.pathname || "");
  return /\.(png|jpe?g|webp|gif|svg)$/i.test(name);
}

/** The link to keep on the cart for a designer logo: its B2 link, else a hosted imageUrl (older lines), else "". */
export function logoFileUrl(logo) {
  if (!logo || typeof logo !== "object") return "";
  if (typeof logo.fileUrl === "string" && logo.fileUrl && !isLocalPreview(logo.fileUrl)) return plainUploadLink(logo.fileUrl);
  if (typeof logo.imageUrl === "string" && logo.imageUrl && !isLocalPreview(logo.imageUrl)) return plainUploadLink(logo.imageUrl);
  return "";
}

/** A logo as saved on a cart line: both links are the permanent one, no blob: link, no upload flags. */
export function logoForCart(logo) {
  const url = logoFileUrl(logo);
  const { uploading, ...rest } = logo || {};
  void uploading;
  return { ...rest, imageUrl: url, fileUrl: url };
}

/** { front: [...], back: [...] } → the same, ready to save on a cart line. */
export function logosForCart(bySide) {
  const out = {};
  for (const [side, list] of Object.entries(bySide && typeof bySide === "object" ? bySide : {})) {
    out[side] = Array.isArray(list) ? list.map(logoForCart) : [];
  }
  return out;
}

/** A logo from a saved cart line, ready for the designer: fileUrl kept, imageUrl a preview link. */
export function restoredLogo(logo) {
  if (!logo || typeof logo !== "object") return logo;
  const url = logoFileUrl(logo);
  return { ...logo, fileUrl: url, imageUrl: url ? inlinePreviewLink(url) : logo.imageUrl, uploading: false };
}

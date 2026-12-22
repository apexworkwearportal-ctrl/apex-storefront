// Pure helpers for proxy.js (runs on every page view: keep this file tiny, no imports).
// The language is never in the address bar: proxy.js rewrites /<path> to the internal
// /<seg>/<path> (app/[lang]/...) from the apex_lang cookie, so each page is prerendered once per
// language and served as a static file.
//   langSegmentFor("fr-CA") -> "fr"     langSegmentFor(undefined) -> "en"
//   stripLangPrefix("/fr/cart") -> "/cart"   stripLangPrefix("/cart") -> null (no prefix)

export const LANG_SEGMENTS = ["en", "fr"];
export const LANG_COOKIE_NAME = "apex_lang"; // same as LANG_COOKIE in ./index.js
export const GEO_COOKIE = "apex_geo"; // "qc" = visitor in Quebec (set by proxy.js, read by LanguagePrompt)
export const GEO_COOKIE_MAX_AGE = 3600; // 1 hour, in seconds

/** "fr" for any French cookie value ("fr-CA", "fr", "fr_ca"), otherwise "en". */
export function langSegmentFor(cookieValue) {
  const v = String(cookieValue || "").trim().toLowerCase();
  return v === "fr" || v.startsWith("fr-") || v.startsWith("fr_") ? "fr" : "en";
}

/** "fr-CA" | "en" for an internal segment value (the root param of app/[lang]). */
export function langFromSegment(segment) {
  return segment === "fr" ? "fr-CA" : "en";
}

/**
 * The path without a leading /en or /fr segment, or null when it has none.
 * "/en" -> "/", "/fr/products/1" -> "/products/1", "/english" -> null.
 */
export function stripLangPrefix(pathname) {
  const m = /^\/(en|fr)(?=\/|$)(.*)$/.exec(String(pathname || ""));
  if (!m) return null;
  return m[2] || "/";
}

/** The internal path for a public path: ("/about", "fr") -> "/fr/about", ("/", "en") -> "/en". */
export function internalPath(pathname, segment) {
  const p = String(pathname || "/");
  return `/${segment}${p === "/" ? "" : p}`;
}

/** The pathname a visitor sees (the browser URL), from either form: "/en/about" or "/about" -> "/about". */
export function publicPathname(pathname) {
  if (pathname == null) return pathname;
  return stripLangPrefix(pathname) ?? pathname;
}

/** True when the cookie string has apex_geo=qc. */
export function geoQuebecFromCookieString(cookieString) {
  return /(?:^|;\s*)apex_geo=qc(?:;|$)/i.test(String(cookieString || ""));
}

/** True when the cookie string has a non-empty apex_lang (the visitor already chose). */
export function langChosenFromCookieString(cookieString) {
  return /(?:^|;\s*)apex_lang=[^;\s]/.test(String(cookieString || ""));
}

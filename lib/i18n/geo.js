// Quebec detection for the one-time language popup. Pure: pass request headers in.
// Used by proxy.js only (edge-safe, no imports):
//   if (isQuebec(request.headers)) response.cookies.set("apex_geo", "qc", ...)
// Never call headers() from a page or layout for this: every page would become dynamic (slow).
// The popup reads the apex_geo cookie in the browser (components/LanguagePrompt.js).
// Vercel sets x-vercel-ip-country / x-vercel-ip-country-region on every request (NextRequest.geo is gone).
// Local/preview testing: APEX_FORCE_GEO=QC forces true outside production (NODE_ENV !== "production",
// or a Vercel preview deployment). It is ignored on the live site.

function readHeader(headers, name) {
  if (!headers) return "";
  if (typeof headers.get === "function") return headers.get(name) || "";
  const direct = headers[name] ?? headers[name.toLowerCase()];
  return Array.isArray(direct) ? direct[0] || "" : direct || "";
}

export function geoOverrideActive(env = process.env) {
  const nonProduction = env.NODE_ENV !== "production" || env.VERCEL_ENV === "preview";
  return nonProduction && String(env.APEX_FORCE_GEO || "").toUpperCase() === "QC";
}

export function isQuebec(headers, env = process.env) {
  if (geoOverrideActive(env)) return true;
  const country = String(readHeader(headers, "x-vercel-ip-country")).toUpperCase();
  const region = String(readHeader(headers, "x-vercel-ip-country-region")).toUpperCase();
  return country === "CA" && region === "QC";
}

// Ad and campaign tags that Google Ads, Meta, Microsoft and email tools add to links (gclid, gbraid,
// wbraid, fbclid, msclkid, utm_*…). Pages never use them to choose what to show; when a page sends
// the visitor on to another address, they go along so the ad's tracking still works.
// tracking_test (the site's own tracking test mode, docs/conversion-tracking.md) goes along too, so
// a redirect never drops a test session into live tracking.
// Plain JS, no imports: used by proxy.js and the pages.
const AD_PARAM = /^(utm_[a-z_]+|gclid|gclsrc|gbraid|wbraid|dclid|fbclid|msclkid|ttclid|twclid|li_fat_id|mc_cid|mc_eid|_gl|srsltid|tracking_test)$/i;

/** True for an ad / campaign tag (or tracking_test). */
export const isAdParam = (key) => AD_PARAM.test(String(key || ""));

/**
 * `path` with the ad tags of `params` added (URLSearchParams, or a page's searchParams object).
 * Other parameters are left out.
 */
export function withAdParams(path, params) {
  const pairs = [];
  if (params && typeof params.entries === "function" && typeof params.get === "function") {
    for (const [k, v] of params.entries()) if (isAdParam(k)) pairs.push([k, v]);
  } else if (params && typeof params === "object") {
    for (const [k, v] of Object.entries(params)) {
      if (!isAdParam(k)) continue;
      for (const one of Array.isArray(v) ? v : [v]) if (typeof one === "string") pairs.push([k, one]);
    }
  }
  if (!pairs.length) return path;
  const qs = new URLSearchParams(pairs).toString();
  return `${path}${String(path).includes("?") ? "&" : "?"}${qs}`;
}

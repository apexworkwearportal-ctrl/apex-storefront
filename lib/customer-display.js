// Customer-facing display helpers (pure: safe in the browser, emails and node tests).
//
// Customers never see the names of the shop's suppliers or service providers. The admin keeps
// the real names (carrier "Huuneh" on a hand-typed local delivery, for example); these helpers turn
// them into neutral words wherever a customer reads them (account page, customer emails).

// Supplier / service-provider names that must not reach customers (any case or spacing).
const LOCAL_COURIER = /huuneh/i;
const HIDDEN_PROVIDER = /sina\s*-?\s*lite|e\s*-?\s*shipper|ss\s*activewear|\bs\s*&\s*s\b|\bstripe\b/i;

/**
 * The carrier name a customer sees. Real carriers (UPS, Canada Post, Purolator...) stay as they
 * are; the shop's local courier becomes localLabel ("Local courier"); any other provider name is
 * dropped (""), so only the tracking number shows.
 */
export function customerCarrierName(carrier, localLabel = "Local courier") {
  const c = String(carrier || "").trim();
  if (!c) return "";
  if (LOCAL_COURIER.test(c)) return localLabel;
  if (HIDDEN_PROVIDER.test(c)) return "";
  return c;
}

/**
 * The order number as customers see it on the account page (format unchanged): the print part of a
 * split order is "-PRINT" (stored as -SINALITE); every other id shows as it is.
 */
export const customerOrderNumber = (id) => String(id || "").replace(/-SINALITE$/i, "-PRINT");

/** A saved status as a lookup key: "IN_PRODUCTION" / "In production" → "in_production". */
export const statusKey = (raw) => String(raw || "").trim().toLowerCase().replace(/[\s-]+/g, "_");

/** An unknown status in plain words, sentence case: "ON_BACKORDER" → "On backorder". */
export function statusAsWords(raw) {
  const words = String(raw || "").trim().replace(/[_-]+/g, " ").replace(/\s+/g, " ").toLowerCase();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : "";
}

// Carrier → public tracking page for a tracking number (used to fill the link automatically).
export const CARRIERS = [
  { name: "UPS", url: (n) => `https://www.ups.com/track?tracknum=${encodeURIComponent(n)}` },
  { name: "Canada Post", url: (n) => `https://www.canadapost-postescanada.ca/track-reperage/en#/search?searchFor=${encodeURIComponent(n)}` },
  { name: "Purolator", url: (n) => `https://www.purolator.com/en/shipping/tracker?pin=${encodeURIComponent(n)}` },
  { name: "FedEx", url: (n) => `https://www.fedex.com/fedextrack/?trknbr=${encodeURIComponent(n)}` },
  // The shop's local courier: no public tracking page (type the link in when Huuneh gives one).
  { name: "Huuneh", url: () => "" },
  { name: "DHL", url: (n) => `https://www.dhl.com/ca-en/home/tracking.html?tracking-id=${encodeURIComponent(n)}` },
];

/** Tracking link for a carrier name and number, or "" when the carrier isn't known. */
export function trackingLinkFor(carrier, number) {
  const n = String(number || "").trim();
  const c = CARRIERS.find((x) => x.name.toLowerCase() === String(carrier || "").trim().toLowerCase());
  return c && n ? c.url(n) : "";
}

// Hosts of suppliers / service providers whose own (branded) pages customers must not be sent to.
const PROVIDER_HOST = /e-?shipper|sina-?lite|ssactivewear/i;

/**
 * The tracking link a customer gets. A link to a provider's own page (an eShipper tracking page,
 * for example) becomes the carrier's public tracking page for the number, or "" when the carrier
 * isn't known; any other link stays as it is.
 */
export function customerTrackingUrl(url, carrier = "", number = "") {
  const u = String(url || "").trim();
  if (!u) return "";
  let host = u;
  try { host = new URL(u).hostname; } catch { /* not a full URL: check the text itself */ }
  return PROVIDER_HOST.test(host) ? trackingLinkFor(carrier, number) : u;
}

// Address helpers shared by the cart, the Google Places routes and tests/places-address.test.mjs.
// Pure functions only (no network, no database), safe in the browser and on the server.

// ── Request checks (app/api/places/*) ──────────────────────────────────────────────────────────
export const AUTOCOMPLETE_MIN_CHARS = 3;
export const AUTOCOMPLETE_MAX_CHARS = 200;

/** What the customer typed, tidied, or "" when it is too short / too long to look up. */
export function cleanAutocompleteInput(value) {
  if (typeof value !== "string") return "";
  const s = value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
  if (s.length < AUTOCOMPLETE_MIN_CHARS || s.length > AUTOCOMPLETE_MAX_CHARS) return "";
  return s;
}

/**
 * Google session token (groups the typing and the pick into one billing session): URL-safe base64
 * characters, 36 at most (Google's limit; a v4 UUID fits). "" when missing or not valid.
 */
export function cleanSessionToken(value) {
  return typeof value === "string" && /^[A-Za-z0-9_-]{8,36}$/.test(value) ? value : "";
}

/** A Google place ID (letters, digits, "-" and "_"), or "" when it isn't one. */
export function cleanPlaceId(value) {
  return typeof value === "string" && /^[A-Za-z0-9_-]{10,300}$/.test(value) ? value : "";
}

// ── Google's answers → our shapes ──────────────────────────────────────────────────────────────
const text = (v, max = 200) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

/** Autocomplete (New) suggestions → [{ placeId, main, secondary, text }] (place predictions only, 5 at most). */
export function suggestionsFromAutocomplete(data, max = 5) {
  const list = Array.isArray(data?.suggestions) ? data.suggestions : [];
  const out = [];
  for (const s of list) {
    const p = s?.placePrediction;
    const placeId = cleanPlaceId(p?.placeId);
    if (!placeId) continue;
    const full = text(p?.text?.text);
    const main = text(p?.structuredFormat?.mainText?.text) || full;
    const secondary = text(p?.structuredFormat?.secondaryText?.text);
    if (!main) continue;
    out.push({ placeId, main, secondary, text: full || [main, secondary].filter(Boolean).join(", ") });
    if (out.length >= max) break;
  }
  return out;
}

/**
 * Place Details (New) addressComponents ([{ longText, shortText, types }]) → the cart's fields:
 * { street, suite, city, province, postalCode, country }.
 *   street   = street number + route (short form, "123 Main St W")
 *   suite    = the unit (subpremise), when Google has one
 *   city     = locality, else postal_town, else sublocality, else administrative_area_level_3
 *   province = administrative_area_level_1 short code ("ON", "NY")
 *   country  = two-letter code ("CA", "US")
 */
export function addressFromComponents(components) {
  const list = Array.isArray(components) ? components : [];
  const find = (type) => list.find((c) => Array.isArray(c?.types) && c.types.includes(type));
  const long = (type) => text(find(type)?.longText, 100);
  const short = (type) => text(find(type)?.shortText, 100) || long(type);

  const number = long("street_number");
  const route = short("route");
  const street = [number, route].filter(Boolean).join(" ");
  const city = long("locality") || long("postal_town") || long("sublocality_level_1") || long("sublocality") || long("administrative_area_level_3");
  const province = short("administrative_area_level_1").toUpperCase();
  const country = short("country").toUpperCase();
  return {
    street,
    suite: long("subpremise"),
    city,
    province: /^[A-Z]{2}$/.test(province) ? province : "",
    postalCode: long("postal_code").toUpperCase(),
    country: /^[A-Z]{2}$/.test(country) ? country : "",
  };
}

// ── Address checks (the cart's automatic shipping quote) ──────────────────────────────────────
const CA_POSTAL = /^[ABCEGHJ-NPRSTVXY]\d[ABCEGHJ-NPRSTV-Z] ?\d[ABCEGHJ-NPRSTV-Z]\d$/;
const US_ZIP = /^\d{5}(-?\d{4})?$/;

/** True when the postal code / ZIP looks complete for the country ("M5V 1A1", "90210", "90210-1234"). */
export function postalLooksValid(zip, country) {
  const z = String(zip || "").trim().toUpperCase();
  const c = String(country || "").toUpperCase();
  if (c === "CA") return CA_POSTAL.test(z);
  if (c === "US") return US_ZIP.test(z);
  return z.replace(/[^A-Z0-9]/g, "").length >= 3;
}

/**
 * True when the cart has everything "Calculate shipping" needs: street, city, province / state,
 * country, a complete-looking postal code / ZIP, a phone and an email.
 */
export function isShippingAddressComplete({ address, city, state, zip, country, phone, email }) {
  const filled = (v) => String(v || "").trim().length > 0;
  return filled(address) && String(address).trim().length >= 3 &&
    filled(city) && filled(state) && filled(country) &&
    postalLooksValid(zip, country) &&
    filled(phone) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || "").trim());
}

/**
 * Key of the parts of an address the shipping quote uses (to tell when it has changed). The suite /
 * unit is left out: it doesn't change the price.
 */
export function shippingAddressKey({ address, city, state, zip, country }) {
  const n = (v) => String(v || "").trim().toLowerCase().replace(/\s+/g, " ");
  return [n(address), n(city), n(state), n(zip).replace(/\s/g, ""), n(country)].join("|");
}

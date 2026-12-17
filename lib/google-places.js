// Google Places API (New), server only: address suggestions for the cart's shipping form.
// The API key stays on the server (Admin → Settings → Integrations, or GOOGLE_PLACES_API_KEY);
// the browser talks to app/api/places/* only. Two read-only calls:
//   Autocomplete: POST https://places.googleapis.com/v1/places:autocomplete
//     https://developers.google.com/maps/documentation/places/web-service/place-autocomplete
//   Place Details: GET https://places.googleapis.com/v1/places/{placeId}?sessionToken=…
//     https://developers.google.com/maps/documentation/places/web-service/place-details
// Errors thrown here are for the server log; the routes answer the browser with plain messages and
// never pass on Google's error text or the key.
import { getGooglePlacesKey } from "@/lib/integration-secrets-store";
import { addressFromComponents, suggestionsFromAutocomplete } from "@/lib/places-address";

const BASE_URL = "https://places.googleapis.com/v1";
const TIMEOUT_MS = 5_000;

/** True when a Google Places key is set. */
export async function placesEnabled() {
  return Boolean(await getGooglePlacesKey());
}

async function call(url, init, key) {
  let res;
  try {
    res = await fetch(url, {
      ...init,
      headers: { ...(init.headers || {}), "X-Goog-Api-Key": key },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (e) {
    throw new Error(e?.name === "TimeoutError" ? "Google Places did not answer in time." : "Google Places could not be reached.");
  }
  // Only the status and Google's short reason code go to the log (e.g. API_KEY_HTTP_REFERRER_BLOCKED,
  // SERVICE_DISABLED): the full error text can echo the request.
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    const reasons = (body?.error?.details || []).map((d) => d?.reason).filter((r) => /^[A-Z_]{3,60}$/.test(String(r || "")));
    const status = /^[A-Z_]{3,40}$/.test(String(body?.error?.status || "")) ? body.error.status : "";
    throw new Error(`Google Places answered HTTP ${res.status}${status ? ` ${status}` : ""}${reasons.length ? ` (${reasons.join(", ")})` : ""}.`);
  }
  return res.json().catch(() => {
    throw new Error("Google Places sent a reply that isn't JSON.");
  });
}

/**
 * Suggestions for what the customer typed (Canada and the US only), already cleaned:
 * [{ placeId, main, secondary, text }]. `input` and `sessionToken` must be checked by the caller
 * (lib/places-address.js). Returns null when no key is set.
 */
export async function placeSuggestions(input, sessionToken) {
  const key = await getGooglePlacesKey();
  if (!key) return null;
  const body = { input, includedRegionCodes: ["ca", "us"], languageCode: "en" };
  if (sessionToken) body.sessionToken = sessionToken;
  const data = await call(`${BASE_URL}/places:autocomplete`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-FieldMask": "suggestions.placePrediction.placeId,suggestions.placePrediction.text.text,suggestions.placePrediction.structuredFormat",
    },
    body: JSON.stringify(body),
  }, key);
  return suggestionsFromAutocomplete(data);
}

/**
 * The address of one suggestion: { street, suite, city, province, postalCode, country, formatted }.
 * `placeId` and `sessionToken` must be checked by the caller. Returns null when no key is set.
 */
export async function placeAddress(placeId, sessionToken) {
  const key = await getGooglePlacesKey();
  if (!key) return null;
  const qs = sessionToken ? `?sessionToken=${encodeURIComponent(sessionToken)}` : "";
  const data = await call(`${BASE_URL}/places/${encodeURIComponent(placeId)}${qs}`, {
    method: "GET",
    headers: { "X-Goog-FieldMask": "addressComponents,formattedAddress" },
  }, key);
  const formatted = typeof data?.formattedAddress === "string" ? data.formattedAddress.slice(0, 300) : "";
  return { ...addressFromComponents(data?.addressComponents), formatted };
}

// The address of one suggestion picked in the cart (Google Places, key kept on the server).
//   POST { placeId, sessionToken } → { enabled: true, address: { street, suite, city, province, postalCode, country, formatted } }
//                                    or { enabled: false } when no key is set
// Limits: place ID and session token checked, a per-visitor cap, 5 s timeout. Google's errors are
// never passed on.
import { allowLookup, clientIp } from "@/lib/shipping-guard";
import { placeAddress } from "@/lib/google-places";
import { cleanPlaceId, cleanSessionToken } from "@/lib/places-address";

const noStore = { "Cache-Control": "no-store" };
const MAX_BODY = 1000;
const MAX_PER_WINDOW = 30;
const WINDOW_MS = 5 * 60 * 1000;

export async function POST(req) {
  const text = await req.text().catch(() => "");
  if (!text || text.length > MAX_BODY) return Response.json({ error: "Bad request." }, { status: 400, headers: noStore });
  let body;
  try { body = JSON.parse(text); } catch { body = null; }
  const placeId = cleanPlaceId(body?.placeId);
  const sessionToken = cleanSessionToken(body?.sessionToken);
  if (!placeId || (body?.sessionToken !== undefined && !sessionToken)) {
    return Response.json({ error: "Bad request." }, { status: 400, headers: noStore });
  }

  if (!allowLookup("places-details", clientIp(req), MAX_PER_WINDOW, WINDOW_MS)) {
    return Response.json({ error: "Too many address lookups. Please type the address in." }, { status: 429, headers: noStore });
  }
  try {
    const address = await placeAddress(placeId, sessionToken);
    if (address === null) return Response.json({ enabled: false }, { headers: noStore });
    return Response.json({ enabled: true, address }, { headers: noStore });
  } catch (e) {
    console.warn("[places] details failed:", e.message);
    return Response.json({ error: "That address couldn't be looked up. Please type it in." }, { status: 502, headers: noStore });
  }
}

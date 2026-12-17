// Address suggestions for the cart's shipping form (Google Places, key kept on the server).
//   GET                             → { enabled }  (no Google call; the cart asks once on load)
//   POST { input, sessionToken }    → { enabled: true, suggestions: [{ placeId, main, secondary, text }] }
//                                     or { enabled: false } when no key is set
// Limits: 3–200 characters, a per-visitor cap, 5 s timeout. Google's errors are never passed on.
import { allowLookup, clientIp } from "@/lib/shipping-guard";
import { placeSuggestions, placesEnabled } from "@/lib/google-places";
import { cleanAutocompleteInput, cleanSessionToken } from "@/lib/places-address";

const noStore = { "Cache-Control": "no-store" };
const MAX_BODY = 1000;
// Generous enough for typing several addresses; stops the endpoint being used as a free Google proxy.
const MAX_PER_WINDOW = 120;
const WINDOW_MS = 5 * 60 * 1000;

export async function GET() {
  try {
    return Response.json({ enabled: await placesEnabled() }, { headers: noStore });
  } catch {
    return Response.json({ enabled: false }, { headers: noStore });
  }
}

export async function POST(req) {
  const text = await req.text().catch(() => "");
  if (!text || text.length > MAX_BODY) return Response.json({ error: "Bad request." }, { status: 400, headers: noStore });
  let body;
  try { body = JSON.parse(text); } catch { body = null; }
  const input = cleanAutocompleteInput(body?.input);
  if (!input) return Response.json({ error: "Type at least 3 characters." }, { status: 400, headers: noStore });
  const sessionToken = cleanSessionToken(body?.sessionToken);
  if (body?.sessionToken !== undefined && !sessionToken) return Response.json({ error: "Bad request." }, { status: 400, headers: noStore });

  if (!allowLookup("places-autocomplete", clientIp(req), MAX_PER_WINDOW, WINDOW_MS)) {
    return Response.json({ error: "Too many address lookups. Please type the address in." }, { status: 429, headers: noStore });
  }
  try {
    const suggestions = await placeSuggestions(input, sessionToken);
    if (suggestions === null) return Response.json({ enabled: false }, { headers: noStore });
    return Response.json({ enabled: true, suggestions }, { headers: noStore });
  } catch (e) {
    console.warn("[places] autocomplete failed:", e.message);
    return Response.json({ error: "Address suggestions aren't available right now." }, { status: 502, headers: noStore });
  }
}

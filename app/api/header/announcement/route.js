// The header's free-shipping banner: the one active Free Shipping promo code (Admin → Promos), as a
// public-safe summary { code, appliesTo, minOrder }, or null when none is live today
// (lib/free-shipping-promo.js). Kept by the visitor's browser for a minute only (never by the CDN).
import { readFreeShippingBanner } from "@/lib/free-shipping-promo";

export const dynamic = "force-dynamic";

export async function GET() {
  let freeShipping = null;
  try {
    freeShipping = await readFreeShippingBanner();
  } catch (e) {
    console.warn("[header] could not read the free-shipping banner:", e.message);
  }
  return Response.json({ freeShipping }, { headers: { "Cache-Control": "private, max-age=60" } });
}

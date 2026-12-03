// Admin: S&S ordering settings (ship-to warehouse, live/test orders, shipping method).
import { requireAdmin } from "@/lib/admin-auth";
import { DEFAULT_SS_SETTINGS, SS_SHIPPING_METHODS, getSsSettings, saveSsSettings } from "@/lib/ss-store";
import { ssErrorResponse } from "@/lib/ss-route-helpers";


const str = (v, max = 120) => String(v ?? "").trim().slice(0, max);

export async function GET(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;
  try {
    return Response.json({ settings: await getSsSettings(), shippingMethods: SS_SHIPPING_METHODS });
  } catch (err) {
    return ssErrorResponse(err, "Could not load S&S settings.");
  }
}

export async function POST(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;
  let body;
  try { body = await req.json(); } catch { return Response.json({ error: "Invalid request body" }, { status: 400 }); }
  const s = body?.settings || {};
  const shipTo = s.shipTo || {};
  const next = {
    liveOrders: s.liveOrders === true,
    shippingMethod: SS_SHIPPING_METHODS[String(s.shippingMethod)] ? String(s.shippingMethod) : DEFAULT_SS_SETTINGS.shippingMethod,
    shipTo: {
      customer: str(shipTo.customer),
      attn: str(shipTo.attn),
      address: str(shipTo.address, 200),
      city: str(shipTo.city),
      state: str(shipTo.state, 3).toUpperCase(),
      zip: str(shipTo.zip, 10).toUpperCase(),
      residential: shipTo.residential === true,
    },
    emailConfirmation: str(s.emailConfirmation, 200),
    defaultMinimumQty: Math.min(Math.max(parseInt(s.defaultMinimumQty, 10) || 12, 1), 10000),
    updatedAt: new Date().toISOString(),
  };
  if (!next.shipTo.address || !next.shipTo.city || !next.shipTo.state || !next.shipTo.zip) {
    return Response.json({ error: "The ship-to address needs a street, city, province and postal code." }, { status: 400 });
  }
  try {
    return Response.json({ settings: await saveSsSettings(next) });
  } catch (err) {
    return ssErrorResponse(err, "Could not save S&S settings.");
  }
}

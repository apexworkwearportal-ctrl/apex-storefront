// Admin → Settings → Local delivery & live rates. Full admins only.
//   GET  → { settings, defaults, eshipperConfigured, store }
//   POST { localCities (array or one per line), boxLimitsKg: { small, medium, large }, markupPercent,
//          localCourierCost (optional, our cost per local delivery, for order profit only) }
// Local-area prices are the shipping classes further down Admin → Settings (custom-shipping /
// apparel-shipping), not saved here. eshipperConfigured is a yes / no only: the credentials (Admin →
// Settings → Integrations, or the server's environment) never leave the server.
// On this computer the settings are saved to a local file, never the live database
// (lib/shipping-zones-store.js).
import { requireAdmin } from "@/lib/admin-auth";
import { cleanShippingZones, DEFAULT_SHIPPING_ZONES } from "@/lib/shipping-zones";
import { getShippingZones, saveShippingZones, shippingZonesStoreMode } from "@/lib/shipping-zones-store";
import { eshipperConfigured } from "@/lib/eshipper";

const noStore = { "Cache-Control": "no-store" };

export async function GET(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;
  try {
    const settings = await getShippingZones({ strict: true });
    return Response.json({
      settings,
      defaults: DEFAULT_SHIPPING_ZONES,
      eshipperConfigured: await eshipperConfigured(),
      store: shippingZonesStoreMode(),
    }, { headers: noStore });
  } catch (e) {
    console.error("[shipping-zones] read failed:", e.message);
    return Response.json({ error: "Couldn't read the shipping settings. Please try again." }, { status: 500, headers: noStore });
  }
}

export async function POST(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return Response.json({ error: "Nothing to save." }, { status: 400, headers: noStore });
  }
  const checked = cleanShippingZones(body);
  if (checked.error) return Response.json({ error: checked.error }, { status: 400, headers: noStore });
  try {
    const settings = await saveShippingZones(checked.settings);
    return Response.json({ ok: true, settings, store: shippingZonesStoreMode() }, { headers: noStore });
  } catch (e) {
    console.error("[shipping-zones] save failed:", e.message);
    return Response.json({ error: "Couldn't save the shipping settings. Please try again." }, { status: 500, headers: noStore });
  }
}

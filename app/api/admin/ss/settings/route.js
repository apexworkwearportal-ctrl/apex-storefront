// Admin: S&S settings — ordering (ship-to, live/test orders, shipping method), global volume
// tiers, and print-area templates. POST saves only the sections it is sent.
import { requireAdmin } from "@/lib/admin-auth";
import { DEFAULT_SS_SETTINGS, SS_SHIPPING_METHODS, getSsSettings, saveSsSettings } from "@/lib/ss-store";
import { cleanPrintPricing, cleanTiers } from "@/lib/ss-catalog";
import { PRINT_TEMPLATE_GROUPS, sanitizeCalibration } from "@/lib/apparel-print-templates";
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

  try {
    const current = await getSsSettings();
    const next = { ...current, updatedAt: new Date().toISOString() };

    if (s.shipTo !== undefined || s.liveOrders !== undefined || s.shippingMethod !== undefined) {
      const shipTo = s.shipTo || {};
      next.liveOrders = s.liveOrders === true;
      next.shippingMethod = SS_SHIPPING_METHODS[String(s.shippingMethod)] ? String(s.shippingMethod) : DEFAULT_SS_SETTINGS.shippingMethod;
      next.shipTo = {
        customer: str(shipTo.customer),
        attn: str(shipTo.attn),
        address: str(shipTo.address, 200),
        city: str(shipTo.city),
        state: str(shipTo.state, 3).toUpperCase(),
        zip: str(shipTo.zip, 10).toUpperCase(),
        residential: shipTo.residential === true,
      };
      next.emailConfirmation = str(s.emailConfirmation, 200);
      next.defaultMinimumQty = Math.min(Math.max(parseInt(s.defaultMinimumQty, 10) || 1, 1), 10000);
      if (!next.shipTo.address || !next.shipTo.city || !next.shipTo.state || !next.shipTo.zip) {
        return Response.json({ error: "The ship-to address needs a street, city, province and postal code." }, { status: 400 });
      }
    }

    if (s.tiers !== undefined) next.tiers = cleanTiers(s.tiers);
    if (s.printPricing !== undefined) next.printPricing = cleanPrintPricing(s.printPricing);

    if (s.printTemplates !== undefined) {
      const templates = {};
      for (const { key } of PRINT_TEMPLATE_GROUPS) {
        const t = s.printTemplates?.[key];
        if (!t) continue;
        const front = sanitizeCalibration(t.front);
        const back = sanitizeCalibration(t.back);
        if (!front && !back) continue;
        const chest = Number(t.sampleChestIn);
        templates[key] = { front, back, sampleChestIn: Number.isFinite(chest) && chest > 0 && chest < 80 ? chest : null };
      }
      next.printTemplates = templates;
    }

    return Response.json({ settings: await saveSsSettings(next) });
  } catch (err) {
    return ssErrorResponse(err, "Could not save S&S settings.");
  }
}

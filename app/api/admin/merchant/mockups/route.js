// Admin: "Your Design Here" hero images for Google (Admin → Google Merchant → Design images).
//   GET                                   → { settings, configured, storeMode, products }
//   POST { action: "settings", mockup }   → saves the switch and the per-type defaults
//   POST { action: "product", id, mockup }→ saves one S&S product's own placement
//   POST { action: "link", id, color, mockup } → { url }: the real Cloudinary image for a draft
// Open to staff with the "merchant" area (lib/admin-areas.js); only a full admin can flip the switch.
// Saves go through lib/merchant-store.js (a local file on localhost, never the live site).
import { requireAccess, verifyAdmin } from "@/lib/admin-auth";
import { getListing, getMerchantSettings, listListings, listingKey, merchantStoreMode, saveListing, saveMerchantSettings } from "@/lib/merchant-store";
import { EMPTY_LISTING } from "@/lib/merchant-fields";
import { autoMockupKind, cleanMockupSettings, cleanProductMockup, productMockupText, resolveMockup } from "@/lib/merchant-mockup";
import { mockupConfigured, mockupImageUrl } from "@/lib/merchant-mockup-url";
import { getSsProduct, getSsSettings, listSsProducts } from "@/lib/ss-store";
import { toPublicSsProduct } from "@/lib/ss-catalog";

const noStore = { "Cache-Control": "no-store" };

// "Open final image" makes Cloudinary render a new picture: at most 40 a minute per account.
const linkHits = new Map();
function linkAllowed(uid) {
  const now = Date.now();
  const recent = (linkHits.get(uid) || []).filter((t) => now - t < 60000);
  if (recent.length >= 40) { linkHits.set(uid, recent); return false; }
  recent.push(now);
  linkHits.set(uid, recent);
  if (linkHits.size > 500) for (const [k, v] of linkHits) if (!v.some((t) => now - t < 60000)) linkHits.delete(k);
  return true;
}
const fail = (error, status = 400) => Response.json({ error }, { status, headers: noStore });

export async function GET(req) {
  const authError = await requireAccess(req, "merchant");
  if (authError) return authError;
  try {
    const [settings, listings, stored, ssSettings] = await Promise.all([getMerchantSettings(), listListings(), listSsProducts(), getSsSettings()]);
    const products = stored.map((p) => {
      const pub = toPublicSsProduct(p, ssSettings);
      const listing = listings.get(listingKey("ss", p.id)) || EMPTY_LISTING;
      const excluded = new Set(listing.excludedColors || []);
      return {
        id: p.id,
        name: [pub.brandName, pub.styleName, pub.cardTitle || pub.name].filter(Boolean).join(" "),
        autoKind: autoMockupKind(productMockupText(pub)),
        printArea: pub.garmentViews?.front?.calibration?.printArea || null,
        mockup: cleanProductMockup(listing.mockup),
        inFeed: p.isVisible !== false && listing.inFeed !== false,
        handMade: p.logoMockup?.url ? p.logoMockup.color || "" : "",
        colors: (pub.colors || []).filter((c) => !excluded.has(c.name) && c.views?.front?.image)
          .map((c) => ({ name: c.name, hex: c.hex || "", image: c.views.front.image, hasModel: !!c.modelImage, modelImage: c.modelImage || "" })),
      };
    }).filter((p) => p.colors.length);
    return Response.json({ settings: settings.mockup, configured: mockupConfigured(), storeMode: merchantStoreMode(), products }, { headers: noStore });
  } catch (e) {
    console.error("[merchant] mockups GET failed:", e.message);
    return fail("Could not load the design images.", 500);
  }
}

export async function POST(req) {
  const authError = await requireAccess(req, "merchant");
  if (authError) return authError;
  let body;
  try { body = await req.json(); } catch { return fail("Invalid request body"); }
  try {
    if (body?.action === "settings") {
      const current = await getMerchantSettings();
      const next = cleanMockupSettings(body.mockup);
      // Switching the images on or off for Google is a full admin's call; staff can only tune placement.
      const fullAdmin = await verifyAdmin(req).then(() => true, () => false);
      if (!fullAdmin) next.enabled = current.mockup?.enabled === true;
      const saved = await saveMerchantSettings({ ...current, mockup: next });
      return Response.json({ settings: saved.mockup, storeMode: merchantStoreMode() }, { headers: noStore });
    }
    const id = String(body?.id || "");
    if (!listingKey("ss", id)) return fail("Unknown product.");
    const product = await getSsProduct(id);
    if (!product) return fail("Product not found.", 404);
    if (body.action === "product") {
      const listing = await getListing("ss", id);
      const saved = await saveListing("ss", id, { ...listing, mockup: cleanProductMockup(body.mockup) });
      return Response.json({ mockup: saved.mockup, storeMode: merchantStoreMode() }, { headers: noStore });
    }
    if (body.action === "link") {
      const who = await verifyAdmin(req, "merchant").catch(() => null);
      if (!who || !linkAllowed(who.uid)) return fail("Too many images opened in a minute. Wait a moment and try again.", 429);
      const [settings, ssSettings] = await Promise.all([getMerchantSettings(), getSsSettings()]);
      const pub = toPublicSsProduct(product, ssSettings);
      const color = (pub.colors || []).find((c) => c.name === body.color);
      const design = resolveMockup(pub, cleanProductMockup(body.mockup), settings.mockup);
      const image = color?.views?.front?.image || "";
      if (!image) return fail("That colour has no front photo any more. Reload the page.", 404);
      const placed = design.forColor({ name: color.name, hex: color.hex, image });
      // No artwork: Google gets what it got before, the model photo when there is one.
      if (placed.kind === "off") return Response.json({ url: color.modelImage || image }, { headers: noStore });
      if (!mockupConfigured()) return fail("Cloudinary is not set up on this server.", 503);
      const url = mockupImageUrl({ image, calibration: pub.garmentViews?.front?.calibration, kind: placed.kind, adjust: placed.adjust, tone: placed.tone });
      if (!url) return fail("Could not build the image link for this photo.", 500);
      return Response.json({ url }, { headers: noStore });
    }
    return fail("Unknown action.");
  } catch (e) {
    console.error("[merchant] mockups POST failed:", e.message);
    return fail(e.status === 400 ? e.message : "Could not save.", e.status === 400 ? 400 : 500);
  }
}

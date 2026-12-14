// Admin: one product's Google Merchant listing (the "Google Merchant" tab).
//   GET  ?source=print|apparel|ss&id=…  → { listing, items (what the feed sends), inFeed, settings }
//   POST { source, id, listing }          → saves, returns the same shape
// Listings are stored apart from products (lib/merchant-store.js): local file on localhost.
import { requireAccess, requireAdmin } from "@/lib/admin-auth";
import { adminDb } from "@/lib/firebase-admin";
import { getListing, getMerchantSettings, merchantStoreMode, saveListing } from "@/lib/merchant-store";
import { buildApparelItem, buildPrintItem, buildSsItems, itemProblems } from "@/lib/merchant-feed";
import { MERCHANT_SOURCES } from "@/lib/merchant-fields";
import { getSsProduct, getSsSettings } from "@/lib/ss-store";
import { getMerchantStatus } from "@/lib/merchant-status";
import { getPricingContext } from "@/lib/sinalite-catalog";
import { getStartingPrice, priceFromAuto, startingPriceStoreMode } from "@/lib/starting-prices";

/** This product's items as Merchant Center has them (cached dashboard data), if connected. */
async function googleFor(source, productId) {
  try {
    const status = await getMerchantStatus();
    if (!status.connected) return { connected: false };
    if (!status.items) return { connected: true, error: status.error || "Couldn't load Merchant Center." };
    const items = status.items.filter((i) => i.match?.source === source && i.match?.productId === String(productId));
    return { connected: true, fetchedAt: status.fetchedAt, items: items.slice(0, 400) };
  } catch (e) {
    return { connected: true, error: e.message };
  }
}

const noStore = { "Cache-Control": "no-store" };

async function loadProduct(source, id) {
  if (source === "ss") return getSsProduct(id);
  if (!adminDb || !id || String(id).includes("/")) return null;
  const snap = await adminDb.collection(source === "print" ? "products" : "apparel_products").doc(String(id)).get(); // read only
  return snap.exists ? { id: snap.id, ...snap.data() } : null;
}

async function describe(source, product, listing) {
  const settings = await getMerchantSettings();
  let items;
  if (source === "ss") items = buildSsItems(product, await getSsSettings(), listing, settings);
  let starting = null;
  if (source === "print") {
    const startingAuto = await getStartingPrice(product.id, product).catch(() => null);
    const priced = startingAuto ? priceFromAuto(startingAuto, await getPricingContext(product.id)) : null;
    items = [buildPrintItem(product, listing, settings, { startingAuto, priced })];
    starting = startingAuto ? {
      price: priced?.price, salePrice: priced?.salePrice, saleDiscountPercent: priced?.saleDiscountPercent, // not the markup
      quantity: startingAuto.quantity,
      labels: startingAuto.labels || {},
      searchedAt: startingAuto.searchedAt,
      storeMode: startingPriceStoreMode(),
    } : { missing: true, isCustom: !!product.isCustom, storeMode: startingPriceStoreMode() };
  } else if (source === "apparel") items = [buildApparelItem(product, listing, settings)];
  const inFeed = listing.inFeed ?? (source === "print" ? (starting?.price ? true : settings.printDefaultInFeed) : true);
  return {
    listing,
    inFeed,
    starting,
    settings,
    storeMode: merchantStoreMode(),
    colors: source === "ss" ? (product.colors || []).map((c) => c.name) : [],
    items: items.slice(0, source === "ss" ? 400 : 1).map((it) => ({ ...it, problems: itemProblems(it) })),
    google: await googleFor(source, product.id),
  };
}

function parse(req, body) {
  const url = new URL(req.url);
  const source = body?.source ?? url.searchParams.get("source");
  const id = body?.id ?? url.searchParams.get("id");
  if (!MERCHANT_SOURCES.includes(source) || !id || String(id).length > 200) return null;
  return { source, id: String(id) };
}

export async function GET(req) {
  const authError = await requireAccess(req, "merchant");
  if (authError) return authError;
  const target = parse(req);
  if (!target) return Response.json({ error: "Unknown product." }, { status: 400, headers: noStore });
  try {
    const product = await loadProduct(target.source, target.id);
    if (!product) return Response.json({ error: "Product not found." }, { status: 404, headers: noStore });
    const listing = await getListing(target.source, target.id);
    return Response.json(await describe(target.source, product, listing), { headers: noStore });
  } catch (e) {
    console.error("[merchant] listing GET failed:", e.message);
    return Response.json({ error: "Could not load the Google Merchant details." }, { status: 500, headers: noStore });
  }
}

export async function POST(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;
  let body;
  try { body = await req.json(); } catch { return Response.json({ error: "Invalid request body" }, { status: 400, headers: noStore }); }
  const target = parse(req, body);
  if (!target) return Response.json({ error: "Unknown product." }, { status: 400, headers: noStore });
  try {
    const product = await loadProduct(target.source, target.id);
    if (!product) return Response.json({ error: "Product not found." }, { status: 404, headers: noStore });
    // The design-image placement is edited in Admin → Google Merchant → Design images, not in this
    // tab: keep what is stored, so a tab opened earlier can't write an old placement back.
    const existing = await getListing(target.source, target.id);
    const listing = await saveListing(target.source, target.id, { ...(body?.listing || {}), mockup: existing?.mockup });
    return Response.json(await describe(target.source, product, listing), { headers: noStore });
  } catch (e) {
    console.error("[merchant] listing save failed:", e.message);
    return Response.json({ error: e.status === 400 ? e.message : "Could not save the Google Merchant details." }, { status: e.status === 400 ? 400 : 500, headers: noStore });
  }
}

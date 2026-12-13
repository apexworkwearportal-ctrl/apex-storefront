// Admin: live Merchant Center status (read-only from Google).
//   GET  ?refresh=1 → dashboard data (cached 5 minutes)
//   POST { action: "useId", source, productId, offerId, price? } → links one Google item to a
//        website product: saves its item ID (and Google's price, when the tab has none) in the
//        product's Google Merchant tab.
//   POST { action: "linkAll" } → the same for every Google item matched to a product (by SKU,
//        website feed or page link) that isn't linked yet.
// Both only change website data (the products' Google Merchant tabs); nothing changes in Google.
import { requireAccess, requireAdmin } from "@/lib/admin-auth";
import { getMerchantStatus, resetMerchantStatusCache } from "@/lib/merchant-status";
import { getListing, saveListing } from "@/lib/merchant-store";

const noStore = { "Cache-Control": "no-store" };

export async function GET(req) {
  const authError = await requireAccess(req, "merchant");
  if (authError) return authError;
  try {
    const refresh = new URL(req.url).searchParams.get("refresh") === "1";
    return Response.json(await getMerchantStatus({ refresh }), { headers: noStore });
  } catch (e) {
    console.error("[merchant] status failed:", e.message);
    return Response.json({ error: e.message || "Could not load Merchant Center status." }, { status: 500, headers: noStore });
  }
}

async function linkOne(source, productId, offerId, googlePrice) {
  const listing = await getListing(source, productId);
  if (!listing) return false;
  const price = parseFloat(googlePrice);
  await saveListing(source, productId, {
    ...listing,
    offerId: listing.offerId || offerId,
    ...(!listing.price && Number.isFinite(price) && price > 0 ? { price } : {}),
  });
  return true;
}

export async function POST(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;
  let body;
  try { body = await req.json(); } catch { return Response.json({ error: "Invalid request body" }, { status: 400, headers: noStore }); }

  try {
    if (body?.action === "linkAll") {
      const status = await getMerchantStatus({ refresh: true });
      if (!status.connected || !status.items) return Response.json({ error: status.error || "Merchant Center isn't connected." }, { status: 400, headers: noStore });
      const seen = new Set();
      let linked = 0;
      for (const it of status.items) {
        if (!it.needsLink || !it.match || it.match.source === "ss") continue;
        const key = `${it.match.source}__${it.match.productId}`;
        if (seen.has(key)) continue; // one Google item per product (the first one listed)
        seen.add(key);
        if (await linkOne(it.match.source, it.match.productId, it.offerId, it.price)) linked += 1;
      }
      resetMerchantStatusCache();
      return Response.json({ ok: true, linked }, { headers: noStore });
    }

    if (body?.action === "useId" && ["print", "apparel"].includes(body?.source)) {
      const offerId = String(body.offerId || "").trim();
      if (!offerId || offerId.length > 50) return Response.json({ error: "Invalid item ID." }, { status: 400, headers: noStore });
      if (!(await linkOne(body.source, String(body.productId || ""), offerId, body.price))) {
        return Response.json({ error: "Unknown product." }, { status: 400, headers: noStore });
      }
      resetMerchantStatusCache();
      return Response.json({ ok: true }, { headers: noStore });
    }
    return Response.json({ error: "Unknown action." }, { status: 400, headers: noStore });
  } catch (e) {
    console.error("[merchant] link failed:", e.message);
    return Response.json({ error: e.message || "Could not save." }, { status: 500, headers: noStore });
  }
}

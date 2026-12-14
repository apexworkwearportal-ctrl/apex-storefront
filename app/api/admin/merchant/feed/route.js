// Admin: what the Google Merchant feed sends right now, item by item, with problems and the
// products it leaves out (and why).
import { requireAccess } from "@/lib/admin-auth";
import { collectMerchantFeed, itemProblems } from "@/lib/merchant-feed";

export async function GET(req) {
  const authError = await requireAccess(req, "merchant");
  if (authError) return authError;
  try {
    const { items, skipped } = await collectMerchantFeed();
    return Response.json({
      items: items.map((it) => ({
        source: it.source, productId: it.productId, productName: it.productName, id: it.id,
        title: it.title, price: it.price, availability: it.availability, link: it.link, image: it.image_link,
        color: it.color || "", problems: itemProblems(it),
      })),
      skipped,
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("[merchant] feed preview failed:", e.message);
    return Response.json({ error: "Could not build the feed preview." }, { status: 500 });
  }
}

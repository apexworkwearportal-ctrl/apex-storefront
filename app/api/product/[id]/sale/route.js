// Public: the sale % in force for a print product (product, then category, then site-wide),
// the same rule /api/price uses. The product page uses it for in-house products, which are priced
// in the browser.
import { getPricingContext } from "@/lib/sinalite-catalog";
import { resolveSaleDiscount } from "@/lib/markup-engine";

export async function GET(req, { params }) {
  const { id } = await params;
  if (!id || String(id).length > 100 || String(id).includes("/")) return Response.json({ error: "Unknown product" }, { status: 400 });
  try {
    const ctx = await getPricingContext(id);
    if (!ctx.product) return Response.json({ error: "Unknown product" }, { status: 404 });
    return Response.json({ saleDiscountPercent: resolveSaleDiscount(ctx) }, { headers: { "Cache-Control": "private, max-age=60" } });
  } catch {
    return Response.json({ saleDiscountPercent: null });
  }
}

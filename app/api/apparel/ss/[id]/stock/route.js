// Public: live S&S stock for one visible apparel product, per colour and size (read only).
// GET -> { stock: { [colorName]: { [sizeName]: qty } }, checkedAt }
// Fetched by the product page after it loads, so the cached page itself never holds old stock.
import { getSsProduct } from "@/lib/ss-store";
import { getSsStyleStock } from "@/lib/ss-api";

export async function GET(req, { params }) {
  const { id } = await params;
  try {
    const product = await getSsProduct(id);
    if (!product || product.isVisible === false || !product.ssStyleId) {
      return Response.json({ error: "Product not found.", code: "apparel_product_not_found" }, { status: 404 });
    }
    const { stock, checkedAt } = await getSsStyleStock(product.ssStyleId);
    // Only the colours and sizes this product sells. null = S&S did not report it (not blocked).
    const out = {};
    for (const c of product.colors || []) {
      const live = stock[c.name] || {};
      out[c.name] = Object.fromEntries(Object.keys(c.sizes || {}).map((s) => [s, Number.isFinite(live[s]) ? live[s] : null]));
    }
    return Response.json({ stock: out, checkedAt }, { headers: { "Cache-Control": "private, max-age=300" } });
  } catch (err) {
    console.error("[S&S] stock failed:", err?.message || err);
    return Response.json({ error: "Stock is unavailable right now.", code: "apparel_stock_unavailable" }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}

// Public: price a configured S&S garment order. Only final prices are returned.
// POST { productId, colorName, sizeQuantities: {S: 5}, logos: [{widthIn, heightIn}], printMethod }
import { getSsProduct, getSsSettings } from "@/lib/ss-store";
import { quoteSsItem } from "@/lib/ss-catalog";
import { ssStockProblemInfo } from "@/lib/ss-api";
import { ssQuoteErrorInfo } from "@/lib/apparel-pricing";

export async function POST(req) {
  let body;
  try { body = await req.json(); } catch { return Response.json({ error: "Invalid request body", code: "apparel_invalid_request" }, { status: 400 }); }
  try {
    const [product, settings] = await Promise.all([getSsProduct(body?.productId), getSsSettings()]);
    if (!product || product.isVisible === false) return Response.json({ error: "Product not found.", code: "apparel_product_not_found" }, { status: 404 });
    // code: apparel_stock_low / apparel_out_of_stock (was "out_of_stock"; no client read it).
    const short = await ssStockProblemInfo(product, body?.colorName, body?.sizeQuantities);
    if (short) return Response.json({ error: short.message, code: short.code, params: short.params }, { status: 409 });
    const quote = quoteSsItem(product, body, settings);
    return Response.json(quote, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    if (typeof err?.status === "number") {
      const info = ssQuoteErrorInfo(err);
      return Response.json({ error: err.message, ...(info ? { code: info.code, ...(info.params ? { params: info.params } : {}) } : {}) }, { status: err.status });
    }
    console.error("[S&S] quote failed:", err?.message || err);
    return Response.json({ error: "Pricing is unavailable right now. Please try again.", code: "apparel_quote_unavailable" }, { status: 502 });
  }
}

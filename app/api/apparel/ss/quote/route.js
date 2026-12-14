// Public: price a configured S&S garment order. Only final prices are returned.
// POST { productId, colorName, sizeQuantities: {S: 5}, logos: [{widthIn, heightIn}], printMethod }
import { getSsProduct, getSsSettings } from "@/lib/ss-store";
import { quoteSsItem } from "@/lib/ss-catalog";
import { ssStockProblem } from "@/lib/ss-api";

export async function POST(req) {
  let body;
  try { body = await req.json(); } catch { return Response.json({ error: "Invalid request body" }, { status: 400 }); }
  try {
    const [product, settings] = await Promise.all([getSsProduct(body?.productId), getSsSettings()]);
    if (!product || product.isVisible === false) return Response.json({ error: "Product not found." }, { status: 404 });
    const short = await ssStockProblem(product, body?.colorName, body?.sizeQuantities);
    if (short) return Response.json({ error: short, code: "out_of_stock" }, { status: 409 });
    const quote = quoteSsItem(product, body, settings);
    return Response.json(quote, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    if (typeof err?.status === "number") return Response.json({ error: err.message }, { status: err.status });
    console.error("[S&S] quote failed:", err?.message || err);
    return Response.json({ error: "Pricing is unavailable right now. Please try again." }, { status: 502 });
  }
}

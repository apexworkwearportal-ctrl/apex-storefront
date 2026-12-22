// Public: one visible S&S apparel product (customer-safe).
import { getSsProduct, getSsSettings } from "@/lib/ss-store";
import { toPublicSsProduct } from "@/lib/ss-catalog";
import { getMerchantSettings } from "@/lib/merchant-store";
import { ssGooglePrices } from "@/lib/merchant-feed";

export async function GET(req, { params }) {
  const { id } = await params;
  try {
    const [product, settings, merchantSettings] = await Promise.all([getSsProduct(id), getSsSettings(), getMerchantSettings()]);
    if (!product || product.isVisible === false) return Response.json({ error: "Product not found.", code: "apparel_product_not_found" }, { status: 404 });
    // "1 piece with a W×H logo" price per colour: the same price Google Shopping shows.
    const single = ssGooglePrices(product, settings, merchantSettings);
    const singlePieceOffer = {
      logo: merchantSettings.standardLogo,
      prices: Object.fromEntries(Object.entries(single).map(([c, v]) => [c, v.price])),
      // DTF: 1 piece. Screen print / embroidery only: per piece at the method's minimum.
      method: Object.values(single)[0]?.method || "dtf",
      minQty: Object.values(single)[0]?.minQty || 1,
    };
    return Response.json({ product: { ...toPublicSsProduct(product, settings), singlePieceOffer } }, { headers: { "Cache-Control": "private, max-age=60" } });
  } catch (err) {
    console.error("[S&S] public product failed:", err.message);
    return Response.json({ error: "Could not load this product.", code: "apparel_product_load_failed" }, { status: 502 });
  }
}

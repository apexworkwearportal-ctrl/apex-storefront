// Public: one visible S&S apparel product (customer-safe).
import { getSsProduct } from "@/lib/ss-store";
import { toPublicSsProduct } from "@/lib/ss-catalog";

export async function GET(req, { params }) {
  const { id } = await params;
  try {
    const product = await getSsProduct(id);
    if (!product || product.isVisible === false) return Response.json({ error: "Product not found." }, { status: 404 });
    return Response.json({ product: toPublicSsProduct(product) }, { headers: { "Cache-Control": "public, max-age=60" } });
  } catch (err) {
    console.error("[S&S] public product failed:", err.message);
    return Response.json({ error: "Could not load this product." }, { status: 502 });
  }
}

// Public: visible S&S apparel products (customer-safe: no costs, no S&S SKUs).
import { getSsSettings, listShopSsProducts } from "@/lib/ss-store";
import { toPublicSsProduct } from "@/lib/ss-catalog";

export async function GET() {
  try {
    const [list, settings] = await Promise.all([listShopSsProducts(), getSsSettings()]);
    const products = list
      .filter((p) => p.isVisible !== false)
      .map((p) => toPublicSsProduct(p, settings))
      .sort((a, b) => String(a.name).localeCompare(String(b.name)));
    return Response.json({ products }, { headers: { "Cache-Control": "private, max-age=60" } });
  } catch (err) {
    console.error("[S&S] public list failed:", err.message);
    return Response.json({ products: [] }, { status: 200 });
  }
}

// Public: visible S&S apparel products (customer-safe: no costs, no S&S SKUs).
import { listSsProducts } from "@/lib/ss-store";
import { toPublicSsProduct } from "@/lib/ss-catalog";

export async function GET() {
  try {
    const products = (await listSsProducts())
      .filter((p) => p.isVisible !== false)
      .map(toPublicSsProduct)
      .sort((a, b) => String(a.name).localeCompare(String(b.name)));
    return Response.json({ products }, { headers: { "Cache-Control": "public, max-age=60" } });
  } catch (err) {
    console.error("[S&S] public list failed:", err.message);
    return Response.json({ products: [] }, { status: 200 });
  }
}

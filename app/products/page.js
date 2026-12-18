// The print shop (/products). The catalogue is read on the server (lib/print-catalog.js) and sent with
// the page, so the sidebar and the product grid are in the HTML on arrival (no spinner, no download
// in the browser that swaps the grid). Filters, sort and search run in the browser on that list
// (components/ProductsCatalog.js).
import ProductsCatalog from "@/components/ProductsCatalog";
import { loadPrintCatalog } from "@/lib/print-catalog";

// Built for every visitor with live data (no cached copy of the page anywhere).
export const dynamic = "force-dynamic";

export default async function ProductsPage() {
  const initial = await loadPrintCatalog().catch((e) => {
    console.warn("[products] catalogue read failed, the browser loads it:", e.message);
    return null;
  });
  return <ProductsCatalog initial={initial} />;
}

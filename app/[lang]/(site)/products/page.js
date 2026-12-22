// The print shop (/products). The catalogue is read on the server (lib/print-catalog.js) and sent with
// the page, so the sidebar and the product grid are in the HTML on arrival (no spinner, no download
// in the browser that swaps the grid). Filters, sort and search run in the browser on that list
// (components/ProductsCatalog.js).
import ProductsCatalog from "@/components/ProductsCatalog";
import { loadPrintCatalog } from "@/lib/print-catalog";
import { getLang } from "@/lib/i18n/server";
import { getContentTable, localizeWith } from "@/lib/i18n-content";

// Built for every visitor with live data (no cached copy of the page anywhere).
export const dynamic = "force-dynamic";

export default async function ProductsPage() {
  const initial = await loadPrintCatalog().catch((e) => {
    console.warn("[products] catalogue read failed, the browser loads it:", e.message);
    return null;
  });
  return <ProductsCatalog initial={await inLanguage(initial)} />;
}

/**
 * French names and descriptions on the print cards (lib/i18n-content.js), at render only. The English
 * name stays searchable (searchKeywords). Categories keep their names (the page matches products to
 * them by name; the sidebar shows them through localCategoryName) and apparel cards stay as they are
 * (the apparel filters read their English names).
 */
async function inLanguage(initial) {
  const lang = await getLang();
  const tr = initial ? await getContentTable(lang) : null;
  if (!tr) return initial;
  const products = initial.products.map((p) => {
    if (p.isApparel) return p;
    const loc = localizeWith(tr, p, "print", lang);
    if (loc === p || loc.name === p.name) return loc;
    const keywords = Array.isArray(p.searchKeywords) ? p.searchKeywords : [];
    return { ...loc, searchKeywords: [...keywords, p.name] };
  });
  return { ...initial, products };
}

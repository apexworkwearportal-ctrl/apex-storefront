// Server layout for print product pages: link-preview metadata and schema.org structured data,
// plus a server-rendered summary (name, image, description, Google price, specs) that the client
// page shows while its options and live pricing load. See components/InitialProduct.js.
// It also carries the page configuration (options + the price of the combination it opens on, see
// lib/product-page-config.js) so the page shows options and the right price immediately.
import { jsonLdString, loadPrintProductForSeo, printJsonLd, printMetadata } from "@/lib/seo-server";
import { InitialProductProvider } from "@/components/InitialProduct";
import { getProductImage } from "@/lib/product-image";
import { loadProductPageConfig } from "@/lib/product-page-config";
import { getLang, getT } from "@/lib/i18n/server";
import { frTextFields, getContentTable, localizeWith } from "@/lib/i18n-content";
import { frText } from "@/lib/i18n/content";
import { localCategoryName } from "@/lib/print-visibility";

// Built for every visitor with live data (no cached copy of the page anywhere).
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }) {
  const { id } = await params;
  return printMetadata(await loadPrintProductForSeo(id), id);
}

// t: page text in the visitor's language (the metadata and structured data above stay English).
/** A breadcrumb in the visitor's language: the category's French name when it has one (JSON-LD keeps English). */
function localCrumb(c, tr, t, lang) {
  if (lang !== "fr-CA" || !c?.categoryId) return c;
  return { ...c, name: frText(tr, "category", c.categoryId, "name", lang) || localCategoryName(t, c.name) };
}

function summaryOf(p, t, crumbOf = (c) => c) {
  const item = p.googleItem || null;
  const price = parseFloat(item?.price || 0) || null;
  const sale = parseFloat(item?.sale_price || 0) || null;
  const labels = p.startingLabels && typeof p.startingLabels === "object" ? Object.entries(p.startingLabels) : [];
  return {
    kind: "print",
    name: p.name || p.sinalite?.name || t("product.productFallback"),
    brand: "",
    description: p.longDescription || p.description || p.shortDescription || "",
    images: [getProductImage(p)].filter(Boolean),
    // The Google Merchant feed price: the cheapest combination, which the page opens on.
    price,
    salePrice: sale && price && sale < price ? sale : null,
    priceNote: t("product.startingFrom"),
    specs: labels.slice(0, 8).map(([k, v]) => [k, String(v)]),
    crumbs: (p.crumbs || [{ name: "Print", href: "/products" }]).map(crumbOf),
  };
}

export default async function PrintProductLayout({ children, params }) {
  const { id } = await params;
  const loaded = await loadPrintProductForSeo(id);
  const jsonLd = printJsonLd(loaded, id);
  const lang = await getLang();
  const t = await getT(lang);
  // French product text (lib/i18n-content.js): the summary in French, and text = only the French
  // fields, which the client page shows over the English product it reads (and saves in the cart).
  const tr = await getContentTable(lang);
  const text = loaded ? frTextFields(tr, loaded, "print", lang) : null;
  let config = null;
  if (loaded) {
    const { merchantListing, googleItem, handling, startingLabels, crumbs, ...doc } = loaded;
    try {
      config = await loadProductPageConfig(id, doc);
    } catch (e) {
      // The page still works: it loads its options in the browser (no price is shown until known).
      console.warn(`[product page] config for ${id} failed:`, e.message);
    }
  }
  return (
    <>
      {jsonLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />}
      <InitialProductProvider value={loaded ? { ...summaryOf(localizeWith(tr, loaded, "print", lang), t, (c) => localCrumb(c, tr, t, lang)), config, text } : null}>{children}</InitialProductProvider>
    </>
  );
}

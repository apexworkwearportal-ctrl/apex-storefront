// Server layout for print product pages: link-preview metadata and schema.org structured data,
// plus a server-rendered summary (name, image, description, Google price, specs) that the client
// page shows while its options and live pricing load. See components/InitialProduct.js.
// It also carries the page configuration (options + the price of the combination it opens on, see
// lib/product-page-config.js) so the cached page shows options and the right price immediately.
import { jsonLdString, loadPrintProductForSeo, printJsonLd, printMetadata } from "@/lib/seo-server";
import { InitialProductProvider } from "@/components/InitialProduct";
import { getProductImage } from "@/lib/product-image";
import { loadProductPageConfig } from "@/lib/product-page-config";

// Cached until the site refresh clears it (lib/site-refresh.js), never by time, so the price in the
// page is always the current one. Built on the first visit or by the refresh job.
export const revalidate = false;
export async function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }) {
  const { id } = await params;
  return printMetadata(await loadPrintProductForSeo(id), id);
}

function summaryOf(p) {
  const item = p.googleItem || null;
  const price = parseFloat(item?.price || 0) || null;
  const sale = parseFloat(item?.sale_price || 0) || null;
  const labels = p.startingLabels && typeof p.startingLabels === "object" ? Object.entries(p.startingLabels) : [];
  return {
    kind: "print",
    name: p.name || p.sinalite?.name || "Print product",
    brand: "",
    description: p.longDescription || p.description || p.shortDescription || "",
    images: [getProductImage(p)].filter(Boolean),
    // The Google Merchant feed price: the cheapest combination, which the page opens on.
    price,
    salePrice: sale && price && sale < price ? sale : null,
    priceNote: "Starting from",
    specs: labels.slice(0, 8).map(([k, v]) => [k, String(v)]),
    crumbs: p.crumbs || [{ name: "Print", href: "/products" }],
  };
}

export default async function PrintProductLayout({ children, params }) {
  const { id } = await params;
  const loaded = await loadPrintProductForSeo(id);
  const jsonLd = printJsonLd(loaded, id);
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
      <InitialProductProvider value={loaded ? { ...summaryOf(loaded), config } : null}>{children}</InitialProductProvider>
    </>
  );
}

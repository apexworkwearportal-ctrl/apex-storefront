// Server layout for apparel product pages: link-preview metadata (iMessage, WhatsApp, Facebook,
// Google) and schema.org structured data. The page itself is a client component.
// The same URL space also serves apparel category landing pages (/apparel/polos, /apparel/headwear…):
// when the id is a category of the apparel taxonomy and not a product, the landing page is
// rendered instead of the product page. Product URLs are unchanged.
import { apparelJsonLd, apparelMetadata, jsonLdString, loadApparelForSeo } from "@/lib/seo-server";
import { apparelCrumbsForPath, getApparelLanding, getMainApparelSubcategoryPage, isApparelCategoryId, landingMetadata } from "@/lib/landing-pages";
import { isMainApparelSubcategorySlug } from "@/lib/main-category-config";
import { apparelCategoryPaths } from "@/lib/apparel-taxonomy";
import CategoryLanding from "@/components/CategoryLanding";
import MainCategoryPage from "@/components/MainCategoryPage";
import { InitialProductProvider } from "@/components/InitialProduct";

async function categoryPageFor(id, loaded) {
  if (loaded || !isApparelCategoryId(id)) return null;
  if (isMainApparelSubcategorySlug(id)) {
    const mainPage = await getMainApparelSubcategoryPage(id);
    if (mainPage) return { isMain: true, page: mainPage };
  }
  const page = await getApparelLanding(id);
  return page ? { isMain: false, page } : null;
}

export async function generateMetadata({ params }) {
  const { id } = await params;
  const loaded = await loadApparelForSeo(id);
  const hit = await categoryPageFor(id, loaded);
  if (hit) return landingMetadata(hit.page);
  return apparelMetadata(loaded, id);
}

export default async function ApparelProductLayout({ children, params }) {
  const { id } = await params;
  const loaded = await loadApparelForSeo(id);
  const hit = await categoryPageFor(id, loaded);
  if (hit) return hit.isMain ? <MainCategoryPage page={hit.page} /> : <CategoryLanding page={hit.page} />;
  const jsonLd = apparelJsonLd(loaded, id);
  return (
    <>
      {jsonLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />}
      <InitialProductProvider value={loaded ? { kind: "apparel", ...summaryOf(loaded) } : null}>{children}</InitialProductProvider>
    </>
  );
}

/** What the server-rendered product summary shows before the design studio loads. */
function summaryOf(loaded) {
  const p = loaded.product;
  const first = loaded.variants?.[0];
  return {
    name: p.name,
    brand: [p.brandName, p.styleName].filter(Boolean).join(" · "),
    description: p.longDescription || p.description || p.shortDescription || "",
    images: [...new Set([p.heroImage, ...(p.images || []), p.garmentViews?.front?.image].filter(Boolean))].slice(0, 4),
    // The Google feed price (first colour), so the price on page load matches Merchant Center.
    price: first ? parseFloat(first.price) : (loaded.priceRange?.low || null),
    priceNote: p.decorationMethods?.[0] && p.decorationMethods[0] !== "dtf"
      ? `per piece at ${p.minimumOrderQuantity} pcs, plus one-time setup`
      : "1 piece, front print included",
    variantPrices: Object.fromEntries((loaded.variants || []).map((v) => [v.color, parseFloat(v.price)])),
    specs: [
      p.fabricContent && ["Fabric", p.fabricContent],
      p.fit && ["Fit", p.fit],
      (p.sizes || []).length && ["Sizes", p.sizes.length > 1 ? `${p.sizes[0].name}–${p.sizes.at(-1).name}` : p.sizes[0].name],
      (p.colors || []).length && ["Colours", String(p.colors.length)],
      (p.decorationMethods || []).length && ["Decoration", p.decorationMethods.map((m) => ({ dtf: "DTF print", screen: "Screen printing", embroidery: "Embroidery" }[m])).join(", ")],
      p.minimumOrderQuantity > 1 && ["Minimum order", `${p.minimumOrderQuantity} pcs`],
    ].filter(Boolean),
    crumbs: apparelCrumbsForPath(apparelCategoryPaths(p)[0]),
  };
}

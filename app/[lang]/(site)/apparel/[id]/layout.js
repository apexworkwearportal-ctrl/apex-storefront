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
import { apparelCardsById, loadApparelBrowse } from "@/lib/apparel-browse";
import { adminDb } from "@/lib/firebase-admin";
import { resolveFulfillment } from "@/lib/fulfillment";
import { getLang, getT } from "@/lib/i18n/server";
import { apparelKind, frTextFields, getContentTable, localizeApparelCards, localizeWith } from "@/lib/i18n-content";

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
  // French product text (lib/i18n-content.js), at render only: the remembered cards and the product
  // the page saves in the cart stay English.
  const lang = await getLang();
  const tr = await getContentTable(lang);
  if (hit?.isMain) return <MainCategoryPage page={hit.page} apparelCards={localizeApparelCards(tr, await apparelCardsById(), lang)} />;
  // The shop grid's products come with the page, so it is drawn at once (lib/apparel-browse.js).
  if (hit) {
    const browse = await loadApparelBrowse(hit.page.taxonomyKey);
    return <CategoryLanding page={hit.page} browse={browse && tr ? { ...browse, cards: localizeApparelCards(tr, browse.cards, lang) } : browse} />;
  }
  const jsonLd = apparelJsonLd(loaded, id);
  // The summary shown while the studio loads is in the visitor's language (metadata and JSON-LD stay English).
  const t = loaded ? await getT() : null;
  const kind = apparelKind(id);
  // text: only the French text fields; the page shows them over the English product it keeps for the cart.
  const text = loaded ? frTextFields(tr, loaded.pageProduct, kind, lang) : null;
  return (
    <>
      {jsonLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />}
      <InitialProductProvider value={loaded ? { kind: "apparel", ...summaryOf({ ...loaded, product: localizeWith(tr, loaded.product, kind, lang) }, t), full: await withFulfillment(loaded.pageProduct), text } : null}>{children}</InitialProductProvider>
    </>
  );
}

/**
 * The whole product for the design studio, so the page opens straight on it (no summary first and
 * no second download in the browser). Pickup / shipping comes from the product, else its category,
 * else both (lib/fulfillment.js): the same rule the page uses when it loads the product itself.
 */
async function withFulfillment(product) {
  if (!product) return null;
  let option = product.fulfillmentOption;
  const catId = product.category || product.categoryId;
  if ((!option || option === "inherit") && catId && adminDb && !String(catId).includes("/")) {
    try {
      const own = await adminDb.collection("apparel_categories").doc(String(catId)).get();
      option = own.exists && own.data().fulfillmentOption ? own.data().fulfillmentOption : option;
      if (!option || option === "inherit") {
        const reg = await adminDb.collection("categories").doc(String(catId)).get();
        if (reg.exists && reg.data().fulfillmentOption) option = reg.data().fulfillmentOption;
      }
    } catch (e) {
      console.warn("[apparel] category fulfillment lookup failed:", e.message);
    }
  }
  return { ...product, fulfillmentOption: resolveFulfillment(option) };
}

/** What the server-rendered product summary shows before the design studio loads (t: getT()). */
function summaryOf(loaded, t) {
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
      ? t("apparel.summary.priceNoteMoq", { moq: p.minimumOrderQuantity })
      : t("apparel.summary.priceNoteOne"),
    variantPrices: Object.fromEntries((loaded.variants || []).map((v) => [v.color, parseFloat(v.price)])),
    specs: [
      p.fabricContent && [t("apparel.summary.fabric"), p.fabricContent],
      p.fit && [t("apparel.summary.fit"), p.fit],
      (p.sizes || []).length && [t("apparel.summary.sizes"), p.sizes.length > 1 ? `${p.sizes[0].name}–${p.sizes.at(-1).name}` : p.sizes[0].name],
      (p.colors || []).length && [t("apparel.summary.colours"), String(p.colors.length)],
      (p.decorationMethods || []).length && [t("apparel.summary.decoration"), p.decorationMethods.map((m) => (["dtf", "screen", "embroidery"].includes(m) ? t(`apparel.method.${m}`) : undefined)).join(", ")],
      p.minimumOrderQuantity > 1 && [t("apparel.summary.minimumOrder"), t("apparel.summary.pcs", { count: p.minimumOrderQuantity })],
    ].filter(Boolean),
    crumbs: apparelCrumbsForPath(apparelCategoryPaths(p)[0], t?.lang),
  };
}

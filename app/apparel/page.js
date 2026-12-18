// Main Apparel category landing page (/apparel), server-rendered with the new main category template.
// Subcategory pages (/apparel/tops, /apparel/hooded, ...) continue to use ApparelBrowser via app/apparel/[id]/layout.js.
import MainCategoryPage from "@/components/MainCategoryPage";
import { getMainApparelCategoryPage } from "@/lib/landing-pages";
import { apparelCardsById } from "@/lib/apparel-browse";

// Built for every visitor with live data (no cached copy of the page anywhere).
export const dynamic = "force-dynamic";

export default async function ApparelCatalogPage() {
  const [page, apparelCards] = await Promise.all([getMainApparelCategoryPage(), apparelCardsById()]);
  return <MainCategoryPage page={page} apparelCards={apparelCards} />;
}

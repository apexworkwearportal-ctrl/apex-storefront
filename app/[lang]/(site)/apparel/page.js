// Main Apparel category landing page (/apparel), server-rendered with the new main category template.
// Subcategory pages (/apparel/tops, /apparel/hooded, ...) continue to use ApparelBrowser via app/apparel/[id]/layout.js.
import MainCategoryPage from "@/components/MainCategoryPage";
import { getMainApparelCategoryPage } from "@/lib/landing-pages";
import { apparelCardsById } from "@/lib/apparel-browse";
import { getLang } from "@/lib/i18n/server";
import { getContentTable, localizeApparelCards } from "@/lib/i18n-content";

// Built for every visitor with live data (no cached copy of the page anywhere).
export const dynamic = "force-dynamic";

export default async function ApparelCatalogPage() {
  const lang = await getLang();
  const [page, apparelCards, tr] = await Promise.all([getMainApparelCategoryPage(), apparelCardsById(), getContentTable(lang)]);
  // French product names on the cards (a copy; the remembered cards stay English).
  return <MainCategoryPage page={page} apparelCards={localizeApparelCards(tr, apparelCards, lang)} />;
}

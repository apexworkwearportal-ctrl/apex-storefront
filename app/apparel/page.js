// Main Apparel category landing page (/apparel), server-rendered with the new main category template.
// Subcategory pages (/apparel/tops, /apparel/hooded, ...) continue to use ApparelBrowser via app/apparel/[id]/layout.js.
import MainCategoryPage from "@/components/MainCategoryPage";
import { getMainApparelCategoryPage } from "@/lib/landing-pages";

export const revalidate = false;

export default async function ApparelCatalogPage() {
  const page = await getMainApparelCategoryPage();
  return <MainCategoryPage page={page} />;
}

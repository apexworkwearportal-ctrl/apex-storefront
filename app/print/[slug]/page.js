// /print/<slug>: print category landing page (server-rendered). See lib/landing-pages.js.
// /print/apparel-orders/<id> (staff work sheets) is a separate static route and is not affected.
import { notFound, permanentRedirect, redirect } from "next/navigation";
import CategoryLanding from "@/components/CategoryLanding";
import MainCategoryPage from "@/components/MainCategoryPage";
import { getMainPrintCategoryPage, getPrintLanding, landingMetadata } from "@/lib/landing-pages";
import { isMainPrintCategorySlug } from "@/lib/main-category-config";

// Cached until the site refresh clears it (lib/site-refresh.js), never by time: the prices on the
// cards are always the current ones. Pages are built on their first visit (or by the refresh job).
export const revalidate = false;
export async function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const page = (await getMainPrintCategoryPage(slug)) || (await getPrintLanding(slug));
  return landingMetadata(page);
}

export default async function PrintCategoryPage({ params }) {
  const { slug } = await params;
  const mainPage = await getMainPrintCategoryPage(slug);
  if (mainPage) {
    if (mainPage.slug !== slug) permanentRedirect(mainPage.path);
    return <MainCategoryPage page={mainPage} />;
  }
  const page = await getPrintLanding(slug);
  // Not a category with a landing page (e.g. an old /products?category= link): back to the shop's filter.
  if (!page) {
    if (/^[a-z0-9-]{1,80}$/.test(slug)) redirect(`/products?category=${encodeURIComponent(slug)}&list=1`);
    notFound();
  }
  // Reached by a category id or old slug (e.g. sub-business-cards): one URL per page.
  if (page.slug !== slug) permanentRedirect(page.path);
  if (isMainPrintCategorySlug(page.slug)) {
    const resolved = await getMainPrintCategoryPage(page.slug);
    if (resolved) return <MainCategoryPage page={resolved} />;
  }
  return <CategoryLanding page={page} />;
}

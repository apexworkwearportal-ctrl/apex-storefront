// /print/<slug>: print category landing page (server-rendered). See lib/landing-pages.js.
// /print/apparel-orders/<id> (staff work sheets) is a separate static route and is not affected.
import { notFound, permanentRedirect, redirect } from "next/navigation";
import { withAdParams } from "@/lib/ad-params";
import CategoryLanding from "@/components/CategoryLanding";
import MainCategoryPage from "@/components/MainCategoryPage";
import { getMainPrintCategoryPage, getPrintLanding, landingMetadata } from "@/lib/landing-pages";
import { isMainPrintCategorySlug } from "@/lib/main-category-config";

// Built for every visitor with live data (no cached copy of the page anywhere).
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const page = (await getMainPrintCategoryPage(slug)) || (await getPrintLanding(slug));
  return landingMetadata(page);
}

export default async function PrintCategoryPage({ params, searchParams }) {
  const { slug } = await params;
  // Ad tags (gclid, utm_…) go along on a redirect so the ad's tracking survives (lib/ad-params.js).
  const query = await searchParams;
  const mainPage = await getMainPrintCategoryPage(slug);
  if (mainPage) {
    if (mainPage.slug !== slug) permanentRedirect(withAdParams(mainPage.path, query));
    return <MainCategoryPage page={mainPage} />;
  }
  const page = await getPrintLanding(slug);
  // Not a category with a landing page (e.g. an old /products?category= link): back to the shop's filter.
  if (!page) {
    if (/^[a-z0-9-]{1,80}$/.test(slug)) redirect(withAdParams(`/products?category=${encodeURIComponent(slug)}&list=1`, query));
    notFound();
  }
  // Reached by a category id or old slug (e.g. sub-business-cards): one URL per page.
  if (page.slug !== slug) permanentRedirect(withAdParams(page.path, query));
  if (isMainPrintCategorySlug(page.slug)) {
    const resolved = await getMainPrintCategoryPage(page.slug);
    if (resolved) return <MainCategoryPage page={resolved} />;
  }
  return <CategoryLanding page={page} />;
}

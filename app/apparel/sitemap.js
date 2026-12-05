// /apparel/sitemap.xml — every visible apparel product page (S&S and Apparel Catalog), kept
// current automatically. Listed in public/robots.txt next to the main sitemap.
import { listApparelForSitemap } from "@/lib/seo-server";
import { SITE_URL } from "@/lib/apparel-seo";

export const revalidate = 3600;

export default async function sitemap() {
  const products = await listApparelForSitemap();
  return [
    { url: `${SITE_URL}/apparel`, changeFrequency: "daily", priority: 0.9 },
    ...products.map((p) => ({
      url: `${SITE_URL}${p.path}`,
      ...(p.updatedAt ? { lastModified: p.updatedAt } : {}),
      changeFrequency: "weekly",
      priority: 0.8,
    })),
  ];
}

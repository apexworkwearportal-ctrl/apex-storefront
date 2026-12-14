// /sitemap.xml, built from the database (replaces the old static public/sitemap.xml):
// main pages, category landing pages that pass the indexing rule (lib/landing-pages.js), every
// visible print product and every visible apparel product. /apparel/sitemap.xml still lists apparel.
import { adminDb } from "@/lib/firebase-admin";
import { SITE_URL } from "@/lib/apparel-seo";
import { listApparelForSitemap } from "@/lib/seo-server";
import { landingSitemapEntries } from "@/lib/landing-pages";
import { isShownPrintProduct } from "@/lib/print-visibility";

export const revalidate = 3600;

const STATIC_PAGES = [
  { path: "/", priority: 1, changeFrequency: "daily" },
  { path: "/products", priority: 0.9, changeFrequency: "daily" },
  { path: "/apparel", priority: 0.9, changeFrequency: "daily" },
  { path: "/about", priority: 0.4, changeFrequency: "monthly" },
  { path: "/contact", priority: 0.4, changeFrequency: "monthly" },
  { path: "/refunds", priority: 0.3, changeFrequency: "yearly" },
  { path: "/privacy", priority: 0.2, changeFrequency: "yearly" },
  { path: "/terms", priority: 0.2, changeFrequency: "yearly" },
];

const iso = (v) => {
  const d = v?.toDate ? v.toDate() : v ? new Date(v) : null;
  return d && !Number.isNaN(d.getTime()) ? d.toISOString() : undefined;
};

async function printProducts() {
  if (!adminDb) return [];
  try {
    const snap = await adminDb.collection("products").get();
    return snap.docs
      .filter((d) => isShownPrintProduct(d.data()))
      .map((d) => ({ path: `/products/${d.id}`, lastModified: iso(d.data().updatedAt || d.data().pricing?.priceLastCalculatedAt) }));
  } catch (e) {
    console.warn("[sitemap] print products failed:", e.message);
    return [];
  }
}

export default async function sitemap() {
  const [categories, print, apparel] = await Promise.all([landingSitemapEntries(), printProducts(), listApparelForSitemap()]);
  return [
    ...STATIC_PAGES.map((p) => ({ url: `${SITE_URL}${p.path === "/" ? "" : p.path}`, changeFrequency: p.changeFrequency, priority: p.priority })),
    ...categories.map((c) => ({ url: `${SITE_URL}${c.path}`, changeFrequency: "weekly", priority: c.priority })),
    ...print.map((p) => ({ url: `${SITE_URL}${p.path}`, ...(p.lastModified ? { lastModified: p.lastModified } : {}), changeFrequency: "weekly", priority: 0.8 })),
    ...apparel.map((p) => ({ url: `${SITE_URL}${p.path}`, ...(iso(p.updatedAt) ? { lastModified: iso(p.updatedAt) } : {}), changeFrequency: "weekly", priority: 0.8 })),
  ];
}

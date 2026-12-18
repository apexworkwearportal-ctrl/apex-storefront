// Next.js proxy (formerly middleware): permanent redirects from the old category URLs to the
// category landing pages.
//   /products?category=<id>  -> /print/<id>    (the landing page resolves ids, old slugs and "sub-…"
//                                               ids to its one canonical URL, a second redirect when
//                                               they differ; unknown ones come back as ...&list=1)
//   /apparel?category=<top/sub/leaf> -> /apparel/<deepest id>  (the apparel taxonomy)
// Left alone: product links (?product=), old searches (?search=, moved to /search in the browser),
// ?list=1, and apparel URLs that combine the category with other filters (audience, colour, new…),
// which only the shop page can show.
//
// Ad and campaign tags (gclid, gbraid, wbraid, fbclid, msclkid, utm_*…) are ignored when deciding,
// and kept on the redirect, so a visitor from an ad lands on the same page with its tracking intact.
import { NextResponse } from "next/server";
import { parseTaxonomyKey } from "./lib/apparel-taxonomy.js";
import { isAdParam } from "./lib/ad-params.js";

const APPAREL_CATEGORY_PARAMS = new Set(["category", "dept", "sub"]);

function printRedirect(url) {
  const category = url.searchParams.get("category");
  if (!category || category === "all" || url.searchParams.has("product") || url.searchParams.has("search") || url.searchParams.has("list")) return null;
  const slug = category.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "");
  return slug ? `/print/${slug}` : null;
}

function apparelRedirect(url) {
  const keys = [...url.searchParams.keys()].filter((k) => !isAdParam(k));
  if (!keys.length || keys.some((k) => !APPAREL_CATEGORY_PARAMS.has(k))) return null;
  const path = parseTaxonomyKey(url.searchParams.get("category") || url.searchParams.get("dept"), url.searchParams.get("sub"));
  const id = path ? path.leaf || path.sub || path.top : null;
  return id ? `/apparel/${id}` : null;
}

export function proxy(request) {
  const url = request.nextUrl;
  const target = url.pathname === "/apparel" ? apparelRedirect(url) : printRedirect(url);
  if (!target) return NextResponse.next();
  const to = new URL(target, url);
  for (const [k, v] of url.searchParams) if (isAdParam(k)) to.searchParams.append(k, v);
  return NextResponse.redirect(to, 308);
}

export const config = {
  matcher: ["/products", "/apparel"],
};

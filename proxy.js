// Next.js proxy (formerly middleware). Runs on every page view (not /api, /_next or files), so it
// stays tiny: no database, no heavy imports.
//
// 1. Language (lib/i18n/route-lang.js): pages live in app/[lang]/ and are prerendered once per
//    language. The address bar never shows the language: /<path> is rewritten to the internal
//    /en/<path> or /fr/<path> from the apex_lang cookie ("fr-CA" = French, anything else English).
//    Page, prefetch and RSC requests alike, query string kept. /en/... and /fr/... typed by hand get
//    a 307 to the same address without it (no duplicate URLs). Admin always renders in English.
//    Visitors in Quebec (Vercel geo headers, lib/i18n/geo.js) who have not chosen a language get a
//    short apex_geo=qc cookie; components/LanguagePrompt.js reads it in the browser, so the pages
//    themselves never read headers or cookies and stay static.
//
// 2. Permanent redirects from the old category URLs to the category landing pages (checked first).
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
import { isQuebec } from "./lib/i18n/geo.js";
import { GEO_COOKIE, GEO_COOKIE_MAX_AGE, LANG_COOKIE_NAME, internalPath, langSegmentFor, stripLangPrefix } from "./lib/i18n/route-lang.js";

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

function categoryRedirect(url) {
  if (url.pathname !== "/products" && url.pathname !== "/apparel") return null;
  const target = url.pathname === "/apparel" ? apparelRedirect(url) : printRedirect(url);
  if (!target) return null;
  const to = new URL(target, url);
  for (const [k, v] of url.searchParams) if (isAdParam(k)) to.searchParams.append(k, v);
  return NextResponse.redirect(to, 308);
}

const isAdminPath = (p) => p === "/admin" || p.startsWith("/admin/");

export function proxy(request) {
  const url = request.nextUrl;
  const redirect = categoryRedirect(url);
  if (redirect) return redirect;

  // /en/... or /fr/... -> the same address without it. Temporary (307), not permanent: these
  // addresses were never public, and browsers keep a 308 forever. One hop when the stripped address
  // is an old category URL (straight to its landing page).
  const stripped = stripLangPrefix(url.pathname);
  if (stripped !== null) {
    const to = url.clone();
    to.pathname = stripped;
    return categoryRedirect(to) || NextResponse.redirect(to, 307);
  }

  const langCookie = request.cookies.get(LANG_COOKIE_NAME)?.value;
  const segment = isAdminPath(url.pathname) ? "en" : langSegmentFor(langCookie);
  const to = url.clone();
  to.pathname = internalPath(url.pathname, segment);
  const response = NextResponse.rewrite(to);

  if (!langCookie && !request.cookies.has(GEO_COOKIE) && isQuebec(request.headers)) {
    response.cookies.set(GEO_COOKIE, "qc", { path: "/", maxAge: GEO_COOKIE_MAX_AGE, sameSite: "lax" });
  }
  return response;
}

export const config = {
  // Every page address: not /api, not Next.js internals, not files (anything ending in .<ext>:
  // favicon.ico, images, sitemap.xml, robots.txt). Prefetch and RSC requests are included on
  // purpose (they must be rewritten by language too).
  matcher: ["/((?!api(?:/|$)|_next/|_vercel/|.*\\.(?:ico|png|jpe?g|gif|svg|webp|avif|xml|txt|json|js|mjs|css|map|woff2?|ttf|otf|pdf|webmanifest|mp4|webm|mp3|zip)$).*)"],
};

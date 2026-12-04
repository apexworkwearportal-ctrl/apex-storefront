// Admin: browse the S&S catalogue (styles), with "from" prices for the page shown.
// GET ?search=&brand=&cat=&page=1&pageSize=24
//   cat: one of our categories ("tops/t-shirts"): styles are placed with the same rules as the shop.
//   category: an S&S category id (older links).
import { requireAdmin } from "@/lib/admin-auth";
import { getSsCategories, getSsStyles, getSsStylePriceSummaries, ssConfig, ssImageUrl } from "@/lib/ss-api";
import { classifySsStyle, parseTaxonomyKey, pathWithin } from "@/lib/apparel-taxonomy";
import { ssPriceFromCost, ssProductId } from "@/lib/ss-catalog";
import { listSsProducts } from "@/lib/ss-store";
import { ssErrorResponse } from "@/lib/ss-route-helpers";

const norm = (s) => String(s ?? "").toLowerCase().replace(/&[a-z]+;/g, " ").replace(/[^a-z0-9]+/g, " ").trim();

export async function GET(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;
  if (!(await ssConfig()).configured) {
    return Response.json({ configured: false, styles: [], total: 0, page: 1, pageSize: 24 });
  }

  try {
    const params = new URL(req.url).searchParams;
    const words = norm(params.get("search")).split(" ").filter(Boolean);
    const brand = norm(params.get("brand"));
    const category = String(params.get("category") || "").trim();
    const catPath = parseTaxonomyKey(params.get("cat"));
    const pageSize = Math.min(Math.max(parseInt(params.get("pageSize"), 10) || 24, 6), 48);
    const page = Math.max(parseInt(params.get("page"), 10) || 1, 1);

    const [styles, imported, ssCats] = await Promise.all([getSsStyles(), listSsProducts(), catPath ? getSsCategories() : []]);
    const tagName = new Map(ssCats.map((c) => [String(c.categoryID), c.name]));
    const inOurCategory = (s) => {
      const tags = String(s.categories || "").split(",").map((x) => tagName.get(x.trim())).filter(Boolean);
      const title = String(s.title || "").replace(/<[^>]+>/g, "");
      return classifySsStyle({ baseCategory: s.baseCategory, title, styleName: s.styleName }, tags).paths.some((p) => pathWithin(p, catPath));
    };
    const importedIds = new Set(imported.map((p) => p.id));

    const matches = styles.filter((s) => {
      if (brand && norm(s.brandName) !== brand) return false;
      if (category && !String(s.categories || "").split(",").map((x) => x.trim()).includes(category)) return false;
      if (catPath && !inOurCategory(s)) return false;
      if (!words.length) return true;
      const hay = ` ${norm([s.brandName, s.styleName, s.title, s.partNumber, s.baseCategory].join(" "))} `;
      return words.every((w) => hay.includes(` ${w}`));
    });
    // Exact style number / name matches first, then by brand and style.
    const q = words.join(" ");
    matches.sort((a, b) => {
      const ea = q && (norm(a.styleName) === q || norm(`${a.brandName} ${a.styleName}`) === q) ? 0 : 1;
      const eb = q && (norm(b.styleName) === q || norm(`${b.brandName} ${b.styleName}`) === q) ? 0 : 1;
      return ea - eb || String(a.brandName).localeCompare(String(b.brandName)) || String(a.styleName).localeCompare(String(b.styleName), undefined, { numeric: true });
    });

    const slice = matches.slice((page - 1) * pageSize, page * pageSize);
    const summaries = slice.length ? await getSsStylePriceSummaries(slice.map((s) => s.styleID)) : {};

    return Response.json({
      configured: true,
      total: matches.length,
      page,
      pageSize,
      styles: slice.map((s) => {
        const sum = summaries[s.styleID] || {};
        return {
          styleID: s.styleID,
          partNumber: s.partNumber,
          brandName: s.brandName,
          styleName: s.styleName,
          title: String(s.title || "").replace(/<[^>]+>/g, ""),
          baseCategory: s.baseCategory || "",
          image: ssImageUrl(s.styleImage, "fm"),
          newStyle: Boolean(s.newStyle),
          minCost: sum.minCost ?? null,
          maxCost: sum.maxCost ?? null,
          fromPrice: sum.minCost ? ssPriceFromCost(sum.minCost) : null,
          colors: sum.colors || 0,
          sizes: sum.sizes || 0,
          imported: importedIds.has(ssProductId(s.styleID)),
        };
      }),
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return ssErrorResponse(err, "Could not load the S&S catalogue.");
  }
}

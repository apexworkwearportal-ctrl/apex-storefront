// Public: the apparel category grid's search and its other pages (components/ApparelBrowser.js).
// The category page sends only what it needs to filter, sort and page every product, plus the first
// page's cards (lib/apparel-browse.js loadApparelBrowse); this answers the rest:
//   ?category=<top/sub/leaf>&ids=a,b,c                      -> { cards }  (at most 64)
//   ?category=<...>&q=<search>&audience=&color=&weight=&new=1 -> { ids, cards }  (ranked; first page's cards)
// Customer-safe shop cards only (no costs, no supplier details).
import { apparelBrowseCards, apparelBrowseSearch } from "@/lib/apparel-browse";
import { getApparelAudience, getColorFamily, getFabricWeight } from "@/lib/apparel-taxonomy";
import { getRequestLang } from "@/lib/i18n/request";
import { getContentTable, localizeApparelCards } from "@/lib/i18n-content";

// The cards carry the visitor's language (apex_lang cookie): the browser keeps one copy per cookie.
const HEADERS = { "Cache-Control": "private, max-age=60", Vary: "Cookie" };

/** French product names on the cards (lib/i18n-content.js); English: the same cards. */
async function inLanguage(cards) {
  const lang = await getRequestLang().catch(() => "en");
  return localizeApparelCards(await getContentTable(lang), cards, lang);
}

export async function GET(req) {
  const params = new URL(req.url).searchParams;
  const category = (params.get("category") || "").slice(0, 120);
  try {
    if (params.has("ids")) {
      const ids = (params.get("ids") || "").split(",").map((x) => x.trim()).filter(Boolean).slice(0, 64);
      const cards = await apparelBrowseCards(category, ids);
      if (!cards) return Response.json({ error: "Unknown category" }, { status: 404 });
      return Response.json({ cards: await inLanguage(cards) }, { headers: HEADERS });
    }
    const found = await apparelBrowseSearch(category, {
      q: (params.get("q") || "").slice(0, 200),
      audience: getApparelAudience(params.get("audience"))?.id || null,
      color: getColorFamily(params.get("color"))?.id || null,
      weight: getFabricWeight(params.get("weight"))?.id || null,
      isNew: params.get("new") === "1",
    });
    if (!found) return Response.json({ error: "Unknown category" }, { status: 404 });
    return Response.json({ ...found, cards: await inLanguage(found.cards) }, { headers: HEADERS });
  } catch (err) {
    console.error("[apparel] browse failed:", err.message);
    return Response.json({ error: "Could not load products" }, { status: 500 });
  }
}

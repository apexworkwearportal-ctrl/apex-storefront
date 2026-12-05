// Public: Google Merchant Center product feed (RSS 2.0 + g: namespace).
//   https://www.apexworkwear.ca/api/feeds/google-merchant              everything
//   https://www.apexworkwear.ca/api/feeds/google-merchant?source=print  print products only
//   https://www.apexworkwear.ca/api/feeds/google-merchant?source=ss,apparel  apparel only
//
// Print products already in Merchant Center (added by hand or from a spreadsheet) use their SKU as
// the item ID, same as this feed. Adding ?source=print as a *supplemental* source of that existing
// source updates their price, sale price and details without creating new listings. Apparel
// (?source=ss,apparel) goes in as its own primary source. See lib/merchant-feed.js.
import { collectMerchantFeed, feedXml } from "@/lib/merchant-feed";

const SOURCES = ["print", "ss", "apparel"];

export async function GET(req) {
  const wanted = (new URL(req.url).searchParams.get("source") || "")
    .split(",").map((s) => s.trim().toLowerCase()).filter((s) => SOURCES.includes(s));
  const { items } = await collectMerchantFeed();
  const out = wanted.length ? items.filter((i) => wanted.includes(i.source)) : items;
  return new Response(feedXml(out), {
    headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=3600" },
  });
}

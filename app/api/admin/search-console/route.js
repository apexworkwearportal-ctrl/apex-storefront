// Admin → Google Search: how the live site does in Google Search (Search Console). Full admins only.
//   GET  ?part=summary        → small figures for the dashboard card
//   GET  ?part=full[&fresh=1] → everything for the Google Search page
//   GET  ?part=sites          → Search Console properties the site's Google account can read
//   GET  ?part=index[&fresh=1] → product pages in Google: counts, every page, clicks, sitemaps
//   POST { searchConsoleSite } → choose the property
//   POST { action: "check" }   → ask Google about the next batch of product pages (read only)
//   POST { action: "sendSitemaps" }        → hand the site's own two sitemaps to Google
//   POST { action: "removeSitemap", path } → take an old sitemap (not the site's own) off Google's list
// Only the two sitemap actions change anything at Google, and only what's named above.
// Figures are kept for 30 minutes (index list: 10 minutes; fresh=1 reads them again).
import { requireAdmin } from "@/lib/admin-auth";
import { listSearchConsoleSites, removeSitemap, searchConsoleConnection, searchConsoleSummary, submitSitemap, listSitemaps } from "@/lib/search-console";
import { cleanSiteProperty, getSearchConsoleSettings, saveSearchConsoleSettings, searchConsoleStoreMode } from "@/lib/search-console-store";
import { BUTTON_CHECK_LIMIT, checkIndexBatch, indexCheckRunning, OUR_SITEMAPS, productIndexReport } from "@/lib/search-index";

// Sitemaps are only sent or removed from the live site: on this computer (local mode) those two
// actions are refused, so testing here never changes the real Search Console.
const canWriteGoogle = () => searchConsoleStoreMode() !== "local";

export const maxDuration = 300;

const noStore = { "Cache-Control": "no-store" };
const TTL_MS = 30 * 60 * 1000;
const INDEX_TTL_MS = 10 * 60 * 1000;
const memo = globalThis.__apexSearchConsole || (globalThis.__apexSearchConsole = new Map());
const indexMemo = globalThis.__apexSearchIndex || (globalThis.__apexSearchIndex = new Map());

/** Product pages in Google, plus whether the site's Google account may send sitemaps. */
async function indexPart(property, fresh) {
  const hit = indexMemo.get(property);
  if (!fresh && hit && Date.now() - hit.at < INDEX_TTL_MS) return hit.value;
  const [report, sites] = await Promise.all([productIndexReport(property), listSearchConsoleSites().catch((e) => ({ error: e.message }))]);
  const level = sites.error ? null : sites.sites.find((s) => s.siteUrl === property)?.permissionLevel || "";
  const value = {
    ...report,
    permissionLevel: level,
    permissionError: sites.error || null,
    canSend: level === "siteOwner" || level === "siteFullUser",
    sendFromHere: canWriteGoogle(),
    clientEmail: sites.clientEmail || "",
  };
  if (!sites.error) indexMemo.set(property, { at: Date.now(), value }); // a failed access lookup isn't kept
  return value;
}

async function searchPart(property, fresh) {
  if (!property) return { connected: false, reason: "no_property" };
  const hit = memo.get(property);
  if (!fresh && hit && Date.now() - hit.at < TTL_MS) return hit.value;
  try {
    const value = { connected: true, ...(await searchConsoleSummary(property)) };
    memo.set(property, { at: Date.now(), value });
    return value;
  } catch (e) {
    return { connected: false, reason: e.reason || "error", error: e.message };
  }
}

export async function GET(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;
  const params = new URL(req.url).searchParams;
  const part = params.get("part") || "full";
  try {
    if (part === "sites") return Response.json(await listSearchConsoleSites(), { headers: noStore });
    const settings = await getSearchConsoleSettings();
    if (part === "index") {
      if (!settings.searchConsoleSite) return Response.json({ connected: false, reason: "no_property" }, { headers: noStore });
      const value = await indexPart(settings.searchConsoleSite, params.get("fresh") === "1");
      return Response.json({ connected: true, ...value, running: await indexCheckRunning() }, { headers: noStore });
    }
    const search = await searchPart(settings.searchConsoleSite, params.get("fresh") === "1");
    if (part === "summary") {
      return Response.json({
        search: search.connected
          ? { connected: true, clicks: search.clicks, impressions: search.impressions, ctr: search.ctr, position: search.position, change: search.change, days: search.days }
          : { connected: false, reason: search.reason },
      }, { headers: noStore });
    }
    return Response.json({ settings, search }, { headers: noStore });
  } catch (e) {
    console.error("[search-console] failed:", e.message);
    return Response.json({ error: e.message || "Could not read Search Console." }, { status: e.status || 500, headers: noStore });
  }
}

export async function POST(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;
  const body = await req.json().catch(() => ({}));
  if (body.action === "check" || body.action === "sendSitemaps" || body.action === "removeSitemap") {
    try {
      const { searchConsoleSite: property } = await getSearchConsoleSettings();
      if (!property) return Response.json({ error: "Choose your Search Console property first." }, { status: 400, headers: noStore });
      if (body.action === "check") {
        const r = await checkIndexBatch(property, { limit: BUTTON_CHECK_LIMIT });
        indexMemo.clear();
        return Response.json({ ok: true, ...r }, { headers: noStore });
      }
      if (!canWriteGoogle()) return Response.json({ error: "Sitemaps can only be sent or removed from the live site, not from this computer." }, { status: 403, headers: noStore });
      const conn = await searchConsoleConnection();
      if (body.action === "sendSitemaps") {
        for (const url of OUR_SITEMAPS) await submitSitemap(conn, property, url);
        indexMemo.clear();
        memo.clear();
        return Response.json({ ok: true, sent: OUR_SITEMAPS }, { headers: noStore });
      }
      // removeSitemap: only one Google actually lists for this property, and never the site's own.
      const path = String(body.path || "");
      const known = await listSitemaps(conn, property);
      if (OUR_SITEMAPS.includes(path) || !known.some((s) => s.path === path)) {
        return Response.json({ error: "Only an old sitemap Google lists for this property can be removed." }, { status: 400, headers: noStore });
      }
      await removeSitemap(conn, property, path);
      indexMemo.clear();
      memo.clear();
      return Response.json({ ok: true, removed: path }, { headers: noStore });
    } catch (e) {
      console.error(`[search-console] ${body.action} failed:`, e.message);
      return Response.json({ error: e.message || "Something went wrong." }, { status: e.status || 500, headers: noStore });
    }
  }
  const site = cleanSiteProperty(body.searchConsoleSite);
  if (site === null) return Response.json({ error: "Use the property exactly as Search Console shows it, e.g. https://www.apexworkwear.ca/ or sc-domain:apexworkwear.ca." }, { status: 400, headers: noStore });
  try {
    const settings = await saveSearchConsoleSettings({ searchConsoleSite: site });
    memo.clear();
    indexMemo.clear();
    return Response.json({ ok: true, settings }, { headers: noStore });
  } catch (e) {
    console.error("[search-console] save failed:", e.message);
    return Response.json({ error: e.message || "Could not save." }, { status: 500, headers: noStore });
  }
}

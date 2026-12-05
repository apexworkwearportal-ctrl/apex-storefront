// Admin → Sync → "Calculate Starting Prices": finds every print product's cheapest option
// combination now (instead of waiting for the daily job) and saves it. Streams NDJSON progress:
//   { type: "init", total } · { type: "progress", current, total, product } · { type: "complete", summary, results }
// Body (optional): { productIds: ["1", "10"] } to do only some products.
// Local development saves to .data/starting-prices.json, never to live Firestore (lib/starting-prices.js).
import { requireAdmin } from "@/lib/admin-auth";
import { adminDb } from "@/lib/firebase-admin";
import { refreshStartingPrice, repriceAll, startingPriceStoreMode } from "@/lib/starting-prices";

export const maxDuration = 300;

export async function POST(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;
  if (!adminDb) return Response.json({ error: "Firebase Admin not initialized" }, { status: 500 });

  let body = {};
  try { body = await req.json(); } catch { /* no body: every product */ }
  const onlyIds = Array.isArray(body?.productIds) ? body.productIds.map(String).slice(0, 500) : null;

  const encoder = new TextEncoder();
  const stream = new TransformStream();
  const writer = stream.writable.getWriter();
  const send = async (data) => {
    try { await writer.write(encoder.encode(JSON.stringify(data) + "\n")); } catch { /* client left */ }
  };

  (async () => {
    const results = [];
    let updated = 0;
    let failed = 0;
    let skipped = 0;
    try {
      const snap = await adminDb.collection("products").get();
      const products = [];
      snap.forEach((d) => {
        const p = d.data();
        if (onlyIds && !onlyIds.includes(d.id)) return;
        products.push({ id: d.id, name: p.name || p.sinalite?.name || d.id, isCustom: !!p.isCustom, off: (!p.isCustom && p.sinalite?.enabled === 0) || p.isVisible === false || p.isActive === false });
      });
      await send({ type: "init", total: products.length, storeMode: startingPriceStoreMode() });

      for (let i = 0; i < products.length; i++) {
        const p = products[i];
        let r;
        if (p.off && !onlyIds) {
          skipped++;
          r = { id: p.id, name: p.name, status: "skipped", reason: "Hidden or disabled" };
        } else {
          try {
            const a = await refreshStartingPrice(p.id);
            updated++;
            r = {
              id: p.id, name: p.name, status: "updated",
              baseCost: a.baseCost ? a.baseCost.toFixed(2) : null, markupPercent: a.markupPercent,
              startingPrice: a.price.toFixed(2), salePrice: a.salePrice != null ? a.salePrice.toFixed(2) : null,
              reason: Object.values(a.labels || {}).join(" · "),
            };
          } catch (e) {
            failed++;
            r = { id: p.id, name: p.name, status: "failed", reason: e.message };
          }
        }
        results.push(r);
        await send({ type: "progress", current: i + 1, total: products.length, product: r });
      }
      await repriceAll().catch(() => 0);
      await send({ type: "complete", summary: { total: products.length, updated, failed, skipped }, results, storeMode: startingPriceStoreMode() });
    } catch (err) {
      console.error("sync-prices error:", err);
      await send({ type: "error", error: err.message });
    } finally {
      writer.close();
    }
  })();

  return new Response(stream.readable, {
    headers: { "Content-Type": "application/x-ndjson", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive" },
  });
}

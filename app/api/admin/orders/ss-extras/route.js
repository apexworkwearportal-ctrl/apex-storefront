// Admin, read-only: look-ups for adding garments to an S&S blank order (SsBlankOrderModal).
// POST { action: "pastOrder", code: "AWM-xxxxxxx", orderId? }
//   → the past order's S&S garments (colour, size, qty, SKU), even if it is closed or was already
//     sent to S&S, so a customer can repeat it. orderId (the order being sent) is refused as a
//     past order: tick its own garments instead.
// POST { action: "search", q: "5000" }
//   → stored S&S products matching a style number or name, with colours and sizes that have SKUs.
// Nothing is written and S&S is not called; /api/admin/orders/submit-ss checks everything again.
import { requireAdmin } from "@/lib/admin-auth";
import { listSsProducts } from "@/lib/ss-store";
import { ssErrorResponse } from "@/lib/ss-route-helpers";
import { normalizeOrderCode } from "@/lib/apparel-orders";
import { searchSsProducts } from "@/lib/ss-orders";
import { pastOrderError, pastOrderForRepeat } from "@/lib/ss-past-orders";

export async function POST(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;
  let body;
  try { body = await req.json(); } catch { return Response.json({ error: "Invalid request body" }, { status: 400 }); }

  try {
    if (body?.action === "pastOrder") {
      const code = normalizeOrderCode(body?.code);
      if (!code) return Response.json({ error: "Type an order code like AWM-9M0O5Ly." }, { status: 400 });
      const found = await pastOrderForRepeat(code);
      const past = found.pastOrder;
      if (!past) return Response.json({ error: pastOrderError(code, found) }, { status: found.ambiguous ? 409 : 404 });
      if (body?.orderId && past.ids.includes(String(body.orderId))) {
        return Response.json({ error: `${past.code} is this order: tick its garments above (and "This is a repeat order" if it was sent before).` }, { status: 400 });
      }
      const { ids, ...rest } = past; // ids are not needed in the browser
      return Response.json({ pastOrder: { ...rest, orderCount: ids.length } }, { headers: { "Cache-Control": "no-store" } });
    }
    if (body?.action === "search") {
      const q = String(body?.q || "").slice(0, 80);
      if (q.trim().length < 2) return Response.json({ products: [] });
      return Response.json({ products: searchSsProducts(await listSsProducts(), q) }, { headers: { "Cache-Control": "no-store" } });
    }
    return Response.json({ error: "Unknown action." }, { status: 400 });
  } catch (err) {
    return ssErrorResponse(err, "Look-up failed.");
  }
}

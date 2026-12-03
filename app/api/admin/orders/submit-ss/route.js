// Admin: order the blank garments for an apparel order from S&S Activewear Canada.
// POST { orderId, preview?: true }
//   preview: returns what would be ordered (no S&S call).
//   otherwise: places the order. While "Live S&S orders" is off in the S&S Catalog settings,
//   it is sent with testOrder=true, which S&S creates and cancels immediately.
// Blanks ship to the Apex warehouse address from the S&S settings, for decoration.
import { requireAdmin } from "@/lib/admin-auth";
import { adminDb } from "@/lib/firebase-admin";
import { placeSsOrder, ssConfig } from "@/lib/ss-api";
import { ssOrderLinesFor } from "@/lib/ss-catalog";
import { getSsProduct, getSsSettings, ssStoreMode } from "@/lib/ss-store";
import { ssErrorResponse } from "@/lib/ss-route-helpers";

const isSsItem = (i) => i?.supplier === "ss" || /^ss-\d+$/.test(String(i?.productId || ""));

export async function POST(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;

  let body;
  try { body = await req.json(); } catch { return Response.json({ error: "Invalid request body" }, { status: 400 }); }
  const orderId = String(body?.orderId || "").trim();
  if (!orderId || orderId.includes("/")) return Response.json({ error: "Missing order ID." }, { status: 400 });
  if (!adminDb) return Response.json({ error: "Admin database unavailable." }, { status: 500 });

  try {
    const ref = adminDb.collection("orders").doc(orderId);
    const snap = await ref.get();
    if (!snap.exists) return Response.json({ error: "Order not found." }, { status: 404 });
    const order = snap.data();

    if (order.ssOrder && !order.ssOrder.testOrder && (order.ssOrder.orderNumbers || []).length) {
      return Response.json({ error: `Blanks were already ordered from S&S (#${order.ssOrder.orderNumbers.join(", #")}).` }, { status: 409 });
    }

    // Resolve S&S SKUs from the stored products (never from the browser).
    const totals = new Map(); // sku -> { identifier, qty, label }
    const problems = [];
    for (const item of (order.items || []).filter(isSsItem)) {
      const product = await getSsProduct(item.productId);
      if (!product) { problems.push(`${item.name || item.productId}: product is no longer in the S&S catalog`); continue; }
      const colorName = item.colorName || item.color?.name;
      const { lines, missing } = ssOrderLinesFor(product, colorName, item.sizeBreakdown);
      missing.forEach((m) => problems.push(`${product.name}: ${m} has no S&S SKU`));
      for (const l of lines) {
        const t = totals.get(l.identifier) || { identifier: l.identifier, qty: 0, label: `${product.brandName} ${product.styleName} · ${l.color} · ${l.size}` };
        t.qty += l.qty;
        totals.set(l.identifier, t);
      }
    }
    const lines = [...totals.values()];
    if (!lines.length) {
      return Response.json({ error: problems[0] || "This order has no S&S garments to order." }, { status: 400 });
    }

    const settings = await getSsSettings();
    const testOrder = settings.liveOrders !== true;
    const request = {
      shippingAddress: settings.shipTo,
      shippingMethod: settings.shippingMethod || "1",
      shipBlind: false,
      poNumber: orderId.slice(0, 30),
      emailConfirmation: settings.emailConfirmation || "",
      testOrder,
      autoselectWarehouse: true,
      AutoSelectWarehouse_Preference: "fewest",
      rejectLineErrors: true,
      lines: lines.map((l) => ({ identifier: l.identifier, qty: l.qty })),
    };

    if (body?.preview) {
      return Response.json({ preview: true, testOrder, configured: ssConfig().configured, lines, problems, shipTo: settings.shipTo });
    }
    if (problems.length) {
      return Response.json({ error: `Fix these before ordering: ${problems.join("; ")}` }, { status: 400 });
    }

    const placed = await placeSsOrder(request);
    const ssOrder = {
      testOrder,
      orderNumbers: placed.map((o) => String(o.orderNumber || "")).filter(Boolean),
      statuses: placed.map((o) => o.orderStatus || "").filter(Boolean),
      warehouses: placed.map((o) => o.warehouseAbbr || "").filter(Boolean),
      total: placed.reduce((sum, o) => sum + (Number(o.total) || 0), 0),
      lines,
      submittedAt: new Date().toISOString(),
    };

    // Local development keeps S&S data out of the live database (see lib/ss-store.js).
    let saved = false;
    if (ssStoreMode() === "firestore") {
      await ref.update({ ssOrder, updatedAt: new Date() });
      saved = true;
    }
    return Response.json({ success: true, ssOrder, saved });
  } catch (err) {
    return ssErrorResponse(err, "S&S order failed.");
  }
}

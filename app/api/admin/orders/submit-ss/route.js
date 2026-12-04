// Admin: order the blank garments for an apparel order from S&S Activewear Canada (S&S API).
// POST { orderId, preview?: true, items?: [itemIndex...], shipTo?: "shop" | "customer", notes?, repeat? }
//   preview: returns exactly what would be sent (no S&S call, nothing saved).
//   otherwise: places the order. While "Live S&S orders" is off in the S&S Catalog settings,
//   it is sent with testOrder=true, which S&S creates and cancels immediately.
// PO number = the order code (AWM-xxxxxxx); a repeat blank order on the same code gets -2, -3.
// Blank = garments only, no decoration or artwork. Ships to the shop (S&S settings) by default,
// or straight to the customer.
import { requireAdmin, verifyAdmin } from "@/lib/admin-auth";
import { adminDb } from "@/lib/firebase-admin";
import { FieldValue } from "firebase-admin/firestore";
import { placeSsOrder, ssConfig } from "@/lib/ss-api";
import { ssOrderLinesFor } from "@/lib/ss-catalog";
import { getSsProduct, getSsSettings, ssStoreMode, SS_SHIPPING_METHODS } from "@/lib/ss-store";
import { ssErrorResponse } from "@/lib/ss-route-helpers";
import { customerOf, orderCodeOf, poFor } from "@/lib/apparel-orders";

const isSsItem = (i) => i?.supplier === "ss" || /^ss-\d+$/.test(String(i?.productId || ""));

/** S&S ship-to built from the order's own address (field by field). */
function customerShipTo(order) {
  const a = order.shippingAddress || {};
  const c = customerOf(order);
  if (order.isPickup || order.fulfillmentMethod === "pickup" || !a.ShipAddr || !a.ShipCity || !a.ShipZip) return null;
  return {
    customer: String(c.name || "Customer").slice(0, 60),
    attn: String(c.name || "").slice(0, 60),
    address: [a.ShipAddr, a.ShipAddr2].filter(Boolean).join(", ").slice(0, 120),
    city: String(a.ShipCity).slice(0, 60),
    state: String(a.ShipState || "").slice(0, 10),
    zip: String(a.ShipZip).slice(0, 12),
    residential: true,
  };
}

const liveCount = (order) => {
  const history = Array.isArray(order.ssOrders) ? order.ssOrders : [];
  const live = history.filter((o) => !o.testOrder && (o.orderNumbers || []).length).length;
  if (live) return live;
  return order.ssOrder && !order.ssOrder.testOrder && (order.ssOrder.orderNumbers || []).length ? 1 : 0;
};

export async function POST(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;
  const admin = await verifyAdmin(req).catch(() => null);

  let body;
  try { body = await req.json(); } catch { return Response.json({ error: "Invalid request body" }, { status: 400 }); }
  const orderId = String(body?.orderId || "").trim();
  if (!orderId || orderId.includes("/")) return Response.json({ error: "Missing order ID." }, { status: 400 });
  if (!adminDb) return Response.json({ error: "Admin database unavailable." }, { status: 500 });

  try {
    const ref = adminDb.collection("orders").doc(orderId);
    const snap = await ref.get();
    if (!snap.exists) return Response.json({ error: "Order not found." }, { status: 404 });
    const order = { id: snap.id, ...snap.data() };

    const previousLive = liveCount(order);
    if (previousLive > 0 && body?.repeat !== true && !body?.preview) {
      const nums = (order.ssOrders || [order.ssOrder]).filter((o) => o && !o.testOrder).flatMap((o) => o.orderNumbers || []);
      return Response.json({ error: `Blanks were already ordered from S&S (#${nums.join(", #")}). Tick "This is a repeat order" to send another.`, alreadyOrdered: true }, { status: 409 });
    }

    // Which lines: all S&S garments, or the ones staff picked.
    const picked = Array.isArray(body?.items) ? new Set(body.items.map((n) => parseInt(n, 10)).filter(Number.isInteger)) : null;
    const ssItems = (order.items || []).map((item, index) => ({ item, index })).filter(({ item }) => isSsItem(item));
    const chosen = picked ? ssItems.filter(({ index }) => picked.has(index)) : ssItems;

    // Resolve S&S SKUs from the stored products (never from the browser).
    const totals = new Map(); // sku -> { identifier, qty, label }
    const problems = [];
    for (const { item } of chosen) {
      const product = await getSsProduct(item.productId);
      if (!product) { problems.push(`${item.name || item.productId}: product is no longer in the S&S catalog`); continue; }
      const colorName = item.colorName || item.color?.name;
      const { lines, missing } = ssOrderLinesFor(product, colorName, item.sizeBreakdown);
      missing.forEach((m) => problems.push(`${product.name}: ${m} has no S&S SKU`));
      for (const l of lines) {
        const t = totals.get(l.identifier) || { identifier: l.identifier, qty: 0, label: `${product.brandName} ${product.styleName} · ${l.color} · ${l.size}`, style: `${product.brandName} ${product.styleName}`, color: l.color, size: l.size };
        t.qty += l.qty;
        totals.set(l.identifier, t);
      }
    }
    const lines = [...totals.values()];

    const settings = await getSsSettings();
    const shipToKind = body?.shipTo === "customer" ? "customer" : "shop";
    const shipTo = shipToKind === "customer" ? customerShipTo(order) : settings.shipTo;
    const code = orderCodeOf(order);
    const poNumber = poFor(code, previousLive).slice(0, 30);
    const notes = String(body?.notes || "").slice(0, 1000);
    const testOrder = settings.liveOrders !== true;
    const shippingMethod = settings.shippingMethod || "1";

    const summary = {
      poNumber,
      orderCode: code,
      testOrder,
      configured: (await ssConfig()).configured,
      shipToKind,
      shipTo,
      shippingMethod: SS_SHIPPING_METHODS[shippingMethod] || shippingMethod,
      lines,
      garmentCount: lines.reduce((n, l) => n + l.qty, 0),
      notes,
      problems,
      repeat: previousLive > 0,
      availableItems: ssItems.map(({ item, index }) => ({ index, name: item.name || item.productId, color: item.colorName || item.color?.name || null })),
      customerShipToAvailable: Boolean(customerShipTo(order)),
    };

    if (body?.preview) return Response.json({ preview: true, ...summary });

    if (!lines.length) return Response.json({ error: problems[0] || "No S&S garments selected." }, { status: 400 });
    if (!shipTo) return Response.json({ error: "This order has no customer shipping address (pickup order). Ship the blanks to the shop instead." }, { status: 400 });
    if (problems.length) return Response.json({ error: `Fix these before ordering: ${problems.join("; ")}` }, { status: 400 });

    const request = {
      shippingAddress: shipTo,
      shippingMethod,
      shipBlind: false,
      poNumber,
      emailConfirmation: settings.emailConfirmation || "",
      testOrder,
      autoselectWarehouse: true,
      AutoSelectWarehouse_Preference: "fewest",
      rejectLineErrors: true,
      lines: lines.map((l) => ({ identifier: l.identifier, qty: l.qty })),
    };

    const placed = await placeSsOrder(request);
    const ssOrder = {
      testOrder,
      poNumber,
      shipToKind,
      shipTo,
      notes,
      orderNumbers: placed.map((o) => String(o.orderNumber || "")).filter(Boolean),
      statuses: placed.map((o) => o.orderStatus || "").filter(Boolean),
      warehouses: placed.map((o) => o.warehouseAbbr || "").filter(Boolean),
      total: placed.reduce((sum, o) => sum + (Number(o.total) || 0), 0),
      lines,
      by: admin?.email || admin?.uid || "admin",
      submittedAt: new Date().toISOString(),
    };

    // Local development keeps S&S data out of the live database (see lib/ss-store.js).
    let saved = false;
    if (ssStoreMode() === "firestore") {
      await ref.update({ ssOrder, ssOrders: FieldValue.arrayUnion(ssOrder), updatedAt: new Date() });
      saved = true;
    }
    return Response.json({ success: true, ssOrder, saved });
  } catch (err) {
    return ssErrorResponse(err, "S&S order failed.");
  }
}

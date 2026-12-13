// Admin: order blank garments from S&S Activewear Canada (S&S API) for one apparel order, or for
// several unsent orders combined into one S&S order / one shipment.
// POST { orderId, alsoOrderIds?: [id...], preview?: true, listUnsent?: true, items?: [itemIndex...],
//        shipTo?: "shop" | "customer", notes?, repeat? }
//   orderId       the order the button was pressed on; `items` picks its garments (default: all)
//   alsoOrderIds  other unsent orders to add: all their S&S garments go in the same S&S order
//   preview       returns exactly what would be sent (no S&S call, nothing saved)
//   listUnsent    also returns the other paid apparel orders with S&S garments not sent yet
//   otherwise     places the order. While "Live S&S orders" is off in the S&S Catalog settings,
//                 it is sent with testOrder=true, which S&S creates and cancels immediately.
// PO: the order code (AWM-xxxxxxx); a repeat on the same code gets -2, -3; combined orders get
// "AWM-a/AWM-b" (or "AWM-a+2" when longer than 30 characters). Same SKUs are merged into one line.
// Combined orders always ship to the shop. The S&S record is saved on every order included.
import { requireAdmin, verifyAdmin } from "@/lib/admin-auth";
import { adminDb } from "@/lib/firebase-admin";
import { FieldValue } from "firebase-admin/firestore";
import { placeSsOrder, ssConfig } from "@/lib/ss-api";
import { ssOrderLinesFor } from "@/lib/ss-catalog";
import { getSsProduct, getSsSettings, ssStoreMode, SS_SHIPPING_METHODS } from "@/lib/ss-store";
import { ssErrorResponse } from "@/lib/ss-route-helpers";
import { customerOf, isClosedStatus, orderCodeOf, poFor } from "@/lib/apparel-orders";
import { orderKind } from "@/lib/order-splitter";
import { combinedPo, isSsItem, liveSsOrders, mergeSsLines, ssOrderSummary } from "@/lib/ss-orders";

const MAX_COMBINED = 15;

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

const isPaid = (o) => !(o.isPendingCollection || o.paymentStatus === "pending" || o.status === "payment_pending");

/** Paid apparel orders with S&S garments that have no real S&S order yet (newest 300 orders). */
async function unsentOrders(excludeId) {
  const snap = await adminDb.collection("orders").orderBy("createdAt", "desc").limit(300).get();
  return snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .filter((o) => o.id !== excludeId && isPaid(o) && orderKind(o) === "apparel" && !isClosedStatus(o.status)
      && (o.items || []).some(isSsItem) && liveSsOrders(o).length === 0);
}

/** S&S lines for one order's chosen items, resolved from the stored products (never the browser). */
async function linesFor(order, pickedIndexes) {
  const ssItems = (order.items || []).map((item, index) => ({ item, index })).filter(({ item }) => isSsItem(item));
  const chosen = pickedIndexes ? ssItems.filter(({ index }) => pickedIndexes.has(index)) : ssItems;
  const totals = new Map();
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
  return { lines: [...totals.values()], problems, availableItems: ssItems.map(({ item, index }) => ({ index, name: item.name || item.productId, color: item.colorName || item.color?.name || null })) };
}

export async function POST(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;
  const admin = await verifyAdmin(req).catch(() => null);

  let body;
  try { body = await req.json(); } catch { return Response.json({ error: "Invalid request body" }, { status: 400 }); }
  const orderId = String(body?.orderId || "").trim();
  if (!orderId || orderId.includes("/")) return Response.json({ error: "Missing order ID." }, { status: 400 });
  if (!adminDb) return Response.json({ error: "Admin database unavailable." }, { status: 500 });
  const alsoIds = [...new Set((Array.isArray(body?.alsoOrderIds) ? body.alsoOrderIds : []).map((x) => String(x || "").trim()))]
    .filter((x) => x && !x.includes("/") && x !== orderId);
  if (alsoIds.length > MAX_COMBINED) return Response.json({ error: `Combine at most ${MAX_COMBINED} orders at once.` }, { status: 400 });

  try {
    const snap = await adminDb.collection("orders").doc(orderId).get();
    if (!snap.exists) return Response.json({ error: "Order not found." }, { status: 404 });
    const order = { id: snap.id, ...snap.data() };

    const previousLive = liveSsOrders(order).length;
    if (previousLive > 0 && body?.repeat !== true && !body?.preview) {
      const nums = liveSsOrders(order).flatMap((o) => o.orderNumbers || []);
      return Response.json({ error: `Blanks were already ordered from S&S (#${nums.join(", #")}). Tick "This is a repeat order" to send another.`, alreadyOrdered: true }, { status: 409 });
    }

    // The added orders: each must still be unsent, paid apparel with S&S garments.
    const others = [];
    for (const id of alsoIds) {
      const s = await adminDb.collection("orders").doc(id).get();
      if (!s.exists) return Response.json({ error: "One of the added orders no longer exists." }, { status: 404 });
      const o = { id: s.id, ...s.data() };
      if (!isPaid(o) || orderKind(o) !== "apparel" || !(o.items || []).some(isSsItem)) return Response.json({ error: `${orderCodeOf(o)} has no S&S garments to order.` }, { status: 400 });
      if (liveSsOrders(o).length) return Response.json({ error: `${orderCodeOf(o)} was already ordered from S&S.` }, { status: 409 });
      others.push(o);
    }

    const picked = Array.isArray(body?.items) ? new Set(body.items.map((n) => parseInt(n, 10)).filter(Number.isInteger)) : null;
    const main = await linesFor(order, picked);
    const parts = [{ order, code: orderCodeOf(order), ...main }];
    for (const o of others) parts.push({ order: o, code: orderCodeOf(o), ...(await linesFor(o, null)) });
    const lines = mergeSsLines(parts.map((p) => ({ code: p.code, lines: p.lines })));
    const problems = parts.flatMap((p) => p.problems.map((x) => (parts.length > 1 ? `${p.code}: ${x}` : x)));

    const settings = await getSsSettings();
    const combined = parts.length > 1;
    const shipToKind = !combined && body?.shipTo === "customer" ? "customer" : "shop";
    const shipTo = shipToKind === "customer" ? customerShipTo(order) : settings.shipTo;
    const code = orderCodeOf(order);
    const poNumber = (combined ? combinedPo(parts.map((p) => p.code)) : poFor(code, previousLive)).slice(0, 30);
    const notes = String(body?.notes || "").slice(0, 1000);
    const testOrder = settings.liveOrders !== true;
    const shippingMethod = settings.shippingMethod || "1";
    // Payment: the saved card / bank account chosen in S&S Catalog → Settings.
    const paymentProfile = settings.paymentEmail && settings.paymentProfileId
      ? { email: settings.paymentEmail, profileID: Number(settings.paymentProfileId) }
      : null;

    const summary = {
      poNumber,
      orderCode: code,
      testOrder,
      configured: (await ssConfig()).configured,
      shipToKind,
      shipTo,
      shippingMethod: SS_SHIPPING_METHODS[shippingMethod] || shippingMethod,
      billTo: settings.billTo?.address ? settings.billTo : null,
      payment: paymentProfile ? (settings.paymentProfileName || `Saved payment #${paymentProfile.profileID}`) : null,
      lines,
      garmentCount: lines.reduce((n, l) => n + l.qty, 0),
      orders: parts.map((p) => ({ id: p.order.id, code: p.code, customer: customerOf(p.order).name || "", pieces: p.lines.reduce((n, l) => n + l.qty, 0) })),
      combined,
      notes,
      problems,
      repeat: previousLive > 0,
      availableItems: main.availableItems,
      customerShipToAvailable: Boolean(customerShipTo(order)),
    };

    if (body?.preview) {
      if (body?.listUnsent) summary.unsentOrders = (await unsentOrders(order.id)).slice(0, 50).map(ssOrderSummary);
      return Response.json({ preview: true, ...summary });
    }

    if (!lines.length) return Response.json({ error: problems[0] || "No S&S garments selected." }, { status: 400 });
    if (!shipTo) return Response.json({ error: "This order has no customer shipping address (pickup order). Ship the blanks to the shop instead." }, { status: 400 });
    if (problems.length) return Response.json({ error: `Fix these before ordering: ${problems.join("; ")}` }, { status: 400 });
    if (!paymentProfile) return Response.json({ error: "Choose how to pay S&S first: S&S Catalog → Settings → Payment (your S&S login email and saved card)." }, { status: 400 });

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
      paymentProfile,
      lines: lines.map((l) => ({ identifier: l.identifier, qty: l.qty })),
    };

    const placed = await placeSsOrder(request);
    const shared = {
      testOrder,
      poNumber,
      shipToKind,
      shipTo,
      notes,
      orderNumbers: placed.map((o) => String(o.orderNumber || "")).filter(Boolean),
      statuses: placed.map((o) => o.orderStatus || "").filter(Boolean),
      warehouses: placed.map((o) => o.warehouseAbbr || "").filter(Boolean),
      total: placed.reduce((sum, o) => sum + (Number(o.total) || 0), 0),
      combinedWith: combined ? parts.map((p) => p.code) : null,
      by: admin?.email || admin?.uid || "admin",
      submittedAt: new Date().toISOString(),
    };

    // Each order keeps its own lines; S&S numbers and the total are for the whole combined order.
    // Local development keeps S&S data out of the live database (see lib/ss-store.js).
    let saved = false;
    if (ssStoreMode() === "firestore") {
      for (const p of parts) {
        const ssOrder = { ...shared, lines: p.lines };
        await adminDb.collection("orders").doc(p.order.id).update({ ssOrder, ssOrders: FieldValue.arrayUnion(ssOrder), updatedAt: new Date() });
      }
      saved = true;
    }
    return Response.json({ success: true, ssOrder: { ...shared, lines }, saved, orders: summary.orders });
  } catch (err) {
    return ssErrorResponse(err, "S&S order failed.");
  }
}

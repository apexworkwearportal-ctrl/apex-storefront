// Admin: order blank garments from S&S Activewear Canada (S&S API) for one apparel order, or for
// several unsent orders combined into one S&S order / one shipment.
// POST { orderId, alsoOrderIds?: [id...], preview?: true, listUnsent?: true, items?: [itemIndex...],
//        shipTo?: "shop" | "customer", notes?,
//        extraLines?: [{ productId, color, size, qty, source: "repeat" | "manual", code? }] }
//   orderId       the order the button was pressed on; `items` picks its garments (default: all)
//   alsoOrderIds  other unsent orders to add: all their S&S garments go in the same S&S order
//   extraLines    more garments: from a past order the customer wants again ("repeat", with its
//                 AWM- code; it may be closed or already sent) or added by hand ("manual"). Each is
//                 checked again here: the code must be a real order with S&S garments and the
//                 line must be on it; colour and size must have an S&S SKU in the stored product;
//                 qty 1–5000. They are recorded on this order only: the past order is not changed.
//   preview       returns exactly what would be sent (no S&S call, nothing saved)
//   listUnsent    also returns the other paid apparel orders with S&S garments not sent yet
//   otherwise     places the order. While "Live S&S orders" is off in the S&S Catalog settings,
//                 it is sent with testOrder=true, which S&S creates and cancels immediately.
// PO: the order code (AWM-xxxxxxx); combined orders get
// "AWM-a/AWM-b" (or "AWM-a+2" when longer than 30 characters). Same SKUs are merged into one line.
// Extra lines never change the PO: the shipment is for this order, and the repeated code is kept
// in the saved record (repeatOf / extraLines) instead.
// Combined orders always ship to the shop. The S&S record is saved on every order included.
// Blanks already ordered (sent from here, or marked "Blanks Ordered" by hand) are never sent again
// for the same order: a repeat goes on a new order with "Repeat a past order" (the past order can
// be one whose blanks were ordered). Such orders are also left out of the "unsent" list.
// A send that leaves some garments unticked still counts as "blanks ordered" for the whole order:
// the rest are ordered on the S&S website by hand, or added by hand to another order's S&S order.
import { requireAdmin, verifyAdmin } from "@/lib/admin-auth";
import { adminDb } from "@/lib/firebase-admin";
import { FieldValue } from "firebase-admin/firestore";
import { placeSsOrder, ssConfig } from "@/lib/ss-api";
import { getSsProduct, getSsSettings, ssStoreMode, SS_SHIPPING_METHODS } from "@/lib/ss-store";
import { ssErrorResponse } from "@/lib/ss-route-helpers";
import { customerOf, isClosedStatus, orderCodeOf, poFor } from "@/lib/apparel-orders";
import { orderKind } from "@/lib/order-splitter";
import { blanksOrdered, blanksOrderedVia, cleanExtraLines, combinedPo, extraLinesRecord, extraPartsFor, isSsItem, liveSsOrders, mergeSsLines, ssOrderLinesFor, ssOrderSummary, withBlanksOverlay } from "@/lib/ss-orders";
import { applyBlanksOverlay, readBlanksOverlay } from "@/lib/blanks-ordered-store";
import { pastOrderError, pastOrderForRepeat } from "@/lib/ss-past-orders";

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

/** Paid apparel orders with S&S garments whose blanks are not ordered yet (newest 300 orders). */
async function unsentOrders(excludeId) {
  const snap = await adminDb.collection("orders").orderBy("createdAt", "desc").limit(300).get();
  return (await applyBlanksOverlay(snap.docs.map((d) => ({ id: d.id, ...d.data() }))))
    .filter((o) => o.id !== excludeId && isPaid(o) && orderKind(o) === "apparel" && !isClosedStatus(o.status)
      && (o.items || []).some(isSsItem) && !blanksOrdered(o));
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

/**
 * Extra lines (already cleaned) checked against the stored S&S products and, for repeats, against
 * the past order: it must exist, have S&S garments and carry that SKU. Read-only.
 * ownIds: the orders already in this S&S order (a repeat code can't be one of them).
 * Returns { parts, problems } or { error, status }.
 */
async function extrasFor(cleaned, ownIds) {
  if (!cleaned.length) return { parts: [], problems: [] };
  const allowed = new Map();
  const canonical = new Map(); // typed code (upper case) → the past order's real code
  for (const typed of [...new Set(cleaned.filter((l) => l.source === "repeat").map((l) => l.code))]) {
    const found = await pastOrderForRepeat(typed);
    const past = found.pastOrder;
    if (!past) return { error: pastOrderError(typed, found), status: found.ambiguous ? 409 : 404 };
    if (past.ids.some((id) => ownIds.includes(id))) return { error: `${past.code} is already in this S&S order: tick its own garments instead.`, status: 400 };
    // Lines are grouped by upper-cased code below, so two typed codes that differ only in case
    // must not point at two different orders.
    const prior = canonical.get(typed.toUpperCase());
    if (prior && prior !== past.code) return { error: `${prior} and ${past.code} differ only in case: repeat one of them per S&S order.`, status: 400 };
    canonical.set(typed.toUpperCase(), past.code);
    allowed.set(past.code.toUpperCase(), new Set(past.lines.map((l) => l.identifier)));
  }
  const lines = cleaned.map((l) => (l.source === "repeat" ? { ...l, code: canonical.get(l.code.toUpperCase()) || l.code } : l));
  const products = new Map();
  for (const id of new Set(lines.map((l) => l.productId))) {
    const p = await getSsProduct(id);
    if (p) products.set(id, p);
  }
  return extraPartsFor(lines, products, ssOrderLinesFor, allowed);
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
  const cleanedExtras = cleanExtraLines(body?.extraLines);
  if (cleanedExtras.errors.length) return Response.json({ error: cleanedExtras.errors.slice(0, 5).join(" ") }, { status: 400 });

  try {
    const snap = await adminDb.collection("orders").doc(orderId).get();
    if (!snap.exists) return Response.json({ error: "Order not found." }, { status: 404 });
    // On this computer "Blanks Ordered" marks live in a local file (lib/blanks-ordered-store.js).
    const overlay = await readBlanksOverlay();
    const order = withBlanksOverlay({ id: snap.id, ...snap.data() }, overlay);

    if (blanksOrdered(order) && !body?.preview) {
      const how = blanksOrderedVia(order) === "manual" ? " (marked by hand)" : ` (S&S #${liveSsOrders(order).flatMap((o) => o.orderNumbers || []).join(", #")})`;
      return Response.json({ error: `Blanks already ordered for ${orderCodeOf(order)}${how}. To order them again, use "Repeat a past order" on a new order.`, alreadyOrdered: true }, { status: 409 });
    }

    // The added orders: each must still be unsent, paid apparel with S&S garments.
    const others = [];
    for (const id of alsoIds) {
      const s = await adminDb.collection("orders").doc(id).get();
      if (!s.exists) return Response.json({ error: "One of the added orders no longer exists." }, { status: 404 });
      const o = withBlanksOverlay({ id: s.id, ...s.data() }, overlay);
      if (!isPaid(o) || orderKind(o) !== "apparel" || !(o.items || []).some(isSsItem)) return Response.json({ error: `${orderCodeOf(o)} has no S&S garments to order.` }, { status: 400 });
      if (blanksOrdered(o)) return Response.json({ error: `Blanks already ordered for ${orderCodeOf(o)}.` }, { status: 409 });
      others.push(o);
    }

    const picked = Array.isArray(body?.items) ? new Set(body.items.map((n) => parseInt(n, 10)).filter(Number.isInteger)) : null;
    const main = await linesFor(order, picked);
    const parts = [{ order, code: orderCodeOf(order), ...main }];
    for (const o of others) parts.push({ order: o, code: orderCodeOf(o), ...(await linesFor(o, null)) });
    const extra = await extrasFor(cleanedExtras.lines, parts.map((p) => p.order.id));
    if (extra.error) return Response.json({ error: extra.error }, { status: extra.status || 400 });
    const extraParts = extra.parts.map((p) => ({ code: p.code, lines: p.lines }));
    const lines = mergeSsLines([...parts.map((p) => ({ code: p.code, lines: p.lines })), ...extraParts]);
    const problems = [
      ...parts.flatMap((p) => p.problems.map((x) => (parts.length > 1 ? `${p.code}: ${x}` : x))),
      ...extra.problems,
    ];
    const repeatOf = [...new Set(extra.parts.filter((p) => p.source === "repeat").map((p) => p.pastCode))];

    const settings = await getSsSettings();
    const combined = parts.length > 1;
    const shipToKind = !combined && body?.shipTo === "customer" ? "customer" : "shop";
    const shipTo = shipToKind === "customer" ? customerShipTo(order) : settings.shipTo;
    const code = orderCodeOf(order);
    const poNumber = (combined ? combinedPo(parts.map((p) => p.code)) : poFor(code)).slice(0, 30);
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
      // Extra lines by source, e.g. "AWM-abc1234 (repeat)" 12 pcs, "added by hand" 4 pcs.
      extras: extra.parts.map((p) => ({ code: p.code, source: p.source, pastCode: p.pastCode, pieces: p.lines.reduce((n, l) => n + l.qty, 0) })),
      repeatOf,
      closed: isClosedStatus(order.status),
      notes,
      problems,
      blanksOrdered: blanksOrderedVia(order),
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
    // Extra lines (repeat / by hand) are recorded on the order the button was pressed on only,
    // with where they came from; a repeated past order is never written to.
    // Local development keeps S&S data out of the live database (see lib/ss-store.js).
    const extraRecord = extraParts.length
      ? { lines: mergeSsLines([{ code, lines: main.lines }, ...extraParts]), extraLines: extraLinesRecord(extra.parts), repeatOf }
      : null;
    let saved = false;
    if (ssStoreMode() === "firestore") {
      for (const p of parts) {
        const ssOrder = p === parts[0] && extraRecord ? { ...shared, ...extraRecord } : { ...shared, lines: p.lines };
        // ssOrderNumbers: S&S's order numbers, so its invoices find these orders (app/api/admin/ss/invoices).
        await adminDb.collection("orders").doc(p.order.id).update({ ssOrder, ssOrders: FieldValue.arrayUnion(ssOrder), ...(shared.orderNumbers.length ? { ssOrderNumbers: FieldValue.arrayUnion(...shared.orderNumbers) } : {}), updatedAt: new Date() });
      }
      saved = true;
    }
    return Response.json({ success: true, ssOrder: { ...shared, lines }, saved, orders: summary.orders });
  } catch (err) {
    return ssErrorResponse(err, "S&S order failed.");
  }
}

// Admin: eShipper shipping label + pickup for one order ("eShipper shipment" card on the apparel
// order page and in the Print Orders details panel). Full admins only.
//   GET  ?orderId=…  → what the card shows: the service the customer chose, ship-to, the boxes
//                      worked out from the order, pickup defaults, the shipments so far, whether
//                      live labels are on
//   POST { orderId, action: "preview", boxes, pickup } → the exact request that would be sent, and
//                      a fresh price from eShipper (POST /api/v2/quote, read only). Nothing is booked.
//   POST { orderId, action: "create",  boxes, pickup, expectLive, requestHash } → "Generate Label".
//                      expectLive / requestHash come from the preview the owner confirmed: refused
//                      (409) if the live switch or the request changed since then, or without a preview. With "Live eShipper
//                      labels" ON: a REAL shipment at eShipper (charged to the account) with its
//                      pickup. OFF (default): test mode, nothing is sent, a test record is saved.
//                      Refused (409) when the order already has a shipment that isn't cancelled.
//   POST { orderId, action: "cancel" } → cancels the current shipment (a real one at eShipper only
//                      while live labels are on) and keeps it in the history; a new label can follow.
// boxes: [{ count, lengthIn, widthIn, heightIn, weightLb }]; pickup: { date, readyTime, closeTime,
// location, instructions }. Everything is checked here (lib/eshipper-shipments.js).
// Where records go: lib/eshipper-shipments-store.js (on this computer: a local file, never the live order).
// Mixed carts split into parts share ONE label, kept on the part that carries the paid shipping
// (readLabelOrder); its boxes are worked out from every part's items.
// When eShipper gives no clear answer to a create (time-out, dropped connection, 5xx), a record
// with status "unknown" is saved so no second label can be made until the owner has checked
// eShipper and cleared it (action "cancel", which then makes no eShipper call).
// Create and cancel take the same per-order lock (claimLabel), and re-read the order once held.
import { requireAdmin, verifyAdmin } from "@/lib/admin-auth";
import { orderCodeOf } from "@/lib/apparel-orders";
import { classifyOrderItem } from "@/lib/order-splitter";
import { cancelShipment, createShipment, eshipperConfigured, eshipperQuotes } from "@/lib/eshipper";
import {
  activeShipment, BOX_LIMITS, boxRowsFromPackages, buildShipRequest, cannotCreate, cleanBoxes, cleanPickup, createMismatch, defaultPickup,
  isEshipperOrder, markCancelled, MAX_INSTRUCTIONS, MAX_PICKUP_DAYS_AHEAD, newTestShipment, newUnknownShipment, parseShipReply, PICKUP_LOCATIONS,
  quoteForService, quoteRequestFromShip, serviceIdOf, shipRequestHash, shipToOf, shipToProblem,
} from "@/lib/eshipper-shipments";
import { claimLabel, itemsOfAllParts, readLabelOrder, readOrderWithShipments, releaseLabelClaim, saveShipments, shipmentsStoreMode } from "@/lib/eshipper-shipments-store";
import { getEshipperLiveLabels } from "@/lib/integration-secrets-store";
import { cartPackages } from "@/lib/shipping-weights";
import { getShippingZones } from "@/lib/shipping-zones-store";
import { STORE_ADDRESS, storeContactEmail } from "@/lib/store-address";

const noStore = { "Cache-Control": "no-store" };
const MAX_BODY = 20_000;
const json = (data, status = 200) => Response.json(data, { status, headers: noStore });
const validId = (id) => id && id.length <= 200 && !id.includes("/");

/**
 * The boxes checkout's rules give for this order's apparel / in-house print lines (every part of a
 * split mixed cart, since they share one label), as editable rows.
 */
async function defaultBoxRows(order) {
  const items = await itemsOfAllParts(order);
  const apparel = items.filter((i) => classifyOrderItem(i) === "apparel");
  const print = items.filter((i) => classifyOrderItem(i) === "custom_print");
  try {
    const zones = await getShippingZones();
    const packed = await cartPackages(apparel, print, zones.boxLimitsKg);
    if (!packed.tooMany && packed.packages.length) return boxRowsFromPackages(packed.packages);
  } catch (e) {
    console.warn("[eshipper-shipment] could not work out the boxes:", e.message);
  }
  return [{ count: 1, lengthIn: 12, widthIn: 9, heightIn: 9, weightLb: 10 }];
}

/** The order's shipments as the page sees them (nothing secret is kept on them). */
const forPage = (list) => (Array.isArray(list) ? list : []).slice(-20);

export async function GET(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;
  const orderId = String(new URL(req.url).searchParams.get("orderId") || "").trim();
  if (!validId(orderId)) return json({ error: "Missing order ID." }, 400);
  try {
    const { page, order } = await readLabelOrder(orderId);
    if (!order) return json({ error: "Order not found." }, 404);
    const local = shipmentsStoreMode() === "local";
    // A split mixed-cart part whose shipping was paid on another part: the label is kept there.
    const sharedWith = order.id !== page.id ? { labelOrderId: order.id, labelOrderCode: orderCodeOf(order) } : null;
    if (!isEshipperOrder(order)) {
      return json({ eligible: false, shippingMethod: order.shippingMethod || order.shippingAddress?.ShipMethod || "", classType: order.shippingClassType || "", pickup: Boolean(order.isPickup || order.fulfillmentMethod === "pickup"), shipments: forPage(order.eshipperShipments), local });
    }
    const shipTo = shipToOf(order);
    const [liveLabels, configured, boxes] = await Promise.all([
      getEshipperLiveLabels(),
      eshipperConfigured(),
      activeShipment(order.eshipperShipments) ? Promise.resolve([]) : defaultBoxRows(order),
    ]);
    return json({
      eligible: true,
      code: orderCodeOf(order),
      sharedWith,
      splitParts: order.isSplitOrder ? (order.splitParts || []).map((x) => ({ id: x.id, label: x.label || x.splitType || "" })) : [],
      service: { serviceId: serviceIdOf(order), serviceName: order.shippingMethod || "", deliveryDays: order.shippingDeliveryDays || "" },
      shipTo,
      shipToProblem: shipToProblem(shipTo),
      boxes,
      pickup: defaultPickup(),
      shipments: forPage(order.eshipperShipments),
      liveLabels,
      configured,
      local,
      limits: { ...BOX_LIMITS, maxPickupDaysAhead: MAX_PICKUP_DAYS_AHEAD, maxInstructions: MAX_INSTRUCTIONS, locations: PICKUP_LOCATIONS },
    });
  } catch (e) {
    console.error("[eshipper-shipment] read failed:", e.message);
    return json({ error: "Could not load the eShipper shipment for this order." }, 500);
  }
}

export async function POST(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;
  const admin = await verifyAdmin(req).catch(() => null);
  const by = admin?.email || admin?.uid || "admin";
  const text = await req.text().catch(() => "");
  if (!text || text.length > MAX_BODY) return json({ error: "Invalid request." }, 400);
  let body;
  try { body = JSON.parse(text); } catch { return json({ error: "Invalid request." }, 400); }
  const orderId = String(body?.orderId || "").trim();
  const action = String(body?.action || "");
  if (!validId(orderId)) return json({ error: "Missing order ID." }, 400);
  if (!["preview", "create", "cancel"].includes(action)) return json({ error: "Unknown action." }, 400);

  let order;
  try {
    order = (await readLabelOrder(orderId)).order;
  } catch (e) {
    console.error("[eshipper-shipment] order read failed:", e.message);
    return json({ error: "Could not read the order." }, 500);
  }
  if (!order) return json({ error: "Order not found." }, 404);
  if (!isEshipperOrder(order)) return json({ error: "This order isn't shipped by eShipper (the customer didn't choose an eShipper rate)." }, 400);
  const code = orderCodeOf(order);

  if (action === "cancel") return withLock(order.id, (fresh) => cancel(fresh, by));

  const serviceId = serviceIdOf(order);
  if (!serviceId) return json({ error: "This order has no eShipper service saved from checkout, so the label can't be made here. Make it in your eShipper account." }, 400);
  const shipTo = shipToOf(order);
  const problem = shipToProblem(shipTo);
  if (problem) return json({ error: `${problem} Fix the address before making a label.` }, 400);
  const boxes = cleanBoxes(body.boxes);
  if (boxes.error) return json({ error: boxes.error }, 400);
  const pickup = cleanPickup(body.pickup);
  if (pickup.error) return json({ error: pickup.error }, 400);
  const request = buildShipRequest({
    from: { ...STORE_ADDRESS, email: storeContactEmail() },
    to: shipTo,
    boxes: boxes.boxes,
    pickup: pickup.pickup,
    serviceId,
    reference: code,
    storeEmail: storeContactEmail(),
  });
  const requestHash = shipRequestHash(request);
  const liveLabels = await getEshipperLiveLabels();

  if (action === "preview") {
    // A fresh price for these boxes (POST /api/v2/quote: a price check, nothing is booked).
    let quote = null;
    let quoteError = "";
    if (await eshipperConfigured()) {
      try {
        quote = quoteForService(await eshipperQuotes(quoteRequestFromShip(request)), serviceId);
        if (!quote) quoteError = "eShipper didn't offer this service for these boxes today. The label may still work, or may fail.";
      } catch (e) {
        console.warn("[eshipper-shipment] price check failed:", e.message);
        quoteError = "eShipper's price couldn't be checked right now.";
      }
    } else {
      quoteError = "No eShipper login is set (Admin → Settings → Integrations).";
    }
    return json({ request, requestHash, quote, quoteError, liveLabels, local: shipmentsStoreMode() === "local", serviceName: order.shippingMethod || "" });
  }

  // action === "create": only what the owner confirmed (same mode, same request as the preview).
  const mismatch = createMismatch({ expectLive: body.expectLive, requestHash: String(body.requestHash || ""), liveLabels, hash: requestHash });
  if (mismatch) return json({ error: mismatch, reviewAgain: true }, 409);
  // One label per order (until it's cancelled), one click at a time.
  const refusal = cannotCreate(order.eshipperShipments);
  if (refusal) return json({ error: refusal }, 409);
  return withLock(order.id, async (fresh) => {
    const again = cannotCreate(fresh.eshipperShipments);
    if (again) return json({ error: again }, 409);
    const list = fresh.eshipperShipments;

    if (!liveLabels) {
      // TEST MODE: nothing is sent to eShipper.
      const shipment = newTestShipment({ request, serviceName: order.shippingMethod || "", by });
      const store = await saveShipments(order.id, [...list, shipment]);
      return json({ ok: true, testMode: true, shipment, local: store === "local" });
    }

    if (!(await eshipperConfigured())) return json({ error: "No eShipper login is set (Admin → Settings → Integrations)." }, 400);
    let reply;
    try {
      reply = await createShipment(request);
    } catch (e) {
      console.error(`[eshipper-shipment] create failed for ${code}:`, e.message);
      if (e.unknownOutcome) {
        // eShipper may have made it: keep a record that blocks another label until it's checked.
        const held = newUnknownShipment({ request, serviceName: order.shippingMethod || "", reason: e.message, by });
        await saveShipments(order.id, [...list, held]).catch((err) => console.error(`[eshipper-shipment] ${code}: could not save the unknown attempt:`, err.message));
        return json({ error: e.message, unknownOutcome: true }, e.status === -1 ? 504 : 502);
      }
      return json({ error: e.message || "eShipper could not create the shipment." }, 502);
    }
    const { shipment, labels } = parseShipReply(reply.data, { by, request });
    if (reply.alreadyExisted) shipment.message = `eShipper already had this shipment. ${shipment.message}`.trim();
    try {
      const store = await saveShipments(order.id, [...list, shipment], {
        tracking: { carrier: shipment.carrierName, trackingNumber: shipment.trackingNumber, trackingUrl: shipment.trackingUrl },
        labels,
        eshipperOrderId: shipment.eshipperOrderId,
      });
      return json({ ok: true, testMode: false, shipment, local: store === "local" });
    } catch (e) {
      // The shipment exists at eShipper, but couldn't be saved here: say so plainly.
      console.error(`[eshipper-shipment] ${code}: shipment ${shipment.eshipperOrderId} created but not saved:`, e.message);
      return json({ error: `The shipment WAS created at eShipper (order ${shipment.eshipperOrderId}, tracking ${shipment.trackingNumber || "—"}), but it couldn't be saved on this order. Don't make another label: find it in your eShipper account.`, shipment }, 500);
    }
  });
}

/**
 * Runs fn(freshOrder) holding the order's label lock (create and cancel share it, so a double
 * click or a cancel during a create can't overwrite the other's record), with the order read again
 * once the lock is held.
 */
async function withLock(orderId, fn) {
  let claimed;
  try {
    claimed = await claimLabel(orderId);
  } catch (e) {
    console.error("[eshipper-shipment] lock failed:", e.message);
    return json({ error: "Could not start this right now. Try again in a moment." }, 503);
  }
  if (!claimed) return json({ error: "This order's label is already being worked on. Wait a moment and reload." }, 409);
  try {
    const fresh = await readOrderWithShipments(orderId);
    if (!fresh) return json({ error: "Order not found." }, 404);
    return await fn(fresh);
  } catch (e) {
    console.error("[eshipper-shipment] failed:", e.message);
    return json({ error: "Could not finish. Reload to see where it stands." }, 500);
  } finally {
    await releaseLabelClaim(orderId);
  }
}

async function cancel(order, by) {
  const current = activeShipment(order.eshipperShipments);
  if (!current) return json({ error: "This order has no shipment to cancel." }, 409);
  let message = "";
  if (current.status === "unknown") {
    // Nothing known at eShipper to cancel: the owner has checked their eShipper account.
    message = "Cleared after checking eShipper (no eShipper call was made).";
  } else if (!current.testMode) {
    if (!(await getEshipperLiveLabels())) {
      return json({ error: "This is a real eShipper shipment. Turn on Live eShipper labels (Settings → Integrations) to cancel it here, or cancel it in your eShipper account." }, 409);
    }
    try {
      message = (await cancelShipment(current.eshipperOrderId)).message;
    } catch (e) {
      console.error(`[eshipper-shipment] cancel failed for ${current.eshipperOrderId}:`, e.message);
      return json({ error: e.message || "eShipper could not cancel the shipment." }, 502);
    }
  }
  const list = markCancelled(order.eshipperShipments, { by, message });
  try {
    // The order's tracking fields pointed at the cancelled label: cleared, so no email sends it.
    const clearTracking = !current.testMode && current.trackingNumber && order.trackingNumber === current.trackingNumber;
    const store = await saveShipments(order.id, list, clearTracking ? { tracking: { carrier: null, trackingNumber: null, trackingUrl: null } } : {});
    return json({ ok: true, shipments: forPage(list), local: store === "local" });
  } catch (e) {
    console.error("[eshipper-shipment] cancel save failed:", e.message);
    return json({ error: current.testMode || current.status === "unknown" ? "Could not save." : "The shipment was cancelled at eShipper, but that couldn't be saved on this order." }, 500);
  }
}
